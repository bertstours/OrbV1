import fs from 'fs';

async function fetchHistoricalData() {
    const symbol = 'BTCUSDT';
    const interval = '1m';
    const endTime = Date.now();
    const startTime = endTime - (7 * 24 * 60 * 60 * 1000); // 7 days ago

    let allKlines = [];
    let currentStartTime = startTime;

    console.log(`Fetching 7 days of ${interval} data for ${symbol}...`);

    const mirrors = [
        'https://api1.binance.com',
        'https://api2.binance.com',
        'https://api3.binance.com',
        'https://api.binance.us'
    ];

    let mirrorIndex = 0;

    while (currentStartTime < endTime) {
        const url = `${mirrors[mirrorIndex]}/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${currentStartTime}&limit=1000`;
        try {
            console.log(`Trying ${url}...`);
            const response = await fetch(url);

            if (!response.ok) {
                console.error(`Error fetching data from ${mirrors[mirrorIndex]}: ${response.status} ${response.statusText}`);
                mirrorIndex = (mirrorIndex + 1) % mirrors.length;
                if (mirrorIndex === 0) {
                    console.error("All mirrors failed. Waiting 5s...");
                    await new Promise(resolve => setTimeout(resolve, 5000));
                }
                continue;
            }
            const data = await response.json();

            if (!Array.isArray(data) || data.length === 0) {
                console.log("No more data found.");
                break;
            }

            allKlines = allKlines.concat(data);
            currentStartTime = data[data.length - 1][6] + 1; // Open time of next candle
            console.log(`Fetched ${allKlines.length} candles... (Current: ${new Date(currentStartTime).toISOString()})`);

            // Basic rate limit handling
            await new Promise(resolve => setTimeout(resolve, 200));
        } catch (err) {
            console.error('Fetch error:', err);
            mirrorIndex = (mirrorIndex + 1) % mirrors.length;
            continue;
        }
    }

    // Kline format: [Open time, Open, High, Low, Close, Volume, Close time, ...]
    const processedData = allKlines.map(k => ({
        timestamp: k[0],
        price: parseFloat(k[4]), // Close price
    }));

    const outputPath = './btc_7d_1m.json';
    fs.writeFileSync(outputPath, JSON.stringify(processedData));
    console.log(`Done. Saved ${processedData.length} data points to ${outputPath}`);
}

fetchHistoricalData();
