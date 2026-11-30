# MODULUS (flat-price alerts, Yahoo Finance data)

A lightweight oil-price monitoring dashboard built as a static site with one Netlify Function. No build step or application dependencies are required.

```
netlify.toml                  Netlify publish and functions configuration
netlify/functions/yahoo.js    server-side proxy to Yahoo Finance
public/index.html             dashboard layout and styles
public/engine.js              rule calculations (pure functions, no DOM)
public/app.js                 UI, polling, alerts, chart and browser notifications
public/sw.js                  service worker for browser notifications
```

## Trader desk features

- **Energy complex:** Brent, WTI, Henry Hub gas (`NG=F`), ULSD (`HO=F`), RBOB (`RB=F`) and Dutch TTF (`TTF=F`), with per-instrument units ($/bbl, $/MMBtu, $/gal, €/MWh).
- **Watchlist bar:** live price and daily change for the whole complex plus the Brent–WTI spread. Click a tile to switch instrument. Quotes come from the `symbols` mode of the Netlify function.
- **Session clock:** UTC and local time with a CME energy open / closed indicator.
- **Key levels:** previous close, today's range, 52-week range, ATR(14) and classic pivots with R1/R2 and S1/S2.
- **Risk metrics (Analysis tab):** historical 1-day VaR at 95% and 99%, maximum drawdown, best and worst day.
- **Offline shell:** the service worker caches the app shell (network-first); price data is never cached.

## Deploy

**Git (recommended):** push this folder to a GitHub repository, then in Netlify choose **Add new site > Import from Git**.

Leave the build command empty. The publish directory (`public`) and functions directory (`netlify/functions`) are configured in `netlify.toml`.

**CLI:** install the Netlify CLI with `npm i -g netlify-cli`, then run `netlify deploy --prod`. Use `netlify dev` for local development at `http://localhost:8888`.

Opening `public/index.html` directly from disk will not work for data requests: the Yahoo Finance proxy function is available when deployed to Netlify or running through `netlify dev`.

## Data and monitoring

- **Instruments:** Brent crude front month (`BZ=F`) and WTI crude front month (`CL=F`) are built in. You can also enter another Yahoo Finance symbol.
- **Data source:** Yahoo Finance chart data. Quotes may be delayed and availability depends on Yahoo Finance.
- **Polling:** choose an interval of 30 seconds, 1 minute, 2 minutes or 5 minutes. On each poll, the dashboard refreshes 5-minute bars covering 5 days for the selected instrument and instruments used by active rules. It also loads up to 1 year of daily bars, refreshing that daily history at most once every 10 minutes.
- **Runtime:** monitoring and alert checks run in the browser while the page is open. Background tabs may be throttled by the browser. Closing the page stops monitoring.

## How alerts work

Each active rule is evaluated on every monitoring poll. **If a rule evaluates as met on a poll, an alert is generated on that poll.** A condition that remains met can therefore generate another alert on subsequent polls; alerts are not limited to a single false-to-true transition.

When a rule is activated, the dashboard immediately runs a monitoring check. There is no general silent-baseline period that suppresses an already-met condition. For example, an `is above` or `is below` price condition can alert on activation if it is already true. Crossing conditions need a qualifying bar crossing after the engine's tracked point; they do not simply alert because the current price is on the other side of the level.

Rules can contain multiple conditions:
- **All conditions** (AND): every condition must evaluate as met for the rule to alert.
- **Any condition** (OR): at least one condition must evaluate as met for the rule to alert.

### Condition types

- **Price**
  - `is above` / `is below`: compares the latest 5-minute bar close with the configured level.
  - `crosses above` / `crosses below`: checks subsequent 5-minute bars for a crossing, using the previous bar close and the current bar high/low.
  - `closes above` / `closes below`: compares the latest completed daily close with the configured level.
- **Momentum:** measures the net price change from the most recent available 5-minute bar at or before the start of the selected lookback window to the latest bar. The threshold can be expressed as a percentage or dollars per barrel. Available windows are 15 minutes, 1 hour, 4 hours, 1 day and 5 days. A rule is not met if there is insufficient history for its lookback.
- **Technical:** detects a crossing between the selected price, simple moving average (SMA) or exponential moving average (EMA) series, using completed daily closes. The available moving-average periods are those offered in the rule builder; sufficient daily history is required before a comparison can be evaluated.

### Alert delivery and storage

- Alerts appear in the dashboard's triggered-alert list. The list is capped at the latest 100 events.
- Browser notifications are optional and require browser permission. A service worker is registered to display notifications where supported.
- An optional sound can be enabled in the dashboard.
- Rule definitions, selected instrument, settings and alert history are stored in that browser's `localStorage`. They are not synchronized across browsers or devices.
- A test-alert action creates a test event using the rule's current evaluation data; it does not wait for a market condition to occur.

## Limitations and not included

- Yahoo Finance data is not an exchange-grade real-time feed. Data can be delayed, incomplete or unavailable, and this dashboard is for monitoring rather than trade execution.
- Alerts are client-side only. They do not run while the page is closed, and browser background-tab throttling can delay checks and notifications.
- Options data, an options volatility surface and a futures curve are not included.
- Always-on server-side alerts would require a server-side scheduler plus persistent storage and a delivery channel such as email or Telegram.

## Analysis tabs (feature branch)

The analytics workspace adds three tabs alongside the existing Monitor:

- **Seasonality:** calendar-month average returns, sample counts and positive-month frequency, based on consecutive monthly closes in the selected sample.
- **Monte Carlo:** resamples observed daily percentage returns with replacement to generate scenario paths. The interface reports terminal percentiles and the simulated share of paths above the starting price. These are scenarios, not forecasts or guarantees.
- **Historical analysis:** daily close minimum, maximum, mean, median, population standard deviation, period change, price range and observed intraday low/high.

### Analysis lookback

The analytics period defaults to **1 year**. Choose 1 month, 3 months, 6 months, 1 year, 2 years or 5 years, or select custom start and end dates. Custom requests retrieve up to 5 years of daily Yahoo Finance history and filter it to the chosen dates. The selected instrument is shared with the Monitor.

All analysis uses Yahoo Finance daily bars. Results depend on the data Yahoo supplies and the selected date range. Seasonality is descriptive; one-year samples contain only one observation for each calendar month and are not enough to establish a robust recurring pattern. Monte Carlo uses a simple historical-return bootstrap and does not model changing regimes, volatility clustering, jumps, or market frictions.
