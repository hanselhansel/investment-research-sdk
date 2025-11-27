/**
 * Debate Agents Index
 * D01-D07: Bull, Bear, Valuation Judge, Risk Arbiter, Synthesis, Devil's Advocate, Scenario Planner
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory, NonObviousInsight } from '../../types/finding.js';
import type { ConvictionScore, DebatePosition, DebateRound } from '../../types/debate.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Debate agent output payload
 */
export interface DebatePayload {
  /** The agent's position */
  position: DebatePosition;

  /** Main argument content */
  argument: string;

  /** Key points in the argument */
  keyPoints: string[];

  /** Evidence supporting the position */
  evidence: Array<{
    claim: string;
    source: string;
    strength: 'strong' | 'moderate' | 'weak';
  }>;

  /** Rebuttals to opposing views */
  rebuttals: Array<{
    opposingPoint: string;
    counter: string;
  }>;

  /** Conviction score (-100 to +100) */
  conviction: ConvictionScore;

  /** Risk/reward analysis */
  riskReward?: {
    upside: number;
    downside: number;
    probability: number;
  };

  /** Scenarios (for D07) */
  scenarios?: Array<{
    name: string;
    probability: number;
    priceTarget: number;
    description: string;
  }>;

  /** Final recommendation (for D05) */
  recommendation?: {
    action: 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';
    confidence: number;
    timeframe: string;
    positionSize?: number;
  };

  /** Word count */
  wordCount: number;
}

/**
 * Base Debate Agent
 */
export abstract class DebateAgent extends BaseAgent<DebatePayload> {
  protected abstract readonly debatePosition: DebatePosition;
  protected readonly minWordCount: number = 1500;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return []; // Debate agents synthesize from prior research, no tools needed
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    // Extract key points
    const keyPoints = this.extractKeyPoints(rawOutput);

    // Extract evidence
    const evidence = this.extractEvidence(rawOutput);

    // Extract rebuttals
    const rebuttals = this.extractRebuttals(rawOutput);

    // Extract conviction score
    const conviction = this.extractConviction(rawOutput);

    return {
      position: this.debatePosition,
      argument: rawOutput,
      keyPoints,
      evidence,
      rebuttals,
      conviction,
      wordCount: rawOutput.split(/\s+/).length,
    };
  }

  protected extractKeyPoints(text: string): string[] {
    const points: string[] = [];

    // Look for numbered points or bullet points
    const bulletMatches = Array.from(text.matchAll(/^[\-\*]\s+(.+)$/gm));
    for (const match of bulletMatches) {
      points.push(match[1]);
    }

    const numberedMatches = Array.from(text.matchAll(/^\d+\.\s+(.+)$/gm));
    for (const match of numberedMatches) {
      points.push(match[1]);
    }

    // Look for "Key Point:" patterns
    const keyPointMatches = Array.from(text.matchAll(/(?:key point|main argument|thesis):\s*(.+)/gi));
    for (const match of keyPointMatches) {
      points.push(match[1]);
    }

    return points.slice(0, 10);
  }

  protected extractEvidence(text: string): DebatePayload['evidence'] {
    const evidence: DebatePayload['evidence'] = [];

    // Look for evidence patterns
    const evidencePatterns = [
      /(?:evidence|data|fact):\s*(.+?)(?:\[(\d+)\])?$/gim,
      /according to (.+?),\s*(.+)/gi,
    ];

    for (const pattern of evidencePatterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        evidence.push({
          claim: match[1],
          source: match[2] || 'research',
          strength: 'moderate',
        });
      }
    }

    return evidence.slice(0, 15);
  }

  protected extractRebuttals(text: string): DebatePayload['rebuttals'] {
    const rebuttals: DebatePayload['rebuttals'] = [];

    // Look for rebuttal patterns
    const rebuttalMatches = Array.from(
      text.matchAll(/(?:however|but|counter|rebuttal|while .+ argue):\s*(.+)/gi)
    );

    for (const match of rebuttalMatches) {
      rebuttals.push({
        opposingPoint: 'opposing view',
        counter: match[1],
      });
    }

    return rebuttals;
  }

  protected extractConviction(text: string): ConvictionScore {
    // Look for explicit conviction scores
    const convictionMatch = text.match(/conviction[:\s]+([+-]?\d+)/i);
    if (convictionMatch) {
      const score = parseInt(convictionMatch[1], 10);
      return Math.max(-100, Math.min(100, score)) as ConvictionScore;
    }

    // Infer from position
    switch (this.debatePosition) {
      case 'BULL':
        return 50;
      case 'BEAR':
        return -50;
      default:
        return 0;
    }
  }

  protected extractFindings(payload: DebatePayload, context: AgentContext): Finding[] {
    return payload.keyPoints.map((point, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: 'DEBATE' as FindingCategory,
      significance: 'MEDIUM',
      title: point.slice(0, 100),
      summary: point,
      detail: point,
      citations: [],
      confidence: 0.75,
      timestamp: new Date().toISOString(),
      tags: [this.debatePosition],
    }));
  }

  protected extractClaims(_payload: DebatePayload, _context: AgentContext): ClaimRegistryEntry[] {
    // Debate agents don't produce verifiable claims - they synthesize from existing research
    return [];
  }

  protected extractCitations(_payload: DebatePayload, _context: AgentContext): Citation[] {
    return []; // Debate agents reference prior research citations
  }
}

