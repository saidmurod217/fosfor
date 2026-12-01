# CORS Proxy Server Deployment Guide

The Telegram Mini App requires a proxy server to bypass CORS restrictions when calling the API.

## Option 1: Deploy to Vercel (Recommended - Easiest)

### Using Vercel Serverless Functions (Simplest)

1. Install Vercel CLI:
```bash
npm install -g vercel
```

2. Create a new directory and add these files:
   - `api/login.js` (provided)
   - `api/qr-activate.js` (provided)
   - `vercel.json` (provided)
   - `package.json` (provided)

3. Deploy:
```bash
vercel
```

4. Follow the prompts. Your proxy will be deployed to: `https://your-project.vercel.app`

5. Update your Telegram Mini App HTML file:
```javascript
// Replace these lines in tg-mini-app.html:
const API_BASE = 'https://your-project.vercel.app/api';
const API_ENDPOINTS = {
    LOGIN: `${API_BASE}/login`,
    QR_ACTIVATE: `${API_BASE}/qr-activate`
};
```

### Using Vercel with Express Server

1. Upload all files to GitHub repository
2. Go to https://vercel.com
3. Click "New Project"
4. Import your GitHub repository
5. Deploy (Vercel will auto-detect Node.js)
6. Your URL: `https://your-project.vercel.app`

## Option 2: Deploy to Netlify

1. Install Netlify CLI:
```bash
npm install -g netlify-cli
```

2. Convert serverless functions for Netlify:
   - Move `api/login.js` to `netlify/functions/login.js`
   - Move `api/qr-activate.js` to `netlify/functions/qr-activate.js`

3. Deploy:
```bash
netlify deploy --prod
```

4. Your URL: `https://your-project.netlify.app`

## Option 3: Deploy to Railway.app

1. Go to https://railway.app
2. Create new project
3. Deploy from GitHub or upload files
4. Railway will auto-detect Node.js
5. Get your URL from the deployment

## Option 4: Deploy to Render.com

1. Go to https://render.com
2. New → Web Service
3. Connect GitHub or upload
4. Build command: `npm install`
5. Start command: `npm start`
6. Deploy

## Option 5: Use Cloudflare Workers

1. Install Wrangler CLI:
```bash
npm install -g wrangler
```

2. Create worker script (similar logic to serverless functions)
3. Deploy:
```bash
wrangler deploy
```

## Testing Your Proxy

After deployment, test the endpoints:

### Test Login Endpoint:
```bash
curl -X POST https://your-proxy-url/api/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","pass":"password","remember":true,"clientToken":""}'
```

### Test QR Endpoint:
```bash
curl "https://your-proxy-url/api/qr-activate?url=YOUR_QR_URL&token=YOUR_TOKEN"
```

## Updating Your Mini App

Once deployed, update `tg-mini-app.html`:

```javascript
// Find this section and update:
const API_BASE = 'https://your-deployed-proxy.vercel.app/api'; // Change this!
const API_ENDPOINTS = {
    LOGIN: `${API_BASE}/login`,
    QR_ACTIVATE: `${API_BASE}/qr-activate`
};
```

## Security Considerations

For production:

1. **Restrict CORS origins**:
```javascript
// Instead of '*', use specific origins:
res.setHeader('Access-Control-Allow-Origin', 'https://abdulhafiz0-0.github.io');
```

2. **Add rate limiting** to prevent abuse

3. **Add authentication** if needed

4. **Monitor logs** for suspicious activity

## Troubleshooting

### Error: "Proxy server error"
- Check if proxy server is running
- Verify the API endpoint URLs
- Check server logs

### Error: "CORS error persists"
- Ensure CORS headers are correctly set
- Check if you updated the API_BASE URL in the HTML file
- Clear browser cache

### Error: "Network request failed"
- Verify proxy server is accessible
- Check if the original API is working
- Test with curl/Postman first

## Cost Estimate

All these options have generous free tiers:
- **Vercel**: 100GB bandwidth/month free
- **Netlify**: 100GB bandwidth/month free
- **Railway**: $5 credit/month free
- **Render**: 750 hours/month free
- **Cloudflare Workers**: 100,000 requests/day free

Choose the one you're most comfortable with!
