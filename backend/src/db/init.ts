import fs from 'node:fs/promises';
import path from 'node:path';
import { Database } from './pool';

export async function initializeDatabase(db: Database): Promise<void> {
  const dbDir = path.resolve(__dirname, '../../db');
  const schemaSql = await fs.readFile(path.join(dbDir, 'schema.sql'), 'utf-8');
  const seedSql = await fs.readFile(path.join(dbDir, 'seed.sql'), 'utf-8');

  await db.query(schemaSql);
  await db.query(seedSql);
}
