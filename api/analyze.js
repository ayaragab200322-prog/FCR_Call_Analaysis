// Vercel serverless function: sends one analysis prompt to Claude and returns the text.
//
// How it reaches Claude (first match wins):
//   1. ANTHROPIC_API_KEY set     → Anthropic API directly (billed to that Anthropic account)
//   2. AI_GATEWAY_API_KEY set    → Vercel AI Gateway with that key
//   3. otherwise, on Vercel      → Vercel AI Gateway with the deployment's own OIDC token
//                                  (no key needed; billed to the Vercel team's AI Gateway credits)
// Optional environment variables:
//   ACCESS_CODE       a team code people type once in the browser before analysis runs
//   ANTHROPIC_MODEL   model for option 1 (default claude-sonnet-5-5)
//   AI_GATEWAY_MODEL  model for options 2 and 3 (default anthropic/claude-sonnet-5.5)
import { timingSafeEqual } from 'node:crypto';

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

function provider(req) {
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      name: 'anthropic',
      url: 'https://api.anthropic.com/v1/messages',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY },
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    };
  }
  const token = process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (token) {
    return {
      name: 'gateway',
      url: 'https://ai-gateway.vercel.sh/v1/messages',
      headers: { authorization: `Bearer ${token}` },
      model: process.env.AI_GATEWAY_MODEL || 'anthropic/claude-sonnet-5.5',
    };
  }
  return null;
}

async function ask(p, prompt, maxTokens) {
  const r = await fetch(p.url, {
    method: 'POST',
    headers: { ...p.headers, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: p.model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return { status: r.status, ok: r.ok, text, error: (j.error && (j.error.message || j.error.type)) || '' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const p = provider(req);
  const code = process.env.ACCESS_CODE;

  if (req.method === 'GET') {
    const info = { ai: Boolean(p), locked: Boolean(code), via: p ? p.name : null };
    // ?check=1 makes one tiny test call so the setup can be verified end to end
    if (p && req.query && req.query.check) {
      try {
        const t = await ask(p, 'Reply with the single word: ok', 5);
        info.check = { ok: t.ok, status: t.status, error: t.ok ? '' : t.error.slice(0, 300) };
      } catch {
        info.check = { ok: false, status: 0, error: 'network_error' };
      }
    }
    res.status(200).json(info);
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  if (!p) {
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
    const t = await ask(p, prompt, 4000);
    if (t.status === 429) { res.status(429).json({ error: 'rate_limited' }); return; }
    if (!t.ok) { res.status(502).json({ error: t.error || 'upstream_error' }); return; }
    res.status(200).json({ text: t.text });
  } catch {
    res.status(502).json({ error: 'network_error' });
  }
}
