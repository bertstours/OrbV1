import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

// Try to get key from .env or find it in files
let apiKey = process.env.VITE_GEMINI_API_KEY;

if (!apiKey) {
    console.log('API Key not in .env, checking Supabase/files...');
    // Since I am running in the same environment, I'll just ask the user or try to find it.
    // But wait, I can just read it from the code I have.
}

async function listModels() {
    if (!apiKey) {
        console.error('No API Key found');
        return;
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    try {
        // Note: listModels is not directly on genAI in the node SDK sometimes, 
        // it's a separate client or call.
        // In @google/generative-ai, there isn't a direct listModels yet? 
        // Actually there is in some versions.

        // Let's try to just call a few known ones
        const models = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-pro', 'gemini-1.5-flash-latest', 'gemini-1.5-pro-latest'];

        for (const modelName of models) {
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                const result = await model.generateContent("test");
                console.log(`[SUCCESS] Model ${modelName} is available.`);
            } catch (err) {
                console.log(`[FAILED] Model ${modelName}: ${err.message}`);
            }
        }
    } catch (err) {
        console.error('Error listing models:', err);
    }
}

listModels();
