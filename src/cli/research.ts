#!/usr/bin/env node
/**
 * Investment Research CLI
 *
 * Command-line interface for running investment research
 *
 * Usage:
 *   npm run research NVDA
 *   npm run research nvidia
 *   npm run research semiconductors
 */

import { Command } from 'commander';
import { config } from 'dotenv';
import {
  initializeSDK,
  shutdownSDK,
  SDK_VERSION,
  ARCHITECTURE_VERSION,
  getDefaultPromptLoader,
  runMigrations,
  getMigrationStatus,
  getPipelineOrchestrator,
  getReportGenerator,
  startServer,
} from '../index.js';
import type { PipelineType } from '../types/pipeline.js';

// Load environment variables
config();

const program = new Command();

program
  .name('research')
  .description('Investment Research SDK CLI')
  .version(SDK_VERSION);

/**
 * Main research command
 */
program
  .command('run <query>')
  .description('Run investment research on a symbol, company, sector, or theme')
  .option('-p, --pipeline <type>', 'Pipeline type (STOCK, SECTOR, THEME, MACRO, COMPARISON)', 'STOCK')
  .option('-v, --verbose', 'Enable verbose output')
  .option('--dry-run', 'Show what would be done without running')
  .action(async (query: string, options) => {
    console.log('Investment Research SDK');
    console.log('=======================');
    console.log(`Query: ${query}`);
    console.log(`Pipeline: ${options.pipeline}`);
    console.log(`Version: ${SDK_VERSION}`);
    console.log(`Architecture: Accuracy v${ARCHITECTURE_VERSION.accuracy}, Checkpointing v${ARCHITECTURE_VERSION.checkpointing}`);
    console.log('');

    if (options.dryRun) {
      console.log('[DRY RUN] Would run the following:');
      console.log(`  - Intent classification (IC-00, IC-01)`);
      console.log(`  - SEC-PRIME Foundation (Phase -1)`);
      console.log(`  - Research agents R01-R12 (Phase 1)`);
      console.log(`  - VX Triple-Lock Verification (Phase 1.5)`);
      console.log(`  - Analysis agents P01-P05, V01-V04 (Phase 2)`);
      console.log(`  - Narrative agents N01-N04 (Phase 2.7-2.8)`);
      console.log(`  - Debate agents D01-D07 (Phase 3)`);
      console.log(`  - Triple Gate CM + AV + VH (Phase 4)`);
      console.log(`  - Report Generation (Phase 5)`);
      console.log(`  - Memory Storage (Phase 6)`);
      return;
    }

    try {
      // Initialize SDK
      console.log('Initializing SDK...');
      const { promptLoader, dbConnected } = await initializeSDK({
        verbose: options.verbose,
      });

      console.log(`Prompt loader ready`);
      console.log(`Database: ${dbConnected ? 'Connected' : 'Not available'}`);

      // Get prompt stats
      const stats = await promptLoader.getPromptStats();
      console.log(`Loaded ${stats.totalPrompts} agent prompts`);
      console.log('');

      // Get orchestrator and start pipeline
      const orchestrator = getPipelineOrchestrator();
      const pipeline = options.pipeline.toUpperCase() as PipelineType;

      console.log(`Starting ${pipeline} pipeline for: ${query}`);
      console.log('─'.repeat(50));
      console.log('');

      // Start the pipeline
      const context = await orchestrator.startPipeline(pipeline, query.toUpperCase());
      console.log(`Session ID: ${context.sessionId}`);
      console.log(`Symbol: ${context.symbol}`);
      console.log('');

      // Run through all phases
      console.log('Running pipeline phases...');
      await orchestrator.runAllPhases(context.sessionId);

      // Generate report
      console.log('');
      console.log('Generating report...');
      const reportGenerator = getReportGenerator();
      const { ascii, portable } = await reportGenerator.generateReport(context, { saveToFile: true });

      console.log('');
      console.log('Report generated:');
      console.log(`  ASCII: ${ascii.filePath}`);
      console.log(`  Portable: ${portable.filePath}`);
      console.log(`  Word count: ${ascii.totalWordCount}`);
      console.log(`  Line count: ${ascii.totalLineCount}`);
      console.log(`  Citations: ${ascii.citationCount}`);
      console.log(`  Grade: ${ascii.qualityBox.grade}`);

    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      await shutdownSDK();
    }
  });

/**
 * Database migration command
 */
