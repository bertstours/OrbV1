
import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load env from project root
const envPath = join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split('\n').forEach(line => {
        const [key, value] = line.split('=');
        if (key && value) {
            process.env[key.trim()] = value.trim();
        }
    });
}

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('❌ Missing Supabase credentials in .env');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

console.log('🚀 Starting Orbital AI Persistent Collector...');
console.log(`🔗 Target: wss://stream.binance.us:9443/ws/btcusdt@aggTrade`);

function connect() {
    const ws = new WebSocket('wss://stream.binance.us:9443/ws/btcusdt@aggTrade');

    ws.on('open', () => {
        console.log('✅ Connected to Binance AggTrade Stream');
    });

    ws.on('message', async (data) => {
        try {
            const trade = JSON.parse(data);
            const price = parseFloat(trade.p);

            // Debug log
            // console.log(`[Binance] Trade: ${price}`);

            // Batching could be better, but for single stream, we can insert directly 
            // or throttle to every 1 second to save Supabase usage while maintaining "second level" data
            if (Date.now() % 1000 < 500) { // Increased window to 500ms for more frequency during check
                process.stdout.write(`.`); // Heartbeat
                const { error } = await supabase
                    .from('price_ticks')
                    .insert({
                        price: price,
                        source: 'binance_agg_trade',
                        timestamp: new Date(trade.T).toISOString()
                    });

                if (error) {
                    console.error('❌ Supabase Insert Error:', error.message);
                } else {
                    process.stdout.write(`.`); // Heartbeat
                }
            }
        } catch (err) {
            console.error('❌ Parse Error:', err);
        }
    });

    ws.on('error', (err) => {
        console.error('❌ WebSocket Error:', err);
    });

    ws.on('close', () => {
        console.log('🔌 Connection closed. Reconnecting in 5s...');
        setTimeout(connect, 5000);
    });
}

connect();
