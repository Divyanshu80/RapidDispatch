import fs from 'node:fs/promises';
import path from 'node:path';
import { DataType, newDb } from 'pg-mem';
import { Pool, QueryResult, QueryResultRow } from 'pg';
import { Database, PgDatabase, Queryable } from '../../src/db/pool';
import { initializeDatabase } from '../../src/db/init';

class PgMemDatabase implements Database {
  private readonly pool: Pool;
  private txMutex: Promise<void> = Promise.resolve();

  constructor(pool: Pool) {
    this.pool = pool;
  }

  private normalizeSql(sql: string): string {
    return sql
      .replace(/WHERE\s+is_active\s*=\s*TRUE/gi, (match, offset, full) => {
        const prefix = full.slice(Math.max(0, offset - 80), offset);
        return /CREATE\s+INDEX/i.test(prefix) ? '' : match;
      })
      .replace(/FOR\s+UPDATE\s+SKIP\s+LOCKED/gi, '')
      .replace(/FOR\s+UPDATE/gi, '')
      .replace(/::date/gi, '')
      .replace(/EXTRACT\s*\(\s*EPOCH\s+FROM\s*\(([^)]+)\)\s*\)/gi, '0');
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(this.normalizeSql(text), params);
  }

  async withTransaction<T>(fn: (client: Queryable) => Promise<T>): Promise<T> {
    const previousTx = this.txMutex;
    const deferred = createDeferred();
    this.txMutex = deferred.promise;
    await previousTx;

    const client = await this.pool.connect();
    const wrappedClient: Queryable = {
      query: <R extends QueryResultRow = QueryResultRow>(
        text: string,
        params?: unknown[]
      ) => client.query<R>(this.normalizeSql(text), params)
    };

    try {
      await client.query('BEGIN');
      const result = await fn(wrappedClient);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
      deferred.resolve();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

function createDeferred(): { promise: Promise<void>; resolve: () => void } {
  const holder: { resolve?: () => void } = {};
  const promise = new Promise<void>((res) => {
    Object.assign(holder, { resolve: res });
  });
  return {
    promise,
    resolve: () => holder.resolve?.()
  };
}

export async function createTestDatabase(): Promise<{
  readonly db: Database;
  readonly reset: () => Promise<void>;
  readonly isRealPostgres: boolean;
}> {
  const realUrl = process.env.TEST_DATABASE_URL;

  if (realUrl) {
    const db = new PgDatabase(realUrl);
    await initializeDatabase(db);
    return {
      db,
      isRealPostgres: true,
      reset: async () => {
        await db.query('TRUNCATE booking_status_history, bookings, ambulances CASCADE');
        const dbDir = path.resolve(__dirname, '../../db');
        const seedSql = await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf-8');
        await db.query(seedSql);
      }
    };
  }

  const mem = newDb({ autoCreateForeignKeyIndices: true });

  mem.public.registerFunction({
    name: 'radians',
    args: [DataType.float],
    returns: DataType.float,
    implementation: (deg: number) => (deg * Math.PI) / 180
  });
  mem.public.registerFunction({
    name: 'sin',
    args: [DataType.float],
    returns: DataType.float,
    implementation: (x: number) => Math.sin(x)
  });
  mem.public.registerFunction({
    name: 'cos',
    args: [DataType.float],
    returns: DataType.float,
    implementation: (x: number) => Math.cos(x)
  });
  mem.public.registerFunction({
    name: 'asin',
    args: [DataType.float],
    returns: DataType.float,
    implementation: (x: number) => Math.asin(x)
  });
  mem.public.registerFunction({
    name: 'sqrt',
    args: [DataType.float],
    returns: DataType.float,
    implementation: (x: number) => Math.sqrt(x)
  });
  mem.public.registerFunction({
    name: 'power',
    args: [DataType.float, DataType.float],
    returns: DataType.float,
    implementation: (base: number, exp: number) => Math.pow(base, exp)
  });
  mem.public.registerFunction({
    name: 'least',
    args: [DataType.float, DataType.float],
    returns: DataType.float,
    implementation: (a: number, b: number) => Math.min(a, b)
  });

  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool() as unknown as Pool;
  const db = new PgMemDatabase(pool);
  await initializeDatabase(db);

  return {
    db,
    isRealPostgres: false,
    reset: async () => {
      await db.query('DELETE FROM booking_status_history');
      await db.query('DELETE FROM bookings');
      await db.query('DELETE FROM ambulances');
      const dbDir = path.resolve(__dirname, '../../db');
      const seedSql = await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf-8');
      await db.query(seedSql);
    }
  };
}
