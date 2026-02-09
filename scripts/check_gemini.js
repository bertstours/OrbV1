import { createClient } from '@supabase/supabase-js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load .env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Error: VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not found in environment');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function checkGemini() {
    console.log('Checking Supabase connection and Gemini API key...');

    try {
        // 1. Check for API key in admin_credentials
        let creds = null;
        let tableUsed = 'admin_credentials';

        console.log(`Checking table '${tableUsed}'...`);
        let { data, error: dbError } = await supabase
            .from(tableUsed)
            .select('*');

        if (dbError) {
            console.log(`Table '${tableUsed}' error: ${dbError.message}. Trying 'api_keys'...`);
            tableUsed = 'api_keys';
            const result = await supabase.from(tableUsed).select('*');
            data = result.data;
            dbError = result.error;
        }

        if (dbError) {
            console.error(`Supabase Error on '${tableUsed}':`, dbError);
            process.exit(1);
        }

        if (!data || data.length === 0) {
            console.error(`No credentials found in '${tableUsed}' table`);
            process.exit(1);
        }

        console.log(`Found ${data.length} records in '${tableUsed}'.`);

        // normalize key retrieval
        let apiKey = null;
        if (tableUsed === 'admin_credentials') {
            const geminiKeyObj = data.find(c => c.key_name === 'gemini' || c.key_name === 'Gemini');
            apiKey = geminiKeyObj ? geminiKeyObj.key_value : null;
        } else {
            const geminiKeyObj = data.find(c => c.service_name === 'gemini' || c.service_name === 'Gemini');
            apiKey = geminiKeyObj ? geminiKeyObj.api_key : null;
        }

        if (!apiKey) {
            console.error(`Gemini API key not found in '${tableUsed}' table.`);
            return;
        }

        console.log(`Found Gemini API Key: ${apiKey.substring(0, 4)}...${apiKey.substring(apiKey.length - 4)}`);

        // 2. Test Gemini API
        console.log('Testing Gemini API...');
        const genAI = new GoogleGenerativeAI(apiKey);

        // List models first
        /*
        // Note: listModels is not directly available on genAI instance in all versions, 
        // it's usually via a ModelManager or similar, but let's try a different model first.
        // actually it's easier to just try 'gemini-pro' or 'gemini-1.0-pro' as a fallback.
        */

        const modelsToTry = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-flash-latest'];

        for (const modelName of modelsToTry) {
            console.log(`Trying model: ${modelName}...`);
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                const prompt = 'Hello! Just checking if you are working. Please reply with "Gemini is online!"';
                const result = await model.generateContent(prompt);
                const response = await result.response;
                const text = response.text();
                console.log(`SUCCESS with ${modelName}:`, text);
                console.log('Gemini is loading and working!');
                // We found a working model, exiting loop
                break;
            } catch (e) {
                console.log(`Failed with ${modelName}: ${e.message}`);
            }
        }


    } catch (error) {
        console.error('Error during check:', error);
        process.exit(1);
    }
}

checkGemini();
