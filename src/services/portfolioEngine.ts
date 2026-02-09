import { supabase } from '../lib/supabase';

export interface PortfolioPosition {
  id: string;
  position_number: number;
  status: 'idle' | 'open' | 'closed';
  entry_price: number | null;
  exit_price: number | null;
  notional_amount: number;
  pnl: number;
  pnl_percent: number;
  entry_time: number | null;
  exit_time: number | null;
  prediction_used: string | null;
  delta_veracity: number;
}

export interface PortfolioTrade {
  id: string;
  trade_sequence: number;
  action: 'open' | 'close';
  price: number;
  direction: 'up' | 'down';
  snap_predicted: number | null;
  snap_actual: number | null;
  delta_veracity: number;
  pnl: number;
  timestamp: number;
}

export interface PortfolioState {
  id: string;
  initial_balance: number;
  current_balance: number;
  total_pnl: number;
  pnl_percent: number;
  trades_executed: number;
  wins: number;
  losses: number;
  win_rate: number;
  last_update: number;
}

export class PortfolioEngine {
  private state: PortfolioState | null = null;
  private positions: Map<number, PortfolioPosition> = new Map();
  private trades: PortfolioTrade[] = [];
  private tradeSequence = 0;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      await this.loadOrCreatePortfolio();
      await this.loadPositions();
      await this.loadTrades();
      this.initialized = true;
      console.log('[Portfolio] Engine initialized', {
        balance: this.state?.current_balance,
        positions: this.positions.size,
        trades: this.trades.length
      });
    } catch (err) {
      console.error('[Portfolio] Initialization failed:', err);
    }
  }

  private async loadOrCreatePortfolio(): Promise<void> {
    try {
      let { data, error } = await supabase
        .from('portfolio_state')
        .select('*')
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        const { data: created, error: createErr } = await supabase
          .from('portfolio_state')
          .insert({
            initial_balance: 100.00,
            current_balance: 100.00,
            total_pnl: 0,
            pnl_percent: 0,
            trades_executed: 0,
            wins: 0,
            losses: 0,
            win_rate: 0,
            snapshot_data: { positions: [], updated_at: new Date().toISOString() }
          })
          .select()
          .single();

        if (createErr) throw createErr;
        data = created;
      }

      this.state = {
        id: data.id,
        initial_balance: data.initial_balance,
        current_balance: data.current_balance,
        total_pnl: data.total_pnl,
        pnl_percent: data.pnl_percent,
        trades_executed: data.trades_executed,
        wins: data.wins,
        losses: data.losses,
        win_rate: data.win_rate,
        last_update: new Date(data.last_update).getTime()
      };
    } catch (err) {
      console.error('[Portfolio] Load portfolio failed:', err);
      throw err;
    }
  }

  private async loadPositions(): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('portfolio_positions')
        .select('*')
        .order('position_number', { ascending: true });

      if (error) throw error;

      if (!data || data.length === 0) {
        for (let i = 1; i <= 10; i++) {
          const { data: pos, error: posErr } = await supabase
            .from('portfolio_positions')
            .insert({
              position_number: i,
              status: 'idle',
              notional_amount: 10.00
            })
            .select()
            .single();

          if (posErr) throw posErr;
          this.positions.set(i, this.mapPosition(pos));
        }
      } else {
        data.forEach((pos: any) => {
          this.positions.set(pos.position_number, this.mapPosition(pos));
        });
      }
    } catch (err) {
      console.error('[Portfolio] Load positions failed:', err);
    }
  }

  private async loadTrades(): Promise<void> {
    try {
      const { data, error } = await supabase
        .from('portfolio_trades')
        .select('*')
        .order('trade_sequence', { ascending: true });

      if (error) throw error;

      if (data) {
        this.trades = data.map((t: any) => this.mapTrade(t));
        this.tradeSequence = this.trades.length > 0 ? Math.max(...this.trades.map(t => t.trade_sequence)) : 0;
      }
    } catch (err) {
      console.error('[Portfolio] Load trades failed:', err);
    }
  }

  private mapPosition(pos: any): PortfolioPosition {
    return {
      id: pos.id,
      position_number: pos.position_number,
      status: pos.status,
      entry_price: pos.entry_price ? parseFloat(pos.entry_price) : null,
      exit_price: pos.exit_price ? parseFloat(pos.exit_price) : null,
      notional_amount: parseFloat(pos.notional_amount),
      pnl: parseFloat(pos.pnl),
      pnl_percent: parseFloat(pos.pnl_percent),
      entry_time: pos.entry_time ? new Date(pos.entry_time).getTime() : null,
      exit_time: pos.exit_time ? new Date(pos.exit_time).getTime() : null,
      prediction_used: pos.prediction_used,
      delta_veracity: parseFloat(pos.delta_veracity)
    };
  }

  private mapTrade(trade: any): PortfolioTrade {
    return {
      id: trade.id,
      trade_sequence: trade.trade_sequence,
      action: trade.action,
      price: parseFloat(trade.price),
      direction: trade.direction,
      snap_predicted: trade.snap_predicted ? parseFloat(trade.snap_predicted) : null,
      snap_actual: trade.snap_actual ? parseFloat(trade.snap_actual) : null,
      delta_veracity: parseFloat(trade.delta_veracity),
      pnl: parseFloat(trade.pnl),
      timestamp: new Date(trade.timestamp).getTime()
    };
  }

  async executeTradeOpen(
    entryPrice: number,
    direction: 'up' | 'down',
    predictedSnap: number,
    timeframe: string,
    positionSlot?: number
  ): Promise<PortfolioPosition | null> {
    if (!this.state || !this.initialized) {
      console.error('[Portfolio] Not initialized');
      return null;
    }

    const idlePosition = positionSlot
      ? this.positions.get(positionSlot)
      : Array.from(this.positions.values()).find(p => p.status === 'idle');

    if (!idlePosition) {
      console.warn('[Portfolio] No idle positions available');
      return null;
    }

    try {
      this.tradeSequence++;

      const { data: posData, error: posErr } = await supabase
        .from('portfolio_positions')
        .update({
          status: 'open',
          entry_price: entryPrice,
          entry_time: new Date().toISOString(),
          prediction_used: timeframe,
          updated_at: new Date().toISOString()
        })
        .eq('id', idlePosition.id)
        .select()
        .single();

      if (posErr) throw posErr;

      const tradeData = {
        trade_sequence: this.tradeSequence,
        position_id: idlePosition.id,
        action: 'open' as const,
        price: entryPrice,
        direction,
        snap_predicted: predictedSnap,
        snap_actual: null,
        delta_veracity: 0,
        pnl: 0
      };

      const { error: tradeErr } = await supabase
        .from('portfolio_trades')
        .insert(tradeData);

      if (tradeErr) throw tradeErr;

      const updated = this.mapPosition(posData);
      this.positions.set(updated.position_number, updated);

      console.log(`[Portfolio] Position ${updated.position_number} OPEN @ $${entryPrice.toFixed(2)}`);
      return updated;
    } catch (err) {
      console.error('[Portfolio] Execute open failed:', err);
      this.tradeSequence--;
      return null;
    }
  }

  async executeTradeClose(
    positionId: string,
    exitPrice: number,
    actualSnap: number
  ): Promise<void> {
    if (!this.state || !this.initialized) {
      console.error('[Portfolio] Not initialized');
      return;
    }

    try {
      const position = Array.from(this.positions.values()).find(p => p.id === positionId);
      if (!position || !position.entry_price) {
        console.error('[Portfolio] Position not found or invalid');
        return;
      }

      const snapPredicted = position.entry_time ?
        this.trades.find(t => t.action === 'open' && t.timestamp <= (position.entry_time || 0))?.snap_predicted || 0
        : 0;

      const deltaVeracity = snapPredicted !== 0
        ? Math.max(0, 100 - (Math.abs(actualSnap - snapPredicted) / snapPredicted) * 100)
        : 0;

      const pnl = (exitPrice - position.entry_price) * position.notional_amount / position.entry_price;
      const pnlPercent = ((exitPrice - position.entry_price) / position.entry_price) * 100;
      const isWin = pnl >= 0;

      this.tradeSequence++;

      const { error: posErr } = await supabase
        .from('portfolio_positions')
        .update({
          status: 'closed',
          exit_price: exitPrice,
          exit_time: new Date().toISOString(),
          pnl,
          pnl_percent: pnlPercent,
          delta_veracity: deltaVeracity,
          updated_at: new Date().toISOString()
        })
        .eq('id', positionId);

      if (posErr) throw posErr;

      const { error: tradeErr } = await supabase
        .from('portfolio_trades')
        .insert({
          trade_sequence: this.tradeSequence,
          position_id: positionId,
          action: 'close',
          price: exitPrice,
          snap_predicted: snapPredicted,
          snap_actual: actualSnap,
          delta_veracity: deltaVeracity,
          pnl
        });

      if (tradeErr) throw tradeErr;

      const newBalance = this.state.current_balance + pnl;
      const newTotalPnl = this.state.total_pnl + pnl;
      const newWins = this.state.wins + (isWin ? 1 : 0);
      const newLosses = this.state.losses + (isWin ? 0 : 1);
      const newTradesExecuted = this.state.trades_executed + 1;
      const winRate = ((newWins / newTradesExecuted) * 100) || 0;

      const { error: updateErr } = await supabase
        .from('portfolio_state')
        .update({
          current_balance: newBalance,
          total_pnl: newTotalPnl,
          pnl_percent: ((newTotalPnl / this.state.initial_balance) * 100),
          trades_executed: newTradesExecuted,
          wins: newWins,
          losses: newLosses,
          win_rate: winRate,
          last_update: new Date().toISOString()
        })
        .eq('id', this.state.id);

      if (updateErr) throw updateErr;

      this.state.current_balance = newBalance;
      this.state.total_pnl = newTotalPnl;
      this.state.pnl_percent = (newTotalPnl / this.state.initial_balance) * 100;
      this.state.trades_executed = newTradesExecuted;
      this.state.wins = newWins;
      this.state.losses = newLosses;
      this.state.win_rate = winRate;

      const updated = this.positions.get(position.position_number);
      if (updated) {
        updated.status = 'closed';
        updated.exit_price = exitPrice;
        updated.pnl = pnl;
        updated.pnl_percent = pnlPercent;
        updated.delta_veracity = deltaVeracity;
        this.positions.set(position.position_number, updated);
      }

      console.log(`[Portfolio] Position ${position.position_number} CLOSE @ $${exitPrice.toFixed(2)} | P&L: $${pnl.toFixed(2)} (${pnlPercent.toFixed(2)}%) | Veracity: ${deltaVeracity.toFixed(1)}%`);
    } catch (err) {
      console.error('[Portfolio] Execute close failed:', err);
      this.tradeSequence--;
    }
  }

  getState(): PortfolioState | null {
    return this.state ? { ...this.state } : null;
  }

  getPositions(): PortfolioPosition[] {
    return Array.from(this.positions.values());
  }

  getOpenPositions(): PortfolioPosition[] {
    return Array.from(this.positions.values()).filter(p => p.status === 'open');
  }

  getTrades(): PortfolioTrade[] {
    return [...this.trades];
  }

  getRecentTrades(limit: number = 10): PortfolioTrade[] {
    return this.trades.slice(-limit);
  }

  getMetrics() {
    return {
      balance: this.state?.current_balance || 100,
      pnl: this.state?.total_pnl || 0,
      pnlPercent: this.state?.pnl_percent || 0,
      trades: this.state?.trades_executed || 0,
      wins: this.state?.wins || 0,
      losses: this.state?.losses || 0,
      winRate: this.state?.win_rate || 0,
      openPositions: this.getOpenPositions().length,
      closedPositions: Array.from(this.positions.values()).filter(p => p.status === 'closed').length
    };
  }
}

export const portfolioEngine = new PortfolioEngine();
