import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface TradeStatistics {
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  total_pnl: number;
  avg_pnl: number;
  avg_veracity: number;
  sharpe_ratio: number;
  profit_factor: number;
  expectancy: number;
  current_streak: number;
  streak_type: string;
}

interface MarketRegime {
  regime: string;
  confidence: number;
  avg_hurst: number;
  hurst_volatility: number;
}

interface DetectedPattern {
  type: string;
  data: Record<string, unknown>;
  significance: number;
  recommendation: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: config } = await supabase
      .from("agent_config")
      .select("deep_auto_pilot, master_kill_switch, beta, tau")
      .eq("config_key", "default")
      .maybeSingle();

    if (!config?.deep_auto_pilot || config?.master_kill_switch) {
      return new Response(
        JSON.stringify({ status: "skipped", reason: "Auto-pilot disabled or kill switch active" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const currentBeta = config.beta || 0.85;
    const currentTau = config.tau || 1.0;

    const { data: statsData } = await supabase.rpc("get_trade_statistics", { window_hours: 24 });
    const { data: regimeData } = await supabase.rpc("detect_market_regime");

    const stats: TradeStatistics = statsData?.[0] || getDefaultStats();
    const regime: MarketRegime = regimeData?.[0] || getDefaultRegime();

    const patterns = detectPatterns(stats, regime);
    const recommendation = calculateOptimalParameters(stats, regime, patterns, currentBeta, currentTau);

    const { data: session, error: sessionError } = await supabase
      .from("deep_analysis_sessions")
      .insert({
        trades_analyzed: stats.total_trades,
        time_window_start: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        time_window_end: new Date().toISOString(),
        regime_detected: regime.regime,
        regime_confidence: regime.confidence,
        sharpe_ratio: stats.sharpe_ratio,
        avg_veracity: stats.avg_veracity,
        profit_factor: stats.profit_factor,
        expectancy: stats.expectancy,
        current_beta: currentBeta,
        current_tau: currentTau,
        recommended_beta: recommendation.beta,
        recommended_tau: recommendation.tau,
        recommendations: {
          beta: recommendation.beta,
          tau: recommendation.tau,
          reason: recommendation.reason,
          confidence: recommendation.confidence,
        },
      })
      .select()
      .single();

    if (sessionError) {
      throw new Error(`Failed to create session: ${sessionError.message}`);
    }

    if (patterns.length > 0) {
      await supabase.from("detected_patterns").insert(
        patterns.map((p) => ({
          session_id: session.id,
          pattern_type: p.type,
          pattern_data: p.data,
          significance: p.significance,
          recommendation: p.recommendation,
        }))
      );
    }

    let applied = false;
    if (recommendation.confidence >= 0.6) {
      const betaChange = Math.abs(recommendation.beta - currentBeta);
      const tauChange = Math.abs(recommendation.tau - currentTau);

      if (betaChange > 0.01 || tauChange > 0.01) {
        if (currentBeta !== recommendation.beta) {
          await supabase.from("parameter_history").insert({
            parameter_name: "beta",
            old_value: currentBeta,
            new_value: recommendation.beta,
            change_reason: recommendation.reason,
            triggered_by: "DEEP",
            session_id: session.id,
          });
        }

        if (currentTau !== recommendation.tau) {
          await supabase.from("parameter_history").insert({
            parameter_name: "tau",
            old_value: currentTau,
            new_value: recommendation.tau,
            change_reason: recommendation.reason,
            triggered_by: "DEEP",
            session_id: session.id,
          });
        }

        await supabase
          .from("agent_config")
          .update({
            beta: recommendation.beta,
            tau: recommendation.tau,
            deep_status: "TUNING",
            updated_by: "DEEP",
            last_updated_at: new Date().toISOString(),
          })
          .eq("config_key", "default");

        await supabase
          .from("deep_analysis_sessions")
          .update({ applied: true })
          .eq("id", session.id);

        await supabase.from("agent_actions").insert({
          agent_type: "DEEP",
          action_taken: "ADMIN_TUNE",
          details: {
            sessionId: session.id,
            oldBeta: currentBeta,
            newBeta: recommendation.beta,
            oldTau: currentTau,
            newTau: recommendation.tau,
            reason: recommendation.reason,
            confidence: recommendation.confidence,
            patterns: patterns.map((p) => p.type),
          },
        });

        applied = true;

        setTimeout(async () => {
          await supabase
            .from("agent_config")
            .update({ deep_status: "LEARNING" })
            .eq("config_key", "default");
        }, 3000);
      }
    }

    return new Response(
      JSON.stringify({
        status: "success",
        sessionId: session.id,
        tradesAnalyzed: stats.total_trades,
        regime: regime.regime,
        patternsDetected: patterns.length,
        recommendation: {
          beta: recommendation.beta,
          tau: recommendation.tau,
          confidence: recommendation.confidence,
        },
        applied,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[DEEP Edge] Error:", error);
    return new Response(
      JSON.stringify({ status: "error", error: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

function getDefaultStats(): TradeStatistics {
  return {
    total_trades: 0,
    winning_trades: 0,
    losing_trades: 0,
    win_rate: 0,
    total_pnl: 0,
    avg_pnl: 0,
    avg_veracity: 0,
    sharpe_ratio: 0,
    profit_factor: 1,
    expectancy: 0,
    current_streak: 0,
    streak_type: "NONE",
  };
}

function getDefaultRegime(): MarketRegime {
  return {
    regime: "UNKNOWN",
    confidence: 0,
    avg_hurst: 0.5,
    hurst_volatility: 0,
  };
}

function detectPatterns(stats: TradeStatistics, regime: MarketRegime): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];

  if (stats.streak_type === "LOSS" && stats.current_streak >= 3) {
    patterns.push({
      type: "LOSS_CLUSTER",
      data: { streak: stats.current_streak, avgPnl: stats.avg_pnl },
      significance: Math.min(1, stats.current_streak / 5),
      recommendation: "Increase beta to tighten predictions",
    });
  }

  if (stats.avg_veracity < 0.7 && stats.total_trades >= 5) {
    patterns.push({
      type: "VERACITY_DEGRADATION",
      data: { avgVeracity: stats.avg_veracity },
      significance: (0.7 - stats.avg_veracity) / 0.3,
      recommendation: "Predictions inaccurate. Recalibrate.",
    });
  }

  if (regime.regime === "RANDOM" && regime.confidence > 0.7) {
    patterns.push({
      type: "REGIME_SHIFT",
      data: { regime: regime.regime, confidence: regime.confidence },
      significance: regime.confidence,
      recommendation: "Random walk detected. Reduce trading.",
    });
  }

  if (stats.profit_factor < 1.0 && stats.total_trades >= 10) {
    patterns.push({
      type: "DRAWDOWN_WARNING",
      data: { profitFactor: stats.profit_factor },
      significance: Math.min(1, (1 - stats.profit_factor) * 2),
      recommendation: "System losing money. Major recalibration needed.",
    });
  }

  return patterns.sort((a, b) => b.significance - a.significance);
}

function calculateOptimalParameters(
  stats: TradeStatistics,
  regime: MarketRegime,
  patterns: DetectedPattern[],
  currentBeta: number,
  currentTau: number
): { beta: number; tau: number; reason: string; confidence: number } {
  let newBeta = currentBeta;
  let newTau = currentTau;
  let confidence = 0.5;
  const reasons: string[] = [];

  if (stats.avg_veracity < 0.85 && stats.total_trades >= 5) {
    const delta = 0.85 - stats.avg_veracity;
    newBeta = Math.min(0.99, currentBeta + delta * 0.3);
    reasons.push(`Veracity ${(stats.avg_veracity * 100).toFixed(0)}%: +beta`);
  }

  if (stats.win_rate < 55 && stats.total_trades >= 10) {
    const delta = (55 - stats.win_rate) / 100;
    newTau = Math.max(0.5, currentTau - delta * 0.25);
    reasons.push(`Win ${stats.win_rate.toFixed(0)}%: -tau`);
  }

  switch (regime.regime) {
    case "MEAN_REVERTING":
      newBeta = Math.max(0.7, newBeta - 0.01);
      confidence += 0.1;
      reasons.push("MeanRevert: -beta");
      break;
    case "TRENDING":
      newBeta = Math.min(0.99, newBeta + 0.01);
      reasons.push("Trend: +beta");
      break;
    case "RANDOM":
      confidence -= 0.2;
      reasons.push("Random: low confidence");
      break;
  }

  patterns.forEach((p) => {
    const w = p.significance * 0.2;
    if (p.type === "LOSS_CLUSTER") newBeta = Math.min(0.99, newBeta + 0.02 * w);
    if (p.type === "VERACITY_DEGRADATION") newBeta = Math.min(0.99, newBeta + 0.03 * w);
    if (p.type === "DRAWDOWN_WARNING") {
      newBeta = Math.min(0.99, newBeta + 0.05 * w);
      newTau = Math.max(0.5, newTau - 0.1 * w);
    }
  });

  newBeta = Math.round(newBeta * 1000) / 1000;
  newTau = Math.round(newTau * 1000) / 1000;

  const totalChange = Math.abs(newBeta - currentBeta) + Math.abs(newTau - currentTau);
  if (totalChange > 0.1) {
    newBeta = currentBeta + (newBeta - currentBeta) * 0.5;
    newTau = currentTau + (newTau - currentTau) * 0.5;
    reasons.push("Dampened");
  }

  confidence = Math.max(0.1, Math.min(0.95, confidence + stats.total_trades / 100));

  return {
    beta: newBeta,
    tau: newTau,
    reason: reasons.join(" | "),
    confidence,
  };
}
