/**
 * Agent Types for Investment Research SDK
 * Based on .claude/agents/_base templates
 */

// Import types that are used in interfaces below
import type { Citation, CitationSource, Finding, ReliabilityTier, SourceType } from './finding.js';

// Re-export for convenience
export type { Citation, CitationSource, Finding, ReliabilityTier, SourceType };

export type AgentCategory =
  | 'intent'
  | 'research'
  | 'perspective'
  | 'validation'
  | 'verification'
  | 'narrative'
  | 'debate'
  | 'sector'
  | 'theme'
  | 'macro'
  | 'comparison'
  | 'orchestration'
  | 'sector-expert'
  | 'validator';

export type ModelType = 'claude-sonnet-4-5-20250929' | 'claude-opus-4-5-20251101' | 'claude-3-5-haiku-20241022';

export interface ToolRequirement {
  name: 'WebSearch' | 'WebFetch' | 'Read' | 'Write' | 'Bash';
  required: boolean;
  purpose: string;
}

/**
 * Configuration for an agent - maps to .claude/agents/_base templates
 */
export interface AgentConfig {
  readonly id: string;
  readonly name: string;
  readonly category: AgentCategory;
  readonly version: string;
  readonly description: string;
  readonly promptFile: string;
  readonly requiredTools: ToolRequirement[];
  readonly model: ModelType;
  readonly minWordCount?: number;
  readonly minFindings?: number;
  readonly minCitations?: number;
  readonly maxTurns?: number;
}

/**
 * Context passed to every agent execution
 */
export interface AgentContext {
  readonly sessionId: string;
  readonly symbol: string;
  readonly companyName?: string;
  readonly sector?: string;
  readonly pipeline: PipelineType;
  readonly currentPhase: PhaseNumber;

  // Portfolio context
  readonly portfolioContext: PortfolioContext;

  // Prior research from memory/database
  readonly priorResearch: PriorResearch[];

  // Source of Truth snapshot
  readonly sotSnapshot: Record<string, MetricValue>;

  // Current checkpoint state
  readonly checkpoint: SessionCheckpointSummary;

  // Phase-specific inputs (outputs from previous phases)
  readonly phaseInputs: Record<string, unknown>;

  // Debate-specific context
  readonly debateRound?: number;
  readonly previousRounds?: DebateRoundSummary[];
  readonly opponentArguments?: DebateArgument[];
}

export interface PortfolioContext {
  holdings: PortfolioPosition[];
  totalValue: number;
  cashBalance: number;
  targetAllocations: Record<string, number>;
}

export interface PortfolioPosition {
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  marketValue: number;
  weight: number;
  sector: string;
  type: 'ETF' | 'Stock';
  tlhCandidate: boolean;
}

export interface PriorResearch {
  sessionId: string;
  symbol: string;
  date: string;
  qualityScore: number;
  summary: string;
  keyFindings: string[];
  recommendation: string;
}

export interface MetricValue {
  currentValue: number | string | null;
  displayValue: string;
  unit?: string;
  period?: string;
  periodEnd?: string;
  verificationStatus: VerificationStatus;
  confidence: number;
  mutable: boolean;
  writtenByPhase: string;
  writtenAt: string;
}

export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'CORRECTED' | 'LOCKED';

export interface SessionCheckpointSummary {
  sessionId: string;
  currentPhase: PhaseNumber;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  metricsLocked: boolean;
  verificationRate: number;
  citationCount: number;
  noiCount: number;
}

export interface DebateRoundSummary {
  round: number;
  netConviction: number;
  consensusAction: ConsensusAction;
}

export interface DebateArgument {
  agentId: string;
  position: DebatePosition;
  mainThesis: string;
  keyPoints: string[];
  conviction: number;
}

export type DebatePosition = 'BULL' | 'BEAR' | 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'CONTRARIAN';
export type ConsensusAction = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';

/** Conviction score from -100 (strong bear) to +100 (strong bull) */
export type ConvictionScore = number;

/**
 * Base output structure for all agents
 */
export interface AgentOutput<T = unknown> {
  agentId: string;
  agentName: string;
  symbol: string;
  timestamp: string;
  executionDurationMs: number;
  wordCount: number;

  // Agent-specific payload
  payload: T;

  // Claims for SoT verification
  claimRegistry: ClaimRegistryEntry[];

  // Citations used
  citations: Citation[];

  // Quality metrics
  quality: AgentQuality;
}

export interface ClaimRegistryEntry {
  claimId: string;
  metricPath: string;
  proposedValue: number | string;
  displayValue: string;
  unit?: string;
  period?: string;
  periodEndDate?: string;
  source: CitationSource;
  confidence: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  requiresVerification: boolean;
  relatedFindings?: string[];
}

export interface AgentQuality {
  confidence: number;
  primarySourceCount: number;
  secondarySourceCount: number;
  tertiarySourceCount: number;
  dataFreshness: string;
}

export type PipelineType =
  | 'STOCK'
  | 'SECTOR'
  | 'THEME'
  | 'MACRO'
  | 'COMPARISON'
  | 'PORTFOLIO'
  | 'SCREENING';

export type PhaseNumber =
  | '-2'
  | '-1'
  | '0'
  | '1'
  | '1.5'
  | '2'
  | '2.5'
  | '2.7'
  | '2.8'
  | '3'
  | '4'
  | '5'
  | '6';

// Types re-exported at top of file
