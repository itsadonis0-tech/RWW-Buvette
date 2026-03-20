const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'buvette.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    emoji TEXT DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    note TEXT DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Seed data if database is empty
function seed() {
  const count = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  if (count > 0) return;

  // Default password: rww2026
  const hash = bcrypt.hashSync('rww2026', 10);
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('password_hash', hash);

  const insertCat = db.prepare('INSERT INTO categories (name, emoji, sort_order) VALUES (?, ?, ?)');
  const insertProd = db.prepare('INSERT INTO products (category_id, name, price, note, sort_order) VALUES (?, ?, ?, ?, ?)');

  const seedData = db.transaction(() => {
    const categories = [
      { name: 'Fût', emoji: '🍺', products: [
        { name: 'Jupiler 25cl', price: 2.00 },
        { name: 'Jupiler 33cl', price: 2.50 },
        { name: 'Jupiler 50cl', price: 4.00 },
        { name: 'Jupiler 1,5L', price: 11.00 },
        { name: 'Leffe Blonde', price: 4.00 },
        { name: 'Triple Karmeliet', price: 4.00 },
        { name: 'Blanche', price: 2.50 },
        { name: 'Kriek', price: 2.50 },
        { name: '+ sirop', price: 0.50, note: '' },
      ]},
      { name: 'Alcool', emoji: '🍾', products: [
        { name: 'Orval', price: 5.00 },
        { name: 'Chimay', price: 4.00 },
        { name: 'Lindemans Pêcheresse', price: 2.50 },
        { name: 'Hoegaarden Rosée', price: 2.50 },
        { name: 'Corona', price: 3.00 },
        { name: 'Carlsberg', price: 2.50 },
        { name: 'Chouffe', price: 4.00 },
        { name: 'Leffe Brune', price: 4.00 },
        { name: 'Westmalle', price: 4.00 },
        { name: 'Duvel', price: 4.00 },
      ]},
      { name: 'Sans Alcool', emoji: '🚫', products: [
        { name: 'Jupiler 0%', price: 2.50 },
        { name: 'Corona 0%', price: 3.50 },
        { name: 'Chouffe 0%', price: 4.50 },
        { name: 'Leffe Blonde 0%', price: 4.50 },
      ]},
      { name: 'Softs', emoji: '🥤', products: [
        { name: 'Cola', price: 2.00 },
        { name: 'Cola Zero', price: 2.00 },
        { name: 'Fanta', price: 2.00 },
        { name: 'Sprite', price: 2.00 },
        { name: 'Lipton', price: 2.00 },
        { name: 'Oasis', price: 3.00 },
        { name: 'Schweppes', price: 3.00 },
        { name: 'Cecemel', price: 3.00 },
        { name: 'Tropico', price: 3.00 },
        { name: 'Aquarius (petit)', price: 3.00 },
        { name: 'Aquarius (grand)', price: 3.50 },
        { name: 'Eau Spa', price: 2.00 },
        { name: 'Eau plate', price: 1.50 },
        { name: 'AA Drink', price: 3.50 },
        { name: 'Red Bull', price: 3.50 },
      ]},
      { name: 'Chaudes', emoji: '☕', products: [
        { name: 'Café', price: 2.50 },
        { name: 'Cappuccino', price: 3.00 },
        { name: 'Latte Macchiato', price: 3.50 },
        { name: 'Thé', price: 2.50 },
        { name: 'Cecemel', price: 3.00 },
        { name: 'Cecemel + crème', price: 3.50 },
        { name: 'Expresso', price: 2.50 },
        { name: 'Expresso double', price: 4.00 },
        { name: 'Soupe', price: 2.50 },
      ]},
      { name: 'Vins & Co', emoji: '🍷', products: [
        { name: 'Vin (verre)', price: 3.00 },
        { name: 'Vin (bouteille)', price: 18.00 },
        { name: 'Casa (verre)', price: 5.00 },
        { name: 'Casa (bouteille)', price: 25.00 },
        { name: 'Jack + soft', price: 5.00 },
        { name: 'Vodka + soft', price: 5.00 },
        { name: 'Vodka + Red Bull', price: 6.00 },
      ]},
      { name: 'Snacks', emoji: '🍫', products: [
        { name: 'Chips', price: 1.50 },
        { name: 'Mars', price: 1.50 },
        { name: 'Twix', price: 1.50 },
        { name: 'Bounty', price: 1.50 },
        { name: "M&M's", price: 1.50 },
        { name: 'Leo', price: 1.50 },
        { name: 'Snickers', price: 1.50 },
        { name: 'Bonbon', price: 1.50 },
        { name: 'Gaufre sucre', price: 2.00 },
        { name: 'Gaufre cacao', price: 2.50 },
        { name: 'Aïki', price: 3.50 },
      ]},
      { name: 'Restauration', emoji: '🍔', products: [
        { name: 'Croques', price: 4.00 },
        { name: 'Croques double', price: 7.50 },
        { name: 'Portion fromage', price: 5.00 },
        { name: 'Portion mix', price: 10.00 },
        { name: 'Bolo', price: 14.00 },
        { name: 'Bolo kids', price: 8.00 },
        { name: 'Sandwich Américain', price: 4.00 },
        { name: 'Sandwich Thon Mayo', price: 4.00 },
        { name: 'Sandwich Thon Piquant', price: 4.00 },
        { name: 'Sandwich Club', price: 4.00 },
        { name: 'Sandwich Poulet Andalous', price: 4.00 },
        { name: 'Sandwich Poulet Samouraï', price: 4.00 },
        { name: 'Sandwich Poulet Curry', price: 4.00 },
        { name: 'Sandwich Fromage', price: 4.00 },
      ]},
      { name: 'Glaces', emoji: '🍦', products: [
        { name: 'Magnum', price: 3.50 },
        { name: 'Bomba', price: 3.00 },
        { name: 'IJsboerke JS Bomb', price: 2.00 },
        { name: 'IJsboerke Frisco', price: 2.50 },
        { name: 'Solero', price: 3.50 },
      ]},
    ];

    categories.forEach((cat, catIdx) => {
      const result = insertCat.run(cat.name, cat.emoji, catIdx);
      const catId = result.lastInsertRowid;
      cat.products.forEach((prod, prodIdx) => {
        insertProd.run(catId, prod.name, prod.price, prod.note || '', prodIdx);
      });
    });
  });

  seedData();
}

seed();

module.exports = db;
