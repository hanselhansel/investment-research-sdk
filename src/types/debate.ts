/**
 * Debate Types for Investment Research SDK
 * Based on debate agents from .claude/agents/debate/
 */

import type { Citation } from './finding.js';
import type { ConsensusAction, DebatePosition, ConvictionScore } from './agent.js';

// Re-export for convenience
export type { DebatePosition, ConvictionScore, ConsensusAction };

/**
 * Debate round number (for internal tracking)
 */
export type DebateRoundNumber = 1 | 2 | 3;

/**
 * Debate round interface for agent use
 */
export interface DebateRound {
  roundNumber: number;
  name: string;
  participants: string[];
  focus: string;
}

/**
 * Debate round structure
 * Round 1 (Opening): D01 Bull, D02 Bear, D03 Valuation, D04 Risk, D07 Scenario
 * Round 2 (Rebuttal): D01 Bull, D02 Bear, D06 Devil, D03 Valuation
 * Round 3 (Converge): D05 Synthesis, D04 Risk, D07 Scenario
 */
export interface DebateRoundConfig {
  readonly round: DebateRoundNumber;
  readonly name: 'Opening' | 'Rebuttal' | 'Converge';
  readonly agents: string[];
  readonly allowRebuttals: boolean;
  readonly requiresConsensus: boolean;
}

/**
 * Debate round configurations
 */
export const DEBATE_ROUNDS: readonly DebateRoundConfig[] = [
  {
    round: 1,
    name: 'Opening',
    agents: ['D01', 'D02', 'D03', 'D04', 'D07'],
    allowRebuttals: false,
    requiresConsensus: false,
  },
  {
    round: 2,
    name: 'Rebuttal',
    agents: ['D01', 'D02', 'D06', 'D03'],
    allowRebuttals: true,
    requiresConsensus: false,
  },
  {
    round: 3,
    name: 'Converge',
    agents: ['D05', 'D04', 'D07'],
    allowRebuttals: false,
    requiresConsensus: true,
  },
] as const;

/**
 * Single argument in a debate
 */
export interface DebateArgumentDetail {
  readonly argumentId: string;
  readonly agentId: string;
  readonly round: DebateRound;
  readonly position: DebatePosition;
  readonly mainThesis: string;
  readonly supportingPoints: string[];
  readonly counterarguments?: string[];
  readonly evidence: Citation[];
  readonly conviction: number; // -100 to +100
  readonly confidence: number; // 0 to 1
  readonly timestamp: string;
}

/**
 * Rebuttal to an argument
 */
export interface DebateRebuttal {
  readonly rebuttalId: string;
  readonly targetArgumentId: string;
  readonly agentId: string;
  readonly round: DebateRound;
  readonly rebuttalPoints: string[];
  readonly newEvidence?: Citation[];
  readonly convictionImpact: number;
  readonly timestamp: string;
}

/**
 * Scenario from D07 Scenario Planner
 */
export interface DebateScenario {
  readonly scenarioId: string;
  readonly name: 'BULL' | 'BASE' | 'BEAR';
  readonly probability: number; // 0 to 1, must sum to 1
  readonly description: string;
  readonly keyAssumptions: string[];
  readonly priceTarget?: number;
  readonly expectedReturn?: number;
  readonly timeHorizon: string;
  readonly triggers: string[];
  readonly risks: string[];
}

/**
 * Kelly Criterion sizing from D04 Risk Arbiter
 */
export interface KellyCriterionResult {
  readonly winProbability: number;
  readonly expectedWinSize: number;
  readonly expectedLossSize: number;
  readonly kellyFraction: number;
  readonly halfKelly: number;
  readonly quarterKelly: number;
  readonly recommendedSize: number;
  readonly maxPositionSize: number;
  readonly rationale: string;
}

/**
 * Valuation synthesis from D03 Valuation Judge
 */
export interface ValuationSynthesis {
  readonly fairValueLow: number;
  readonly fairValueMid: number;
  readonly fairValueHigh: number;
  readonly currentPrice: number;
  readonly upsidePercent: number;
  readonly downsidePercent: number;
  readonly marginOfSafety: number;
  readonly valuationMethodsUsed: string[];
  readonly confidence: number;
  readonly summary: string;
}

/**
 * Result of a single debate round
 */
