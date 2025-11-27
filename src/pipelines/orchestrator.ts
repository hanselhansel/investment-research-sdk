/**
 * Pipeline Orchestrator
 * Manages phase sequencing and parallel agent execution
 */

import type {
  AgentContext,
  AgentOutput,
  PhaseNumber,
  PipelineType,
  PortfolioContext,
  MetricValue,
} from '../types/agent.js';
import type {
  PipelineConfig,
  PhaseConfig,
  PipelineExecutionContext,
  PhaseExecutionResult,
  IPipelineOrchestrator,
} from '../types/pipeline.js';
import type { SessionCheckpoint } from '../types/checkpoint.js';
import {
  STOCK_PIPELINE_PHASES,
  getAgentsForPhase,
  isParallelPhase,
} from '../types/pipeline.js';
import { generateSessionId } from '../types/checkpoint.js';
import { BaseAgent, type AgentExecutionResult } from '../agents/base-agent.js';
import type { CheckpointManager } from './checkpoint-manager.js';
import type { SoTManager } from './sot-manager.js';
import { AgentRegistry } from './agent-registry.js';

/**
 * Pipeline orchestrator configuration
 */
export interface OrchestratorConfig {
  /** Maximum parallel agents */
  maxParallel?: number;
  /** Phase timeout in ms */
  phaseTimeoutMs?: number;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Checkpoint manager */
  checkpointManager?: CheckpointManager;
  /** SoT manager */
  sotManager?: SoTManager;
}

/**
 * Phase execution event
 */
export interface PhaseEvent {
  type: 'start' | 'complete' | 'error' | 'agent_complete';
  phase: PhaseNumber;
  agentId?: string;
  result?: PhaseExecutionResult;
  error?: Error;
  timestamp: Date;
}

/**
 * Pipeline event listener
 */
export type PipelineEventListener = (event: PhaseEvent) => void;

/**
 * Pipeline Orchestrator
 * Executes research pipelines with proper phase sequencing
 */
export class PipelineOrchestrator {
  private config: OrchestratorConfig;
  private agentRegistry: AgentRegistry;
  private eventListeners: PipelineEventListener[] = [];
  private activeSessions: Map<string, PipelineExecutionContext> = new Map();

  constructor(config: OrchestratorConfig = {}) {
    this.config = {
      maxParallel: config.maxParallel || 12,
      phaseTimeoutMs: config.phaseTimeoutMs || 5 * 60 * 1000, // 5 minutes
      verbose: config.verbose || false,
      ...config,
    };
    this.agentRegistry = new AgentRegistry();
  }

  /**
   * Load pipeline configuration
   */
  async loadPipeline(pipelineId: PipelineType): Promise<PipelineConfig> {
    // For now, return STOCK pipeline config
    // Later: load from registry.json
    if (pipelineId === 'STOCK') {
      return this.getStockPipelineConfig();
    }
    throw new Error(`Pipeline ${pipelineId} not yet implemented`);
  }

  /**
   * Get all available pipelines
   */
  async getAllPipelines(): Promise<PipelineConfig[]> {
    return [this.getStockPipelineConfig()];
  }

  /**
   * Get STOCK pipeline configuration
   */
  private getStockPipelineConfig(): PipelineConfig {
    return {
      id: 'STOCK',
      name: 'Stock Research Pipeline',
      description: 'Full research pipeline for individual stocks',
      version: '4.0.0',
      phases: this.getStockPhaseConfigs(),
      totalAgents: 36,
      estimatedDurationMs: 30 * 60 * 1000, // 30 minutes
      requiredInputs: ['symbol'],
      outputs: ['report', 'checkpoint', 'sot'],
    };
  }