/**
 * D01: Bull Advocate
 * Makes the strongest possible bull case
 */
class D01BullAdvocateAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'BULL';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D01',
        name: 'Bull Advocate',
        category: 'debate',
        version: '1.0.0',
        description: 'Makes the strongest possible bull case for the investment',
        promptFile: 'debate/D01-bull-advocate.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Bulls should have positive conviction
    if (base.conviction <= 0) {
      base.conviction = 50;
    }

    return base;
  }
}

/**
 * D02: Bear Advocate
 * Makes the strongest possible bear case
 */
class D02BearAdvocateAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'BEAR';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D02',
        name: 'Bear Advocate',
        category: 'debate',
        version: '1.0.0',
        description: 'Makes the strongest possible bear case against the investment',
        promptFile: 'debate/D02-bear-advocate.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Bears should have negative conviction
    if (base.conviction >= 0) {
      base.conviction = -50;
    }

    return base;
  }
}

/**
 * D03: Valuation Judge
 * Evaluates fair value and valuation scenarios
 */
class D03ValuationJudgeAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D03',
        name: 'Valuation Judge',
        category: 'debate',
        version: '1.0.0',
        description: 'Evaluates fair value using multiple methodologies',
        promptFile: 'debate/D03-valuation-judge.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Extract valuation scenarios
    const scenarios = this.extractValuationScenarios(rawOutput);
    if (scenarios && scenarios.length > 0) {
      base.scenarios = scenarios;
    }

    return base;
  }

  private extractValuationScenarios(text: string): DebatePayload['scenarios'] {
    const scenarios: NonNullable<DebatePayload['scenarios']> = [];

    // Look for bull/base/bear case patterns
    const casePatterns = [
      { name: 'Bull Case', pattern: /bull\s*case[:\s]+\$?(\d+(?:\.\d+)?)/i },
      { name: 'Base Case', pattern: /base\s*case[:\s]+\$?(\d+(?:\.\d+)?)/i },
      { name: 'Bear Case', pattern: /bear\s*case[:\s]+\$?(\d+(?:\.\d+)?)/i },
    ];

    for (const { name, pattern } of casePatterns) {
      const match = text.match(pattern);
      if (match) {
        scenarios.push({
          name,
          probability: name === 'Base Case' ? 0.5 : 0.25,
          priceTarget: parseFloat(match[1]),
          description: `${name} scenario`,
        });
      }
    }

    return scenarios;
  }
}

/**
 * D04: Risk Arbiter
 * Evaluates risk/reward and position sizing
 */
class D04RiskArbiterAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D04',
        name: 'Risk Arbiter',
        category: 'debate',
        version: '1.0.0',
        description: 'Evaluates risk/reward ratio and optimal position sizing via Kelly Criterion',
        promptFile: 'debate/D04-risk-arbiter.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Extract risk/reward metrics
    base.riskReward = this.extractRiskReward(rawOutput);

    return base;
  }

  private extractRiskReward(text: string): DebatePayload['riskReward'] {
    const upsideMatch = text.match(/upside[:\s]+(\d+(?:\.\d+)?)/i);
    const downsideMatch = text.match(/downside[:\s]+(\d+(?:\.\d+)?)/i);
    const probMatch = text.match(/probability[:\s]+(\d+(?:\.\d+)?)/i);

    return {
      upside: upsideMatch ? parseFloat(upsideMatch[1]) : 20,
      downside: downsideMatch ? parseFloat(downsideMatch[1]) : 15,
      probability: probMatch ? parseFloat(probMatch[1]) / 100 : 0.55,
    };
  }
}

/**
 * D05: Synthesis
 * Synthesizes all perspectives into final recommendation
 */
