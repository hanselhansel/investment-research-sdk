/**
 * ResearchAgent Base Class
 * Specialized base class for research agents (R01-R12)
 */

import type {
  AgentConfig,
  AgentContext,
  ClaimRegistryEntry,
} from '../types/agent.js';
import type {
  Citation,
  CitationSource,
  Finding,
  FindingCategory,
  FindingMetric,
  ReliabilityTier,
  SourceType,
} from '../types/finding.js';
import { BaseAgent, type AgentTool, type AgentExecutionOptions } from './base-agent.js';
import type { PromptLoader } from '../utils/prompt-loader.js';

/**
 * Research agent output payload
 */
export interface ResearchPayload {
  /** Executive summary */
  summary: string;

  /** Key findings from research */
  findings: ResearchFinding[];

  /** Metrics extracted */
  metrics: ResearchMetric[];

  /** Sources used */
  sources: ResearchSource[];

  /** Analysis sections */
  sections: ResearchSection[];

  /** Confidence assessment */
  confidence: {
    overall: number;
    dataQuality: number;
    sourceReliability: number;
  };

  /** Risks identified */
  risks?: string[];

  /** Opportunities identified */
  opportunities?: string[];
}

/**
 * Research finding structure
 */
export interface ResearchFinding {
  id: string;
  category: FindingCategory;
  title: string;
  description: string;
  significance: 'HIGH' | 'MEDIUM' | 'LOW';
  evidence: string[];
  sourceIds: string[];
  confidence: number;
  isNOI?: boolean; // Non-Obvious Insight flag
}

/**
 * Research metric structure
 */
export interface ResearchMetric {
  path: string;
  value: number | string;
  displayValue: string;
  unit?: string;
  period?: string;
  periodEndDate?: string;
  yoyChange?: number;
  qoqChange?: number;
  sourceId: string;
  confidence: number;
  requiresVerification: boolean;
}

/**
 * Research source structure
 */
export interface ResearchSource {
  id: string;
  type: SourceType;
  tier: ReliabilityTier;
  name: string;
  url?: string;
  publishDate?: string;
  accessDate: string;
  quote?: string;
  pageNumber?: number;
}

/**
 * Research section structure
 */
export interface ResearchSection {
  title: string;
  content: string;
  findings: string[]; // Finding IDs
  metrics: string[]; // Metric paths
}

/**
 * Web search tool result
 */
interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedDate?: string;
}

/**
 * Web fetch tool result
 */
interface WebFetchResult {
  url: string;
  content: string;
  title?: string;
  fetchedAt: string;
}

/**
 * Tool handler type
 */
type ToolHandler<T> = (input: unknown) => Promise<T>;

/**
 * Abstract base class for research agents
 */
export abstract class ResearchAgent extends BaseAgent<ResearchPayload> {
  /** Category of research this agent focuses on */
  protected abstract readonly researchCategory: FindingCategory;

  /** Minimum number of sources required */
  protected readonly minSources: number = 5;

  /** Minimum number of metrics to extract */
  protected readonly minMetrics: number = 3;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  /**
   * Get tools available to research agents
   */
  protected getTools(): AgentTool[] {
    return [
      this.createWebSearchTool(),
      this.createWebFetchTool(),
      this.createReadFileTool(),
    ];
  }

  /**
   * Handler for web search
   */
  private webSearchHandler: ToolHandler<WebSearchResult[]> = async (input) => {
    const params = input as { query: string; dateRange?: string };
    // This will be implemented with actual web search
    // Placeholder returns empty results
    return [];
  };