export interface DebateRoundResult {
  readonly round: DebateRound;
  readonly arguments: DebateArgumentDetail[];
  readonly rebuttals: DebateRebuttal[];
  readonly scenarios?: DebateScenario[];
  readonly netConviction: number; // Sum of all conviction scores
  readonly convictionShift?: number; // Change from previous round
  readonly consensusAction?: ConsensusAction;
  readonly dominantPosition: DebatePosition;
  readonly keyInsights: string[];
  readonly unresolvedPoints: string[];
  readonly completedAt: string;
}

/**
 * Final debate synthesis from D05
 */
export interface DebateSynthesis {
  readonly synthesisId: string;
  readonly sessionId: string;
  readonly symbol: string;

  // Position summary
  readonly finalPosition: DebatePosition;
  readonly finalAction: ConsensusAction;
  readonly finalConviction: number;
  readonly confidenceLevel: number;

  // Key points
  readonly bullCaseSummary: string;
  readonly bearCaseSummary: string;
  readonly keyRisks: string[];
  readonly keyOpportunities: string[];

  // Scenarios
  readonly scenarios: DebateScenario[];
  readonly probabilityWeightedReturn: number;

  // Sizing
  readonly kellySizing: KellyCriterionResult;
  readonly recommendedAction: string;

  // Valuation
  readonly valuationSynthesis: ValuationSynthesis;

  // Conviction evolution
  readonly convictionEvolution: {
    readonly round1: number;
    readonly round2: number;
    readonly round3: number;
  };

  // Metadata
  readonly totalArguments: number;
  readonly totalRebuttals: number;
  readonly citationCount: number;
  readonly synthesizedAt: string;
}

/**
 * Full debate session
 */
export interface DebateSession {
  readonly sessionId: string;
  readonly symbol: string;
  readonly startedAt: string;
  readonly completedAt?: string;
  readonly status: 'in_progress' | 'completed' | 'failed';
  readonly rounds: DebateRoundResult[];
  readonly synthesis?: DebateSynthesis;
  readonly transcript: DebateTranscriptEntry[];
}

/**
 * Transcript entry for debate history
 */
export interface DebateTranscriptEntry {
  readonly entryId: string;
  readonly round: DebateRound;
  readonly agentId: string;
  readonly agentName: string;
  readonly type: 'ARGUMENT' | 'REBUTTAL' | 'SCENARIO' | 'SYNTHESIS';
  readonly position: DebatePosition;
  readonly content: string;
  readonly conviction: number;
  readonly timestamp: string;
}

/**
 * Debate manager interface
 */
export interface IDebateManager {
  // Session management
  startDebate(sessionId: string, symbol: string): Promise<DebateSession>;
  loadDebate(sessionId: string): Promise<DebateSession | null>;
  saveDebate(debate: DebateSession): Promise<void>;

  // Round execution
  executeRound(sessionId: string, round: DebateRound): Promise<DebateRoundResult>;
  submitArgument(sessionId: string, argument: DebateArgumentDetail): Promise<void>;
  submitRebuttal(sessionId: string, rebuttal: DebateRebuttal): Promise<void>;

  // Synthesis
  synthesizeDebate(sessionId: string): Promise<DebateSynthesis>;

  // Queries
  getConvictionEvolution(sessionId: string): Promise<{ round1: number; round2: number; round3: number }>;
  getTranscript(sessionId: string): Promise<DebateTranscriptEntry[]>;
}

/**
 * Calculate net conviction from arguments
 */
export function calculateNetConviction(arguments_: DebateArgumentDetail[]): number {
  return arguments_.reduce((sum, arg) => sum + arg.conviction, 0);
}

/**
 * Determine consensus action from conviction
 */
export function convictionToAction(conviction: number): ConsensusAction {
  if (conviction >= 50) return 'STRONG_BUY';
  if (conviction >= 20) return 'BUY';
  if (conviction <= -50) return 'STRONG_SELL';
  if (conviction <= -20) return 'SELL';
  return 'HOLD';
}

/**
 * Validate scenario probabilities sum to 1
 */
export function validateScenarioProbabilities(scenarios: DebateScenario[]): boolean {
  const sum = scenarios.reduce((total, s) => total + s.probability, 0);
  return Math.abs(sum - 1.0) < 0.001; // Allow small floating point tolerance
}
