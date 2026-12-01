import { supabase } from './_supabase.js';

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { login, password, tgId } = req.body || {};

        if (!login || !password) {
            return res.status(400).json({ error: 'Missing login or password' });
        }

        let query = supabase
            .from('owners')
            .select('id, login, tg_id, password')
            .eq('login', login)
            .eq('password', password)
            .limit(1)
            .maybeSingle();

        if (tgId) {
            query = query.eq('tg_id', String(tgId));
        }

        const { data, error } = await query;

        if (error) {
            return res.status(500).json({ error: 'Database error', details: error.message });
        }

        if (!data) {
            return res.status(401).json({ error: 'Invalid login or password' });
        }

        return res.status(200).json({
            ownerId: data.id,
            login: data.login,
            tgId: data.tg_id
        });
    } catch (error) {
        console.error('Owner login error:', error);
        return res.status(500).json({ error: 'Server error', message: error.message });
    }
}
