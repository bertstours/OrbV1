type PriceCallback = (price: number, volume: number) => void;

interface AssetConnection {
  callbacks: Set<PriceCallback>;
  lastPrice: number;
  binanceSymbol: string;
  pollingInterval: number | null;
  ws: WebSocket | null;
  primarySource: number | null; // index of the mirror we are currently trusting
}

// Global debug info
(window as any).binance_diagnostic = "Initializing robust connection...";

class MultiAssetWebSocketService {
  private connections = new Map<string, AssetConnection>();

  // Public mirrors for failover
  private mirrors = [
    (s: string) => `wss://stream.binance.us:9443/ws/${s.toLowerCase()}@aggTrade`,
    (s: string) => `wss://stream.binance.com:9443/ws/${s.toLowerCase()}@aggTrade`,
    (s: string) => `wss://stream.binance.com:443/ws/${s.toLowerCase()}@trade`
  ];

  subscribe(assetSymbol: string, binanceSymbol: string, callback: PriceCallback) {
    let connection = this.connections.get(assetSymbol);

    if (!connection) {
      connection = {
        callbacks: new Set(),
        lastPrice: 0,
        binanceSymbol,
        pollingInterval: null,
        ws: null,
        primarySource: null
      };
      this.connections.set(assetSymbol, connection);
      this.connect(assetSymbol);
    }

    connection.callbacks.add(callback);
    if (connection.lastPrice > 0) {
      callback(connection.lastPrice, 0.01);
    }

    return () => {
      const conn = this.connections.get(assetSymbol);
      if (conn) {
        conn.callbacks.delete(callback);
        if (conn.callbacks.size === 0) {
          this.disconnect(assetSymbol);
        }
      }
    };
  }

  private connect(assetSymbol: string) {
    this.startPolling(assetSymbol);
    this.fetchInitialPrice(assetSymbol);
    this.tryAllMirrors(assetSymbol);
    // New: Cross-IP Tunnel Mirror (Supabase Realtime)
    this.setupSupabaseMirror(assetSymbol);
  }

