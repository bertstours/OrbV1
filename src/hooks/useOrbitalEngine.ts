import { useState, useEffect, useRef, useCallback } from 'react';
import { multiAssetWebSocket } from '../services/multiAssetWebSocket';
import { selfTrainEngine, TimeframePrediction, TimeframeHistory } from '../services/selfTrainEngine';

interface OrbitalData {
  price: number;
  phi: number;
  status: 'STABLE' | 'CRITICAL_SNAP_ZONE';
  accuracy: number;
  beta: number;
  stretch: number;
  mean: number;
  connected: boolean;
  tickCount: number;
  timeframePredictions: Record<string, TimeframePrediction>;
  timeframeHistories: Record<string, TimeframeHistory>;
  avgConfidence: number;
}

export const useOrbitalEngine = (assetSymbol: string = 'BTC', binanceSymbol: string = 'BTCUSDT') => {
  const [data, setData] = useState<OrbitalData>({
    price: 0, phi: 0, status: 'STABLE', accuracy: 0, beta: 0.85, stretch: 0, mean: 0,
    connected: false, tickCount: 0, timeframePredictions: {}, timeframeHistories: {}, avgConfidence: 0
  });

  const mountedRef = useRef(true);
  const tickCountRef = useRef(0);

  // Initialize engine once
  useEffect(() => {
    selfTrainEngine.initialize().catch(err => console.error('Engine Init Failure', err));
  }, []);

  const updateState = useCallback((currentPrice?: number) => {
    if (!mountedRef.current) return;

    const engine = selfTrainEngine;
    const predictions = engine.getTimeframePredictions();
    const histories = engine.getAllHistories();
    const accuracy = engine.getOverallAccuracy();
    const mean = engine.getMeanPrice();
    const stretch = engine.getStretch();
    const connected = multiAssetWebSocket.isConnected(assetSymbol);

    const hasCriticalPrediction = Object.values(predictions).some(
      (p: any) => p.locked && p.phi >= 0.90 && p.timeRemaining <= 10
    );

    setData(prev => ({
      ...prev,
      price: currentPrice || prev.price,
      phi: typeof engine.getLiveTension === 'function' ? engine.getLiveTension() : (predictions['1m'] ? (predictions['1m'] as any).phi : 0),
      status: hasCriticalPrediction ? 'CRITICAL_SNAP_ZONE' : 'STABLE',
      accuracy,
      mean,
      stretch,
      connected,
      tickCount: tickCountRef.current,
      timeframePredictions: predictions as any,
      timeframeHistories: histories,
      avgConfidence: engine.getAverageConfidence()
    }));
  }, [assetSymbol]);

  const lastDeepUpdateRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;

    const unsubscribe = multiAssetWebSocket.subscribe(
      assetSymbol,
      binanceSymbol,
      (price) => {
        if (!mountedRef.current) return;

        // INSTANT_PRICE_FEED: Update just the number for visual smoothness
        setData(prev => ({ ...prev, price, connected: true }));

        tickCountRef.current += 1;
        selfTrainEngine.addTick(price).then(() => {
          // THROTTLED_METRICS: Only recalculate predictions/histories every 500ms
          const now = Date.now();
          if (now - lastDeepUpdateRef.current > 500) {
            updateState();
            lastDeepUpdateRef.current = now;
          }
        });
      }
    );

    const pollInterval = setInterval(() => updateState(), 5000);

    return () => {
      mountedRef.current = false;
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, [assetSymbol, binanceSymbol, updateState]);

  return data;
};
