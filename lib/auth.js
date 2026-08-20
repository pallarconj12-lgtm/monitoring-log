const crypto = require('crypto');
const { Redis } = require('@upstash/redis');

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const redis = new Redis({ url, token });

const USERS_KEY = 'jo-users';
const SESSION_PREFIX = 'jo-session:';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// ---------- passwords ----------

function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  const check = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(check, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ---------- users ----------

async function getUsers() {
  const users = await redis.get(USERS_KEY);
  return users || {};
}

async function saveUsers(users) {
  await redis.set(USERS_KEY, users);
}

// Creates a default super admin the first time the app is used, so there's
// always a way in. Override the default credentials with the
// SUPERADMIN_USER / SUPERADMIN_PASS env vars (recommended).
async function ensureBootstrapAdmin() {
  const users = await getUsers();
  if (Object.keys(users).length === 0) {
    const username = process.env.SUPERADMIN_USER || 'admin';
    const password = process.env.SUPERADMIN_PASS || 'admin123';
    const { salt, hash } = hashPassword(password);
    users[username] = {
      salt, hash,
      role: 'super_admin',
      createdBy: 'system',
      createdAt: Date.now(),
    };
    await saveUsers(users);
  }
  return users;
}

// ---------- sessions ----------

function newToken() {
  return crypto.randomBytes(24).toString('hex');
}

async function createSession(username, role) {
  const token = newToken();
  await redis.set(SESSION_PREFIX + token, { username, role }, { ex: SESSION_TTL_SECONDS });
  return token;
}

async function getSession(token) {
  if (!token) return null;
  const session = await redis.get(SESSION_PREFIX + token);
  return session || null;
}

async function destroySession(token) {
  if (!token) return;
  await redis.del(SESSION_PREFIX + token);
}

function getTokenFromReq(req) {
  const header = req.headers['authorization'] || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : null;
}

// Call at the top of any protected handler. Returns the session object, or
// sends a 401 and returns null if the caller isn't authenticated.
async function requireAuth(req, res) {
  const token = getTokenFromReq(req);
  const session = await getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Not authenticated' });
    return null;
  }
  return session;
}

module.exports = {
  redis,
  hashPassword,
  verifyPassword,
  getUsers,
  saveUsers,
  ensureBootstrapAdmin,
  newToken,
  createSession,
  getSession,
  destroySession,
  getTokenFromReq,
  requireAuth,
};
