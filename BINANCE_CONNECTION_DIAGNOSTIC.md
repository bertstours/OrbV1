# BINANCE WEBSOCKET CONNECTION DIAGNOSTIC

## Current Status

The application is configured to connect ONLY to Binance's live WebSocket streams. NO fallback API is used.

## Connection Details

### Endpoints Tried (in order):
1. `wss://stream.binance.com:443/ws/btcusdt@aggTrade` (primary - standard HTTPS port)
2. `wss://stream.binance.com:9443/ws/btcusdt@aggTrade` (secondary - Binance's default WebSocket port)
3. `wss://stream.binance.us:9443/ws/btcusdt@aggTrade` (tertiary - US endpoint)

The system will automatically cycle through these endpoints if one fails.

## How to Diagnose Connection Issues

### 1. Open Browser Console
Press `F12` or right-click → "Inspect" → "Console" tab

### 2. Look for Connection Logs
You should see logs like:
```
[Binance] Attempting connection 1/5 to: wss://stream.binance.com:443/ws/btcusdt@aggTrade
✅ [Binance] Successfully connected to BTC/USDT stream
[Binance] Trade received: 104234.56 qty: 0.00234
```

### 3. If You See Errors
Look for these error patterns:

#### Pattern 1: WebSocket Error Event
```
❌ [Binance] WebSocket error: {isTrusted: true, type: "error", ...}
```
**Cause**: Network-level block (firewall, proxy, ISP)
**Solution**: See "Common Solutions" below

#### Pattern 2: Connection Closed Immediately
```
[Binance] Disconnected (code: 1006, reason: No reason)
```
**Code 1006**: Abnormal closure (connection blocked before handshake)
**Cause**: Firewall, proxy, or security policy
**Solution**: See "Common Solutions" below

#### Pattern 3: Max Reconnection Attempts
```
❌ [Binance] Max reconnection attempts reached. All endpoints failed.
❌ [Binance] This may be due to:
   1. Network firewall blocking WebSocket connections
   2. Corporate proxy blocking wss:// connections
   3. Browser security policy
   4. Geographic restrictions
```

## Common Causes and Solutions

### 1. Corporate Network / Firewall
**Problem**: Corporate firewalls often block WebSocket connections

**Test**: Try from your phone's hotspot or home network

**Solution**:
- Contact IT to whitelist `stream.binance.com`
- Request ports 443 and 9443 to be opened for WebSocket (wss://)

### 2. Browser Extensions
**Problem**: Ad blockers, privacy extensions, or security extensions can block WebSocket

**Test**: Open in Incognito/Private mode with extensions disabled

**Solution**:
- Disable extensions one by one
- Whitelist `stream.binance.com` in your ad blocker

### 3. Antivirus / Security Software
**Problem**: Some antivirus programs block cryptocurrency-related connections

**Test**: Temporarily disable antivirus (for testing only)

**Solution**:
- Add exception for `stream.binance.com`
- Disable "cryptocurrency protection" features

### 4. VPN / Proxy
**Problem**: VPN or proxy may block or throttle WebSocket connections

**Test**: Disable VPN temporarily

**Solution**:
- Use a different VPN server
- Configure VPN to allow WebSocket passthrough

### 5. Geographic Restrictions
**Problem**: Some countries/regions may block Binance

**Test**: Use a VPN to a different country (US, Europe, Asia)

**Solution**:
- Use VPN to bypass geographic restrictions
- Consider alternative exchanges (though this app is Binance-specific)

### 6. ISP Blocking
**Problem**: Some ISPs block cryptocurrency exchange connections

**Test**: Try from different network (mobile hotspot)

**Solution**:
- Contact ISP for details
- Use VPN to bypass ISP-level blocks

## Manual WebSocket Test

To test if the issue is with this app or your network, run this in browser console:

```javascript
// Test Binance WebSocket directly
const ws = new WebSocket('wss://stream.binance.com:443/ws/btcusdt@aggTrade');

ws.onopen = () => {
  console.log('✅ BINANCE CONNECTED!');
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('📊 BTC Price:', parseFloat(data.p).toFixed(2));
};

ws.onerror = (error) => {
  console.error('❌ CONNECTION FAILED:', error);
};

ws.onclose = (event) => {
  console.log('🔌 DISCONNECTED:', event.code, event.reason);
};
```

### Expected Results:
✅ **Success**: You'll see `✅ BINANCE CONNECTED!` followed by price updates
❌ **Failure**: You'll see `❌ CONNECTION FAILED:` or immediate `🔌 DISCONNECTED: 1006`

## Verification That Data is Real

Once connected, you can verify the data is live:

### 1. Compare with Official Binance
Open [Binance.com](https://www.binance.com/en/trade/BTC_USDT) in another tab and compare prices in real-time. They should match exactly (within milliseconds).

### 2. Compare with TradingView
Open [TradingView BTC/USDT](https://www.tradingview.com/symbols/BTCUSDT/) and compare. Real-time updates should match.

### 3. Check Trade Frequency
Real Binance trades arrive multiple times per second. If you see updates less than once per second, something is wrong.

### 4. Verify Trade IDs
Each trade has a unique ID. Real trades will have sequential IDs with small gaps. Mock data would have random IDs or no IDs.

## System Behavior

### When Connected:
- ✅ Status shows "LIVE" (green)
- ✅ Trade counter increments rapidly
- ✅ Price updates multiple times per second
- ✅ Console shows: `[Binance] Trade received: ...`
- ✅ No error messages

### When Disconnected:
- ❌ Status shows "CONNECTING" (red)
- ❌ Trade counter stops
- ❌ Price freezes
- ❌ Console shows connection errors
- ❌ Red error banner appears on screen

### NO FALLBACK:
The system will NOT switch to any fallback API. If Binance WebSocket fails, the app shows connection errors and stops receiving data. This ensures 100% transparency.

## Technical Details

### Connection Retry Logic:
- **Max Attempts**: 5
- **Retry Delay**: 2 seconds
- **Endpoint Rotation**: Tries different endpoint every 3 attempts
- **No Fallback**: Does not use REST API or alternative sources

### Data Validation:
All incoming trades are logged with:
- Price (accurate to 2 decimals)
- Quantity (accurate to 5 decimals)
- Timestamp (Unix timestamp)
- Type (buyer/seller maker)

## Still Having Issues?

### Step 1: Check Browser Console
Open console (F12) and look for specific error messages

### Step 2: Test Manual Connection
Run the JavaScript test code above

### Step 3: Try Different Browser
Test in Chrome, Firefox, and Safari to rule out browser-specific issues

### Step 4: Try Different Network
Test from home, mobile hotspot, and public WiFi to rule out network-specific issues

### Step 5: Check System Requirements
Ensure:
- Modern browser (Chrome 90+, Firefox 88+, Safari 14+)
- JavaScript enabled
- WebSocket support enabled
- No script blockers active

## Proof of Authenticity

### How to Verify No Mock Data:

1. **Source Code**: All connection code is in `src/services/binanceWebSocket.ts` - it only connects to Binance, no fallback logic

2. **Network Tab**: Open DevTools → Network tab → WS filter. You'll see the WebSocket connection to `stream.binance.com`

3. **Console Logs**: Every trade is logged with timestamp and ID. Cross-reference with Binance's public API

4. **Algorithm Documentation**: See `ALGORITHM_DOCUMENTATION.md` for complete transparency on all calculations

## Support

If you've exhausted all troubleshooting steps and still can't connect:

1. **Document the error**: Copy all console errors
2. **Test manually**: Run the JavaScript test above and document results
3. **Check network**: Confirm the blocking isn't network-level
4. **Consider deployment**: The app may need to run on a server with proper WebSocket support

---

*Last Updated: 2026-02-04*
*System: Orbital AI v1.0*