  /**
   * Get STOCK pipeline phase configurations
   */
  private getStockPhaseConfigs(): PhaseConfig[] {
    return [
      {
        phase: '-2',
        name: 'Intent Classification',
        description: 'Classify query and extract entities',
        agents: ['IC-00', 'IC-01'],
        parallel: true,
        maxDurationMs: 30000,
        requiredInputs: ['query'],
        outputs: ['pipeline', 'symbol', 'companyName'],
      },
      {
        phase: '-1',
        name: 'SEC-PRIME Foundation',
        description: 'Establish Financial Foundation from SEC filings',
        agents: ['SEC-PRIME'],
        parallel: false,
        maxDurationMs: 120000,
        requiredInputs: ['symbol'],
        outputs: ['financialFoundation', 'segmentRegistry', 'transactionRegistry'],
      },
      {
        phase: '0',
        name: 'Context Load',
        description: 'Load portfolio context and initialize session',
        agents: [],
        parallel: false,
        maxDurationMs: 10000,
        requiredInputs: ['symbol'],
        outputs: ['portfolioContext', 'priorResearch', 'sotSnapshot'],
      },
      {
        phase: '1',
        name: 'Research',
        description: 'Run all research agents in parallel',
        agents: ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R12'],
        parallel: true,
        maxDurationMs: 300000,
        requiredInputs: ['symbol', 'portfolioContext'],
        outputs: ['findings', 'claims'],
      },
      {
        phase: '1.5',
        name: 'VX Triple-Lock Verification',
        description: 'Verify all claims with triple-lock',
        agents: ['VX'],
        parallel: false,
        maxDurationMs: 180000,
        requiredInputs: ['claims'],
        outputs: ['verifiedSoT'],
        loopConfig: {
          maxIterations: 3,
          exitCondition: 'ALL_VERIFIED',
          threshold: 1.0,
        },
      },
      {
        phase: '2',
        name: 'Analysis',
        description: 'Run perspective and validation agents',
        agents: ['P01', 'P02', 'P03', 'P04', 'P05', 'V01', 'V02', 'V03', 'V04'],
        parallel: true,
        maxDurationMs: 240000,
        requiredInputs: ['findings', 'verifiedSoT'],
        outputs: ['perspectives', 'validations'],
      },
      {
        phase: '2.5',
        name: 'Cross-Check',
        description: 'Reconcile valuations and analysis',
        agents: [],
        parallel: false,
        maxDurationMs: 60000,
        requiredInputs: ['perspectives'],
        outputs: ['reconciledAnalysis'],
      },
      {
        phase: '2.7',
        name: 'Narrative Layer',
        description: 'Generate investment narratives',
        agents: ['N01', 'N02', 'N03'],
        parallel: true,
        maxDurationMs: 180000,
        requiredInputs: ['findings', 'perspectives'],
        outputs: ['narratives'],
      },
      {
        phase: '2.8',
        name: 'Insight Synthesis',
        description: 'Aggregate non-obvious insights',
        agents: ['N04'],
        parallel: false,
        maxDurationMs: 120000,
        requiredInputs: ['narratives'],
        outputs: ['noiSynthesis'],
      },
      {
        phase: '3',
        name: 'Conviction Debate',
        description: 'Multi-agent debate over 3 rounds',
        agents: ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07'],
        parallel: false, // Debate is sequential by round
        maxDurationMs: 300000,
        requiredInputs: ['findings', 'perspectives', 'narratives'],
        outputs: ['debateSynthesis', 'conviction'],
      },
      {
        phase: '4',
        name: 'Triple Gate',
        description: 'Final verification (CM + AV + VH)',
        agents: ['CM', 'AV', 'VH'],
        parallel: true,
        maxDurationMs: 180000,
        requiredInputs: ['debateSynthesis'],
        outputs: ['gateResults'],
        gateConfig: {
          gateName: 'TripleGate',
          validators: ['CM', 'AV', 'VH'],
          allMustPass: true,
          blockOnFailure: true,
        },
      },
      {
        phase: '5',
        name: 'Report Generation',
        description: 'Generate dual-format report',
        agents: [],
        parallel: false,
        maxDurationMs: 120000,
        requiredInputs: ['debateSynthesis', 'narratives', 'findings'],
        outputs: ['asciiReport', 'portableReport'],
      },
      {
        phase: '6',
        name: 'Memory Storage',
        description: 'Store to database and archive',
        agents: [],
        parallel: false,
        maxDurationMs: 30000,
        requiredInputs: ['asciiReport', 'portableReport'],
        outputs: ['sessionArchive'],
      },
    ];
  }

