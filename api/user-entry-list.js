import { supabase } from './_supabase.js';

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { ownerId } = req.query || {};

        if (!ownerId) {
            return res.status(400).json({ error: 'Missing ownerId' });
        }

        const { data, error } = await supabase
            .from('user_entries')
            .select('id, name, email, password, created_at')
            .eq('owner_id', ownerId)
            .order('created_at', { ascending: true });

        if (error) {
            return res.status(500).json({ error: 'Database error', details: error.message });
        }

        return res.status(200).json({ items: data || [] });
    } catch (error) {
        console.error('User entry list error:', error);
        return res.status(500).json({ error: 'Server error', message: error.message });
    }
}
