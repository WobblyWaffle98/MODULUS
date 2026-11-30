# MODULUS (flat-price alerts, Yahoo Finance data)

Static site + one Netlify Function. No build step, no dependencies.

```
netlify.toml                  publish = public, functions = netlify/functions
netlify/functions/yahoo.js    server-side proxy to Yahoo Finance (the browser can't call Yahoo directly: CORS)
public/index.html             layout and styles (PETRONAS teal theme)
public/engine.js              rule engine (pure functions, no DOM)
public/app.js                 UI, polling, alerts, chart
```

## Deploy

**Git (recommended):** push this folder to a GitHub repo, then Netlify > Add new site > Import from Git.
Leave the build command empty. Publish directory `public` and functions directory `netlify/functions` come from `netlify.toml`.

**CLI:** `npm i -g netlify-cli`, then `netlify deploy --prod` (use `netlify dev` to run locally at http://localhost:8888).

Opening `public/index.html` straight from disk shows an error banner, because the data function only exists on Netlify or under `netlify dev`.

## How alerts work

- Data: Yahoo Finance `BZ=F` (Brent front month) and `CL=F` (WTI), or any symbol you type. Quotes are delayed.
- The page polls every 30 s to 5 min and checks every active rule against the latest 5-minute bars (5 days) and 1 year of daily bars.
- A rule alerts when it goes from not met to met (edge-triggered). When you activate a rule the first check is a silent baseline, so a condition that is already true will not fire until it resets and triggers again.
- Condition types
  - Price: crosses above/below (uses bar highs and lows since the last check), is above/below (live), closes above/below (latest completed daily close).
  - Momentum: price rises, falls or moves by an amount ($/bbl) or percentage within 15 min, 1 hour, 4 hours, 1 day or 5 days. This is the net change from the price at the start of the window to the latest price.
  - Technical: price, SMA or EMA crossing another SMA or EMA, evaluated on completed daily closes.
- Alerts only run while the page is open in a browser tab (browsers slow background tabs). Rules and alert history are stored in that browser's localStorage.
- Browser notifications and a sound are optional.

## Not included

Options, futures curve and volatility surface (no reliable options data from Yahoo). Server-side alerts that run when the tab is closed would need a Netlify scheduled function plus storage and email or Telegram delivery.
