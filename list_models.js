import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wtnyszdizglpmozlbwdn.supabase.co';
const supabaseKey = 'sb_publishable_IMIjsV-FhGRE7mlHdrDhnA_-vSXZfl9';
const supabase = createClient(supabaseUrl, supabaseKey);

async function listModels() {
    const { data: legacy, error: legacyError } = await supabase.from('api_keys').select('*');
    if (legacyError) {
        console.error('Legacy fetch failed:', legacyError);
        return;
    }
    const geminiKey = legacy.find(k => k.service_name.toLowerCase().includes('gemini'))?.api_key;
    if (!geminiKey) {
        console.error('Gemini Key not found');
        return;
    }

    // Use fetch to hit the models endpoint
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`);
        const data = await response.json();
        console.log('Available Models:', JSON.stringify(data, null, 2));
    } catch (e) {
        console.error('Fetch failed:', e);
    }
}

listModels();
