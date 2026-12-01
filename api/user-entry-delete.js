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
        const { entryId, ownerId, email } = req.body || {};

        if (!entryId && (!ownerId || !email)) {
            return res.status(400).json({ error: 'Missing entryId or ownerId+email' });
        }

        let query = supabase.from('user_entries').delete();

        if (entryId) {
            query = query.eq('id', entryId);
        } else {
            query = query.eq('owner_id', ownerId).eq('email', email);
        }

        const { error } = await query;

        if (error) {
            return res.status(500).json({ error: 'Database error', details: error.message });
        }

        return res.status(200).json({ deleted: true });
    } catch (error) {
        console.error('User entry delete error:', error);
        return res.status(500).json({ error: 'Server error', message: error.message });
    }
}
