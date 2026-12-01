// api/login.js
// Vercel Serverless Function for login proxy

export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Handle preflight request
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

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

        return res.status(200).json(data);
    } catch (error) {
        console.error('Login proxy error:', error);
        return res.status(500).json({ 
            error: 'Proxy server error', 
            message: error.message 
        });
    }
}