  /**
   * Create web search tool
   */
  protected createWebSearchTool(): AgentTool {
    return {
      name: 'WebSearch',
      description: 'Search the web for information about a company, topic, or query',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The search query',
          },
          dateRange: {
            type: 'string',
            enum: ['day', 'week', 'month', 'year', 'all'],
            description: 'Filter results by date range',
          },
        },
        required: ['query'],
      },
      run: this.webSearchHandler,
    };
  }

  /**
   * Handler for web fetch
   */
  private webFetchHandler: ToolHandler<WebFetchResult> = async (input) => {
    const params = input as { url: string; extractType?: string };
    // This will be implemented with actual web fetch
    return {
      url: params.url,
      content: '',
      fetchedAt: new Date().toISOString(),
    };
  };

  /**
   * Create web fetch tool
   */
  protected createWebFetchTool(): AgentTool {
    return {
      name: 'WebFetch',
      description: 'Fetch and extract content from a specific URL',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'The URL to fetch',
          },
          extractType: {
            type: 'string',
            enum: ['full', 'article', 'table', 'summary'],
            description: 'What type of content to extract',
          },
        },
        required: ['url'],
      },
      run: this.webFetchHandler,
    };
  }

  /**
   * Handler for file read
   */
  private readFileHandler: ToolHandler<string> = async (input) => {
    const params = input as { path: string };
    // This will be implemented with actual file read
    return '';
  };

  /**
   * Create file read tool (for SEC filings, etc.)
   */
  protected createReadFileTool(): AgentTool {
    return {
      name: 'Read',
      description: 'Read a local file or previously cached document',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Path to the file to read',
          },
        },
        required: ['path'],
      },
      run: this.readFileHandler,
    };
  }

  /**
   * Parse research output from raw agent response
   */
  protected parseOutput(rawOutput: string, context: AgentContext): ResearchPayload {
    // Try to parse structured output (JSON blocks)
    const jsonMatch = rawOutput.match(/```json\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        return this.normalizePayload(parsed);
      } catch {
        // Fall through to text parsing
      }
    }

    // Parse from unstructured text
    return this.parseUnstructuredOutput(rawOutput, context);
  }

  /**
   * Normalize a parsed payload to ensure required fields
   */
  protected normalizePayload(parsed: Partial<ResearchPayload>): ResearchPayload {
    return {
      summary: parsed.summary || '',
      findings: parsed.findings || [],
      metrics: parsed.metrics || [],
      sources: parsed.sources || [],
      sections: parsed.sections || [],
      confidence: parsed.confidence || {
        overall: 0.5,
        dataQuality: 0.5,
        sourceReliability: 0.5,
      },
      risks: parsed.risks,
      opportunities: parsed.opportunities,
    };
  }

  /**
   * Parse unstructured text output into ResearchPayload
   * Subclasses can override for specific parsing logic
   */
  protected parseUnstructuredOutput(rawOutput: string, context: AgentContext): ResearchPayload {
    // Extract sections by headers
    const sections = this.extractSections(rawOutput);

    // Extract findings from text
    const findings = this.extractFindingsFromText(rawOutput, context);

    // Extract metrics from text
    const metrics = this.extractMetricsFromText(rawOutput);

    // Extract sources from citations
    const sources = this.extractSourcesFromText(rawOutput);

    // Build summary from first section or intro
    const summary = sections[0]?.content.slice(0, 500) || rawOutput.slice(0, 500);

    return {
      summary,
      findings,
      metrics,
      sources,
      sections,
      confidence: {
        overall: 0.6,
        dataQuality: 0.6,
        sourceReliability: sources.length > 0 ? 0.7 : 0.4,
      },
    };
  }

  /**
   * Extract sections from markdown-formatted text
   */
  protected extractSections(text: string): ResearchSection[] {
    const sections: ResearchSection[] = [];
    const headerRegex = /^##\s+(.+)$/gm;
    let lastIndex = 0;
    let lastTitle = '';
    let match;

    while ((match = headerRegex.exec(text)) !== null) {
      if (lastTitle) {
        sections.push({
          title: lastTitle,
          content: text.slice(lastIndex, match.index).trim(),
          findings: [],
          metrics: [],
        });
      }
      lastTitle = match[1];
      lastIndex = match.index + match[0].length;
    }

    // Add last section
    if (lastTitle) {
      sections.push({
        title: lastTitle,
        content: text.slice(lastIndex).trim(),
        findings: [],
        metrics: [],
      });
    }

    return sections;
  }

  /**
   * Extract findings from unstructured text
   */
  protected extractFindingsFromText(text: string, context: AgentContext): ResearchFinding[] {
    const findings: ResearchFinding[] = [];

    // Look for bullet points with significant statements
    const bulletRegex = /^[-*]\s+(.+)$/gm;
    let match;
    let findingIndex = 1;

    while ((match = bulletRegex.exec(text)) !== null) {
      const statement = match[1];

      // Check if it's a significant finding (contains numbers or key terms)
      if (this.isSignificantStatement(statement)) {
        findings.push({
          id: `F${String(findingIndex++).padStart(3, '0')}`,
          category: this.researchCategory,
          title: statement.slice(0, 100),
          description: statement,
          significance: this.assessSignificance(statement),
          evidence: [statement],
          sourceIds: [],
          confidence: 0.6,
        });
      }
    }

    return findings.slice(0, 20); // Limit to top 20
  }

  /**
   * Check if a statement is significant enough to be a finding
   */
  protected isSignificantStatement(statement: string): boolean {
    // Contains numbers (likely metrics)
    if (/\d+/.test(statement)) return true;

    // Contains key financial terms
    const keyTerms = [
      'revenue', 'profit', 'margin', 'growth', 'decline',
      'increase', 'decrease', 'beat', 'miss', 'guidance',
      'acquisition', 'partnership', 'launch', 'expand',
    ];

    return keyTerms.some(term => statement.toLowerCase().includes(term));
  }

  /**
   * Assess significance of a finding
   */
  protected assessSignificance(statement: string): 'HIGH' | 'MEDIUM' | 'LOW' {
    const highSignificanceTerms = ['record', 'significant', 'major', 'breakthrough', 'critical'];
    const mediumSignificanceTerms = ['notable', 'important', 'key', 'substantial'];

    if (highSignificanceTerms.some(t => statement.toLowerCase().includes(t))) {
      return 'HIGH';
    }
    if (mediumSignificanceTerms.some(t => statement.toLowerCase().includes(t))) {
      return 'MEDIUM';
    }
    return 'LOW';
  }

  /**
   * Extract metrics from unstructured text
   */
  protected extractMetricsFromText(text: string): ResearchMetric[] {
    const metrics: ResearchMetric[] = [];

    // Pattern for currency values
    const currencyRegex = /\$[\d,]+(?:\.\d+)?(?:\s*(?:billion|million|B|M))?/gi;

    // Extract currency values
    const currencyMatches = text.matchAll(currencyRegex);
    for (const match of currencyMatches) {
      const value = this.parseCurrencyValue(match[0]);
      if (value !== null) {
        metrics.push({
          path: `extracted.currency.${metrics.length}`,
          value,
          displayValue: match[0],
          sourceId: '',
          confidence: 0.5,
          requiresVerification: true,
        });
      }
    }

    return metrics.slice(0, 30); // Limit to 30 metrics
  }

  /**
   * Parse currency value from string
   */
  protected parseCurrencyValue(str: string): number | null {
    const clean = str.replace(/[$,]/g, '');
    let value = parseFloat(clean);

    if (isNaN(value)) return null;

    if (/billion|B/i.test(str)) {
      value *= 1_000_000_000;
    } else if (/million|M/i.test(str)) {
      value *= 1_000_000;
    }

    return value;
  }

  /**
   * Extract sources from citations in text
   */
  protected extractSourcesFromText(text: string): ResearchSource[] {
    const sources: ResearchSource[] = [];

    // Pattern for inline citations [1], [2], etc.
    const citationRegex = /\[(\d+)\]/g;
    const citedNumbers = new Set<number>();

    let match;
    while ((match = citationRegex.exec(text)) !== null) {
      citedNumbers.add(parseInt(match[1], 10));
    }

    // Look for source list at end of document
    const sourceListRegex = /\[(\d+)\]\s*(.+?)(?=\[\d+\]|$)/gs;
    while ((match = sourceListRegex.exec(text)) !== null) {
      const num = parseInt(match[1], 10);
      const sourceText = match[2].trim();

      // Parse URL if present
      const urlMatch = sourceText.match(/https?:\/\/[^\s)]+/);

      sources.push({
        id: `S${String(num).padStart(3, '0')}`,
        type: this.inferSourceType(sourceText, urlMatch?.[0]),
        tier: this.inferReliabilityTier(sourceText, urlMatch?.[0]),
        name: sourceText.slice(0, 100),
        url: urlMatch?.[0],
        accessDate: new Date().toISOString(),
      });
    }

    return sources;
  }

  /**
   * Infer source type from text and URL
   */
  protected inferSourceType(text: string, url?: string): SourceType {
    const lower = text.toLowerCase();
    const urlLower = url?.toLowerCase() || '';

    if (urlLower.includes('sec.gov') || lower.includes('10-k') || lower.includes('10-q')) {
      return 'SEC_FILING';
    }
    if (lower.includes('earnings') || lower.includes('call transcript')) {
      return 'EARNINGS_CALL';
    }
    if (lower.includes('bloomberg') || lower.includes('reuters') || lower.includes('wsj')) {
      return 'NEWS_ARTICLE';
    }
    if (lower.includes('analyst') || lower.includes('research note')) {
      return 'ANALYST_REPORT';
    }
    if (urlLower.includes('yahoo') || urlLower.includes('google.com/finance')) {
      return 'DATA_PROVIDER';
    }

    return 'OTHER';
  }

  /**
   * Infer reliability tier from source
   */
  protected inferReliabilityTier(text: string, url?: string): ReliabilityTier {
    const type = this.inferSourceType(text, url);

    switch (type) {
      case 'SEC_FILING':
      case 'EARNINGS_CALL':
        return 'PRIMARY';
      case 'NEWS_ARTICLE':
      case 'ANALYST_REPORT':
      case 'DATA_PROVIDER':
        return 'SECONDARY';
      default:
        return 'TERTIARY';
    }
  }

  /**
   * Extract findings from payload
   */
  protected extractFindings(payload: ResearchPayload, context: AgentContext): Finding[] {
    return payload.findings.map(f => ({
      findingId: f.id,
      agentId: this.config.id,
      category: f.category,
      significance: f.significance,
      title: f.title,
      summary: f.description,
      detail: f.evidence.join('\n'),
      citations: [], // Will be linked separately
      confidence: f.confidence,
      timestamp: new Date().toISOString(),
      tags: f.isNOI ? ['NOI'] : undefined,
    }));
  }

  /**
   * Extract claims for SoT verification
   */
  protected extractClaims(payload: ResearchPayload, context: AgentContext): ClaimRegistryEntry[] {
    return payload.metrics
      .filter(m => m.requiresVerification)
      .map(m => ({
        claimId: `${this.config.id}-${m.path}-${Date.now()}`,
        metricPath: m.path,
        proposedValue: m.value,
        displayValue: m.displayValue,
        unit: m.unit,
        period: m.period,
        periodEndDate: m.periodEndDate,
        source: {
          sourceId: m.sourceId,
          type: 'OTHER' as SourceType,
          tier: 'SECONDARY' as ReliabilityTier,
          name: 'Extracted from research',
          accessLevel: 'FREE' as const,
          retrievedAt: new Date().toISOString(),
        },
        confidence: m.confidence,
        priority: m.confidence > 0.8 ? 'HIGH' : m.confidence > 0.5 ? 'MEDIUM' : 'LOW',
        requiresVerification: true,
      }));
  }

  /**
   * Extract citations from payload
   */
  protected extractCitations(payload: ResearchPayload, context: AgentContext): Citation[] {
    return payload.sources.map((s, index) => ({
      citationId: s.id,
      referenceNumber: index + 1,
      source: {
        sourceId: s.id,
        type: s.type,
        tier: s.tier,
        name: s.name,
        url: s.url,
        accessLevel: 'FREE' as const,
        publishDate: s.publishDate,
        retrievedAt: s.accessDate,
      },
      quote: s.quote,
      context: s.name,
      pageNumber: s.pageNumber,
    }));
  }

  /**
   * Build search queries for this agent's research focus
   * Override in specific agents to provide targeted queries
   */
  protected abstract buildSearchQueries(context: AgentContext): string[];

  /**
   * Get primary source URLs for this agent's research focus
   * Override in specific agents to provide key URLs
   */
  protected abstract getPrimarySourceUrls(context: AgentContext): string[];
}

/**
 * Create a research agent from configuration
 */
export function createResearchAgent(
  agentId: string,
  config: AgentConfig,
  promptLoader?: PromptLoader
): ResearchAgent {
  // Factory function for creating specific research agents
  // This will be expanded as we implement each R01-R12 agent
  throw new Error(`Research agent ${agentId} not yet implemented`);
}
