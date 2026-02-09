import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wtnyszdizglpmozlbwdn.supabase.co';
const supabaseKey = 'sb_publishable_IMIjsV-FhGRE7mlHdrDhnA_-vSXZfl9';
const supabase = createClient(supabaseUrl, supabaseKey);

async function listModels() {
    const { data: legacy, error: legacyError } = await supabase.from('api_keys').select('*');
    const geminiKey = legacy.find(k => k.service_name.toLowerCase().includes('gemini'))?.api_key;

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`);
        const data = await response.json();
        console.log('Total Models:', data.models?.length);
        console.log('First 20 Models:', JSON.stringify(data.models?.slice(0, 20), null, 2));

        const flashModels = data.models?.filter(m => m.name.toLowerCase().includes('flash'));
        console.log('Flash Models:', flashModels.map(m => m.name));

        const proModels = data.models?.filter(m => m.name.toLowerCase().includes('pro'));
        console.log('Pro Models:', proModels.map(m => m.name));

    } catch (e) {
        console.error('Fetch failed:', e);
    }
}

listModels();
