const TelegramBot = require('node-telegram-bot-api');
const { createClient } = require('@supabase/supabase-js');
const express = require('express');

const botToken = process.env.BOT_TOKEN;
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const webhookUrl = process.env.WEBHOOK_URL; // e.g., https://your-service.run.app
const port = process.env.PORT || 8080;

if (!botToken || !supabaseUrl || !serviceRoleKey) {
    console.error('Missing BOT_TOKEN or Supabase environment variables.');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
});

// Use webhook mode instead of polling
const bot = new TelegramBot(botToken, { webHook: false });

// Create Express app
const app = express();
app.use(express.json());

// Health check endpoint (required for Cloud Run)
app.get('/', (req, res) => {
    res.send('Bot is running');
});

app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Handle webhook requests
const webhookPath = `/bot${botToken}`;
app.post(webhookPath, (req, res) => {
    bot.processUpdate(req.body);
    res.sendStatus(200);
});

// Set webhook after server starts (non-blocking)
async function setupWebhook() {
    if (webhookUrl) {
        try {
            await bot.setWebHook(`${webhookUrl}${webhookPath}`);
            console.log(`✅ Webhook set to: ${webhookUrl}${webhookPath}`);
        } catch (err) {
            console.error('❌ Failed to set webhook:', err.message);
        }
    } else {
        console.warn('⚠️ WEBHOOK_URL not set, bot will not receive updates');
    }
}

function generatePassword(length = 10) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let pwd = '';
    for (let i = 0; i < length; i++) {
        pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pwd;
}

async function getOrCreateOwner(tgId, username) {
    const { data: existing, error: existingError } = await supabase
        .from('owners')
        .select('id, login, password, tg_id')
        .eq('tg_id', String(tgId))
        .limit(1)
        .maybeSingle();

    if (existingError) throw new Error(existingError.message);

    if (existing) return existing;

    const login = username ? `@${username}` : `tg_${tgId}`;
    const password = generatePassword();

    const { data, error } = await supabase
        .from('owners')
        .insert({
            tg_id: String(tgId),
            login,
            password
        })
        .select('id, login, password, tg_id')
        .single();

    if (error) throw new Error(error.message);

    return data;
}

bot.onText(/\/start|\/login/, async (msg) => {
    const tgId = msg.from?.id;
    const username = msg.from?.username || msg.from?.first_name || 'user';

    if (!tgId) return;

    try {
        const owner = await getOrCreateOwner(tgId, msg.from?.username);
        const text = `✅ Your Mini App login\n\nLogin: ${owner.login}\nPassword: ${owner.password}\n\nUse these in the Mini App login screen.\nWe do not suggest you to use this bot, instead be active and attend classes`;
        await bot.sendMessage(tgId, text);
    } catch (error) {
        await bot.sendMessage(tgId, `❌ Error: ${error.message}`);
    }
});

bot.onText(/\/users/, async (msg) => {
    const tgId = msg.from?.id;
    if (!tgId) return;

    try {
        const { data: owner, error: ownerError } = await supabase
            .from('owners')
            .select('id')
            .eq('tg_id', String(tgId))
            .limit(1)
            .maybeSingle();

        if (ownerError) throw new Error(ownerError.message);
        if (!owner) {
            return bot.sendMessage(tgId, '❌ No owner found. Use /login first.');
        }

        const { data: items, error } = await supabase
            .from('user_entries')
            .select('name, email, password, created_at')
            .eq('owner_id', owner.id)
            .order('created_at', { ascending: true });

        if (error) throw new Error(error.message);

        if (!items || items.length === 0) {
            return bot.sendMessage(tgId, 'No users stored yet.');
        }

        const lines = items.map((item, index) => {
            const name = item.name || 'Unknown';
            return `${index + 1}. ${name} | ${item.email} | ${item.password}`;
        });

        const chunkSize = 30;
        for (let i = 0; i < lines.length; i += chunkSize) {
            const chunk = lines.slice(i, i + chunkSize).join('\n');
            await bot.sendMessage(tgId, chunk);
        }
    } catch (error) {
        await bot.sendMessage(tgId, `❌ Error: ${error.message}`);
    }
});

bot.onText(/\/help/, async (msg) => {
    const tgId = msg.from?.id;
    if (!tgId) return;

    const text = `Commands:\n/login - Generate or view login\n/users - List stored users\n/refresh - Refresh all tokens now\n/refreshstatus - Auto refresh status\n/help - Show help`;
    await bot.sendMessage(tgId, text);
});

// ============================================================================
// AUTOMATIC TOKEN REFRESH
// ----------------------------------------------------------------------------
// Hero tokens expire after ~72h, so every stored user is re-logged-in well
// before that (default: every 50h). The fresh token + expiry are written back
// to Supabase when the optional token columns exist (see supabase-schema.sql);
// if they are missing, the refresh still runs and keeps its schedule in memory.
// ============================================================================

