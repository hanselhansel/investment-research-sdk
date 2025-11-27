/**
 * Research Agents Index
 * Exports all R01-R12 research agents
 */

import type { AgentConfig, AgentContext } from '../../types/agent.js';
import type { FindingCategory } from '../../types/finding.js';
import { ResearchAgent, type ResearchPayload } from '../research-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

// Export R01
export { R01SecFilingsAgent, createR01Agent, R01_CONFIG } from './r01-sec-filings.js';
export type { R01Payload } from './r01-sec-filings.js';

/**
 * Generic Research Agent Factory
 * Creates agents from prompts when specific implementation isn't available
 */
class GenericResearchAgent extends ResearchAgent {
  protected readonly researchCategory: FindingCategory;
  private readonly agentId: string;
  private readonly searchQueryTemplates: string[];
  private readonly primaryUrls: string[];

  constructor(
    agentId: string,
    category: FindingCategory,
    config: AgentConfig,
    searchQueries: string[],
    primaryUrls: string[],
    promptLoader?: PromptLoader
  ) {
    super(config, promptLoader);
    this.agentId = agentId;
    this.researchCategory = category;
    this.searchQueryTemplates = searchQueries;
    this.primaryUrls = primaryUrls;
  }

  protected buildSearchQueries(context: AgentContext): string[] {
    return this.searchQueryTemplates.map(q =>
      q.replace('{{SYMBOL}}', context.symbol)
        .replace('{{COMPANY}}', context.companyName || context.symbol)
    );
  }

  protected getPrimarySourceUrls(context: AgentContext): string[] {
    return this.primaryUrls.map(u =>
      u.replace('{{SYMBOL}}', context.symbol)
    );
  }
}

/**
 * Agent configurations for R02-R12
 */
const RESEARCH_AGENT_CONFIGS: Record<string, {
  name: string;
  description: string;
  category: FindingCategory;
  searchQueries: string[];
  primaryUrls: string[];
}> = {
  R02: {
    name: 'Earnings Analyst',
    description: 'Earnings calls, guidance, and quarterly performance analysis',
    category: 'FINANCIAL',
    searchQueries: [
      '{{SYMBOL}} earnings call transcript',
      '{{COMPANY}} quarterly results',
      '{{SYMBOL}} earnings guidance',
      '{{SYMBOL}} analyst estimates',
    ],
    primaryUrls: [
      'https://seekingalpha.com/symbol/{{SYMBOL}}/earnings',
    ],
  },
  R03: {
    name: 'Analyst Coverage',
    description: 'Wall Street analyst ratings, price targets, and research notes',
    category: 'VALUATION',
    searchQueries: [
      '{{SYMBOL}} analyst rating',
      '{{SYMBOL}} price target',
      '{{COMPANY}} analyst upgrade downgrade',
      '{{SYMBOL}} wall street research',
    ],
    primaryUrls: [],
  },
  R04: {
    name: 'Technical Analyst',
    description: 'Chart patterns, indicators, and technical signals',
    category: 'TECHNICAL',
    searchQueries: [
      '{{SYMBOL}} technical analysis',
      '{{SYMBOL}} chart pattern',
      '{{SYMBOL}} support resistance levels',
      '{{SYMBOL}} moving average',
    ],
    primaryUrls: [
      'https://finance.yahoo.com/quote/{{SYMBOL}}/chart',
    ],
  },
  R05: {
    name: 'News & Sentiment',
    description: 'News flow, social sentiment, and market perception',
    category: 'SENTIMENT',
    searchQueries: [
      '{{SYMBOL}} news today',
      '{{COMPANY}} latest news',
      '{{SYMBOL}} sentiment analysis',
      '{{SYMBOL}} social media buzz',
    ],
    primaryUrls: [],
  },
  R06: {
    name: 'Competitive Intel',
    description: 'Market share, competitive positioning, and moat analysis',
    category: 'COMPETITIVE',
    searchQueries: [
      '{{COMPANY}} market share',
      '{{COMPANY}} competitors',
      '{{SYMBOL}} competitive advantage',
      '{{COMPANY}} industry position',
    ],
    primaryUrls: [],
  },
  R07: {
    name: 'Valuation Analyst',
    description: 'Multiples, DCF, and fair value analysis',
    category: 'VALUATION',
    searchQueries: [
      '{{SYMBOL}} valuation',
      '{{SYMBOL}} PE ratio',
      '{{SYMBOL}} fair value',
      '{{SYMBOL}} DCF analysis',
    ],
    primaryUrls: [
      'https://finance.yahoo.com/quote/{{SYMBOL}}/key-statistics',
    ],
  },
  R08: {
    name: 'Institutional Holdings',
    description: '13F filings, insider trades, and ownership changes',
    category: 'INSTITUTIONAL',
    searchQueries: [
      '{{SYMBOL}} 13F filings',
      '{{SYMBOL}} institutional ownership',
      '{{SYMBOL}} insider buying selling',
      '{{SYMBOL}} hedge fund holdings',
    ],
    primaryUrls: [
      'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={{SYMBOL}}&type=13F',
    ],
  },
  R09: {
    name: 'Macro & Risk',
    description: 'Macroeconomic factors, risk assessment, and external threats',
    category: 'MACRO',
    searchQueries: [
      '{{COMPANY}} risk factors',
      '{{SYMBOL}} macro exposure',
      '{{COMPANY}} regulatory risk',
      '{{SYMBOL}} interest rate sensitivity',
    ],
    primaryUrls: [],
  },
  R10: {
    name: 'Balance Sheet',
    description: 'Financial health, liquidity, and capital structure',
    category: 'FINANCIAL',
    searchQueries: [
      '{{SYMBOL}} balance sheet',
      '{{COMPANY}} debt levels',
      '{{SYMBOL}} cash position',
      '{{COMPANY}} financial health',
    ],
    primaryUrls: [
      'https://finance.yahoo.com/quote/{{SYMBOL}}/balance-sheet',
    ],
  },
  R11: {
    name: 'Company History',
    description: 'Founding story, M&A history, and leadership evolution',
    category: 'HISTORICAL',
    searchQueries: [
      '{{COMPANY}} history',
      '{{COMPANY}} founding story',
      '{{COMPANY}} acquisitions',
      '{{COMPANY}} CEO history',
    ],
    primaryUrls: [],
  },
  R12: {
    name: 'Unit Economics',
    description: 'CAC, LTV, margins, and operational metrics',
    category: 'OPERATIONAL',
    searchQueries: [
      '{{COMPANY}} unit economics',
      '{{COMPANY}} customer acquisition cost',
      '{{COMPANY}} gross margin trend',
      '{{SYMBOL}} operational efficiency',
    ],
    primaryUrls: [],
  },
};

