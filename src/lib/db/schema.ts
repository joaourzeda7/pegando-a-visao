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
  aiPaused: integer("ai_paused").notNull().default(0),
  lastContactAt: integer("last_contact_at"),
  followUpStep: integer("follow_up_step").notNull().default(0),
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

export const whatsappMessages = sqliteTable("whatsapp_messages", {
  id: text("id").primaryKey(),
  leadId: text("lead_id").references(() => leads.id, { onDelete: "set null" }),
  remotePhone: text("remote_phone").notNull(),
  direction: text("direction").notNull(), // 'inbound' | 'outbound'
  sender: text("sender").notNull(), // 'lead' | 'human' | 'agent'
  content: text("content").notNull(),
  status: text("status").notNull().default("sent"), // 'sent' | 'delivered' | 'failed'
  providerMessageId: text("provider_message_id"),
  createdAt: integer("created_at").notNull(),
});

export const agentRules = sqliteTable("agent_rules", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  triggerIntent: text("trigger_intent").notNull(),
  responseGuide: text("response_guide").notNull(),
  nextStatus: text("next_status"), // optional LeadStatus
  pauseAfterReply: integer("pause_after_reply").notNull().default(0),
  firstReplyOnly: integer("first_reply_only").notNull().default(0),
  priority: integer("priority").notNull().default(0),
  enabled: integer("enabled").notNull().default(1),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const outreachQueue = sqliteTable("outreach_queue", {
  id: text("id").primaryKey(),
  leadId: text("lead_id")
    .notNull()
    .references(() => leads.id, { onDelete: "cascade" }),
  step: integer("step").notNull().default(0), // 0 = initial, 1 = D+1, 2 = D+3, 3 = D+7
  message: text("message").notNull(),
  status: text("status").notNull().default("pending"), // 'pending' | 'sent' | 'failed' | 'cancelled'
  scheduledFor: integer("scheduled_for").notNull(),
  sentAt: integer("sent_at"),
  error: text("error"),
  createdAt: integer("created_at").notNull(),
});

export type LeadRow = typeof leads.$inferSelect;
export type LeadHistoryRow = typeof leadHistory.$inferSelect;
export type WhatsappMessageRow = typeof whatsappMessages.$inferSelect;
export type AgentRuleRow = typeof agentRules.$inferSelect;
export type OutreachQueueRow = typeof outreachQueue.$inferSelect;
