/**
 * Database Migration Runner
 * Executes SQL migrations in order
 */

import { readdir, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { query, transaction, closePool, healthCheck } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Migration record
 */
interface MigrationRecord {
  id: number;
  name: string;
  executed_at: Date;
}

/**
 * Ensure migrations table exists
 */
async function ensureMigrationsTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      executed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    )
  `);
}

/**
 * Get list of executed migrations
 */
async function getExecutedMigrations(): Promise<string[]> {
  const result = await query<MigrationRecord>('SELECT name FROM migrations ORDER BY id');
  return result.rows.map(row => row.name);
}

/**
 * Get pending migrations from migrations directory
 */
async function getPendingMigrations(executedMigrations: string[]): Promise<string[]> {
  const migrationsDir = join(__dirname, '../../../migrations');
  const files = await readdir(migrationsDir);

  return files
    .filter(f => f.endsWith('.sql'))
    .filter(f => !executedMigrations.includes(f))
    .sort(); // Ensure order by filename (001_, 002_, etc.)
}

/**
 * Execute a single migration
 */
async function executeMigration(migrationName: string): Promise<void> {
  const migrationsDir = join(__dirname, '../../../migrations');
  const migrationPath = join(migrationsDir, migrationName);
  const sql = await readFile(migrationPath, 'utf-8');

  await transaction(async (client) => {
    // Execute the migration SQL
    await client.query(sql);

    // Record the migration
    await client.query(
      'INSERT INTO migrations (name) VALUES ($1)',
      [migrationName]
    );
  });
}

/**
 * Run all pending migrations
 */
export async function runMigrations(): Promise<{
  executed: string[];
  skipped: string[];
  errors: Array<{ migration: string; error: string }>;
}> {
  const result = {
    executed: [] as string[],
    skipped: [] as string[],
    errors: [] as Array<{ migration: string; error: string }>,
  };

  try {
    // Check database connection
    const health = await healthCheck();
    if (!health.connected) {
      throw new Error(`Cannot connect to database: ${health.error}`);
    }

    // Ensure migrations table exists
    await ensureMigrationsTable();

    // Get executed and pending migrations
    const executedMigrations = await getExecutedMigrations();
    const pendingMigrations = await getPendingMigrations(executedMigrations);

    console.log(`Found ${executedMigrations.length} executed migrations`);
    console.log(`Found ${pendingMigrations.length} pending migrations`);

    // Execute pending migrations
    for (const migration of pendingMigrations) {
      console.log(`Executing migration: ${migration}`);
      try {
        await executeMigration(migration);
        result.executed.push(migration);
        console.log(`✓ ${migration} executed successfully`);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        result.errors.push({ migration, error: errorMessage });
        console.error(`✗ ${migration} failed: ${errorMessage}`);
        // Stop on first error
        break;
      }
    }

    // Mark already executed as skipped
    result.skipped = executedMigrations;

  } catch (error) {
    console.error('Migration runner error:', error);
    throw error;
  }

  return result;
}

/**
 * Rollback a migration (if rollback script exists)
 */
export async function rollbackMigration(migrationName: string): Promise<void> {
  const migrationsDir = join(__dirname, '../../../migrations');
  const rollbackName = migrationName.replace('.sql', '.rollback.sql');
  const rollbackPath = join(migrationsDir, rollbackName);

  try {
    const sql = await readFile(rollbackPath, 'utf-8');

    await transaction(async (client) => {
      // Execute the rollback SQL
      await client.query(sql);

      // Remove the migration record
      await client.query(
        'DELETE FROM migrations WHERE name = $1',
        [migrationName]
      );
    });

    console.log(`✓ Rolled back: ${migrationName}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`No rollback script found for ${migrationName}`);
    }
    throw error;
  }
}

/**
 * Get migration status
 */
export async function getMigrationStatus(): Promise<{
  executed: MigrationRecord[];
  pending: string[];
}> {
  await ensureMigrationsTable();

  const executedResult = await query<MigrationRecord>(
    'SELECT id, name, executed_at FROM migrations ORDER BY id'
  );
  const executedNames = executedResult.rows.map(r => r.name);
  const pending = await getPendingMigrations(executedNames);

  return {
    executed: executedResult.rows,
    pending,
  };
}

// CLI entry point
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0] || 'run';

  try {
    switch (command) {
      case 'run':
        console.log('Running migrations...\n');
        const result = await runMigrations();
        console.log('\nMigration Summary:');
        console.log(`  Executed: ${result.executed.length}`);
        console.log(`  Skipped:  ${result.skipped.length}`);
        console.log(`  Errors:   ${result.errors.length}`);
        if (result.errors.length > 0) {
          process.exit(1);
        }
        break;

      case 'status':
        console.log('Migration Status:\n');
        const status = await getMigrationStatus();
        console.log('Executed:');
        for (const m of status.executed) {
          console.log(`  ✓ ${m.name} (${m.executed_at.toISOString()})`);
        }
        console.log('\nPending:');
        for (const m of status.pending) {
          console.log(`  ○ ${m}`);
        }
        break;

      case 'rollback':
        const migrationName = args[1];
        if (!migrationName) {
          console.error('Usage: migrate rollback <migration_name>');
          process.exit(1);
        }
        await rollbackMigration(migrationName);
        break;

      default:
        console.error(`Unknown command: ${command}`);
        console.log('Usage: migrate [run|status|rollback <name>]');
        process.exit(1);
    }
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await closePool();
  }
}

// Run if executed directly
main();