  /**
   * Start a new pipeline execution
   */
  async startPipeline(
    pipelineId: PipelineType,
    symbol: string,
    options: {
      companyName?: string;
      sector?: string;
      portfolioContext?: PortfolioContext;
    } = {}
  ): Promise<PipelineExecutionContext> {
    const sessionId = generateSessionId(symbol, 'research');
    const pipeline = await this.loadPipeline(pipelineId);

    const context: PipelineExecutionContext = {
      sessionId,
      pipelineId,
      symbol,
      startedAt: new Date().toISOString(),
      status: 'running',
      currentPhase: '-2',
      completedPhases: [],
      pendingPhases: pipeline.phases.map(p => p.phase),
      errors: [],
    };

    this.activeSessions.set(sessionId, context);

    // Create initial checkpoint if manager available
    if (this.config.checkpointManager) {
      await this.config.checkpointManager.createSession(symbol, pipelineId);
    }

    // Build agent context
    const agentContext: AgentContext = {
      sessionId,
      symbol,
      companyName: options.companyName,
      sector: options.sector,
      pipeline: pipelineId,
      currentPhase: '-2',
      portfolioContext: options.portfolioContext || {
        holdings: [],
        totalValue: 0,
        cashBalance: 0,
        targetAllocations: {},
      },
      priorResearch: [],
      sotSnapshot: {},
      checkpoint: {
        sessionId,
        currentPhase: '-2',
        status: 'in_progress',
        metricsLocked: false,
        verificationRate: 0,
        citationCount: 0,
        noiCount: 0,
      },
      phaseInputs: {},
    };

    // Run pipeline
    await this.runPipeline(context, agentContext, pipeline);

    return context;
  }

  /**
   * Resume a paused pipeline
   */
  async resumePipeline(sessionId: string): Promise<PipelineExecutionContext> {
    const context = this.activeSessions.get(sessionId);
    if (!context) {
      throw new Error(`Session ${sessionId} not found`);
    }

    // Load checkpoint if available
    if (this.config.checkpointManager) {
      const checkpoint = await this.config.checkpointManager.loadSession(sessionId);
      if (checkpoint) {
        context.currentPhase = checkpoint.currentPhase;
        context.status = 'running';
      }
    }

    return context;
  }

  /**
   * Pause a running pipeline
   */
  async pausePipeline(sessionId: string): Promise<void> {
    const context = this.activeSessions.get(sessionId);
    if (context) {
      context.status = 'paused';
    }
  }

  /**
   * Cancel a running pipeline
   */
  async cancelPipeline(sessionId: string): Promise<void> {
    const context = this.activeSessions.get(sessionId);
    if (context) {
      context.status = 'cancelled';
      this.activeSessions.delete(sessionId);
    }
  }

