/**
 * Intent Classification Agents
 * IC-00: Query Classifier, IC-01: Disambiguator
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import type { PipelineType } from '../../types/pipeline.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Intent classification result
 */
export interface IntentPayload {
  /** Original query */
  query: string;

  /** Detected query type */
  queryType: 'TICKER' | 'COMPANY' | 'SECTOR' | 'THEME' | 'MACRO' | 'COMPARISON' | 'PORTFOLIO' | 'UNKNOWN';

  /** Extracted entities */
  entities: Array<{
    type: 'ticker' | 'company' | 'sector' | 'theme' | 'macro_topic';
    value: string;
    confidence: number;
  }>;

  /** Recommended pipeline */
  pipeline: PipelineType;

  /** Confidence in classification */
  confidence: number;

  /** Disambiguation needed */
  needsDisambiguation: boolean;

  /** Disambiguation options (if needed) */
  disambiguationOptions?: Array<{
    interpretation: string;
    pipeline: PipelineType;
    entities: string[];
  }>;
}

/**
 * Base Intent Agent
 */
export abstract class IntentAgent extends BaseAgent<IntentPayload> {
  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): IntentPayload {
    // Parse classification result
    const queryType = this.extractQueryType(rawOutput);
    const entities = this.extractEntities(rawOutput);
    const pipeline = this.determinePipeline(queryType);
    const confidence = this.extractConfidence(rawOutput);
    const needsDisambiguation = this.checkDisambiguation(rawOutput);

    return {
      query: context.symbol,
      queryType,
      entities,
      pipeline,
      confidence,
      needsDisambiguation,
      disambiguationOptions: needsDisambiguation ? this.extractDisambiguationOptions(rawOutput) : undefined,
    };
  }

  protected extractQueryType(text: string): IntentPayload['queryType'] {
    const typeMatch = text.match(/type[:\s]+(TICKER|COMPANY|SECTOR|THEME|MACRO|COMPARISON|PORTFOLIO)/i);
    if (typeMatch) {
      return typeMatch[1].toUpperCase() as IntentPayload['queryType'];
    }
    return 'UNKNOWN';
  }

  protected extractEntities(text: string): IntentPayload['entities'] {
    const entities: IntentPayload['entities'] = [];

    // Look for ticker patterns
    const tickerMatches = Array.from(text.matchAll(/ticker[:\s]+([A-Z]{1,5})/gi));
    for (const match of tickerMatches) {
      entities.push({ type: 'ticker', value: match[1].toUpperCase(), confidence: 0.9 });
    }

    // Look for company patterns
    const companyMatches = Array.from(text.matchAll(/company[:\s]+([^\n,]+)/gi));
    for (const match of companyMatches) {
      entities.push({ type: 'company', value: match[1].trim(), confidence: 0.85 });
    }

    // Look for sector patterns
    const sectorMatches = Array.from(text.matchAll(/sector[:\s]+([^\n,]+)/gi));
    for (const match of sectorMatches) {
      entities.push({ type: 'sector', value: match[1].trim(), confidence: 0.8 });
    }

    return entities;
  }

  protected determinePipeline(queryType: IntentPayload['queryType']): PipelineType {
    switch (queryType) {
      case 'TICKER':
      case 'COMPANY':
        return 'STOCK';
      case 'SECTOR':
        return 'SECTOR';
      case 'THEME':
        return 'THEME';
      case 'MACRO':
        return 'MACRO';
      case 'COMPARISON':
        return 'COMPARISON';
      case 'PORTFOLIO':
        return 'PORTFOLIO';
      default:
        return 'STOCK';
    }
  }

  protected extractConfidence(text: string): number {
    const confMatch = text.match(/confidence[:\s]+(\d+(?:\.\d+)?)/i);
    if (confMatch) {
      const conf = parseFloat(confMatch[1]);
      return conf > 1 ? conf / 100 : conf;
    }
    return 0.7;
  }

  protected checkDisambiguation(text: string): boolean {
    return /ambiguous|unclear|multiple|could be/i.test(text);
  }

  protected extractDisambiguationOptions(text: string): IntentPayload['disambiguationOptions'] {
    const options: NonNullable<IntentPayload['disambiguationOptions']> = [];

    const optionMatches = Array.from(text.matchAll(/option\s*\d*[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of optionMatches) {
      options.push({
        interpretation: match[1].trim(),
        pipeline: 'STOCK',
        entities: [],
      });
    }

    return options.length > 0 ? options : undefined;
  }

  protected extractFindings(payload: IntentPayload, _context: AgentContext): Finding[] {
    return [{
      findingId: `${this.config.id}-F1`,
      agentId: this.config.id,
      category: 'INTENT' as FindingCategory,
      significance: 'HIGH',
      title: `Query classified as ${payload.queryType}`,
      summary: `Query "${payload.query}" classified as ${payload.queryType} with ${(payload.confidence * 100).toFixed(0)}% confidence`,
      detail: `Pipeline: ${payload.pipeline}, Entities: ${payload.entities.map(e => e.value).join(', ')}`,
      citations: [],
      confidence: payload.confidence,
      timestamp: new Date().toISOString(),
      tags: ['intent', payload.queryType.toLowerCase()],
    }];
  }

  protected extractClaims(_payload: IntentPayload, _context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(_payload: IntentPayload, _context: AgentContext): Citation[] {
    return [];
  }
}

/**
 * IC-00: Query Classifier
 * Classifies query type and extracts entities
 */
class IC00ClassifierAgent extends IntentAgent {
  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'IC-00',
        name: 'Query Classifier',
        category: 'intent',
        version: '1.0.0',
        description: 'Classifies query type (ticker, company, sector, theme, macro, comparison) and extracts entities',
        promptFile: 'orchestration/IC-00-classifier.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * IC-01: Disambiguator
 * Resolves ambiguous queries
 */
class IC01DisambiguatorAgent extends IntentAgent {
  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'IC-01',
        name: 'Disambiguator',
        category: 'intent',
        version: '1.0.0',
        description: 'Resolves ambiguous queries by identifying multiple interpretations',
        promptFile: 'orchestration/IC-01-disambiguator.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }

  protected parseOutput(rawOutput: string, context: AgentContext): IntentPayload {
    const base = super.parseOutput(rawOutput, context);

    // Disambiguator always provides options
    if (!base.disambiguationOptions || base.disambiguationOptions.length === 0) {
      base.disambiguationOptions = this.generateDefaultOptions(context);
    }

    return base;
  }

  private generateDefaultOptions(context: AgentContext): IntentPayload['disambiguationOptions'] {
    return [
      { interpretation: `${context.symbol} as stock ticker`, pipeline: 'STOCK', entities: [context.symbol] },
      { interpretation: `${context.symbol} as company name`, pipeline: 'STOCK', entities: [context.symbol] },
    ];
  }
}

/**
 * Create intent agent by ID
 */
export function createIntentAgent(agentId: string, promptLoader?: PromptLoader): IntentAgent | null {
  switch (agentId) {
    case 'IC-00':
      return new IC00ClassifierAgent(promptLoader);
    case 'IC-01':
      return new IC01DisambiguatorAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all intent agent IDs
 */
export function getIntentAgentIds(): string[] {
  return ['IC-00', 'IC-01'];
}

// IntentAgent already exported above
