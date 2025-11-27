/**
 * Pipeline-Specific Debate Agents
 * SD01-03: Sector Debate
 * TD01-03: Theme Debate
 * MD01-03: Macro Debate
 * CAD01-04: Comparison Debate
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import type { DebatePosition } from '../../types/debate.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';
import type { DebatePayload } from './index.js';

/**
 * Base Pipeline Debate Agent
 */
abstract class PipelineDebateAgent extends BaseAgent<DebatePayload> {
  protected abstract readonly debatePosition: DebatePosition;
  protected abstract readonly pipeline: 'SECTOR' | 'THEME' | 'MACRO' | 'COMPARISON';

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): DebatePayload {
    const keyPoints = this.extractKeyPoints(rawOutput);
    const conviction = this.extractConviction(rawOutput);

    return {
      position: this.debatePosition,
      argument: rawOutput,
      keyPoints,
      evidence: [],
      rebuttals: [],
      conviction,
      wordCount: rawOutput.split(/\s+/).length,
    };
  }

  protected extractKeyPoints(text: string): string[] {
    const points: string[] = [];
    const matches = Array.from(text.matchAll(/(?:\d+\.|[-*])\s+(.+?)(?:\n|$)/g));
    for (const match of matches) {
      points.push(match[1].trim());
    }
    return points.slice(0, 10);
  }

  protected extractConviction(text: string): number {
    const match = text.match(/conviction[:\s]+([+-]?\d+)/i);
    if (match) {
      const score = parseInt(match[1], 10);
      return Math.max(-100, Math.min(100, score));
    }
    return this.debatePosition === 'BULL' ? 50 : this.debatePosition === 'BEAR' ? -50 : 0;
  }

  protected extractFindings(payload: DebatePayload, context: AgentContext): Finding[] {
    return payload.keyPoints.map((point, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: `${this.pipeline}_DEBATE` as FindingCategory,
      significance: 'MEDIUM',
      title: point.slice(0, 100),
      summary: point,
      detail: point,
      citations: [],
      confidence: 0.75,
      timestamp: new Date().toISOString(),
      tags: [this.pipeline.toLowerCase(), this.debatePosition.toLowerCase()],
    }));
  }

  protected extractClaims(payload: DebatePayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: DebatePayload, context: AgentContext): Citation[] {
    return [];
  }
}

// ============= SECTOR DEBATE AGENTS (SD01-SD03) =============

class SD01BullAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BULL';
  protected readonly pipeline = 'SECTOR' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SD01', name: 'Sector Bull', category: 'debate', version: '1.0.0', description: 'Makes bull case for sector allocation', promptFile: 'debate/SD01-sector-bull.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SD02BearAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BEAR';
  protected readonly pipeline = 'SECTOR' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SD02', name: 'Sector Bear', category: 'debate', version: '1.0.0', description: 'Makes bear case against sector allocation', promptFile: 'debate/SD02-sector-bear.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class SD03AllocatorAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';
  protected readonly pipeline = 'SECTOR' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'SD03', name: 'Sector Allocator', category: 'debate', version: '1.0.0', description: 'Synthesizes to sector allocation recommendation', promptFile: 'debate/SD03-sector-allocator.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

// ============= THEME DEBATE AGENTS (TD01-TD03) =============

class TD01BullAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BULL';
  protected readonly pipeline = 'THEME' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TD01', name: 'Theme Bull', category: 'debate', version: '1.0.0', description: 'Makes bull case for theme investment', promptFile: 'debate/TD01-theme-bull.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TD02BearAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BEAR';
  protected readonly pipeline = 'THEME' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TD02', name: 'Theme Bear', category: 'debate', version: '1.0.0', description: 'Makes bear case against theme investment', promptFile: 'debate/TD02-theme-bear.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class TD03AllocatorAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';
  protected readonly pipeline = 'THEME' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'TD03', name: 'Theme Allocator', category: 'debate', version: '1.0.0', description: 'Synthesizes to theme allocation recommendation', promptFile: 'debate/TD03-theme-allocator.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

// ============= MACRO DEBATE AGENTS (MD01-MD03) =============

