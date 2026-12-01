// proxy-server.js
// Simple CORS proxy server for Telegram Mini App
// Deploy this on a service like Vercel, Netlify Functions, or Cloudflare Workers

const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS for all origins (restrict in production)
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Proxy endpoint for login
app.post('/api/login', async (req, res) => {
    try {
        const { email, pass, remember, clientToken } = req.body;
        
        const response = await fetch('https://api.newuzbekistan.hero.study/v1/users/login?lang=en', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                clientToken: clientToken || '',
                email,
                pass,
                remember
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }

        res.json(data);
    } catch (error) {
        console.error('Login proxy error:', error);
        res.status(500).json({ error: 'Proxy server error', message: error.message });
    }
});

// Proxy endpoint for QR activation
app.get('/api/qr-activate', async (req, res) => {
    try {
        const { url, token } = req.query;
        
        if (!url || !token) {
            return res.status(400).json({ error: 'Missing url or token parameter' });
        }

        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            const data = await response.json();
            res.status(response.status).json(data);
        } else {
            const text = await response.text();
            res.status(response.status).send(text);
        }
    } catch (error) {
        console.error('QR activation proxy error:', error);
        res.status(500).json({ error: 'Proxy server error', message: error.message });
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'Proxy server is running' });
});

app.listen(PORT, () => {
    console.log(`Proxy server running on port ${PORT}`);
});
