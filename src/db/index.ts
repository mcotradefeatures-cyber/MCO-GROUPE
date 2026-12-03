import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env.SQL_HOST;
    const isUnixSocket = Boolean(sqlHost && sqlHost.startsWith('/'));
    const isLocalHost = sqlHost === 'localhost' || sqlHost === '127.0.0.1';
    const parsedPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
    const sqlPort =
      Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 5432;
    const sslConfig = isUnixSocket
      ? false
      : process.env.SQL_SSL === 'true'
        ? { rejectUnauthorized: false }
        : process.env.SQL_SSL === 'false' || isLocalHost
          ? false
          : sqlHost
            ? { rejectUnauthorized: false }
            : false;

    global._postgresPool = new Pool({
      host: sqlHost,
      port: isUnixSocket ? undefined : sqlPort,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: sslConfig,
      max: 10,
      connectionTimeoutMillis: 25000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

let schemaReadyPromise: Promise<void> | null = null;

export async function ensureSchemaReady(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const check = await pool.query<{
        users_tbl: string | null;
        company_tbl: string | null;
        invoices_tbl: string | null;
        items_tbl: string | null;
      }>(
        `SELECT
          to_regclass('public.users') AS users_tbl,
          to_regclass('public.company_settings') AS company_tbl,
          to_regclass('public.invoices') AS invoices_tbl,
          to_regclass('public.invoice_items') AS items_tbl`
      );

      const row = check.rows[0];
      if (
        row?.users_tbl &&
        row?.company_tbl &&
        row?.invoices_tbl &&
        row?.items_tbl
      ) {
        return;
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS "users" (
          "id" serial PRIMARY KEY NOT NULL,
          "uid" text NOT NULL UNIQUE,
          "email" text NOT NULL,
          "display_name" text DEFAULT '',
          "created_at" timestamp DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS "company_settings" (
          "id" serial PRIMARY KEY NOT NULL,
          "user_id" integer NOT NULL UNIQUE REFERENCES "public"."users"("id") ON DELETE cascade,
          "name" text DEFAULT 'MCO GROUPE' NOT NULL,
          "tagline" text DEFAULT 'PRODUITS LOCAUX • LOGICIELS • MARKETING' NOT NULL,
          "phone" text DEFAULT '+261 34 00 000 00' NOT NULL,
          "email" text DEFAULT 'contact@mcogroupe.mg' NOT NULL,
          "website" text DEFAULT 'www.mcogroupe.mg' NOT NULL,
          "address" text DEFAULT 'Antananarivo, Madagascar' NOT NULL,
          "nif" text DEFAULT '' NOT NULL,
          "stat" text DEFAULT '' NOT NULL,
          "rcs" text DEFAULT '' NOT NULL,
          "bank_details" text DEFAULT '' NOT NULL,
          "footer_note" text DEFAULT 'MCO GROUPE — Produits locaux • Logiciels • Marketing' NOT NULL,
          "invoice_prefix" text DEFAULT 'FAC' NOT NULL,
          "default_currency" text DEFAULT 'Ar' NOT NULL,
          "default_tax" double precision DEFAULT 0 NOT NULL,
          "custom_logo_data_url" text DEFAULT '' NOT NULL,
          "updated_at" timestamp DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS "invoices" (
          "id" serial PRIMARY KEY NOT NULL,
          "user_id" integer NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
          "number" text NOT NULL,
          "status" text DEFAULT 'Payée' NOT NULL,
          "date" text NOT NULL,
          "due_date" text DEFAULT '' NOT NULL,
          "currency" text DEFAULT 'Ar' NOT NULL,
          "client_name" text DEFAULT '' NOT NULL,
          "client_phone" text DEFAULT '' NOT NULL,
          "client_email" text DEFAULT '' NOT NULL,
          "client_address" text DEFAULT '' NOT NULL,
          "discount" double precision DEFAULT 0 NOT NULL,
          "tax" double precision DEFAULT 0 NOT NULL,
          "notes" text DEFAULT '' NOT NULL,
          "created_at" timestamp DEFAULT now(),
          "updated_at" timestamp DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS "invoice_items" (
          "id" serial PRIMARY KEY NOT NULL,
          "invoice_id" integer NOT NULL REFERENCES "public"."invoices"("id") ON DELETE cascade,
          "sort_order" integer DEFAULT 0 NOT NULL,
          "description" text DEFAULT '' NOT NULL,
          "qty" double precision DEFAULT 1 NOT NULL,
          "price" double precision DEFAULT 0 NOT NULL
        );
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }

  return schemaReadyPromise;
}
