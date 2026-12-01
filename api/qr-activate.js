/**
 * Vercel Serverless Function - QR Code Activation Proxy
 * 
 * This proxy forwards QR activation requests to the actual API
 * to bypass CORS restrictions in the browser.
 * 
 * Query Parameters:
 * - url: The scanned QR code URL (required)
 * - token: The user's authentication token (required)
 */

export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // Only allow GET requests
    if (req.method !== 'GET') {
        return res.status(405).json({ 
            error: 'Method not allowed',
            message: 'Only GET requests are supported'
        });
    }

    try {
        const { url, token } = req.query;

        // Validate required parameters
        if (!url) {
            return res.status(400).json({ 
                error: 'Missing parameter',
                message: 'URL parameter is required'
            });
        }

        if (!token) {
            return res.status(400).json({ 
                error: 'Missing parameter',
                message: 'Token parameter is required'
            });
        }

        // Decode the URL (it comes URL-encoded from the frontend)
        const decodedUrl = decodeURIComponent(url);
        
        console.log('QR Activation Request:', {
            url: decodedUrl,
            tokenPreview: token.substring(0, 20) + '...'
        });

        // Forward the request to the actual API
        const response = await fetch(decodedUrl, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'User-Agent': 'QR-Token-Manager/1.0'
            }
        });

        // Get response data
        const contentType = response.headers.get('content-type');
        let data;

        if (contentType && contentType.includes('application/json')) {
            data = await response.json();
        } else {
            data = await response.text();
        }

        console.log('API Response:', {
            status: response.status,
            statusText: response.statusText,
            data: typeof data === 'string' ? data.substring(0, 100) : data
        });

        // Forward the status code and response
        return res.status(response.status).json(data);

    } catch (error) {
        console.error('QR Activation Error:', error);
        
        return res.status(500).json({ 
            error: 'Proxy error',
            message: error.message,
            details: 'Failed to forward request to API'
        });
    }
}
