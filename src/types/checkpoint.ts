/**
 * Session Checkpoint Types for Investment Research SDK
 * Based on v5.0 Anti-Drift Architecture from session-checkpoint.md
 */

import type { PhaseNumber, PipelineType, ConsensusAction } from './agent.js';
import type { Finding, Citation } from './finding.js';

/**
 * Session status
 */
export type SessionStatus =
  | 'initializing'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'interrupted';

/**
 * Phase status
 */
export type PhaseStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'skipped';

/**
 * Metric action for lineage tracking
 */
export type MetricAction = 'created' | 'updated' | 'corrected' | 'locked';

/**
 * Metric lineage entry - tracks full audit history
 */
export interface MetricLineageEntry {
  readonly phase: PhaseNumber;
  readonly action: MetricAction;
  readonly value: number | string | null;
  readonly previousValue?: number | string | null;
  readonly agent: string;
  readonly timestamp: string;
  readonly citation?: Citation;
  readonly reason?: string;
}

/**
 * Metric with full lineage tracking
 * Every metric tracks its lifecycle from creation through locking
 */
export interface MetricWithLineage {
  readonly metricPath: string;
  readonly currentValue: number | string | null;
  readonly displayValue: string;
  readonly unit?: string;
  readonly period?: string;
  readonly periodEndDate?: string;
  readonly writtenByPhase: PhaseNumber;
  readonly writtenAt: string;
  readonly writtenByAgent: string;
  readonly mutable: boolean;
  readonly verificationStatus: 'UNVERIFIED' | 'VERIFIED' | 'CORRECTED' | 'LOCKED';
  readonly confidence: number;
  readonly history: MetricLineageEntry[];
}

/**
 * Phase history entry
 */
export interface PhaseHistoryEntry {
  readonly phase: PhaseNumber;
  readonly status: PhaseStatus;
  readonly startedAt: string;
  readonly completedAt?: string;
  readonly durationMs?: number;
  readonly agentsRun: string[];
  readonly outputFiles: string[];
  readonly metricsWritten: number;
  readonly metricsVerified: number;
  readonly findingsCount: number;
  readonly errorMessage?: string;
}

/**
 * Debate round checkpoint
 */
export interface DebateRoundCheckpoint {
  readonly round: number;
  readonly status: PhaseStatus;
  readonly agentsParticipated: string[];
  readonly netConviction: number;
  readonly convictionShift?: number;
  readonly consensusAction: ConsensusAction;
  readonly bullPoints: string[];
  readonly bearPoints: string[];
  readonly completedAt?: string;
}

/**
 * Verification gate result
 */
export interface VerificationGateResult {
  readonly gateName: 'CM' | 'AV' | 'VH';
  readonly passed: boolean;
  readonly score: number;
  readonly issues: string[];
  readonly recommendations: string[];
  readonly runAt: string;
}

/**
 * Full session checkpoint - saved at every phase
 */
export interface SessionCheckpoint {
  // Session identification
  readonly sessionId: string;
  readonly symbol: string;
  readonly companyName?: string;
  readonly sector?: string;
  readonly pipeline: PipelineType;

  // Session timing
  readonly createdAt: string;
  readonly lastUpdated: string;
  readonly estimatedCompletion?: string;

  // Current state
  readonly status: SessionStatus;
  readonly currentPhase: PhaseNumber;
  readonly phaseStatus: PhaseStatus;

  // Phase history - complete audit trail
  readonly phaseHistory: PhaseHistoryEntry[];

  // Metrics with lineage
  readonly metrics: Record<string, MetricWithLineage>;

  // Verification state
  readonly metricsLocked: boolean;
  readonly verificationRate: number;
  readonly citationCount: number;
  readonly noiCount: number;

  // Debate state
  readonly debateRounds?: DebateRoundCheckpoint[];
  readonly finalConviction?: number;
  readonly finalAction?: ConsensusAction;

