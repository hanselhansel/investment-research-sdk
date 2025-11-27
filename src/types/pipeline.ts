/**
 * Pipeline Types for Investment Research SDK
 * Based on pipeline registry from .claude/pipelines/registry.json
 */

import type { AgentConfig, PhaseNumber, PipelineType } from './agent.js';

// Re-export for convenience
export type { PipelineType, PhaseNumber };

/**
 * Phase configuration
 */
export interface PhaseConfig {
  readonly phase: PhaseNumber;
  readonly name: string;
  readonly description: string;
  readonly agents: string[];
  readonly parallel: boolean;
  readonly maxDurationMs: number;
  readonly requiredInputs: string[];
  readonly outputs: string[];
  readonly loopConfig?: LoopConfig;
  readonly gateConfig?: GateConfig;
}

/**
 * Loop configuration for iterative phases (e.g., VX verification loop)
 */
export interface LoopConfig {
  readonly maxIterations: number;
  readonly exitCondition: 'ALL_VERIFIED' | 'THRESHOLD_MET' | 'MAX_ITERATIONS';
  readonly threshold?: number; // e.g., 100% verification rate
  readonly retryDelay?: number;
}

/**
 * Gate configuration for validation phases
 */
export interface GateConfig {
  readonly gateName: string;
  readonly validators: string[];
  readonly allMustPass: boolean;
  readonly minimumScore?: number;
  readonly blockOnFailure: boolean;
}

/**
 * Pipeline configuration
 */
export interface PipelineConfig {
  readonly id: PipelineType;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly phases: PhaseConfig[];
  readonly totalAgents: number;
  readonly estimatedDurationMs: number;
  readonly requiredInputs: string[];
  readonly outputs: string[];
}

/**
 * Pipeline execution state
 */
export type PipelineExecutionStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Phase execution result
 */
export interface PhaseExecutionResult {
  readonly phase: PhaseNumber;
  readonly status: 'completed' | 'failed' | 'skipped';
  readonly startedAt: string;
  readonly completedAt: string;
  readonly durationMs: number;
  readonly agentsExecuted: string[];
  readonly outputFiles: string[];
  readonly metricsCollected: number;
  readonly findingsCount: number;
  readonly errorMessage?: string;
  readonly loopIterations?: number;
}

/**
 * Pipeline execution context
 * Note: Made mutable for internal orchestrator use
 */
export interface PipelineExecutionContext {
  sessionId: string;
  pipelineId: PipelineType;
  symbol: string;
  startedAt: string;
  status: PipelineExecutionStatus;
  currentPhase: PhaseNumber;
  completedPhases: PhaseExecutionResult[];
  pendingPhases: PhaseNumber[];
  errors: PipelineError[];
  /** Agent outputs by agent ID */
  agentOutputs?: Map<string, unknown>;
  /** Source of truth snapshot */
  sourceOfTruth?: Record<string, unknown>;
}

/**
 * Pipeline error
 */
export interface PipelineError {
  readonly phase: PhaseNumber;
  readonly agentId?: string;
  readonly errorType: 'AGENT_FAILURE' | 'TIMEOUT' | 'VALIDATION_FAILURE' | 'GATE_FAILURE' | 'SYSTEM_ERROR';
  readonly message: string;
  readonly recoverable: boolean;
  readonly timestamp: string;
}

/**
 * Pipeline orchestrator interface
 */
export interface IPipelineOrchestrator {
  // Pipeline management
  loadPipeline(pipelineId: PipelineType): Promise<PipelineConfig>;
  getAllPipelines(): Promise<PipelineConfig[]>;

  // Execution
  startPipeline(pipelineId: PipelineType, symbol: string): Promise<PipelineExecutionContext>;
  resumePipeline(sessionId: string): Promise<PipelineExecutionContext>;
  pausePipeline(sessionId: string): Promise<void>;
  cancelPipeline(sessionId: string): Promise<void>;

