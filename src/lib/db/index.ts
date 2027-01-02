import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

let clientInstance: Client | null = null;
let dbInstance: LibSQLDatabase<typeof schema> | null = null;
let initPromise: Promise<void> | null = null;

function getClient(): Client {
  if (!clientInstance) {
    const defaultLocalUrl =
      process.env.VERCEL === "1"
        ? "file:/tmp/pegandoavisao.db"
        : "file:./data/pegandoavisao.db";
    const url = process.env.DATABASE_URL?.trim() || defaultLocalUrl;
    const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;
    clientInstance = createClient({ url, authToken });
  }
  return clientInstance;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  if (!dbInstance) {
    dbInstance = drizzle(getClient(), { schema });
  }
  return dbInstance;
}

export async function ensureDbInitialized(): Promise<LibSQLDatabase<typeof schema>> {
  const client = getClient();
  if (!initPromise) {
    initPromise = (async () => {
      await client.execute(`
        CREATE TABLE IF NOT EXISTS leads (
          id TEXT PRIMARY KEY,
          place_id TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          niche TEXT NOT NULL,
          city TEXT NOT NULL,
          address TEXT,
          phone TEXT,
          website TEXT,
          web_presence TEXT NOT NULL,
          web_presence_label TEXT NOT NULL,
          rating REAL,
          user_rating_count INTEGER,
          google_maps_uri TEXT,
          status TEXT NOT NULL DEFAULT 'novo',
          notes TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS lead_history (
          id TEXT PRIMARY KEY,
          lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
          type TEXT NOT NULL,
          content TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_lead_history_lead_id ON lead_history(lead_id);
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS api_usage (
          id TEXT PRIMARY KEY,
          month TEXT NOT NULL,
          endpoint TEXT NOT NULL,
          query TEXT NOT NULL,
          results_count INTEGER NOT NULL DEFAULT 0,
          estimated_cost_usd REAL NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_api_usage_month ON api_usage(month);
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      // Safe migrations for new columns on existing leads table
      const leadMigrations = [
        "ALTER TABLE leads ADD COLUMN ai_paused INTEGER NOT NULL DEFAULT 0;",
        "ALTER TABLE leads ADD COLUMN last_contact_at INTEGER;",
        "ALTER TABLE leads ADD COLUMN follow_up_step INTEGER NOT NULL DEFAULT 0;",
      ];
      for (const sql of leadMigrations) {
        try {
          await client.execute(sql);
        } catch {
          // Column already exists
        }
      }
      await client.execute(`
        CREATE TABLE IF NOT EXISTS whatsapp_messages (
          id TEXT PRIMARY KEY,
          lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
          remote_phone TEXT NOT NULL,
          direction TEXT NOT NULL,
          sender TEXT NOT NULL,
          content TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'sent',
          provider_message_id TEXT,
          created_at INTEGER NOT NULL
        );
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_wa_messages_lead_id ON whatsapp_messages(lead_id);
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_wa_messages_phone ON whatsapp_messages(remote_phone);
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS agent_rules (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          trigger_intent TEXT NOT NULL,
          response_guide TEXT NOT NULL,
          next_status TEXT,
          pause_after_reply INTEGER NOT NULL DEFAULT 0,
          first_reply_only INTEGER NOT NULL DEFAULT 0,
          priority INTEGER NOT NULL DEFAULT 0,
          enabled INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      try {
        await client.execute(
          "ALTER TABLE agent_rules ADD COLUMN first_reply_only INTEGER NOT NULL DEFAULT 0;"
        );
      } catch {
        // Column already exists
      }
      await client.execute(`
        CREATE TABLE IF NOT EXISTS outreach_queue (
          id TEXT PRIMARY KEY,
          lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
          step INTEGER NOT NULL DEFAULT 0,
          message TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          scheduled_for INTEGER NOT NULL,
          sent_at INTEGER,
          error TEXT,
          created_at INTEGER NOT NULL
        );
      `);
      await client.execute(`
        CREATE INDEX IF NOT EXISTS idx_outreach_status_sched ON outreach_queue(status, scheduled_for);
      `);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return getDb();
}
