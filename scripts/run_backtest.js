
import fs from 'fs';

// Constants from SelfTrainEngine
const TIMEFRAME_SECONDS = {
    '1m': 60,
    '5m': 300,
    '10m': 600,
};

const TIMEFRAME_LOOKBACK_MINUTES = {
    '1m': 10,
    '5m': 20,
    '10m': 40,
};

const MIN_TICKS_FOR_PREDICTION = 10;

class SimpleBacktestEngine {
    constructor() {
        this.priceHistory = [];
        this.beta = 0.85;
        this.accuracy = 0;
        this.trades = [];
        this.totalPnl = 0;
        this.balance = 1000; // Starting with $1000
        this.activePosition = null;
    }

    addTick(price, timestamp) {
        this.priceHistory.push({ price, timestamp });
        if (this.priceHistory.length > 500) this.priceHistory.shift();

        // Check for validation of active position
        if (this.activePosition && timestamp >= this.activePosition.targetTime) {
            this.closePosition(price, timestamp);
        }

        // Try to open a position if we don't have one
        if (!this.activePosition) {
            this.evaluateSignal(price, timestamp);
        }
    }

    evaluateSignal(price, timestamp) {
        // Simplified lookback analysis
        const lookbackMinutes = 20;
        const cutoff = timestamp - (lookbackMinutes * 60 * 1000);
        const relevantData = this.priceHistory.filter(p => p.timestamp >= cutoff);

        if (relevantData.length < MIN_TICKS_FOR_PREDICTION) return;

        const prices = relevantData.map(p => p.price);
        const mean = prices.reduce((a, b) => a + b, 0) / prices.length;

        // Calculate trend
        const firstHalf = prices.slice(0, Math.floor(prices.length / 2));
        const secondHalf = prices.slice(Math.floor(prices.length / 2));
        const firstMean = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
        const secondMean = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
        const trend = (secondMean - firstMean) / firstMean;

        // Calculate prediction (simplified version of snap logic)
        const snapForce = (mean - price) * this.beta;
        const trendForce = trend * mean * 0.5;
        const predictedPrice = price + snapForce + trendForce;

        const direction = predictedPrice > price * 1.0005 ? 'up' :
            predictedPrice < price * 0.9995 ? 'down' : 'neutral';

        // Confidence / Hardening (simplified)
        const stretchPercent = Math.abs(price - mean) / mean * 100;
        const tension = Math.min(1, stretchPercent / 0.5);
        const hardening = Math.max(0.7, 1 - tension * 0.2); // Better signals when tension is lower? 
        // Actually strategy likes "Snap Immiment" in high snap zones.

        const isTradeable = hardening >= 0.85 && direction !== 'neutral';

        if (isTradeable) {
            this.openPosition(direction, price, timestamp, 5); // 5 minute target
        }
    }

    openPosition(direction, price, timestamp, durationMinutes) {
        this.activePosition = {
            direction,
            entryPrice: price,
            entryTime: timestamp,
            targetTime: timestamp + (durationMinutes * 60 * 1000)
        };
    }

    closePosition(price, timestamp) {
        const p = this.activePosition;
        let pnl = 0;

        if (p.direction === 'up') {
            pnl = (price - p.entryPrice) / p.entryPrice;
        } else {
            pnl = (p.entryPrice - price) / p.entryPrice;
        }

        const tradeProfit = this.balance * pnl;
        this.balance += tradeProfit;
        this.totalPnl += pnl;

        this.trades.push({
            ...p,
            exitPrice: price,
            exitTime: timestamp,
            pnl: pnl * 100,
            profit: tradeProfit,
            finalBalance: this.balance
        });

        this.activePosition = null;

        // Adjust beta (simulating AI learning)
        if (pnl > 0) {
            this.beta = Math.max(0.7, this.beta - 0.005);
        } else {
            this.beta = Math.min(0.99, this.beta + 0.01);
        }
    }
}

async function runBacktest() {
    const rawData = fs.readFileSync('./btc_7d_1m.json', 'utf8');
    const data = JSON.parse(rawData);

    console.log(`Starting backtest on ${data.length} points...`);

    const engine = new SimpleBacktestEngine();

    for (const tick of data) {
        engine.addTick(tick.price, tick.timestamp);
    }

    const results = {
        summary: {
            totalTrades: engine.trades.length,
            winRate: (engine.trades.filter(t => t.pnl > 0).length / engine.trades.length * 100).toFixed(2) + '%',
            netPnl: (engine.totalPnl * 100).toFixed(2) + '%',
            finalBalance: engine.balance.toFixed(2),
            startPrice: data[0].price,
            endPrice: data[data.length - 1].price,
            marketReturn: ((data[data.length - 1].price - data[0].price) / data[0].price * 100).toFixed(2) + '%'
        },
        trades: engine.trades.slice(-20) // Last 20 trades
    };

    fs.writeFileSync('backtest_results.json', JSON.stringify(results, null, 2));
    console.log('Backtest complete. Summary:');
    console.log(results.summary);
}

runBacktest();
