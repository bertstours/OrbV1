const CONFIG = {
  VWAP_WINDOW: 100,
  ATR_PERIOD: 14,
  PREDICTION_STEPS: 300,
  DT: 3.0,
};

interface PricePoint {
  price: number;
  volume: number;
  timestamp: number;
}

export interface OrbitalPrediction {
  price: number;
  mean: number;
  convergenceInSeconds: number;
  predictedConvergencePrice: number;
  systemEnergy: number;
  timestamp: number;
  dataPoints: number;
}

export interface PredictionRecord {
  id: string;
  predictedAt: number;
  predictedConvergenceTime: number;
  predictedConvergencePrice: number;
  targetTime: number;
  actualPriceAtTarget: number | null;
  priceAtPrediction: number;
  meanAtPrediction: number;
  wasAccurate: boolean | null;
  tolerance: number;
}

class PriceData {
  private prices: PricePoint[] = [];
  private trueRanges: number[] = [];
  private lastPrice: number | null = null;

  addData(price: number, volume: number = 1): void {
    const timestamp = Date.now();

    if (this.lastPrice !== null) {
      const high = Math.max(price, this.lastPrice);
      const low = Math.min(price, this.lastPrice);
      const trueRange = high - low;
      this.trueRanges.push(trueRange);

      if (this.trueRanges.length > CONFIG.ATR_PERIOD) {
        this.trueRanges.shift();
      }
    }

    this.prices.push({ price, volume, timestamp });
    this.lastPrice = price;

    if (this.prices.length > CONFIG.VWAP_WINDOW) {
      this.prices.shift();
    }
  }

  calculateVWAP(): number {
    if (this.prices.length === 0) return 0;

    let sumPV = 0;
    let sumV = 0;

    for (const data of this.prices) {
      sumPV += data.price * data.volume;
      sumV += data.volume;
    }

    return sumV > 0 ? sumPV / sumV : this.prices[this.prices.length - 1].price;
  }

  calculateATR(): number {
    if (this.trueRanges.length === 0) return 1;
    const sum = this.trueRanges.reduce((a, b) => a + b, 0);
    return sum / this.trueRanges.length;
  }

  getCurrentPrice(): number {
    return this.prices.length > 0 ? this.prices[this.prices.length - 1].price : 0;
  }

  getDataCount(): number {
    return this.prices.length;
  }

  clear(): void {
    this.prices = [];
    this.trueRanges = [];
    this.lastPrice = null;
  }
}

export class OrbitalPredictor {
  private priceData: PriceData;
  private predictionHistory: PredictionRecord[] = [];
  private maxHistorySize = 50;

  constructor() {
    this.priceData = new PriceData();
  }

  addPriceData(price: number, volume: number = 1): void {
    this.priceData.addData(price, volume);
    this.validatePastPredictions(price);
  }

  private calculateK(): number {
    const atr = this.priceData.calculateATR();
    return 1 / (atr * 100);
  }

  private calculateSystemEnergy(P: number, M: number, velocity: number): number {
    const maxDistance = this.priceData.calculateATR() * 3;
    const distance = Math.abs(P - M);
    const normalizedDistance = Math.min(distance / maxDistance, 1);

    const velocityFactor = Math.min(Math.abs(velocity) / 100, 1);
    const energy = (normalizedDistance + velocityFactor) / 2;

    return 1 - energy;
  }

