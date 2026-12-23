import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const pathways = sqliteTable("pathways", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  condition: text("condition").notNull(),
  version: integer("version").notNull().default(1),
  content: text("content", { mode: "json" }).$type<{ steps: string[] }>().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});