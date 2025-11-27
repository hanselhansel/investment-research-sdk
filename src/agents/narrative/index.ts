/**
 * Narrative Agents Index
 * N01-N04: Investment Story, Company Journey, Market Context, Variant Perception
 */

import type { AgentConfig, AgentContext, AgentOutput, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory, NonObviousInsight } from '../../types/finding.js';
import { BaseAgent, type AgentTool, type AgentExecutionOptions } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Narrative agent output payload
 */
export interface NarrativePayload {
  /** The main narrative content */
  narrative: string;

  /** Key themes identified */
  themes: string[];

  /** Story arc elements */
  storyArc: {
    hook: string;
    buildup: string;
    climax: string;
    resolution: string;
  };

  /** Non-obvious insights extracted */
  insights: NonObviousInsight[];

  /** Word count */
  wordCount: number;

  /** Confidence in narrative quality */
  confidence: number;
}

/**
 * Base Narrative Agent
 */
export abstract class NarrativeAgent extends BaseAgent<NarrativePayload> {
  protected abstract readonly narrativeFocus: string;
  protected readonly minWordCount: number = 2000;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return []; // Narrative agents primarily synthesize, no tools needed
  }

  protected parseOutput(rawOutput: string, context: AgentContext): NarrativePayload {
    // Extract themes from headers/sections
    const themes = this.extractThemes(rawOutput);

    // Extract story arc
    const storyArc = this.extractStoryArc(rawOutput);

    // Extract insights
    const insights = this.extractInsights(rawOutput);

    return {
      narrative: rawOutput,
      themes,
      storyArc,
      insights,
      wordCount: rawOutput.split(/\s+/).length,
      confidence: 0.8,
    };
  }

  protected extractThemes(text: string): string[] {
    const themes: string[] = [];
    const headerMatches = Array.from(text.matchAll(/^##\s+(.+)$/gm));
    for (const match of headerMatches) {
      themes.push(match[1]);
    }
    return themes.slice(0, 10);
  }

  protected extractStoryArc(text: string): NarrativePayload['storyArc'] {
    const sections = text.split(/^##/m);
    return {
      hook: sections[0]?.slice(0, 500) || '',
      buildup: sections[1]?.slice(0, 500) || '',
      climax: sections[2]?.slice(0, 500) || '',
      resolution: sections[sections.length - 1]?.slice(0, 500) || '',
    };
  }

  protected extractInsights(text: string): NonObviousInsight[] {
    const insights: NonObviousInsight[] = [];

    // Look for insight markers
    const insightPatterns = [
      /(?:non-obvious|surprising|unexpected|counter-intuitive):\s*(.+)/gi,
      /(?:insight|observation):\s*(.+)/gi,
    ];

    for (const pattern of insightPatterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        insights.push({
          noiId: `NOI-${insights.length + 1}`,
          category: 'BUSINESS_MODEL',
          insight: match[1],
          evidence: [],
          actionability: '',
          testability: '',
          surpriseFactor: 7,
          confidenceScore: 0.7,
          citations: [],
        });
      }
    }

    return insights;
  }

  protected extractFindings(payload: NarrativePayload, context: AgentContext): Finding[] {
    return payload.insights.map((insight, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: 'NARRATIVE' as FindingCategory,
      significance: 'MEDIUM',
      title: insight.insight.slice(0, 100),
      summary: insight.insight,
      detail: insight.insight,
      citations: [],
      confidence: insight.confidenceScore,
      timestamp: new Date().toISOString(),
      tags: ['NOI'],
    }));
  }

  protected extractClaims(payload: NarrativePayload, context: AgentContext): ClaimRegistryEntry[] {
    return []; // Narrative agents don't produce claims
  }

  protected extractCitations(payload: NarrativePayload, context: AgentContext): Citation[] {
    return []; // Narrative agents synthesize from research, don't add new citations
  }
}

/**
 * N01: Investment Story Agent
 * Creates the compelling investment thesis narrative
 */
class N01InvestmentStoryAgent extends NarrativeAgent {
  protected readonly narrativeFocus = 'investment_thesis';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'N01',
        name: 'Investment Story',
        category: 'narrative',
        version: '1.0.0',
        description: 'Creates compelling investment thesis narrative with hook and timing rationale',
        promptFile: 'narrative/N01-investment-story.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 2000,
      },
      promptLoader
    );
  }
}

/**
 * N02: Company Journey Agent
 * Tells the company's origin story and evolution
 */
class N02CompanyJourneyAgent extends NarrativeAgent {
  protected readonly narrativeFocus = 'company_history';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'N02',
        name: 'Company Journey',
        category: 'narrative',
        version: '1.0.0',
        description: 'Chronicles company origins, pivots, and character arc',
        promptFile: 'narrative/N02-company-journey.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 2000,
      },
      promptLoader
    );
  }
}

/**
 * N03: Market Context Agent
 * Situates the company within market dynamics
 */
class N03MarketContextAgent extends NarrativeAgent {
  protected readonly narrativeFocus = 'market_position';

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'N03',
        name: 'Market Context',
        category: 'narrative',
        version: '1.0.0',
        description: 'Analyzes cycle position, industry dynamics, and competitive landscape',
        promptFile: 'narrative/N03-market-context.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 2000,
      },
      promptLoader
    );
  }
}

/**
 * N04: Variant Perception Agent
 * Synthesizes non-obvious insights and consensus gaps
 */
class N04VariantPerceptionAgent extends NarrativeAgent {
  protected readonly narrativeFocus = 'variant_perception';
  protected readonly minWordCount: number = 1500;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'N04',
        name: 'Variant Perception',
        category: 'narrative',
        version: '1.0.0',
        description: 'Aggregates NOIs, identifies consensus gaps, surfaces non-obvious insights',
        promptFile: 'narrative/N04-variant-perception.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
        minWordCount: 1500,
      },
      promptLoader
    );
  }

  protected extractInsights(text: string): NonObviousInsight[] {
    const insights = super.extractInsights(text);

    // N04 should identify more insights as its primary function
    const noiCategories: NonObviousInsight['category'][] = [
      'BUSINESS_MODEL', 'COMPETITIVE', 'VALUATION', 'CATALYST', 'RISK', 'MANAGEMENT'
    ];

    // Look for category-specific insights
    for (const category of noiCategories) {
      const categoryPattern = new RegExp(`${category.toLowerCase()}[:\\s]+(.+)`, 'gi');
      const matches = Array.from(text.matchAll(categoryPattern));
      for (const match of matches) {
        if (!insights.some(i => i.insight === match[1])) {
          insights.push({
            noiId: `NOI-${insights.length + 1}`,
            category,
            insight: match[1],
            evidence: [],
            actionability: '',
            testability: '',
            surpriseFactor: 8,
            confidenceScore: 0.75,
            citations: [],
          });
        }
      }
    }

    return insights;
  }
}

/**
 * Create narrative agent by ID
 */
export function createNarrativeAgent(agentId: string, promptLoader?: PromptLoader): NarrativeAgent | null {
  switch (agentId) {
    case 'N01':
      return new N01InvestmentStoryAgent(promptLoader);
    case 'N02':
      return new N02CompanyJourneyAgent(promptLoader);
    case 'N03':
      return new N03MarketContextAgent(promptLoader);
    case 'N04':
      return new N04VariantPerceptionAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all narrative agent IDs
 */
export function getNarrativeAgentIds(): string[] {
  return ['N01', 'N02', 'N03', 'N04'];
}

// NarrativeAgent already exported above
