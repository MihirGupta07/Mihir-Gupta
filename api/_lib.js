/* eslint-env node */
// Shared by the API routes (the leading underscore keeps Vercel from serving this file as a route).

const redisEnv = () => ({
  url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
});
export const hasRedis = () => { const { url, token } = redisEnv(); return !!(url && token); };

// Upstash REST pipeline: redis(['INCR', k], ['EXPIRE', k, 60]) → [result, result]
export async function redis(...cmds) {
  const { url, token } = redisEnv();
  const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  return (await r.json()).map((x) => x.result);
}

// Fixed-window rate limit per key. Without Redis it lets everything through.
export async function limited(key, max, windowSec) {
  if (!hasRedis()) return false;
  const [n] = await redis(['INCR', `rl:${key}`], ['EXPIRE', `rl:${key}`, windowSec, 'NX']);
  return n > max;
}

export const ipOf = (req) => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
export const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });
