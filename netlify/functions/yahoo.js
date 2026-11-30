// Netlify Function: proxies Yahoo Finance chart data so the browser can read it (Yahoo blocks direct browser calls with CORS).
const INTERVALS = ['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '5d', '1wk', '1mo'];
const RANGES = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'ytd', 'max'];
const HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

const reply = (statusCode, body, maxAge = 0) => ({
  statusCode,
  headers: {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
  },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const symbol = (q.symbol || 'BZ=F').trim();
  const interval = q.interval || '1d';
  const range = q.range || '1y';
  if (!/^[A-Za-z0-9=.^-]{1,15}$/.test(symbol)) return reply(400, { error: 'Invalid symbol' });
  if (!INTERVALS.includes(interval)) return reply(400, { error: 'Invalid interval' });
  if (!RANGES.includes(range)) return reply(400, { error: 'Invalid range' });

  let lastErr = 'Unknown error';
  for (const host of HOSTS) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; hz-algo-thingy)', Accept: 'application/json' } });
      const text = await res.text();
      if (res.ok) return reply(200, text, 15);
      lastErr = `Yahoo responded ${res.status}`;
      if (res.status === 404) return reply(404, text);
    } catch (e) {
      lastErr = e.message;
    }
  }
  return reply(502, { error: lastErr });
};
