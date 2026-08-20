const { redis, requireAuth } = require('../lib/auth');

const KEY = 'job-orders';

// A row counts as "locked" (no longer editable by staff) unless it is
// explicitly marked locked: false. Rows with no `locked` field at all
// (e.g. pre-existing data from before accounts existed) count as locked.
function isUnlocked(row) {
  return row && row.locked === false;
}

// Staff can add new rows and edit their own rows while unlocked, and can
// flip a row from unlocked to locked (their own "Save"). They cannot touch
// any row that is already locked, cannot unlock a locked row, and cannot
// delete rows at all. Everything else (admin, super_admin) is unrestricted.
function staffChangeError(oldRows, newRows) {
  const oldById = new Map(oldRows.map(r => [r.id, r]));
  const newById = new Map(newRows.map(r => [r.id, r]));

  for (const id of oldById.keys()) {
    if (!newById.has(id)) return 'Staff accounts cannot delete job orders.';
  }

  for (const [id, oldRow] of oldById) {
    if (!isUnlocked(oldRow)) {
      const newRow = newById.get(id);
      if (JSON.stringify(newRow) !== JSON.stringify(oldRow)) {
        return 'That job order is locked and can only be edited by an admin.';
      }
    }
  }
  return null;
}

module.exports = async function handler(req, res) {
  try {
    const session = await requireAuth(req, res);
    if (!session) return; // requireAuth already sent the 401

    if (req.method === 'GET') {
      const rows = await redis.get(KEY);
      res.status(200).json({ rows: rows || [] });
      return;
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const rows = body && body.rows ? body.rows : [];

      if (session.role === 'staff') {
        const existingRows = (await redis.get(KEY)) || [];
        const err = staffChangeError(existingRows, rows);
        if (err) {
          res.status(403).json({ error: err });
          return;
        }
      }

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
