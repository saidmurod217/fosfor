const { timingSafeEqual } = require('node:crypto');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).end();
    }

    const { TELEGRAM_WEBHOOK_SECRET, BOT_TOKEN, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
    if (!TELEGRAM_WEBHOOK_SECRET || !BOT_TOKEN || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
        return res.status(503).end();
    }

    const expected = Buffer.from(TELEGRAM_WEBHOOK_SECRET);
    const received = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
        return res.status(403).end();
    }

    const message = req.body?.message;
    if (message?.chat?.type !== 'private' || !/^\/start(?:@\w+)?(?:\s|$)/.test(message.text || '')) {
        return res.status(200).end();
    }

    let connected = false;
    try {
        const databaseUrl = new URL('/rest/v1/attendance_connection?select=id&id=eq.1', SUPABASE_URL);
        const response = await fetch(databaseUrl, {
            headers: { apikey: SUPABASE_SECRET_KEY },
            signal: AbortSignal.timeout(5000)
        });
        connected = response.ok && (await response.json())[0]?.id === 1;
    } catch {
        connected = false;
    }

    try {
        const response = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/sendMessage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: message.chat.id,
                text: connected
                    ? 'Connected to Supabase. Tap Open app in this chat to open the attendance app.'
                    : 'The bot is online, but the database check failed. Check the Supabase settings and run the setup SQL.'
            }),
            signal: AbortSignal.timeout(5000)
        });
        return res.status(response.ok ? 200 : 502).end();
    } catch {
        return res.status(502).end();
    }
};
