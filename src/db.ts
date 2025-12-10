import Database from 'better-sqlite3';
import bcrypt from 'bcrypt';
import path from 'path';

const dbPath = path.resolve(__dirname, '../database.sqlite');
const db = new Database(dbPath);

// Initialize Database
export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS prices (
      date TEXT PRIMARY KEY,
      price REAL,
      is_weekend INTEGER DEFAULT 0,
      modifier TEXT,
      is_blocked INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL
    );
  `);

  // Migration: Add is_blocked column if it doesn't exist
  try {
    db.exec('ALTER TABLE prices ADD COLUMN is_blocked INTEGER DEFAULT 0');
  } catch (error) {
    // Ignore error if column already exists
  }

  // Create default admin if not exists
  const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin');
  if (!admin) {
    const hash = bcrypt.hashSync('admin123', 10); // Default password, should be changed
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('admin', hash);
    console.log('Default admin user created (username: admin, password: admin123)');
  }
}

export default db;
