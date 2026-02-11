import Database from "better-sqlite3";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { existsSync, mkdirSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "../../data");

// Ensure data directory exists
if (!existsSync(dataDir)) {
  mkdirSync(dataDir, { recursive: true });
}

const dbPath = join(dataDir, "stores.db");
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    shop_domain TEXT NOT NULL UNIQUE,
    access_token TEXT NOT NULL,
    api_version TEXT DEFAULT '2024-01',
    is_primary INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sync_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_store_id INTEGER NOT NULL,
    target_store_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    status TEXT NOT NULL,
    message TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (source_store_id) REFERENCES stores(id) ON DELETE CASCADE,
    FOREIGN KEY (target_store_id) REFERENCES stores(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sync_logs_created ON sync_logs(created_at);
  CREATE INDEX IF NOT EXISTS idx_stores_domain ON stores(shop_domain);
`);

export interface Store {
  id: number;
  name: string;
  shop_domain: string;
  access_token: string;
  api_version: string;
  is_primary: number;
  created_at: string;
  updated_at: string;
}

export interface SyncLog {
  id: number;
  source_store_id: number;
  target_store_id: number;
  product_id: string;
  status: string;
  message: string | null;
  created_at: string;
}

// Store operations
export function getAllStores(): Store[] {
  return db.prepare("SELECT * FROM stores ORDER BY is_primary DESC, name ASC").all() as Store[];
}

export function getStoreById(id: number): Store | undefined {
  return db.prepare("SELECT * FROM stores WHERE id = ?").get(id) as Store | undefined;
}

export function getStoreByDomain(domain: string): Store | undefined {
  return db.prepare("SELECT * FROM stores WHERE shop_domain = ?").get(domain) as Store | undefined;
}

export function addStore(data: {
  name: string;
  shop_domain: string;
  access_token: string;
  api_version?: string;
  is_primary?: boolean;
}): Store {
  const stmt = db.prepare(`
    INSERT INTO stores (name, shop_domain, access_token, api_version, is_primary)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const result = stmt.run(
    data.name,
    data.shop_domain.replace(/^https?:\/\//, "").replace(/\/$/, ""),
    data.access_token,
    data.api_version || "2024-01",
    data.is_primary ? 1 : 0
  );
  
  return getStoreById(result.lastInsertRowid as number)!;
}

export function updateStore(id: number, data: Partial<Omit<Store, "id" | "created_at">>): Store | undefined {
  const fields: string[] = [];
  const values: unknown[] = [];
  
  if (data.name !== undefined) {
    fields.push("name = ?");
    values.push(data.name);
  }
  if (data.shop_domain !== undefined) {
    fields.push("shop_domain = ?");
    values.push(data.shop_domain);
  }
  if (data.access_token !== undefined) {
    fields.push("access_token = ?");
    values.push(data.access_token);
  }
  if (data.api_version !== undefined) {
    fields.push("api_version = ?");
    values.push(data.api_version);
  }
  if (data.is_primary !== undefined) {
    fields.push("is_primary = ?");
    values.push(data.is_primary);
  }
  
  if (fields.length === 0) return getStoreById(id);
  
  fields.push("updated_at = CURRENT_TIMESTAMP");
  values.push(id);
  
  db.prepare(`UPDATE stores SET ${fields.join(", ")} WHERE id = ?`).run(...values);
  return getStoreById(id);
}

export function deleteStore(id: number): boolean {
  const result = db.prepare("DELETE FROM stores WHERE id = ?").run(id);
  return result.changes > 0;
}

export function setPrimaryStore(id: number): void {
  db.exec("UPDATE stores SET is_primary = 0");
  db.prepare("UPDATE stores SET is_primary = 1 WHERE id = ?").run(id);
}

// Sync log operations
export function addSyncLog(data: {
  source_store_id: number;
  target_store_id: number;
  product_id: string;
  status: string;
  message?: string;
}): SyncLog {
  const stmt = db.prepare(`
    INSERT INTO sync_logs (source_store_id, target_store_id, product_id, status, message)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const result = stmt.run(
    data.source_store_id,
    data.target_store_id,
    data.product_id,
    data.status,
    data.message || null
  );
  
  return db.prepare("SELECT * FROM sync_logs WHERE id = ?").get(result.lastInsertRowid) as SyncLog;
}

export function getRecentSyncLogs(limit = 50): SyncLog[] {
  return db.prepare(`
    SELECT * FROM sync_logs 
    ORDER BY created_at DESC 
    LIMIT ?
  `).all(limit) as SyncLog[];
}

export default db;
