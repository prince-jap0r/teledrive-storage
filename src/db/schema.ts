import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
export const shares = pgTable("shares", {
  id: text().primaryKey(),
  name: text().notNull(),
  data: text().notNull(),
  expires: timestamp().notNull(),
});
