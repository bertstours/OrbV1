import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const response = await fetch("https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT");

    if (!response.ok) {
      const usResponse = await fetch("https://api.binance.us/api/v3/ticker/price?symbol=BTCUSDT");
      if (!usResponse.ok) {
        throw new Error("Binance API unavailable");
      }
      const usData = await usResponse.json();
      return new Response(
        JSON.stringify({
          price: parseFloat(usData.price),
          symbol: "BTCUSDT",
          source: "binance.us",
          timestamp: Date.now()
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();

    return new Response(
      JSON.stringify({
        price: parseFloat(data.price),
        symbol: "BTCUSDT",
        source: "binance.com",
        timestamp: Date.now()
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Failed to fetch from Binance", details: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
