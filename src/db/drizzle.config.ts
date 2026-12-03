import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;

if (!sqlHost) {
  throw new Error('SQL_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SQL_DB_NAME must be set in environment variables.');
}
if (!user) {
  throw new Error('SQL_ADMIN_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

const isUnixSocket = sqlHost.startsWith('/');
const isLocalHost = sqlHost === 'localhost' || sqlHost === '127.0.0.1';
const parsedPort = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432;
const sqlPort =
  Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 5432;
const ssl = isUnixSocket
  ? false
  : process.env.SQL_SSL === 'true'
    ? { rejectUnauthorized: false }
    : process.env.SQL_SSL === 'false' || isLocalHost
      ? false
      : { rejectUnauthorized: false };

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    port: isUnixSocket ? undefined : sqlPort,
    user: user,
    password: password,
    database: sqlDbName,
    ssl,
  },
  verbose: true,
});
