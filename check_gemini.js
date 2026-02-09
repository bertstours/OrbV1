import { createClient } from '@supabase/supabase-js';
import { GoogleGenerativeAI } from '@google/generative-ai';

const supabaseUrl = 'https://wtnyszdizglpmozlbwdn.supabase.co';
const supabaseKey = 'sb_publishable_IMIjsV-FhGRE7mlHdrDhnA_-vSXZfl9';
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkModels() {
    console.log('Fetching credentials...');

    let { data: creds, error } = await supabase.from('admin_credentials').select('*');
    if (error || !creds || creds.length === 0) {
        console.log('admin_credentials failed, trying legacy api_keys...');
        const { data: legacy, error: legacyError } = await supabase.from('api_keys').select('*');
        if (legacyError) {
            console.error('Legacy fetch failed:', legacyError);
            return;
        }
        creds = legacy.map(k => ({ key_name: k.service_name, key_value: k.api_key }));
    }

    const geminiKey = creds.find(c => c.key_name.toLowerCase().includes('gemini'))?.key_value;

    if (!geminiKey) {
        console.error('Gemini Key not found in DB. Available keys:', creds.map(c => c.key_name));
        return;
    }

    console.log('Gemini Key found:', geminiKey.substring(0, 5) + '...');

    const genAI = new GoogleGenerativeAI(geminiKey);

    // Try to use v1 explicitly if v1beta fails in the app
    console.log('Testing models...');
    const models = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-latest', 'gemini-1.5-pro-latest', 'gemini-2.0-flash-exp'];

    for (const modelId of models) {
        try {
            // Testing with different versions if possible, but SDK usually defaults to something.
            // We can pass the version in the second argument of getGenerativeModel
            const model = genAI.getGenerativeModel({ model: modelId }, { apiVersion: 'v1' });
            const result = await model.generateContent("hi");
            console.log(`[V1 OK] ${modelId}`);
        } catch (e) {
            console.log(`[V1 FAIL] ${modelId}: ${e.message}`);
            try {
                const model = genAI.getGenerativeModel({ model: modelId }, { apiVersion: 'v1beta' });
                const result = await model.generateContent("hi");
                console.log(`[V1BETA OK] ${modelId}`);
            } catch (e2) {
                console.log(`[V1BETA FAIL] ${modelId}: ${e2.message}`);
            }
        }
    }
}

checkModels();