class D05SynthesisAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D05',
        name: 'Synthesis',
        category: 'debate',
        version: '1.0.0',
        description: 'Synthesizes all debate perspectives into final consensus recommendation',
        promptFile: 'debate/D05-synthesis.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 2000,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Extract final recommendation
    base.recommendation = this.extractRecommendation(rawOutput);

    return base;
  }

  private extractRecommendation(text: string): DebatePayload['recommendation'] {
    let action: NonNullable<DebatePayload['recommendation']>['action'] = 'HOLD';

    // Look for recommendation patterns
    if (/strong\s*buy/i.test(text)) action = 'STRONG_BUY';
    else if (/\bbuy\b/i.test(text)) action = 'BUY';
    else if (/strong\s*sell/i.test(text)) action = 'STRONG_SELL';
    else if (/\bsell\b/i.test(text)) action = 'SELL';

    const confidenceMatch = text.match(/confidence[:\s]+(\d+)/i);
    const sizeMatch = text.match(/position\s*size[:\s]+(\d+(?:\.\d+)?)/i);

    return {
      action,
      confidence: confidenceMatch ? parseInt(confidenceMatch[1], 10) / 100 : 0.7,
      timeframe: '12 months',
      positionSize: sizeMatch ? parseFloat(sizeMatch[1]) : undefined,
    };
  }
}

/**
 * D06: Devil's Advocate
 * Challenges the emerging consensus
 */
class D06DevilsAdvocateAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'CONTRARIAN';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D06',
        name: "Devil's Advocate",
        category: 'debate',
        version: '1.0.0',
        description: 'Challenges emerging consensus and stress-tests the thesis',
        promptFile: 'debate/D06-devils-advocate.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }
}

/**
 * D07: Scenario Planner
 * Maps out all possible scenarios and probabilities
 */
class D07ScenarioPlannerAgent extends DebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'D07',
        name: 'Scenario Planner',
        category: 'debate',
        version: '1.0.0',
        description: 'Maps all possible scenarios with probability-weighted outcomes',
        promptFile: 'debate/D07-scenario-planner.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const base = super.parseOutput(rawOutput, context);

    // Extract scenarios
    base.scenarios = this.extractScenarios(rawOutput);

    return base;
  }

  private extractScenarios(text: string): DebatePayload['scenarios'] {
    const scenarios: NonNullable<DebatePayload['scenarios']> = [];

    // Look for scenario headers
    const scenarioMatches = Array.from(
      text.matchAll(/(?:scenario|case)\s*(?:\d+)?[:\s]+(.+?)(?:\n|probability[:\s]+(\d+))/gi)
    );

    for (const match of scenarioMatches) {
      const name = match[1].trim();
      const probability = match[2] ? parseInt(match[2], 10) / 100 : 0.25;

      // Try to find price target
      const priceMatch = text.match(new RegExp(`${name}.*?\\$?(\\d+(?:\\.\\d+)?)`, 'i'));

      scenarios.push({
        name,
        probability,
        priceTarget: priceMatch ? parseFloat(priceMatch[1]) : 0,
        description: name,
      });
    }

    // Default scenarios if none found
    if (scenarios.length === 0) {
      scenarios.push(
        { name: 'Bull Case', probability: 0.25, priceTarget: 0, description: 'Optimistic scenario' },
        { name: 'Base Case', probability: 0.5, priceTarget: 0, description: 'Most likely scenario' },
        { name: 'Bear Case', probability: 0.25, priceTarget: 0, description: 'Pessimistic scenario' }
      );
    }

    return scenarios;
  }
}

/**
 * Create debate agent by ID
 */
export function createDebateAgent(agentId: string, promptLoader?: PromptLoader): DebateAgent | null {
  switch (agentId) {
    case 'D01':
      return new D01BullAdvocateAgent(promptLoader);
    case 'D02':
      return new D02BearAdvocateAgent(promptLoader);
    case 'D03':
      return new D03ValuationJudgeAgent(promptLoader);
    case 'D04':
      return new D04RiskArbiterAgent(promptLoader);
    case 'D05':
      return new D05SynthesisAgent(promptLoader);
    case 'D06':
      return new D06DevilsAdvocateAgent(promptLoader);
    case 'D07':
      return new D07ScenarioPlannerAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all debate agent IDs
 */
export function getDebateAgentIds(): string[] {
  return ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07'];
}

/**
 * Debate round configuration
 */
export const DEBATE_ROUNDS: DebateRound[] = [
  {
    roundNumber: 1,
    name: 'Opening Arguments',
    participants: ['D01', 'D02', 'D03', 'D04', 'D07'],
    focus: 'Present initial positions',
  },
  {
    roundNumber: 2,
    name: 'Rebuttal',
    participants: ['D01', 'D02', 'D06', 'D03'],
    focus: 'Counter opposing arguments',
  },
  {
    roundNumber: 3,
    name: 'Convergence',
    participants: ['D05', 'D04', 'D07'],
    focus: 'Synthesize to final recommendation',
  },
];

// DebateAgent already exported above