  /**
   * CROSS-IP CONSENSUS:
   * If Binance is blocked (US IP), we tunnel price data from our OTHER browser 
   * (which is on a non-US VPN) via Supabase Realtime.
   */
  private setupSupabaseMirror(assetSymbol: string) {
    const connection = this.connections.get(assetSymbol);
    if (!connection) return;

    import('../lib/supabase').then(({ supabase }) => {
      supabase
        .channel(`price_tunnel:${assetSymbol}`)
        .on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'price_ticks'
        }, (payload) => {
          // Only use Supabase feed if WS mirrors are FAILING
          const isWsActive = connection.ws && connection.ws.readyState === WebSocket.OPEN;
          if (!isWsActive && payload.new && payload.new.price) {
            const price = parseFloat(payload.new.price);
            this.broadcastPrice(assetSymbol, price, 0.01);
            (window as any).binance_diagnostic = `SUPABASE_TUNNEL_ACTIVE ($${price.toFixed(2)})`;
          }
        })
        .subscribe();
    });
  }

  private async fetchInitialPrice(assetSymbol: string) {
    const connection = this.connections.get(assetSymbol);
    if (!connection) return;

    // 0. Priority Seed: Try Supabase for most recent local price
    try {
      const { supabase } = await import('../lib/supabase');
      const { data } = await supabase
        .from('price_history')
        .select('price')
        .eq('asset_symbol', assetSymbol)
        .order('timestamp', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data?.price) {
        this.broadcastPrice(assetSymbol, parseFloat(data.price), 0.01);
      }
    } catch (e) { }

    const endpoints = [
      `/binance-api/api/v3/ticker/price?symbol=${connection.binanceSymbol.toUpperCase()}`,
      `https://api.binance.us/api/v3/ticker/price?symbol=${connection.binanceSymbol.toUpperCase()}`,
      `https://api.binance.com/api/v3/ticker/price?symbol=${connection.binanceSymbol.toUpperCase()}`
    ];

    for (const url of endpoints) {
      try {
        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json();
          const price = parseFloat(data.price || data.p);
          if (!isNaN(price) && price > 0) {
            this.broadcastPrice(assetSymbol, price, 0.01);
            (window as any).binance_diagnostic = `WS_SYNC: Price Seeded ($${price.toFixed(2)})`;
            return;
          }
        }
      } catch (e) { }
    }
  }

  private startPolling(assetSymbol: string) {
    const connection = this.connections.get(assetSymbol);
    if (!connection || connection.pollingInterval) return;

    const poll = async () => {
      // Only poll if NO websocket is active
      const isWsActive = connection.ws && connection.ws.readyState === WebSocket.OPEN;
      if (isWsActive) return;

      try {
        const symbol = connection.binanceSymbol.toUpperCase();
        // Try proxy first, then direct US
        const response = await fetch(`/binance-api/api/v3/ticker/price?symbol=${symbol}`);
        if (response.ok) {
          const data = await response.json();
          const price = parseFloat(data.price || data.p);
          if (!isNaN(price) && price > 0) {
            this.broadcastPrice(assetSymbol, price, 0.01);
            (window as any).binance_diagnostic = `POLLING: $${price.toFixed(2)}`;
          }
        }
      } catch (e) {
        (window as any).binance_diagnostic = `RECONNECTING...`;
      }
    };

    poll();
    connection.pollingInterval = window.setInterval(poll, 5000);
  }

  private tryAllMirrors(assetSymbol: string, retryIndex: number = 0) {
    const connection = this.connections.get(assetSymbol);
    if (!connection) return;

    // SEQUENTIAL_STRATEGY: Try mirrors one-by-one to prevent price-fighting
    if (retryIndex >= this.mirrors.length) {
      setTimeout(() => this.tryAllMirrors(assetSymbol, 0), 5000);
      return;
    }

    const url = this.mirrors[retryIndex](connection.binanceSymbol);
    const ws = new WebSocket(url);
    let successfullyConnected = false;

    ws.onopen = () => {
      console.log(`[WebSocket] STRICT_LOCK established on mirror ${retryIndex}`);
      connection.ws = ws;
      connection.primarySource = retryIndex;
      successfullyConnected = true;
      (window as any).binance_diagnostic = `PRIMARY_SYNCED`;
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const price = parseFloat(data.p || data.price);
        const quantity = parseFloat(data.q || data.quantity || 0.01);

        if (!isNaN(price) && price > 0) {
          // SECONDARY_LOCK_SECURITY: Kill any feed that isn't our primary lock
          if (connection.primarySource !== retryIndex) {
            ws.close();
            return;
          }

          this.broadcastPrice(assetSymbol, price, quantity);

          if (!(window as any).last_diag_at || Date.now() - (window as any).last_diag_at > 2000) {
            (window as any).binance_diagnostic = `PRIMARY_FEED_ACTIVE`;
            (window as any).last_diag_at = Date.now();
          }
        }
      } catch (e) { }
    };

    ws.onerror = () => {
      console.error(`[WebSocket] Mirror ${retryIndex} failed.`);
    };

    ws.onclose = () => {
      if (connection.ws === ws) {
        connection.ws = null;
        connection.primarySource = null;
      }

      // FAILOVER: Move to next mirror sequentially only if primary is dead
      if (!successfullyConnected || connection.primarySource === null) {
        setTimeout(() => this.tryAllMirrors(assetSymbol, (retryIndex + 1) % this.mirrors.length), 3000);
      }
    };
  }

  private broadcastPrice(assetSymbol: string, price: number, volume: number) {
    const connection = this.connections.get(assetSymbol);
    if (!connection || isNaN(price) || price <= 0) return;

    connection.lastPrice = price;
    connection.callbacks.forEach(cb => {
      try { cb(price, volume); } catch (e) { }
    });
  }

  private disconnect(assetSymbol: string) {
    const connection = this.connections.get(assetSymbol);
    if (!connection) return;
    if (connection.pollingInterval) clearInterval(connection.pollingInterval);
    if (connection.ws) connection.ws.close();
    this.connections.delete(assetSymbol);
  }

  getLastPrice(assetSymbol: string): number {
    return this.connections.get(assetSymbol)?.lastPrice || 0;
  }

  isConnected(assetSymbol: string): boolean {
    return (this.connections.get(assetSymbol)?.lastPrice || 0) > 0;
  }
}

export const multiAssetWebSocket = new MultiAssetWebSocketService();
