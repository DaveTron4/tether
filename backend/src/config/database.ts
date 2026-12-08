import pg from 'pg';

// Hosted databases (Render, Railway, Neon...) give a single DATABASE_URL.
// Local development uses the individual PG* variables (same ones docker-compose uses).
// Set PGSSL=true when the database requires SSL (most hosted ones do).
const ssl = process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false;

const config: pg.PoolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL, ssl }
  : {
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      host: process.env.PGHOST,
      port: parseInt(process.env.PGPORT || '5432'),
      database: process.env.PGDATABASE,
      ssl,
    };

export const pool = new pg.Pool(config);