  private predictConvergence(): { convergenceTime: number; convergencePrice: number; energy: number } | null {
    const P0 = this.priceData.getCurrentPrice();
    const M = this.priceData.calculateVWAP();
    const k = this.calculateK();

    if (P0 === 0 || M === 0) {
      return null;
    }

    let P = P0;
    let velocity = 0;
    let acceleration = 0;

    let lastDistance = P - M;
    let convergenceTime: number | null = null;
    let convergencePrice: number | null = null;

    for (let step = 0; step < CONFIG.PREDICTION_STEPS; step++) {
      acceleration = k * (M - P);

      const newP = P + velocity * CONFIG.DT + 0.5 * acceleration * CONFIG.DT * CONFIG.DT;
      const newAcceleration = k * (M - newP);
      const newVelocity = velocity + 0.5 * (acceleration + newAcceleration) * CONFIG.DT;

      P = newP;
      velocity = newVelocity;

      const currentDistance = P - M;
      const crossedMean = lastDistance * currentDistance <= 0;

      if (crossedMean && convergenceTime === null) {
        convergenceTime = (step + 1) * CONFIG.DT;
        convergencePrice = P;
        break;
      }

      lastDistance = currentDistance;
    }

    if (convergenceTime === null) {
      convergenceTime = CONFIG.PREDICTION_STEPS * CONFIG.DT;
      convergencePrice = M;
    }

    const energy = this.calculateSystemEnergy(P0, M, velocity);

    return {
      convergenceTime,
      convergencePrice: convergencePrice!,
      energy,
    };
  }

  generatePrediction(): OrbitalPrediction | null {
    const price = this.priceData.getCurrentPrice();
    const mean = this.priceData.calculateVWAP();
    const prediction = this.predictConvergence();

    if (!prediction) {
      return null;
    }

    const result: OrbitalPrediction = {
      price: parseFloat(price.toFixed(2)),
      mean: parseFloat(mean.toFixed(2)),
      convergenceInSeconds: parseFloat(prediction.convergenceTime.toFixed(1)),
      predictedConvergencePrice: parseFloat(prediction.convergencePrice.toFixed(2)),
      systemEnergy: parseFloat(prediction.energy.toFixed(3)),
      timestamp: Date.now(),
      dataPoints: this.priceData.getDataCount(),
    };

    this.recordPrediction(result);

    return result;
  }

  private recordPrediction(prediction: OrbitalPrediction): void {
    if (prediction.convergenceInSeconds > 300) return;

    const tolerance = Math.abs(prediction.price - prediction.mean) * 0.1;

    const record: PredictionRecord = {
      id: `pred_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      predictedAt: prediction.timestamp,
      predictedConvergenceTime: prediction.convergenceInSeconds,
      predictedConvergencePrice: prediction.predictedConvergencePrice,
      targetTime: prediction.timestamp + prediction.convergenceInSeconds * 1000,
      actualPriceAtTarget: null,
      priceAtPrediction: prediction.price,
      meanAtPrediction: prediction.mean,
      wasAccurate: null,
      tolerance,
    };

    this.predictionHistory.push(record);

    if (this.predictionHistory.length > this.maxHistorySize) {
      this.predictionHistory.shift();
    }
  }

  private validatePastPredictions(currentPrice: number): void {
    const now = Date.now();

    for (const record of this.predictionHistory) {
      if (record.wasAccurate !== null) continue;

      if (now >= record.targetTime) {
        record.actualPriceAtTarget = currentPrice;
        const priceDiff = Math.abs(currentPrice - record.predictedConvergencePrice);
        record.wasAccurate = priceDiff <= record.tolerance;
      }
    }
  }

  getPredictionHistory(): PredictionRecord[] {
    return [...this.predictionHistory].reverse();
  }

  getAccuracyStats(): { total: number; accurate: number; pending: number; accuracy: number } {
    const validated = this.predictionHistory.filter((p) => p.wasAccurate !== null);
    const accurate = validated.filter((p) => p.wasAccurate === true).length;
    const pending = this.predictionHistory.filter((p) => p.wasAccurate === null).length;

    return {
      total: validated.length,
      accurate,
      pending,
      accuracy: validated.length > 0 ? (accurate / validated.length) * 100 : 0,
    };
  }

  getVWAP(): number {
    return this.priceData.calculateVWAP();
  }

  getATR(): number {
    return this.priceData.calculateATR();
  }

  reset(): void {
    this.priceData.clear();
    this.predictionHistory = [];
  }
}

export const orbitalPredictor = new OrbitalPredictor();
