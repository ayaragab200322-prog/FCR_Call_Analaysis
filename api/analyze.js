// Vercel serverless function: sends one analysis prompt to Claude and returns the text.
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  required for Claude analysis (from console.anthropic.com)
//   ACCESS_CODE        optional but recommended: a team code people type once in the browser
//   ANTHROPIC_MODEL    optional, defaults to claude-sonnet-5-5
import { timingSafeEqual } from 'node:crypto';

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.ANTHROPIC_API_KEY;
  const code = process.env.ACCESS_CODE;

  if (req.method === 'GET') {
    res.status(200).json({ ai: Boolean(key), locked: Boolean(code) });
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  if (!key) {
    res.status(503).json({ error: 'not_configured' });
    return;
  }
  if (code && !same(req.headers['x-access-code'] || '', code)) {
    res.status(401).json({ error: 'access_code' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const prompt = body && body.prompt;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 200000) {
    res.status(400).json({ error: 'bad_request' });
    return;
  }

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 4000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (r.status === 429) { res.status(429).json({ error: 'rate_limited' }); return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      res.status(502).json({ error: (j.error && j.error.message) || 'upstream_error' });
      return;
    }
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    res.status(200).json({ text });
  } catch (e) {
    res.status(502).json({ error: 'network_error' });
  }
}