class MD01RiskOnAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BULL';
  protected readonly pipeline = 'MACRO' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MD01', name: 'Risk-On Advocate', category: 'debate', version: '1.0.0', description: 'Makes case for risk-on positioning', promptFile: 'debate/MD01-risk-on.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MD02RiskOffAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BEAR';
  protected readonly pipeline = 'MACRO' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MD02', name: 'Risk-Off Advocate', category: 'debate', version: '1.0.0', description: 'Makes case for risk-off positioning', promptFile: 'debate/MD02-risk-off.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class MD03AllocatorAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';
  protected readonly pipeline = 'MACRO' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'MD03', name: 'Macro Allocator', category: 'debate', version: '1.0.0', description: 'Synthesizes to macro allocation recommendation', promptFile: 'debate/MD03-macro-allocator.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

// ============= COMPARISON DEBATE AGENTS (CAD01-CAD04) =============

class CAD01AdvocateAAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BULL';
  protected readonly pipeline = 'COMPARISON' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CAD01', name: 'Advocate A', category: 'debate', version: '1.0.0', description: 'Advocates for first company in comparison', promptFile: 'debate/CAD01-advocate-a.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CAD02AdvocateBAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'BEAR';
  protected readonly pipeline = 'COMPARISON' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CAD02', name: 'Advocate B', category: 'debate', version: '1.0.0', description: 'Advocates for second company in comparison', promptFile: 'debate/CAD02-advocate-b.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CAD03SynthesisAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'NEUTRAL';
  protected readonly pipeline = 'COMPARISON' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CAD03', name: 'Comparison Synthesis', category: 'debate', version: '1.0.0', description: 'Synthesizes comparison to final recommendation', promptFile: 'debate/CAD03-synthesis.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

class CAD04DevilAgent extends PipelineDebateAgent {
  protected readonly debatePosition: DebatePosition = 'CONTRARIAN';
  protected readonly pipeline = 'COMPARISON' as const;
  constructor(promptLoader?: PromptLoader) {
    super({ id: 'CAD04', name: 'Comparison Devils Advocate', category: 'debate', version: '1.0.0', description: 'Challenges the comparison consensus', promptFile: 'debate/CAD04-devils-advocate.md', requiredTools: [], model: 'claude-sonnet-4-5-20250929' }, promptLoader);
  }
}

/**
 * Create pipeline debate agent by ID
 */
export function createPipelineDebateAgent(agentId: string, promptLoader?: PromptLoader): PipelineDebateAgent | null {
  switch (agentId) {
    // Sector Debate
    case 'SD01': return new SD01BullAgent(promptLoader);
    case 'SD02': return new SD02BearAgent(promptLoader);
    case 'SD03': return new SD03AllocatorAgent(promptLoader);
    // Theme Debate
    case 'TD01': return new TD01BullAgent(promptLoader);
    case 'TD02': return new TD02BearAgent(promptLoader);
    case 'TD03': return new TD03AllocatorAgent(promptLoader);
    // Macro Debate
    case 'MD01': return new MD01RiskOnAgent(promptLoader);
    case 'MD02': return new MD02RiskOffAgent(promptLoader);
    case 'MD03': return new MD03AllocatorAgent(promptLoader);
    // Comparison Debate
    case 'CAD01': return new CAD01AdvocateAAgent(promptLoader);
    case 'CAD02': return new CAD02AdvocateBAgent(promptLoader);
    case 'CAD03': return new CAD03SynthesisAgent(promptLoader);
    case 'CAD04': return new CAD04DevilAgent(promptLoader);
    default: return null;
  }
}

/**
 * Get all pipeline debate agent IDs
 */
export function getPipelineDebateAgentIds(): string[] {
  return [
    // Sector Debate (3)
    'SD01', 'SD02', 'SD03',
    // Theme Debate (3)
    'TD01', 'TD02', 'TD03',
    // Macro Debate (3)
    'MD01', 'MD02', 'MD03',
    // Comparison Debate (4)
    'CAD01', 'CAD02', 'CAD03', 'CAD04',
  ];
}

/**
 * Get debate agents for a specific pipeline
 */
export function getDebateAgentsForPipeline(pipeline: string): string[] {
  switch (pipeline.toUpperCase()) {
    case 'SECTOR': return ['SD01', 'SD02', 'SD03'];
    case 'THEME': return ['TD01', 'TD02', 'TD03'];
    case 'MACRO': return ['MD01', 'MD02', 'MD03'];
    case 'COMPARISON': return ['CAD01', 'CAD02', 'CAD03', 'CAD04'];
    case 'STOCK': return ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07'];
    default: return [];
  }
}

// PipelineDebateAgent already exported above