program
  .command('db:migrate')
  .description('Run database migrations')
  .action(async () => {
    console.log('Running database migrations...');

    try {
      const result = await runMigrations();
      console.log('');
      console.log('Migration complete:');
      console.log(`  Executed: ${result.executed.length}`);
      console.log(`  Skipped: ${result.skipped.length}`);
      console.log(`  Errors: ${result.errors.length}`);

      if (result.errors.length > 0) {
        for (const err of result.errors) {
          console.error(`  - ${err.migration}: ${err.error}`);
        }
        process.exit(1);
      }
    } catch (error) {
      console.error('Migration failed:', error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      await shutdownSDK();
    }
  });

/**
 * Database status command
 */
program
  .command('db:status')
  .description('Show database migration status')
  .action(async () => {
    try {
      const status = await getMigrationStatus();

      console.log('Database Migration Status');
      console.log('=========================');
      console.log('');
      console.log('Executed migrations:');
      if (status.executed.length === 0) {
        console.log('  (none)');
      } else {
        for (const m of status.executed) {
          const date = new Date(m.executed_at).toISOString().split('T')[0];
          console.log(`  - ${m.name} (${date})`);
        }
      }
      console.log('');
      console.log('Pending migrations:');
      if (status.pending.length === 0) {
        console.log('  (none)');
      } else {
        for (const m of status.pending) {
          console.log(`  - ${m}`);
        }
      }
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      await shutdownSDK();
    }
  });

/**
 * Agent list command
 */
program
  .command('agents')
  .description('List available agents')
  .option('-c, --category <category>', 'Filter by category')
  .action(async (options) => {
    try {
      const promptLoader = getDefaultPromptLoader();
      const allPrompts = await promptLoader.loadAllPrompts();

      console.log('Available Agents');
      console.log('================');
      console.log('');

      const categories = new Map<string, string[]>();

      for (const [id, prompt] of allPrompts) {
        const cat = prompt.metadata.category;
        if (options.category && cat !== options.category) continue;

        if (!categories.has(cat)) {
          categories.set(cat, []);
        }
        categories.get(cat)!.push(`${id}: ${prompt.metadata.name}`);
      }

      for (const [category, agents] of categories) {
        console.log(`${category.toUpperCase()} (${agents.length}):`);
        for (const agent of agents.sort()) {
          console.log(`  ${agent}`);
        }
        console.log('');
      }

      console.log(`Total: ${allPrompts.size} agents`);

    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

/**
 * Version command
 */
program
  .command('version')
  .description('Show SDK version information')
  .action(() => {
    console.log('Investment Research SDK');
    console.log(`  Version: ${SDK_VERSION}`);
    console.log(`  Accuracy Architecture: v${ARCHITECTURE_VERSION.accuracy}`);
    console.log(`  Checkpointing: v${ARCHITECTURE_VERSION.checkpointing}`);
    console.log('');
    console.log('Features:');
    console.log('  - 85+ agent prompts');
    console.log('  - 7 pipelines (STOCK, SECTOR, THEME, MACRO, COMPARISON, PORTFOLIO, SCREENING)');
    console.log('  - 13 phases (-2 to 6)');
    console.log('  - Triple-lock verification (VX, CM, AV, VH)');
    console.log('  - Per-phase checkpointing with metric lineage');
    console.log('  - PostgreSQL + Redis persistence');
  });

/**
 * API server command
 */
program
  .command('serve')
  .description('Start the API server')
  .option('-p, --port <port>', 'Port to listen on', '3000')
  .option('-h, --host <host>', 'Host to bind to', '0.0.0.0')
  .action(async (options) => {
    console.log('Investment Research API Server');
    console.log('==============================');
    console.log(`Version: ${SDK_VERSION}`);
    console.log('');

    try {
      // Initialize SDK
      const { dbConnected } = await initializeSDK({ verbose: true });

      if (!dbConnected) {
        console.warn('Warning: Database not connected. Some features may not work.');
      }

      // Start server
      const server = await startServer({
        host: options.host,
        port: parseInt(options.port, 10),
        logger: true,
      });

      // Handle graceful shutdown
      const shutdown = async () => {
        console.log('Shutting down...');
        await server.close();
        await shutdownSDK();
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);

    } catch (error) {
      console.error('Failed to start server:', error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

/**
 * Quick research command (shorthand)
 */
program
  .command('q <symbol>')
  .description('Quick 30-second stock check')
  .action(async (symbol: string) => {
    console.log(`Quick check: ${symbol.toUpperCase()}`);
    console.log('(Quick check not yet implemented - use "run" for full research)');
  });

// Parse arguments
program.parse();
