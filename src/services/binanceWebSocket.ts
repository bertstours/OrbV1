export interface BinanceTrade {
  price: number;
  quantity: number;
  timestamp: number;
  isBuyerMaker: boolean;
}

type TradeCallback = (trade: BinanceTrade) => void;
type ErrorCallback = (error: Error) => void;
type StatusCallback = (connected: boolean) => void;

// Multiple Binance WebSocket endpoints to try
const WS_ENDPOINTS = [
  'wss://stream.binance.com:9443/ws/btcusdt@trade',      // Main global
  'wss://stream.binance.com:443/ws/btcusdt@trade',       // Alternative port
  'wss://fstream.binance.com/ws/btcusdt@aggTrade',       // Futures stream
];

export class BinanceWebSocket {
  private isActive = false;
  private tradeCallbacks: TradeCallback[] = [];
  private errorCallbacks: ErrorCallback[] = [];
  private statusCallbacks: StatusCallback[] = [];
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private currentEndpointIndex = 0;
  private connectionAttempts = 0;

  connect(): void {
    // Prevent duplicate connections
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return;

    const wsUrl = WS_ENDPOINTS[this.currentEndpointIndex];

    const connectionTimeout = setTimeout(() => {
      console.log('[Binance] ⏱️ Connection timeout - trying next endpoint...');
      if (this.ws) {
        this.ws.close();
        this.ws = null;
      }
      this.tryNextEndpoint();
    }, 10000);

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        clearTimeout(connectionTimeout);
        (window as any).binance_diagnostic = `WS RELIABLE: ${wsUrl.split('/')[2]}`;
        this.isActive = true;
        this.connectionAttempts = 0;
        this.notifyStatus(true);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const trade: BinanceTrade = {
            price: parseFloat(data.p),
            quantity: parseFloat(data.q),
            timestamp: data.T || data.E,
            isBuyerMaker: data.m
          };
          if (!isNaN(trade.price) && trade.price > 0) {
            this.tradeCallbacks.forEach(cb => cb(trade));

            // Stable diagnostic update
            if (!(window as any).binance_diagnostic_updated_at || Date.now() - (window as any).binance_diagnostic_updated_at > 15000) {
              (window as any).binance_diagnostic = `ELASTIC SNAP LIVE: $${trade.price.toFixed(2)}`;
              (window as any).binance_diagnostic_updated_at = Date.now();
            }
          }
        } catch (err) { }
      };

      this.ws.onerror = () => {
        clearTimeout(connectionTimeout);
        (window as any).binance_diagnostic = `WS BLOCKED: Switching Mirror...`;
        this.tryNextEndpoint();
      };

      this.ws.onclose = (_event) => {
        clearTimeout(connectionTimeout);
        this.isActive = false;
        this.ws = null;
        this.notifyStatus(false);

        // Auto-reconnect after 10s to avoid disturbance
        this.reconnectTimer = window.setTimeout(() => {
          this.connect();
        }, 10000);
      };

    } catch (err: any) {
      clearTimeout(connectionTimeout);
      console.error('[Binance] ❌ Failed to create WebSocket:', err);
      (window as any).binance_diagnostic = `WS Creation Failed: ${err.message}`;
      this.tryNextEndpoint();
    }
  }

  private tryNextEndpoint(): void {
    this.connectionAttempts++;

    // Cycle through endpoints
    this.currentEndpointIndex = (this.currentEndpointIndex + 1) % WS_ENDPOINTS.length;

    // If we've tried all endpoints, wait a bit before retrying
    if (this.connectionAttempts >= WS_ENDPOINTS.length) {
      console.log('[Binance] ⏳ All endpoints tried. Waiting 3s before retry...');
      this.connectionAttempts = 0;
      this.reconnectTimer = window.setTimeout(() => {
        this.connect();
      }, 3000);
    } else {
      // Immediately try next endpoint
      setTimeout(() => this.connect(), 500);
    }
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isActive = false;
    this.notifyStatus(false);
  }

  onTrade(callback: TradeCallback): () => void {
    this.tradeCallbacks.push(callback);
    return () => {
      this.tradeCallbacks = this.tradeCallbacks.filter(cb => cb !== callback);
    };
  }

  onError(callback: ErrorCallback): () => void {
    this.errorCallbacks.push(callback);
    return () => {
      this.errorCallbacks = this.errorCallbacks.filter(cb => cb !== callback);
    };
  }

  onStatusChange(callback: StatusCallback): () => void {
    this.statusCallbacks.push(callback);
    return () => {
      this.statusCallbacks = this.statusCallbacks.filter(cb => cb !== callback);
    };
  }

  private notifyStatus(connected: boolean): void {
    this.statusCallbacks.forEach(cb => cb(connected));
  }

  isConnected(): boolean {
    return this.isActive && this.ws?.readyState === WebSocket.OPEN;
  }
}

export const binanceWS = new BinanceWebSocket();
