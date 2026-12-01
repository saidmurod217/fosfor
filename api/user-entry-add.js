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
        const { ownerId, name, email, password } = req.body || {};

        if (!ownerId || !email || !password) {
            return res.status(400).json({ error: 'Missing ownerId, email, or password' });
        }

        const { data: existing, error: existingError } = await supabase
            .from('user_entries')
            .select('id')
            .eq('owner_id', ownerId)
            .eq('email', email)
            .limit(1)
            .maybeSingle();

        if (existingError) {
            return res.status(500).json({ error: 'Database error', details: existingError.message });
        }

        if (existing) {
            const { data: updated, error: updateError } = await supabase
                .from('user_entries')
                .update({ name: name || null, password })
                .eq('id', existing.id)
                .select('id')
                .single();

            if (updateError) {
                return res.status(500).json({ error: 'Database error', details: updateError.message });
            }

            return res.status(200).json({ id: updated.id, updated: true });
        }

        const { data, error } = await supabase
            .from('user_entries')
            .insert({
                owner_id: ownerId,
                name: name || null,
                email,
                password
            })
            .select('id')
            .single();

        if (error) {
            return res.status(500).json({ error: 'Database error', details: error.message });
        }

        return res.status(200).json({ id: data.id, created: true });
    } catch (error) {
        console.error('User entry add error:', error);
        return res.status(500).json({ error: 'Server error', message: error.message });
    }
}
