const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'rww-buvette-secret-key-change-in-production';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiting for login
const loginAttempts = new Map();
function rateLimitLogin(req, res, next) {
  const ip = req.ip;
  const now = Date.now();
  const window = 60_000; // 1 minute
  const max = 5;

  if (!loginAttempts.has(ip)) loginAttempts.set(ip, []);
  const attempts = loginAttempts.get(ip).filter(t => now - t < window);
  loginAttempts.set(ip, attempts);

  if (attempts.length >= max) {
    return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans une minute.' });
  }
  attempts.push(now);
  next();
}

// Auth middleware
function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Non autorisé' });
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Token invalide ou expiré' });
  }
}

// ─── Auth ────────────────────────────────────────────
app.post('/api/auth/login', rateLimitLogin, (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Mot de passe requis' });

  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('password_hash');
  if (!row) return res.status(500).json({ error: 'Configuration manquante' });

  if (!bcrypt.compareSync(password, row.value)) {
    return res.status(401).json({ error: 'Mot de passe incorrect' });
  }

  const token = jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token });
});

// ─── Categories (public) ────────────────────────────
app.get('/api/categories', (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order').all();
  res.json(categories);
});

// ─── Products (public) ──────────────────────────────
app.get('/api/products', (_req, res) => {
  const products = db.prepare(`
    SELECT p.*, c.name as category_name, c.emoji as category_emoji, c.sort_order as category_sort
    FROM products p
    JOIN categories c ON p.category_id = c.id
    ORDER BY c.sort_order, p.sort_order
  `).all();

  const grouped = {};
  for (const p of products) {
    if (!grouped[p.category_id]) {
      grouped[p.category_id] = {
        id: p.category_id,
        name: p.category_name,
        emoji: p.category_emoji,
        sort_order: p.category_sort,
        products: []
      };
    }
    grouped[p.category_id].products.push({
      id: p.id,
      name: p.name,
      price: p.price,
      note: p.note,
      sort_order: p.sort_order
    });
  }

  const result = Object.values(grouped).sort((a, b) => a.sort_order - b.sort_order);
  res.json(result);
});

// ─── Categories (admin) ─────────────────────────────
app.post('/api/categories', auth, (req, res) => {
  const { name, emoji } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nom requis' });

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM categories').get().m;
  const result = db.prepare('INSERT INTO categories (name, emoji, sort_order) VALUES (?, ?, ?)').run(name.trim(), emoji || '', maxOrder + 1);
  res.json({ id: result.lastInsertRowid, name: name.trim(), emoji: emoji || '', sort_order: maxOrder + 1 });
});

app.put('/api/categories/:id', auth, (req, res) => {
  const { name, emoji } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nom requis' });

  const result = db.prepare('UPDATE categories SET name = ?, emoji = ? WHERE id = ?').run(name.trim(), emoji || '', req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Catégorie introuvable' });
  res.json({ success: true });
});

app.delete('/api/categories/:id', auth, (req, res) => {
  const products = db.prepare('SELECT COUNT(*) as c FROM products WHERE category_id = ?').get(req.params.id).c;
  if (products > 0) return res.status(400).json({ error: 'Impossible de supprimer une catégorie contenant des produits' });

  const result = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Catégorie introuvable' });
  res.json({ success: true });
});

app.patch('/api/categories/reorder', auth, (req, res) => {
  const { order } = req.body; // array of category IDs in new order
  if (!Array.isArray(order)) return res.status(400).json({ error: 'Ordre invalide' });

  const update = db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
  const reorder = db.transaction(() => {
    order.forEach((id, idx) => update.run(idx, id));
  });
  reorder();
  res.json({ success: true });
});

// ─── Products (admin) ───────────────────────────────
app.post('/api/products', auth, (req, res) => {
  const { category_id, name, price, note } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nom requis' });
  if (price == null || isNaN(price) || Number(price) < 0) return res.status(400).json({ error: 'Prix invalide' });

  const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(category_id);
  if (!cat) return res.status(400).json({ error: 'Catégorie introuvable' });

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM products WHERE category_id = ?').get(category_id).m;
  const result = db.prepare('INSERT INTO products (category_id, name, price, note, sort_order) VALUES (?, ?, ?, ?, ?)').run(category_id, name.trim(), Number(price), note || '', maxOrder + 1);
  res.json({ id: result.lastInsertRowid, category_id, name: name.trim(), price: Number(price), note: note || '', sort_order: maxOrder + 1 });
});

app.put('/api/products/:id', auth, (req, res) => {
  const { category_id, name, price, note } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nom requis' });
  if (price == null || isNaN(price) || Number(price) < 0) return res.status(400).json({ error: 'Prix invalide' });

  if (category_id) {
    const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(category_id);
    if (!cat) return res.status(400).json({ error: 'Catégorie introuvable' });
  }

  const fields = ['name = ?', 'price = ?', 'note = ?'];
  const values = [name.trim(), Number(price), note || ''];
  if (category_id) {
    fields.push('category_id = ?');
    values.push(category_id);
  }
  values.push(req.params.id);

  const result = db.prepare(`UPDATE products SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  if (result.changes === 0) return res.status(404).json({ error: 'Produit introuvable' });
  res.json({ success: true });
});

app.delete('/api/products/:id', auth, (req, res) => {
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Produit introuvable' });
  res.json({ success: true });
});

app.patch('/api/products/reorder', auth, (req, res) => {
  const { order } = req.body; // array of product IDs in new order
  if (!Array.isArray(order)) return res.status(400).json({ error: 'Ordre invalide' });

  const update = db.prepare('UPDATE products SET sort_order = ? WHERE id = ?');
  const reorder = db.transaction(() => {
    order.forEach((id, idx) => update.run(idx, id));
  });
  reorder();
  res.json({ success: true });
});

// ─── SPA fallback for /admin ────────────────────────
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.listen(PORT, () => {
  console.log(`Buvette RWW running on http://localhost:${PORT}`);
});
