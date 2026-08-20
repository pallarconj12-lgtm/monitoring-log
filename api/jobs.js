const { Redis } = require('@upstash/redis');

// Works with either naming convention:
// - Standalone Upstash: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
// - Vercel's built-in Upstash integration (Storage tab): KV_REST_API_URL / KV_REST_API_TOKEN
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const redis = new Redis({ url, token });

const KEY = 'job-orders';

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const rows = await redis.get(KEY);
      res.status(200).json({ rows: rows || [] });
      return;
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const rows = body && body.rows ? body.rows : [];
      await redis.set(KEY, rows);
      res.status(200).json({ ok: true });
      return;
    }

    res.setHeader('Allow', ['GET', 'PUT', 'POST']);
    res.status(405).json({ error: `Method ${req.method} not allowed` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error talking to Redis. Check your Upstash env vars.' });
  }
};
