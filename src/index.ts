/**
 * Investment Research SDK
 *
 * Multi-agent investment research system using Claude Agent SDK
 * Version 1.0.0
 *
 * Based on v4.0 100% Accuracy Architecture + v5.0 Anti-Drift Checkpointing
 */

// Export types
export * from './types/index.js';

// Import utilities for internal use
import { createPromptLoader as _createPromptLoader } from './utils/prompt-loader.js';
import { healthCheck as _healthCheck, closePool as _closePool } from './persistence/postgres/connection.js';

// Re-assign for internal use
const createPromptLoader = _createPromptLoader;
const healthCheck = _healthCheck;
const closePool = _closePool;

// Export utilities
export { PromptLoader, createPromptLoader, getDefaultPromptLoader } from './utils/prompt-loader.js';

// Export persistence
export { getPool, query, transaction, healthCheck, closePool } from './persistence/postgres/connection.js';
export { runMigrations, getMigrationStatus } from './persistence/postgres/migrate.js';

// Export agents
export { BaseAgent, createAgentConfig } from './agents/base-agent.js';
export type { AgentExecutionOptions, AgentExecutionResult, AgentTool } from './agents/base-agent.js';
export { ResearchAgent } from './agents/research-agent.js';
export type { ResearchPayload, ResearchFinding, ResearchMetric, ResearchSource, ResearchSection } from './agents/research-agent.js';
export { R01SecFilingsAgent, createR01Agent, R01_CONFIG } from './agents/research/r01-sec-filings.js';
export type { R01Payload } from './agents/research/r01-sec-filings.js';
export { createResearchAgentById, getResearchAgentIds, getResearchAgentConfig } from './agents/research/index.js';
export { NarrativeAgent, createNarrativeAgent, getNarrativeAgentIds } from './agents/narrative/index.js';
export type { NarrativePayload } from './agents/narrative/index.js';
export { DebateAgent, createDebateAgent, getDebateAgentIds, DEBATE_ROUNDS } from './agents/debate/index.js';
export type { DebatePayload } from './agents/debate/index.js';
export { VerificationAgent, createVerificationAgent, getVerificationAgentIds, runTripleGate, TRIPLE_GATE_AGENTS } from './agents/verification/index.js';
export type { VerificationPayload, ClaimVerification } from './agents/verification/index.js';

// Intent agents
export { IntentAgent, createIntentAgent, getIntentAgentIds } from './agents/intent/index.js';
export type { IntentPayload } from './agents/intent/index.js';

// Perspective agents
export { PerspectiveAgent, createPerspectiveAgent, getPerspectiveAgentIds } from './agents/perspective/index.js';
export type { PerspectivePayload } from './agents/perspective/index.js';

// Validator agents
export { ValidatorAgent, createValidatorAgent, getValidatorAgentIds } from './agents/validator/index.js';
export type { ValidatorPayload } from './agents/validator/index.js';

// Sector expert agents
export { SectorExpertAgent, createSectorExpertAgent, getSectorExpertAgentIds, selectSectorExpert } from './agents/sector-expert/index.js';
export type { SectorExpertPayload } from './agents/sector-expert/index.js';

// Sector research agents
export { SectorResearchAgent, createSectorResearchAgent, getSectorResearchAgentIds } from './agents/sector/index.js';
export type { SectorResearchPayload } from './agents/sector/index.js';

// Theme research agents
export { ThemeResearchAgent, createThemeResearchAgent, getThemeResearchAgentIds } from './agents/theme/index.js';
export type { ThemeResearchPayload } from './agents/theme/index.js';

// Macro research agents
export { MacroResearchAgent, createMacroResearchAgent, getMacroResearchAgentIds } from './agents/macro/index.js';
export type { MacroResearchPayload } from './agents/macro/index.js';

// Comparison agents
export { ComparisonAgent, createComparisonAgent, getComparisonAgentIds } from './agents/comparison/index.js';
export type { ComparisonPayload } from './agents/comparison/index.js';

// Pipeline-specific debate agents
export { createPipelineDebateAgent, getPipelineDebateAgentIds, getDebateAgentsForPipeline } from './agents/debate/pipeline-debates.js';

