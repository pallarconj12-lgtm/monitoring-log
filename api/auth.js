const {
  hashPassword,
  verifyPassword,
  getUsers,
  saveUsers,
  ensureBootstrapAdmin,
  createSession,
  destroySession,
  getTokenFromReq,
  requireAuth,
} = require('../lib/auth');

module.exports = async function handler(req, res) {
  try {
    await ensureBootstrapAdmin();

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const action = body.action;

      // ---- log in ----
      if (action === 'login') {
        const { username, password } = body;
        if (!username || !password) {
          res.status(400).json({ error: 'Username and password required' });
          return;
        }
        const users = await getUsers();
        const user = users[username];
        if (!user || !verifyPassword(password, user.salt, user.hash)) {
          res.status(401).json({ error: 'Invalid username or password' });
          return;
        }
        const token = await createSession(username, user.role);
        res.status(200).json({ token, username, role: user.role });
        return;
      }

      // ---- log out ----
      if (action === 'logout') {
        const token = getTokenFromReq(req);
        await destroySession(token);
        res.status(200).json({ ok: true });
        return;
      }

      // ---- create account (super admin only) ----
      if (action === 'create-user') {
        const session = await requireAuth(req, res);
        if (!session) return;
        if (session.role !== 'super_admin') {
          res.status(403).json({ error: 'Only the super admin can create accounts' });
          return;
        }
        const { username, password, role } = body;
        if (!username || !password) {
          res.status(400).json({ error: 'Username and password required' });
          return;
        }
        if (password.length < 6) {
          res.status(400).json({ error: 'Password must be at least 6 characters' });
          return;
        }
        // The super admin can only hand out staff or admin accounts, never
        // another super admin, from this endpoint.
        const assignedRole = role === 'admin' ? 'admin' : 'staff';
        const users = await getUsers();
        if (users[username]) {
          res.status(409).json({ error: 'That username already exists' });
          return;
        }
        const { salt, hash } = hashPassword(password);
        users[username] = {
          salt,
          hash,
          role: assignedRole,
          createdBy: session.username,
          createdAt: Date.now(),
        };
        await saveUsers(users);
        res.status(200).json({ ok: true });
        return;
      }

      // ---- remove account (super admin only) ----
      if (action === 'delete-user') {
        const session = await requireAuth(req, res);
        if (!session) return;
        if (session.role !== 'super_admin') {
          res.status(403).json({ error: 'Only the super admin can remove accounts' });
          return;
        }
        const { username } = body;
        if (!username) {
          res.status(400).json({ error: 'Username required' });
          return;
        }
        if (username === session.username) {
          res.status(400).json({ error: "You can't delete your own account" });
          return;
        }
        const users = await getUsers();
        delete users[username];
        await saveUsers(users);
        res.status(200).json({ ok: true });
        return;
      }

      res.status(400).json({ error: 'Unknown action' });
      return;
    }

    // ---- list accounts (super admin only) ----
    if (req.method === 'GET') {
      const session = await requireAuth(req, res);
      if (!session) return;
      if (session.role !== 'super_admin') {
        res.status(403).json({ error: 'Only the super admin can view accounts' });
        return;
      }
      const users = await getUsers();
      const list = Object.entries(users).map(([username, u]) => ({
        username,
        role: u.role,
        createdBy: u.createdBy,
        createdAt: u.createdAt,
      }));
      res.status(200).json({ users: list });
      return;
    }

    res.setHeader('Allow', ['GET', 'POST']);
    res.status(405).json({ error: `Method ${req.method} not allowed` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error talking to Redis. Check your Upstash env vars.' });
  }
};