/**
 * Create a research agent by ID
 */
export function createResearchAgentById(
  agentId: string,
  promptLoader?: PromptLoader
): ResearchAgent | null {
  const config = RESEARCH_AGENT_CONFIGS[agentId];
  if (!config) {
    return null;
  }

  const agentConfig: AgentConfig = {
    id: agentId,
    name: config.name,
    category: 'research',
    version: '1.0.0',
    description: config.description,
    promptFile: `research/${agentId.toLowerCase()}.md`,
    requiredTools: [
      { name: 'WebSearch', required: true, purpose: 'Search for information' },
      { name: 'WebFetch', required: true, purpose: 'Fetch web content' },
      { name: 'Read', required: false, purpose: 'Read local files' },
    ],
    model: 'claude-sonnet-4-5-20250929',
    minWordCount: 1000,
    minFindings: 5,
    minCitations: 3,
    maxTurns: 15,
  };

  return new GenericResearchAgent(
    agentId,
    config.category,
    agentConfig,
    config.searchQueries,
    config.primaryUrls,
    promptLoader
  );
}

/**
 * Get all research agent IDs
 */
export function getResearchAgentIds(): string[] {
  return ['R01', ...Object.keys(RESEARCH_AGENT_CONFIGS)];
}

/**
 * Get research agent config by ID
 */
export function getResearchAgentConfig(agentId: string): AgentConfig | null {
  if (agentId === 'R01') {
    // Import from R01 module
    const { R01_CONFIG } = require('./r01-sec-filings.js');
    return R01_CONFIG;
  }

  const config = RESEARCH_AGENT_CONFIGS[agentId];
  if (!config) {
    return null;
  }

  return {
    id: agentId,
    name: config.name,
    category: 'research',
    version: '1.0.0',
    description: config.description,
    promptFile: `research/${agentId.toLowerCase()}.md`,
    requiredTools: [
      { name: 'WebSearch', required: true, purpose: 'Search for information' },
      { name: 'WebFetch', required: true, purpose: 'Fetch web content' },
      { name: 'Read', required: false, purpose: 'Read local files' },
    ],
    model: 'claude-sonnet-4-5-20250929',
    minWordCount: 1000,
    minFindings: 5,
    minCitations: 3,
    maxTurns: 15,
  };
}