// Export pipelines
export { PipelineOrchestrator, getPipelineOrchestrator } from './pipelines/orchestrator.js';
export { AgentRegistry, AgentWrapper, getAgentRegistry, resetAgentRegistry } from './pipelines/agent-registry.js';
export { CheckpointManager, getCheckpointManager } from './pipelines/checkpoint-manager.js';
export { SoTManager, getSoTManager } from './pipelines/sot-manager.js';

// Export reports
export { ReportGenerator, getReportGenerator } from './reports/index.js';
export type { ReportFormat, QualityBox, ReportSection, GeneratedReport } from './reports/index.js';

// Export API
export { createServer, startServer, stopServer } from './api/index.js';
export type { ServerConfig } from './api/index.js';

// Export Claude SDK client
export { ClaudeClient, getClaudeClient, type AgentRunResult } from './sdk/claude-client.js';

/**
 * SDK version
 */
export const SDK_VERSION = '1.0.0';

/**
 * Architecture version - based on CLAUDE.md documentation
 */
export const ARCHITECTURE_VERSION = {
  accuracy: '4.0',    // 100% Accuracy Architecture
  checkpointing: '5.0', // Anti-Drift Checkpointing
};

/**
 * SDK configuration
 */
export interface SDKConfig {
  /** Anthropic API key */
  apiKey?: string;

  /** Directory containing agent prompts */
  promptsDir?: string;

  /** Data directory for portfolio, research, etc. */
  dataDir?: string;

  /** PostgreSQL connection config */
  postgres?: {
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    database?: string;
  };

  /** Redis connection config */
  redis?: {
    host?: string;
    port?: number;
  };

  /** Default model to use */
  defaultModel?: 'claude-sonnet-4-5-20250929' | 'claude-opus-4-5-20251101' | 'claude-3-5-haiku-20241022';

  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Initialize the SDK with configuration
 */
export async function initializeSDK(config: SDKConfig = {}): Promise<{
  promptLoader: ReturnType<typeof createPromptLoader>;
  dbConnected: boolean;
}> {
  // Set environment variables from config
  if (config.apiKey) {
    process.env.ANTHROPIC_API_KEY = config.apiKey;
  }
  if (config.promptsDir) {
    process.env.PROMPTS_DIR = config.promptsDir;
  }
  if (config.dataDir) {
    process.env.DATA_DIR = config.dataDir;
  }
  if (config.postgres) {
    if (config.postgres.host) process.env.POSTGRES_HOST = config.postgres.host;
    if (config.postgres.port) process.env.POSTGRES_PORT = String(config.postgres.port);
    if (config.postgres.user) process.env.POSTGRES_USER = config.postgres.user;
    if (config.postgres.password) process.env.POSTGRES_PASSWORD = config.postgres.password;
    if (config.postgres.database) process.env.POSTGRES_DB = config.postgres.database;
  }
  if (config.redis) {
    if (config.redis.host) process.env.REDIS_HOST = config.redis.host;
    if (config.redis.port) process.env.REDIS_PORT = String(config.redis.port);
  }

  // Initialize prompt loader
  const promptLoader = createPromptLoader(config.promptsDir);

  // Check database connection
  let dbConnected = false;
  try {
    const health = await healthCheck();
    dbConnected = health.connected;
    if (config.verbose && health.connected) {
      console.log(`Database connected (latency: ${health.latencyMs}ms)`);
    }
  } catch {
    if (config.verbose) {
      console.warn('Database connection not available');
    }
  }

  return {
    promptLoader,
    dbConnected,
  };
}

/**
 * Gracefully shutdown the SDK
 */
export async function shutdownSDK(): Promise<void> {
  await closePool();
}

// Log SDK version on import (if verbose)
if (process.env.VERBOSE === 'true') {
  console.log(`Investment Research SDK v${SDK_VERSION}`);
  console.log(`Architecture: Accuracy v${ARCHITECTURE_VERSION.accuracy}, Checkpointing v${ARCHITECTURE_VERSION.checkpointing}`);
}