  // Verification gates (Phase 4)
  readonly verificationGates?: VerificationGateResult[];

  // Quality metrics
  readonly qualityScore?: number;
  readonly primarySourcePercent?: number;
  readonly hallucicationRate?: number;

  // Output files
  readonly outputFiles: Record<PhaseNumber, string[]>;

  // Recovery info
  readonly recoverable: boolean;
  readonly lastSuccessfulPhase?: PhaseNumber;
  readonly interruptionReason?: string;
}

/**
 * Session registry entry - tracks all sessions
 */
export interface SessionRegistryEntry {
  readonly sessionId: string;
  readonly symbol: string;
  readonly pipeline: PipelineType;
  readonly status: SessionStatus;
  readonly currentPhase: PhaseNumber;
  readonly createdAt: string;
  readonly lastUpdated: string;
  readonly completedAt?: string;
  readonly durationMs?: number;
  readonly qualityScore?: number;
  readonly reportPath?: string;
  readonly tags?: string[];
}

/**
 * Session registry - index of all sessions
 */
export interface SessionRegistry {
  readonly version: string;
  readonly lastUpdated: string;
  readonly activeSessions: SessionRegistryEntry[];
  readonly recentCompleted: SessionRegistryEntry[];
  readonly totalCompleted: number;
  readonly totalFailed: number;
  readonly averageQualityScore: number;
  readonly averageDurationMs: number;
}

/**
 * Checkpoint manager interface
 */
export interface ICheckpointManager {
  // Session lifecycle
  createSession(symbol: string, pipeline: PipelineType): Promise<SessionCheckpoint>;
  loadSession(sessionId: string): Promise<SessionCheckpoint | null>;
  saveCheckpoint(checkpoint: SessionCheckpoint): Promise<void>;
  completeSession(sessionId: string): Promise<void>;
  failSession(sessionId: string, reason: string): Promise<void>;

  // Phase management
  startPhase(sessionId: string, phase: PhaseNumber): Promise<void>;
  completePhase(sessionId: string, phase: PhaseNumber, outputs: string[]): Promise<void>;

  // Metric management
  writeMetric(
    sessionId: string,
    metricPath: string,
    value: number | string | null,
    agent: string,
    citation?: Citation
  ): Promise<void>;
  lockMetrics(sessionId: string): Promise<void>;

  // Recovery
  findRecoverableSession(symbol: string): Promise<SessionCheckpoint | null>;
  getRecentSessions(limit?: number): Promise<SessionRegistryEntry[]>;
}

/**
 * Session ID format: {SYMBOL}_{YYYYMMDD}_{HHmmss}_{TYPE}_{NONCE}
 * Example: NVDA_20251126_143052_research_a1b2
 */
export function generateSessionId(symbol: string, type: string = 'research'): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toISOString().slice(11, 19).replace(/:/g, '');
  const nonce = Math.random().toString(36).substring(2, 6);
  return `${symbol.toUpperCase()}_${date}_${time}_${type}_${nonce}`;
}

/**
 * Parse session ID to extract components
 */
export function parseSessionId(sessionId: string): {
  symbol: string;
  date: string;
  time: string;
  type: string;
  nonce: string;
} | null {
  const parts = sessionId.split('_');
  if (parts.length !== 5) return null;

  return {
    symbol: parts[0],
    date: parts[1],
    time: parts[2],
    type: parts[3],
    nonce: parts[4],
  };
}

/**
 * Check if session is recoverable (less than 24 hours old)
 */
export function isSessionRecoverable(checkpoint: SessionCheckpoint): boolean {
  if (!checkpoint.recoverable) return false;
  if (checkpoint.status === 'completed' || checkpoint.status === 'failed') return false;

  const lastUpdate = new Date(checkpoint.lastUpdated);
  const now = new Date();
  const hoursSinceUpdate = (now.getTime() - lastUpdate.getTime()) / (1000 * 60 * 60);

  return hoursSinceUpdate < 24;
}