const HERO_LOGIN_URL = process.env.HERO_LOGIN_URL
    || 'https://api.newuzbekistan.hero.study/v1/users/login?lang=en';
const REFRESH_HOURS = Number(process.env.TOKEN_REFRESH_HOURS || 50);
const REFRESH_MS = REFRESH_HOURS * 60 * 60 * 1000;
const CHECK_EVERY_MS = Number(process.env.TOKEN_REFRESH_CHECK_MINUTES || 30) * 60 * 1000;
const AUTO_REFRESH_ENABLED = String(process.env.TOKEN_AUTO_REFRESH || 'true') !== 'false';
const NOTIFY_ON_FAILURE = String(process.env.TOKEN_REFRESH_NOTIFY_FAILURE || 'true') !== 'false';
const CRON_SECRET = process.env.CRON_SECRET || '';

// Node 18+ has a global fetch; fall back to node-fetch on older runtimes.
const fetchFn = typeof fetch === 'function' ? fetch : require('node-fetch');

// Fallback schedule for when the token_* columns are not in the database yet.
const lastRefreshedAt = new Map(); // entry id -> epoch ms
let tokenColumnsAvailable = true;
let refreshRunning = false;
let lastRunSummary = null;

function isMissingColumn(error) {
    const msg = `${error?.message || ''} ${error?.details || ''}`;
    return /does not exist|could not find the|schema cache/i.test(msg);
}

async function heroLogin(email, password) {
    const response = await fetchFn(HERO_LOGIN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientToken: '', email, pass: password, remember: true })
    });

    let data;
    try {
        data = await response.json();
    } catch (err) {
        throw new Error(`Bad login response (HTTP ${response.status})`);
    }

    if (!response.ok) {
        throw new Error(data?.message || data?.error || `Login failed (HTTP ${response.status})`);
    }

    if (!data?.token) {
        throw new Error('Login response had no token');
    }

    return data;
}

async function refreshEntryToken(entry) {
    const data = await heroLogin(entry.email, entry.password);
    const expire = data?.identityCookie?.expire;
    const tokenExpiry = expire ? new Date(expire * 1000).toISOString() : null;
    const refreshedAt = new Date().toISOString();

    lastRefreshedAt.set(entry.id, Date.now());

    if (tokenColumnsAvailable) {
        const { error } = await supabase
            .from('user_entries')
            .update({
                token: data.token,
                token_expiry: tokenExpiry,
                token_refreshed_at: refreshedAt
            })
            .eq('id', entry.id);

        if (error) {
            if (isMissingColumn(error)) {
                tokenColumnsAvailable = false;
                console.warn('token columns missing in user_entries - refreshing without storing tokens. Run the ALTER TABLE from supabase-schema.sql to persist them.');
            } else {
                throw new Error(error.message);
            }
        }
    }

    return { token: data.token, tokenExpiry };
}

function isDue(entry, now) {
    const stored = entry.token_refreshed_at ? Date.parse(entry.token_refreshed_at) : NaN;
    const memory = lastRefreshedAt.get(entry.id);
    const last = Number.isFinite(stored) ? stored : (memory || 0);
    if (!last) return true; // never refreshed yet
    return now - last >= REFRESH_MS;
}

