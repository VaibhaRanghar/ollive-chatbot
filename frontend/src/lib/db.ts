import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://ollive:ollive_dev@localhost:5432/ollive',
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[Frontend DB] Unexpected error:', err);
});

export async function query(text: string, params?: any[]) {
  return pool.query(text, params);
}

export default pool;
