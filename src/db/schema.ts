import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const companySettings = pgTable('company_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  name: text('name').notNull().default('MCO GROUPE'),
  tagline: text('tagline')
    .notNull()
    .default('PRODUITS LOCAUX • LOGICIELS • MARKETING'),
  phone: text('phone').notNull().default('+261 34 00 000 00'),
  email: text('email').notNull().default('contact@mcogroupe.mg'),
  website: text('website').notNull().default('www.mcogroupe.mg'),
  address: text('address').notNull().default('Antananarivo, Madagascar'),
  nif: text('nif').notNull().default(''),
  stat: text('stat').notNull().default(''),
  rcs: text('rcs').notNull().default(''),
  bankDetails: text('bank_details').notNull().default(''),
  footerNote: text('footer_note')
    .notNull()
    .default('MCO GROUPE — Produits locaux • Logiciels • Marketing'),
  invoicePrefix: text('invoice_prefix').notNull().default('FAC'),
  defaultCurrency: text('default_currency').notNull().default('Ar'),
  defaultTax: doublePrecision('default_tax').notNull().default(0),
  customLogoDataUrl: text('custom_logo_data_url').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  number: text('number').notNull(),
  status: text('status').notNull().default('Payée'),
  date: text('date').notNull(),
  dueDate: text('due_date').notNull().default(''),
  currency: text('currency').notNull().default('Ar'),
  clientName: text('client_name').notNull().default(''),
  clientPhone: text('client_phone').notNull().default(''),
  clientEmail: text('client_email').notNull().default(''),
  clientAddress: text('client_address').notNull().default(''),
  discount: doublePrecision('discount').notNull().default(0),
  tax: doublePrecision('tax').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const invoiceItems = pgTable('invoice_items', {
  id: serial('id').primaryKey(),
  invoiceId: integer('invoice_id')
    .references(() => invoices.id, { onDelete: 'cascade' })
    .notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  description: text('description').notNull().default(''),
  qty: doublePrecision('qty').notNull().default(1),
  price: doublePrecision('price').notNull().default(0),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  companySettings: one(companySettings, {
    fields: [users.id],
    references: [companySettings.userId],
  }),
  invoices: many(invoices),
}));

export const companySettingsRelations = relations(companySettings, ({ one }) => ({
  user: one(users, {
    fields: [companySettings.userId],
    references: [users.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  user: one(users, {
    fields: [invoices.userId],
    references: [users.id],
  }),
  items: many(invoiceItems),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceItems.invoiceId],
    references: [invoices.id],
  }),
}));
