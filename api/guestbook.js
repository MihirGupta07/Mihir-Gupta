/* eslint-env node */
// Guestbook lanterns, stored in Upstash Redis. Notes publish immediately and ping Discord so they can be removed.
// Env: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or Vercel's KV_REST_API_URL + KV_REST_API_TOKEN),
// optional DISCORD_WEBHOOK_URL (falls back to VITE_DISCORD_WEBHOOK_URL).
// To delete a note: in the Upstash console, LREM guestbook 1 '<the note's JSON>' (the Discord ping includes it).
import { json, limited, ipOf, redis, hasRedis } from './_lib.js';

const KEY = 'guestbook';
const KEEP = 200; // oldest notes fall off the end
const SHOWN = 80;

// ponytail: tiny word list + no links. Add a real moderation API if spam ever gets through.
const BLOCKED = /(https?:|www\.|\.(com|net|org|io|xyz|ru|ly)\b|fuck|shit|cunt|nigg|fag|bitch|whore|retard|rape)/i;
const clean = (s, max) => String(s ?? '').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export async function GET() {
  if (!hasRedis()) return json({ notes: [] });
  const [rows] = await redis(['LRANGE', KEY, 0, SHOWN - 1]);
  const notes = rows.map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean);
  return json({ notes }, 200, { 'cache-control': 'public, s-maxage=30, stale-while-revalidate=300' });
}

export async function POST(req) {
  if (!hasRedis()) return json({ error: 'The guestbook is not set up yet.' }, 503);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const name = clean(body?.name, 24);
  const message = clean(body?.message, 140);
  if (!message) return json({ error: 'Write a note first.' }, 400);
  if (BLOCKED.test(name) || BLOCKED.test(message)) return json({ error: 'Keep it kind, and no links please.' }, 400);
  if (await limited(`gb:${ipOf(req)}`, 3, 3600)) return json({ error: 'You have lit a few already. Try again later.' }, 429);

  const note = { id: crypto.randomUUID(), name, message, at: Date.now() };
  const raw = JSON.stringify(note);
  await redis(['LPUSH', KEY, raw], ['LTRIM', KEY, 0, KEEP - 1]);

  const hook = process.env.DISCORD_WEBHOOK_URL || process.env.VITE_DISCORD_WEBHOOK_URL;
  if (hook) {
    await fetch(hook, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content: `🏮 New lantern from **${name || 'anonymous'}**: ${message}\nRemove: \`LREM ${KEY} 1 '${raw.replace(/'/g, "\\'")}'\``, allowed_mentions: { parse: [] } }),
    }).catch(() => {}); // a failed ping must not lose the note
  }
  return json({ note }, 201);
}
