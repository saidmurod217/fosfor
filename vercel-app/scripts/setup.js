const { BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, APP_URL } = process.env;
if (!BOT_TOKEN || !/^[A-Za-z0-9_-]{1,256}$/.test(TELEGRAM_WEBHOOK_SECRET || '')) {
    throw new Error('Set BOT_TOKEN and a valid TELEGRAM_WEBHOOK_SECRET in .env.local.');
}
const app = new URL(APP_URL);
if (app.protocol !== 'https:' || app.username || app.password || app.href !== app.origin + '/') {
    throw new Error('Set APP_URL to the production HTTPS origin.');
}

async function telegram(method, body) {
    const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000)
    });
    const data = await response.json();
    if (!data.ok) throw new Error(`${method} failed (HTTP ${response.status}): ${data.description}`);
    return data.result;
}

const url = new URL('/api/telegram', app).href;
await telegram('setWebhook', { url, secret_token: TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'] });
await telegram('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Open app', web_app: { url: app.href } } });
const webhook = await telegram('getWebhookInfo', {});
if (webhook.url !== url) throw new Error('Telegram reported a different webhook URL.');
console.log('Webhook registered and Open app menu configured. Send /start in a private bot chat.');
