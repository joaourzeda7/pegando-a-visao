import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const leads = sqliteTable("leads", {
  id: text("id").primaryKey(),
  placeId: text("place_id").notNull().unique(),
  name: text("name").notNull(),
  niche: text("niche").notNull(),
  city: text("city").notNull(),
  address: text("address"),
  phone: text("phone"),
  website: text("website"),
  webPresence: text("web_presence").notNull(), // 'no_site' | 'social_only' | 'has_site'
  webPresenceLabel: text("web_presence_label").notNull(),
  rating: real("rating"),
  userRatingCount: integer("user_rating_count"),
  googleMapsUri: text("google_maps_uri"),
  status: text("status").notNull().default("novo"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const leadHistory = sqliteTable("lead_history", {
  id: text("id").primaryKey(),
  leadId: text("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // 'created' | 'status_change' | 'note' | 'whatsapp'
  content: text("content").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const apiUsage = sqliteTable("api_usage", {
  id: text("id").primaryKey(),
  month: text("month").notNull(), // 'YYYY-MM'
  endpoint: text("endpoint").notNull(),
  query: text("query").notNull(),
  resultsCount: integer("results_count").notNull().default(0),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export type LeadRow = typeof leads.$inferSelect;
export type LeadHistoryRow = typeof leadHistory.$inferSelect;
