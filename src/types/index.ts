/**
 * Investment Research SDK - Type Definitions
 *
 * This module exports all TypeScript types for the SDK.
 * Based on v4.0 100% Accuracy Architecture and v5.0 Anti-Drift Checkpointing.
 */

// Agent types
export type {
  AgentCategory,
  ModelType,
  ToolRequirement,
  AgentConfig,
  AgentContext,
  PortfolioContext,
  PortfolioPosition,
  PriorResearch,
  MetricValue,
  VerificationStatus,
  SessionCheckpointSummary,
  DebateRoundSummary,
  DebateArgument,
  DebatePosition,
  ConsensusAction,
  AgentOutput,
  ClaimRegistryEntry,
  AgentQuality,
  PipelineType,
  PhaseNumber,
} from './agent.js';

// Finding and citation types
export type {
  SourceType,
  ReliabilityTier,
  AccessLevel,
  CitationSource,
  Citation,
  FindingCategory,
  FindingSignificance,
  NOICategory,
  NonObviousInsight,
  Finding,
  FindingMetric,
  FindingsCollection,
} from './finding.js';

export {
  calculateReliabilityScore,
  isPrimarySource,
} from './finding.js';

// Checkpoint types (v5.0 Anti-Drift)
export type {
  SessionStatus,
  PhaseStatus,
  MetricAction,
  MetricLineageEntry,
  MetricWithLineage,
  PhaseHistoryEntry,
  DebateRoundCheckpoint,
  VerificationGateResult,
  SessionCheckpoint,
  SessionRegistryEntry,
  SessionRegistry,
  ICheckpointManager,
} from './checkpoint.js';

export {
  generateSessionId,
  parseSessionId,
  isSessionRecoverable,
} from './checkpoint.js';

// Source of Truth types (v4.0 100% Accuracy)
export type {
  SoTVerificationStatus,
  FinancialMetric,
  BusinessSegment,
  SegmentRegistry,
  CorporateTransaction,
  TransactionRegistry,
  FinancialFoundation,
  ValuationMetric,
  ValuationSection,
  TechnicalSection,
  SourceOfTruth,
  SoTClaim,
  ClaimVerificationResult,
  ISoTManager,
  TripleLockResult,
} from './sot.js';

export {
  SOT_VERSION,
  validateSegmentRegistry,
  isFoundationMetric,
} from './sot.js';

// Pipeline types
export type {
  PhaseConfig,
  LoopConfig,
  GateConfig,
  PipelineConfig,
  PipelineExecutionStatus,
  PhaseExecutionResult,
  PipelineExecutionContext,
  PipelineError,
  IPipelineOrchestrator,
} from './pipeline.js';

export {
  STOCK_PIPELINE_PHASES,
  STOCK_RESEARCH_AGENTS,
  NARRATIVE_AGENTS,
  DEBATE_AGENTS,
  VERIFICATION_AGENTS,
  getAgentsForPhase,
  isParallelPhase,
} from './pipeline.js';

// Debate types
export type {
  DebateRound,
  DebateRoundConfig,
  DebateArgumentDetail,
  DebateRebuttal,
  DebateScenario,
  KellyCriterionResult,
  ValuationSynthesis,
  DebateRoundResult,
  DebateSynthesis,
  DebateSession,
  DebateTranscriptEntry,
  IDebateManager,
} from './debate.js';

export {
  DEBATE_ROUNDS,
  calculateNetConviction,
  convictionToAction,
  validateScenarioProbabilities,
} from './debate.js';
