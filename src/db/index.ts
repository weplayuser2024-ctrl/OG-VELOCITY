import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _postgresPoolStats:
    | {
        errors: number;
        lastError: string | null;
        lastErrorAt: string | null;
        maxConnections: number;
        statementTimeoutMs: number;
        sslEnabled: boolean;
        usingDatabaseUrl: boolean;
      }
    | undefined;
}

function buildPoolConfig(): {
  config: PoolConfig;
  maxConnections: number;
  statementTimeoutMs: number;
  sslEnabled: boolean;
  usingDatabaseUrl: boolean;
} {
  const isProd = process.env.NODE_ENV === 'production';
  const defaultMax = isProd ? 25 : 12;
  const maxConnections = Math.max(4, Math.min(100, Number(process.env.PG_POOL_MAX || defaultMax)));
  const idleTimeoutMillis = Math.max(5_000, Math.min(120_000, Number(process.env.PG_IDLE_TIMEOUT_MS || (isProd ? 30_000 : 10_000))));
  const connectionTimeoutMillis = Math.max(3_000, Math.min(30_000, Number(process.env.PG_CONNECT_TIMEOUT_MS || 15_000)));
  const statementTimeoutMs = Math.max(2_000, Math.min(60_000, Number(process.env.PG_STATEMENT_TIMEOUT_MS || 15_000)));

  const sslMode = String(process.env.PG_SSL || '').trim().toLowerCase();
  const ssl =
    sslMode === 'require' || sslMode === 'verify-full'
      ? { rejectUnauthorized: true }
      : sslMode === 'no-verify'
        ? { rejectUnauthorized: false }
        : undefined;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const usingDatabaseUrl = Boolean(databaseUrl && !/^MY_|^YOUR_|^EXAMPLE_/i.test(databaseUrl));

  const base: PoolConfig = usingDatabaseUrl
    ? { connectionString: databaseUrl }
    : {
        host: process.env.SQL_HOST,
        port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
      };

  const config: PoolConfig = {
    ...base,
    ...(ssl ? { ssl } : {}),
    max: maxConnections,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    allowExitOnIdle: !isProd,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    statement_timeout: statementTimeoutMs,
    idle_in_transaction_session_timeout: Math.max(15_000, statementTimeoutMs * 2),
    application_name: process.env.PG_APP_NAME || 'zayro-api',
  };

  return {
    config,
    maxConnections,
    statementTimeoutMs,
    sslEnabled: Boolean(ssl),
    usingDatabaseUrl,
  };
}

const TRANSIENT_PG_CODES = new Set([
  '08000',
  '08003',
  '08006',
  '57P01',
  '57P02',
  '57P03',
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
]);

export function isTransientPgConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; cause?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  if (code && TRANSIENT_PG_CODES.has(code)) return true;
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  if (
    msg.includes('connection terminated') ||
    msg.includes('terminating connection') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('server closed the connection unexpectedly') ||
    msg.includes('socket hang up') ||
    msg.includes('econnreset') ||
    msg.includes('cannot use a pool after calling end')
  ) {
    return true;
  }
  if (e.cause && e.cause !== err) {
    return isTransientPgConnectionError(e.cause);
  }
  return false;
}

export async function withPgRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 2,
  delayMs = 350
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientPgConnectionError(err)) {
        throw err;
      }
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    const built = buildPoolConfig();
    global._postgresPoolStats = {
      errors: 0,
      lastError: null,
      lastErrorAt: null,
      maxConnections: built.maxConnections,
      statementTimeoutMs: built.statementTimeoutMs,
      sslEnabled: built.sslEnabled,
      usingDatabaseUrl: built.usingDatabaseUrl,
    };
    global._postgresPool = new Pool(built.config);

    global._postgresPool.on('error', (err) => {
      if (global._postgresPoolStats) {
        global._postgresPoolStats.errors += 1;
        global._postgresPoolStats.lastError = err instanceof Error ? err.message : String(err);
        global._postgresPoolStats.lastErrorAt = new Date().toISOString();
      }
      if (!isTransientPgConnectionError(err)) {
        console.error('Unexpected error on idle PostgreSQL pool client:', err);
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export { pool };
export const db = drizzle(pool, { schema });

export function getDbPoolHealth() {
  const stats = global._postgresPoolStats;
  return {
    poolTotal: pool.totalCount,
    poolIdle: pool.idleCount,
    poolWaiting: pool.waitingCount,
    poolMax: stats?.maxConnections ?? 12,
    statementTimeoutMs: stats?.statementTimeoutMs ?? 15000,
    sslEnabled: stats?.sslEnabled ?? false,
    usingDatabaseUrl: stats?.usingDatabaseUrl ?? false,
    poolErrors: stats?.errors ?? 0,
    lastPoolError: stats?.lastError ?? null,
    lastPoolErrorAt: stats?.lastErrorAt ?? null,
  };
}

/**
 * Checks whether `public.<tableName>` already exists using read-only `to_regclass`.
 * Only runs DDL if missing, using `SQL_ADMIN_USER` when configured (for Cloud SQL
 * least-privilege runtime roles that do not have CREATE on schema public).
 */
export async function ensureTableWithAdminFallback(
  tableName: string,
  ddlSql: string
): Promise<boolean> {
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, '');
  if (!safeTable) return false;

  const regRes = await pool.query<{ tbl: string | null }>(
    `SELECT to_regclass($1) AS tbl`,
    [`public.${safeTable}`]
  );
  if (regRes.rows[0]?.tbl) {
    return true;
  }

  const hasAdminCreds = Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_DB_NAME &&
      process.env.SQL_ADMIN_USER &&
      process.env.SQL_ADMIN_PASSWORD
  );

  if (hasAdminCreds) {
    const adminPool = new Pool({
      host: process.env.SQL_HOST,
      port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
      user: process.env.SQL_ADMIN_USER,
      password: process.env.SQL_ADMIN_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 1,
      connectionTimeoutMillis: 15_000,
    });
    try {
      await adminPool.query(ddlSql);
      const appRole = (process.env.SQL_USER || '').replace(/[^a-zA-Z0-9_]/g, '');
      const adminRole = (process.env.SQL_ADMIN_USER || '').replace(/[^a-zA-Z0-9_]/g, '');
      if (appRole && appRole !== adminRole) {
        await adminPool
          .query(`GRANT USAGE ON SCHEMA public TO "${appRole}";`)
          .catch(() => {});
        await adminPool
          .query(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."${safeTable}" TO "${appRole}";`)
          .catch(() => {});
        await adminPool
          .query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${appRole}";`)
          .catch(() => {});
      }
      return true;
    } finally {
      await adminPool.end().catch(() => {});
    }
  }

  await pool.query(ddlSql);
  return true;
}

