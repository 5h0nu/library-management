import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const host = process.env.DB_HOST || 'localhost';
const port = Number(process.env.DB_PORT || 3306);
const sslEnv = String(process.env.DB_SSL || '').toLowerCase();
const useSsl =
  sslEnv === 'true' ||
  (sslEnv !== 'false' &&
    (host.endsWith('.tidbcloud.com') || port === 4000 || port === 25060));

const sslOptions = useSsl
  ? {
      minVersion: 'TLSv1.2' as const,
      rejectUnauthorized: true,
    }
  : undefined;

export const dbConfig = {
  host,
  port,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'libraverse_db',
  ssl: sslOptions,
};

export async function ensureDatabaseExists(): Promise<void> {
  const conn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    ssl: dbConfig.ssl,
  });
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conn.end();
  }
}

export const pool = mysql.createPool({
  host: dbConfig.host,
  port: dbConfig.port,
  user: dbConfig.user,
  password: dbConfig.password,
  database: dbConfig.database,
  ssl: dbConfig.ssl,
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  namedPlaceholders: false,
});