async function refreshAllTokens({ force = false, ownerId = null, reason = 'scheduled' } = {}) {
    if (refreshRunning) {
        return { skipped: true, reason: 'a refresh is already running' };
    }
    refreshRunning = true;

    const summary = {
        reason,
        started: new Date().toISOString(),
        checked: 0,
        due: 0,
        refreshed: 0,
        failed: 0,
        failures: []
    };

    try {
        let query = supabase.from('user_entries').select('*');
        if (ownerId) query = query.eq('owner_id', ownerId);

        const { data: entries, error } = await query;
        if (error) throw new Error(error.message);

        const now = Date.now();
        const due = (entries || []).filter(
            (entry) => entry.email && entry.password && (force || isDue(entry, now))
        );
        summary.checked = entries ? entries.length : 0;
        summary.due = due.length;

        for (const entry of due) {
            try {
                await refreshEntryToken(entry);
                summary.refreshed++;
                console.log(`Token refreshed for ${entry.name || entry.email}`);
            } catch (err) {
                summary.failed++;
                summary.failures.push({
                    ownerId: entry.owner_id,
                    label: entry.name || entry.email,
                    message: err.message
                });
                console.error(`Token refresh failed for ${entry.name || entry.email}: ${err.message}`);
            }
            // Be gentle with the upstream API.
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
    } catch (err) {
        summary.error = err.message;
        console.error('Token refresh run failed:', err.message);
    } finally {
        refreshRunning = false;
        summary.finished = new Date().toISOString();
        lastRunSummary = summary;
    }

    if (NOTIFY_ON_FAILURE && summary.failures.length) {
        await notifyOwnersOfFailures(summary.failures);
    }

    return summary;
}

async function notifyOwnersOfFailures(failures) {
    const byOwner = new Map();
    for (const failure of failures) {
        if (!failure.ownerId) continue;
        if (!byOwner.has(failure.ownerId)) byOwner.set(failure.ownerId, []);
        byOwner.get(failure.ownerId).push(failure);
    }

    for (const [ownerId, items] of byOwner) {
        try {
            const { data: owner } = await supabase
                .from('owners')
                .select('tg_id')
                .eq('id', ownerId)
                .limit(1)
                .maybeSingle();

            if (!owner || !owner.tg_id) continue;

            const lines = items.map((item) => `- ${item.label}: ${item.message}`).join('\n');
            await bot.sendMessage(
                owner.tg_id,
                `⚠️ Auto token refresh failed for:\n${lines}\n\nCheck the email/password for these users.`
            );
        } catch (err) {
            console.error('Failed to notify owner about refresh errors:', err.message);
        }
    }
}

function startAutoRefresh() {
    if (!AUTO_REFRESH_ENABLED) {
        console.log('⏸️ Automatic token refresh disabled (TOKEN_AUTO_REFRESH=false)');
        return;
    }

    console.log(`⏱️ Automatic token refresh every ${REFRESH_HOURS}h (checked every ${CHECK_EVERY_MS / 60000} min)`);

    // First sweep shortly after boot, then keep checking.
    setTimeout(() => {
        refreshAllTokens({ reason: 'startup' }).catch(() => {});
    }, 10000);

    setInterval(() => {
        refreshAllTokens({ reason: 'scheduled' }).catch(() => {});
    }, CHECK_EVERY_MS);
}

// Manual refresh from Telegram: /refresh
bot.onText(/\/refresh$/, async (msg) => {
    const tgId = msg.from?.id;
    if (!tgId) return;

    try {
        const { data: owner, error: ownerError } = await supabase
            .from('owners')
            .select('id')
            .eq('tg_id', String(tgId))
            .limit(1)
            .maybeSingle();

        if (ownerError) throw new Error(ownerError.message);
        if (!owner) return bot.sendMessage(tgId, '❌ No owner found. Use /login first.');

        await bot.sendMessage(tgId, '🔄 Refreshing tokens for your users...');
        const summary = await refreshAllTokens({ force: true, ownerId: owner.id, reason: 'manual' });

        if (summary.skipped) {
            return bot.sendMessage(tgId, '⏳ A refresh is already running, try again in a minute.');
        }

        const failureLines = summary.failures.map((item) => `- ${item.label}: ${item.message}`).join('\n');
        await bot.sendMessage(
            tgId,
            `✅ Refreshed: ${summary.refreshed}\n❌ Failed: ${summary.failed}${failureLines ? `\n${failureLines}` : ''}`
        );
    } catch (error) {
        await bot.sendMessage(tgId, `❌ Error: ${error.message}`);
    }
});

// Refresh status: /refreshstatus
bot.onText(/\/refreshstatus/, async (msg) => {
    const tgId = msg.from?.id;
    if (!tgId) return;

    const lines = [
        `Auto refresh: ${AUTO_REFRESH_ENABLED ? 'on' : 'off'}`,
        `Interval: every ${REFRESH_HOURS}h`,
        `Token storage: ${tokenColumnsAvailable ? 'Supabase' : 'not stored (columns missing)'}`,
        lastRunSummary
            ? `Last run (${lastRunSummary.reason}) at ${lastRunSummary.finished}\nRefreshed: ${lastRunSummary.refreshed}, failed: ${lastRunSummary.failed}`
            : 'Last run: none yet'
    ];

    await bot.sendMessage(tgId, lines.join('\n'));
});

// HTTP trigger so an external cron (cron-job.org, Render cron, Cloud Scheduler)
// can also kick the refresh, even if this process was restarted or asleep.
app.all('/cron/refresh-tokens', async (req, res) => {
    if (CRON_SECRET) {
        const provided = req.query.secret || req.headers['x-cron-secret'];
        if (provided !== CRON_SECRET) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
    }

    const force = String(req.query.force || '') === 'true';
    const summary = await refreshAllTokens({ force, reason: 'http' });
    return res.json(summary);
});

// Start Express server
app.listen(port, () => {
    console.log(`🚀 Telegram bot webhook server running on port ${port}`);
    // Set webhook after server is ready
    setupWebhook();
    // Keep every stored user token fresh (tokens expire after ~72h)
    startAutoRefresh();
});