  // Phase management
  executePhase(context: PipelineExecutionContext, phase: PhaseConfig): Promise<PhaseExecutionResult>;
  runAgentsInParallel(agentIds: string[], context: PipelineExecutionContext): Promise<void>;
  runAgentsSequentially(agentIds: string[], context: PipelineExecutionContext): Promise<void>;

  // Monitoring
  getExecutionStatus(sessionId: string): Promise<PipelineExecutionContext>;
  onPhaseComplete(callback: (result: PhaseExecutionResult) => void): void;
  onPipelineComplete(callback: (context: PipelineExecutionContext) => void): void;
}

/**
 * STOCK pipeline phases (reference implementation)
 */
export const STOCK_PIPELINE_PHASES: readonly PhaseNumber[] = [
  '-2',   // Intent Classification (IC-00/01)
  '-1',   // SEC-PRIME Foundation
  '0',    // Context Load
  '1',    // Research (R01-R12 parallel)
  '1.5',  // VX Triple-Lock Verification (loop)
  '2',    // Analysis (P01-P05, V01-V04)
  '2.5',  // Cross-Check
  '2.7',  // Narrative Layer (N01-N03 parallel)
  '2.8',  // Insight Synthesis (N04)
  '3',    // Debate (D01-D07, 3 rounds)
  '4',    // Triple Gate (CM + AV + VH)
  '5',    // Report Generation
  '6',    // Memory Storage
] as const;

/**
 * Research agents for STOCK pipeline Phase 1
 */
export const STOCK_RESEARCH_AGENTS: readonly string[] = [
  'R01', // SEC Filings
  'R02', // Earnings
  'R03', // Analyst Coverage
  'R04', // Technical
  'R05', // News & Sentiment
  'R06', // Competitive Intel
  'R07', // Valuation
  'R08', // Institutional
  'R09', // Macro & Risk
  'R10', // Balance Sheet
  'R11', // History
  'R12', // Unit Economics
] as const;

/**
 * Narrative agents for Phase 2.7
 */
export const NARRATIVE_AGENTS: readonly string[] = [
  'N01', // Investment Story
  'N02', // Company Journey
  'N03', // Market Context
] as const;

/**
 * Debate agents for Phase 3
 */
export const DEBATE_AGENTS: readonly string[] = [
  'D01', // Bull Advocate
  'D02', // Bear Advocate
  'D03', // Valuation Judge
  'D04', // Risk Arbiter
  'D05', // Synthesis
  'D06', // Devil's Advocate
  'D07', // Scenario Planner
] as const;

/**
 * Verification agents for Phase 4
 */
export const VERIFICATION_AGENTS: readonly string[] = [
  'CM', // Consistency Matrix
  'AV', // Arithmetic Verifier
  'VH', // Hallucination Detector
] as const;

/**
 * Get agents for a specific phase
 */
export function getAgentsForPhase(pipeline: PipelineType, phase: PhaseNumber): string[] {
  if (pipeline !== 'STOCK') {
    // Other pipelines to be implemented
    return [];
  }

  switch (phase) {
    case '-2':
      return ['IC-00', 'IC-01'];
    case '-1':
      return ['SEC-PRIME'];
    case '0':
      return []; // Context loading, no agents
    case '1':
      return [...STOCK_RESEARCH_AGENTS];
    case '1.5':
      return ['VX'];
    case '2':
      return ['P01', 'P02', 'P03', 'P04', 'P05', 'V01', 'V02', 'V03', 'V04'];
    case '2.5':
      return []; // Cross-check logic, no dedicated agents
    case '2.7':
      return [...NARRATIVE_AGENTS];
    case '2.8':
      return ['N04'];
    case '3':
      return [...DEBATE_AGENTS];
    case '4':
      return [...VERIFICATION_AGENTS];
    case '5':
      return []; // Report generation
    case '6':
      return []; // Memory storage
    default:
      return [];
  }
}

/**
 * Check if phase runs agents in parallel
 */
export function isParallelPhase(phase: PhaseNumber): boolean {
  return ['1', '2', '2.7'].includes(phase);
}