  /**
   * Run the full pipeline
   */
  private async runPipeline(
    execContext: PipelineExecutionContext,
    agentContext: AgentContext,
    pipeline: PipelineConfig
  ): Promise<void> {
    for (const phaseConfig of pipeline.phases) {
      // Check if cancelled
      if (execContext.status !== 'running') {
        break;
      }

      // Skip already completed phases
      if (execContext.completedPhases.some(p => p.phase === phaseConfig.phase)) {
        continue;
      }

      // Update current phase
      execContext.currentPhase = phaseConfig.phase;
      agentContext = { ...agentContext, currentPhase: phaseConfig.phase };

      // Emit phase start event
      this.emitEvent({
        type: 'start',
        phase: phaseConfig.phase,
        timestamp: new Date(),
      });

      if (this.config.verbose) {
        console.log(`[Pipeline] Starting Phase ${phaseConfig.phase}: ${phaseConfig.name}`);
      }

      try {
        // Execute phase
        const result = await this.executePhaseWithContext(execContext, phaseConfig, agentContext);

        // Record completion
        execContext.completedPhases.push(result);
        execContext.pendingPhases = execContext.pendingPhases.filter(p => p !== phaseConfig.phase);

        // Emit phase complete event
        this.emitEvent({
          type: 'complete',
          phase: phaseConfig.phase,
          result,
          timestamp: new Date(),
        });

        // Save checkpoint
        if (this.config.checkpointManager) {
          await this.config.checkpointManager.completePhase(
            execContext.sessionId,
            phaseConfig.phase,
            result.outputFiles
          );
        }

        // Update agent context with phase outputs
        agentContext = {
          ...agentContext,
          phaseInputs: {
            ...agentContext.phaseInputs,
            [phaseConfig.phase]: result,
          },
        };

      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));

        execContext.errors.push({
          phase: phaseConfig.phase,
          errorType: 'SYSTEM_ERROR',
          message: err.message,
          recoverable: true,
          timestamp: new Date().toISOString(),
        });

        this.emitEvent({
          type: 'error',
          phase: phaseConfig.phase,
          error: err,
          timestamp: new Date(),
        });

        // Check if we should continue or fail
        if (phaseConfig.gateConfig?.blockOnFailure) {
          execContext.status = 'failed';
          break;
        }
      }
    }

    // Mark completed if all phases done
    if (execContext.pendingPhases.length === 0) {
      execContext.status = 'completed';
    }
  }

  /**
   * Execute a single phase
   */
  async executePhase(
    context: PipelineExecutionContext,
    phase: PhaseConfig
  ): Promise<PhaseExecutionResult> {
    const agentContext: AgentContext = {
      sessionId: context.sessionId,
      symbol: context.symbol,
      pipeline: context.pipelineId,
      currentPhase: phase.phase,
      portfolioContext: { holdings: [], totalValue: 0, cashBalance: 0, targetAllocations: {} },
      priorResearch: [],
      sotSnapshot: {},
      checkpoint: {
        sessionId: context.sessionId,
        currentPhase: phase.phase,
        status: 'in_progress',
        metricsLocked: false,
        verificationRate: 0,
        citationCount: 0,
        noiCount: 0,
      },
      phaseInputs: {},
    };

    return this.executePhaseWithContext(context, phase, agentContext);
  }

  /**
   * Execute a phase with full context
   */
  private async executePhaseWithContext(
    execContext: PipelineExecutionContext,
    phase: PhaseConfig,
    agentContext: AgentContext
  ): Promise<PhaseExecutionResult> {
    const startTime = Date.now();
    const agentsExecuted: string[] = [];
    const outputFiles: string[] = [];
    let metricsCollected = 0;
    let findingsCount = 0;

    // Handle phases with no agents (context loading, report generation, etc.)
    if (phase.agents.length === 0) {
      return {
        phase: phase.phase,
        status: 'completed',
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        agentsExecuted: [],
        outputFiles: [],
        metricsCollected: 0,
        findingsCount: 0,
      };
    }

    // Execute agents
    if (phase.parallel) {
      // Run agents in parallel
      const results = await this.runAgentsInParallel(phase.agents, agentContext);
      for (const [agentId, result] of results) {
        agentsExecuted.push(agentId);
        if (result.success && result.output) {
          findingsCount += result.output.claimRegistry.length;
          metricsCollected += result.output.citations.length;
        }
      }
    } else {
      // Run agents sequentially
      for (const agentId of phase.agents) {
        const result = await this.runSingleAgent(agentId, agentContext);
        agentsExecuted.push(agentId);
        if (result.success && result.output) {
          findingsCount += result.output.claimRegistry.length;
          metricsCollected += result.output.citations.length;
        }
      }
    }

    return {
      phase: phase.phase,
      status: 'completed',
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      agentsExecuted,
      outputFiles,
      metricsCollected,
      findingsCount,
    };
  }

  /**
   * Run agents in parallel
   */
  async runAgentsInParallel(
    agentIds: string[],
    context: AgentContext
  ): Promise<Map<string, AgentExecutionResult>> {
    const results = new Map<string, AgentExecutionResult>();

    // Batch agents based on maxParallel config
    const batches: string[][] = [];
    for (let i = 0; i < agentIds.length; i += this.config.maxParallel!) {
      batches.push(agentIds.slice(i, i + this.config.maxParallel!));
    }

    for (const batch of batches) {
      const promises = batch.map(async (agentId) => {
        const result = await this.runSingleAgent(agentId, context);
        return { agentId, result };
      });

      const batchResults = await Promise.all(promises);
      for (const { agentId, result } of batchResults) {
        results.set(agentId, result);

        this.emitEvent({
          type: 'agent_complete',
          phase: context.currentPhase,
          agentId,
          timestamp: new Date(),
        });
      }
    }

    return results;
  }

  /**
   * Run agents sequentially
   */
  async runAgentsSequentially(
    agentIds: string[],
    context: AgentContext
  ): Promise<void> {
    for (const agentId of agentIds) {
      await this.runSingleAgent(agentId, context);

      this.emitEvent({
        type: 'agent_complete',
        phase: context.currentPhase,
        agentId,
        timestamp: new Date(),
      });
    }
  }

  /**
   * Run a single agent
   */
  private async runSingleAgent(
    agentId: string,
    context: AgentContext
  ): Promise<AgentExecutionResult> {
    const agent = await this.agentRegistry.getAgent(agentId);

    if (!agent) {
      return {
        success: false,
        error: `Agent ${agentId} not found in registry`,
        durationMs: 0,
        turns: 0,
      };
    }

    return agent.runAgent(context, { verbose: this.config.verbose });
  }

  /**
   * Get execution status
   */
  async getExecutionStatus(sessionId: string): Promise<PipelineExecutionContext> {
    const context = this.activeSessions.get(sessionId);
    if (!context) {
      throw new Error(`Session ${sessionId} not found`);
    }
    return context;
  }

  /**
   * Register event listener
   */
  onPhaseComplete(callback: (result: PhaseExecutionResult) => void): void {
    this.eventListeners.push((event) => {
      if (event.type === 'complete' && event.result) {
        callback(event.result);
      }
    });
  }

  /**
   * Register pipeline complete listener
   */
  onPipelineComplete(callback: (context: PipelineExecutionContext) => void): void {
    // Store callback for pipeline completion
  }

  /**
   * Emit an event to all listeners
   */
  private emitEvent(event: PhaseEvent): void {
    for (const listener of this.eventListeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Event listener error:', error);
      }
    }
  }

  /**
   * Run all phases for a session
   * Executes the pipeline from start to finish
   */
  async runAllPhases(sessionId: string): Promise<PipelineExecutionContext> {
    const context = this.activeSessions.get(sessionId);
    if (!context) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const pipeline = await this.loadPipeline(context.pipelineId);

    // Execute each phase in sequence
    for (const phase of pipeline.phases) {
      const result = await this.executePhase(context, phase);
      context.completedPhases.push(result);

      if (result.status === 'failed') {
        context.status = 'failed';
        break;
      }
    }

    if (context.status !== 'failed') {
      context.status = 'completed';
    }

    return context;
  }
}

/**
 * Create a pipeline orchestrator
 */
export function createOrchestrator(config?: OrchestratorConfig): PipelineOrchestrator {
  return new PipelineOrchestrator(config);
}

/**
 * Singleton instance
 */
let instance: PipelineOrchestrator | null = null;

/**
 * Get the singleton pipeline orchestrator
 */
export function getPipelineOrchestrator(config?: OrchestratorConfig): PipelineOrchestrator {
  if (!instance) {
    instance = new PipelineOrchestrator(config);
  }
  return instance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetOrchestrator(): void {
  instance = null;
}
