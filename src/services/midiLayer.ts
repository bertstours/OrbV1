export interface MidiVeto {
  isBlocked: boolean;
  blockReason: string;
  volatilityRatio: number;
  oneMinVol: number;
  fiveMinVol: number;
}

export class MidiLayer {
  private oneMinVolatilities: number[] = [];
  private fiveMinVolatilities: number[] = [];
  private volatilityWindow = 60;

  recordVolatility(timeframe: '1m' | '5m', volatility: number): void {
    if (timeframe === '1m') {
      this.oneMinVolatilities.push(volatility);
      if (this.oneMinVolatilities.length > this.volatilityWindow) {
        this.oneMinVolatilities.shift();
      }
    } else if (timeframe === '5m') {
      this.fiveMinVolatilities.push(volatility);
      if (this.fiveMinVolatilities.length > this.volatilityWindow) {
        this.fiveMinVolatilities.shift();
      }
    }
  }

  evaluateVeto(signalType: 'BUY' | 'SELL', volatilityThreshold: number = 3.0): MidiVeto {
    const avg1m = this.oneMinVolatilities.length > 0
      ? this.oneMinVolatilities.reduce((a, b) => a + b, 0) / this.oneMinVolatilities.length
      : 0;

    const avg5m = this.fiveMinVolatilities.length > 0
      ? this.fiveMinVolatilities.reduce((a, b) => a + b, 0) / this.fiveMinVolatilities.length
      : 0;

    const volatilityRatio = avg1m > 0 ? avg5m / avg1m : 1;

    const isHighVolatility = volatilityRatio > volatilityThreshold;

    if (signalType === 'BUY' && isHighVolatility) {
      return {
        isBlocked: true,
        blockReason: `Volatility crash risk: 5m vol ${avg5m.toFixed(3)} is ${volatilityRatio.toFixed(2)}x 1m vol ${avg1m.toFixed(3)}`,
        volatilityRatio,
        oneMinVol: avg1m,
        fiveMinVol: avg5m
      };
    }

    if (signalType === 'SELL') {
      return {
        isBlocked: false,
        blockReason: 'SELL signals always approved (exit risky positions)',
        volatilityRatio,
        oneMinVol: avg1m,
        fiveMinVol: avg5m
      };
    }

    return {
      isBlocked: false,
      blockReason: 'Volatility levels normal',
      volatilityRatio,
      oneMinVol: avg1m,
      fiveMinVol: avg5m
    };
  }

  reset(): void {
    this.oneMinVolatilities = [];
    this.fiveMinVolatilities = [];
  }
}

export const midiLayer = new MidiLayer();
