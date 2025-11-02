// server.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const upload = multer({ dest: UPLOAD_DIR });
const app = express();
app.use(express.json());
app.use('/uploads', express.static(UPLOAD_DIR));

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'change-this-token';
function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (!token || token !== ADMIN_TOKEN) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

let db;
(async () => {
  db = await open({ filename: path.join(__dirname, 'db.sqlite'), driver: sqlite3.Database });
  await db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      price TEXT,
      images TEXT,
      affiliate_links TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS clicks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      platform TEXT,
      referer TEXT,
      ip TEXT,
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
})();

app.get('/api/products', async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page||'1'));
  const per = Math.max(6, parseInt(req.query.per||'12'));
  const offset = (page-1)*per;
  const rows = await db.all('SELECT * FROM products ORDER BY created_at DESC LIMIT ? OFFSET ?', [per, offset]);
  const mapped = rows.map(r => ({
    ...r,
    images: JSON.parse(r.images || '[]'),
    affiliate_links: JSON.parse(r.affiliate_links || '{}')
  }));
  res.json(mapped);
});

app.get('/api/products/:id', async (req, res) => {
  const row = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'Not found' });
  row.images = JSON.parse(row.images || '[]');
  row.affiliate_links = JSON.parse(row.affiliate_links || '{}');
  res.json(row);
});

app.post('/api/products', requireAdmin, upload.array('images', 10), async (req, res) => {
  const { title, description, price, affiliate_links } = req.body;
  const files = req.files || [];
  const imageUrls = files.map(f => `/uploads/${path.basename(f.path)}`);
  const affiliateObj = affiliate_links ? JSON.parse(affiliate_links) : {};
  const imagesJson = JSON.stringify(imageUrls);
  const linksJson = JSON.stringify(affiliateObj);
  const result = await db.run('INSERT INTO products (title, description, price, images, affiliate_links) VALUES (?,?,?,?,?)', [title, description, price, imagesJson, linksJson]);
  const product = await db.get('SELECT * FROM products WHERE id = ?', [result.lastID]);
  product.images = JSON.parse(product.images || '[]');
  product.affiliate_links = JSON.parse(product.affiliate_links || '{}');
  res.json(product);
});

app.put('/api/products/:id', requireAdmin, upload.array('images', 10), async (req, res) => {
  const { title, description, price, affiliate_links } = req.body;
  const files = req.files || [];
  const imageUrls = files.map(f => `/uploads/${path.basename(f.path)}`);
  const current = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!current) return res.status(404).json({ error: 'Not found' });
  const mergedImages = JSON.parse(current.images || '[]').concat(imageUrls);
  const linksJson = affiliate_links ? JSON.stringify(JSON.parse(affiliate_links)) : current.affiliate_links;
  await db.run('UPDATE products SET title=?, description=?, price=?, images=?, affiliate_links=? WHERE id=?', [
    title || current.title,
    description || current.description,
    price || current.price,
    JSON.stringify(mergedImages),
    linksJson,
    req.params.id
  ]);
  const updated = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  updated.images = JSON.parse(updated.images || '[]');
  updated.affiliate_links = JSON.parse(updated.affiliate_links || '{}');
  res.json(updated);
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

app.get('/r/:id', async (req, res) => {
  const { id } = req.params;
  const platform = req.query.platform || 'default';
  const product = await db.get('SELECT * FROM products WHERE id = ?', [id]);
  if (!product) return res.status(404).send('Product not found');
  const links = JSON.parse(product.affiliate_links || '{}');
  const target = links[platform] || links.default;
  await db.run('INSERT INTO clicks (product_id, platform, referer, ip, user_agent) VALUES (?,?,?,?,?)', [
    id,
    platform,
    req.get('referer') || null,
    req.ip,
    req.get('user-agent') || null
  ]);
  if (!target) return res.status(400).send('No affiliate link for that platform');
  res.redirect(target);
});

app.get('/api/clicks', requireAdmin, async (req, res) => {
  const rows = await db.all('SELECT * FROM clicks ORDER BY created_at DESC LIMIT 1000');
  res.json(rows);
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log('Server running on port', PORT));
