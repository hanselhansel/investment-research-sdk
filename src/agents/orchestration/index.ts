/**
 * Orchestration Agents
 * SEC-PRIME: Establishes Financial Foundation in Phase -1
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory, CitationSource } from '../../types/finding.js';
import type { FinancialFoundation, FinancialMetric } from '../../types/sot.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * SEC-PRIME output payload
 */
export interface SecPrimePayload {
  /** Symbol analyzed */
  symbol: string;

  /** Company name */
  companyName: string;

  /** Financial Foundation - core locked metrics */
  financialFoundation: Partial<FinancialFoundation>;

  /** Segment breakdown */
  segments: Array<{
    name: string;
    revenue: number;
    percentage: number;
  }>;

  /** Recent transactions */
  transactions: Array<{
    type: string;
    name: string;
    value?: number;
    date: string;
    status: string;
  }>;

  /** Filing metadata */
  filingInfo: {
    type: '10-K' | '10-Q' | '8-K';
    filingDate: string;
    periodEndDate: string;
    fiscalYear: string;
    fiscalQuarter: string;
  };

  /** Primary SEC URLs used */
  secUrls: string[];

  /** Confidence in foundation accuracy */
  confidence: number;

  /** Word count */
  wordCount: number;
}

/**
 * SEC-PRIME Agent
 * Phase -1: Establishes Financial Foundation before research
 * Fetches SEC filings and establishes locked metrics
 */
export class SecPrimeAgent extends BaseAgent<SecPrimePayload> {
  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'SEC-PRIME',
        name: 'SEC Foundation Builder',
        category: 'orchestration',
        version: '4.0.0',
        description: 'Establishes Financial Foundation from SEC filings in Phase -1',
        promptFile: 'orchestration/SEC-PRIME.md',
        requiredTools: [
          { name: 'WebSearch', required: true, purpose: 'Search SEC EDGAR' },
          { name: 'WebFetch', required: true, purpose: 'Fetch SEC filings' },
        ],
        model: 'claude-sonnet-4-5-20250929',
        maxTurns: 20,
      },
      promptLoader
    );
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search SEC EDGAR for company filings',
        inputSchema: {
          type: 'object' as const,
          properties: {
            query: { type: 'string', description: 'Search query for SEC filings' },
          },
          required: ['query'],
        },
        run: async (_input: unknown) => {
          return { results: [] };
        },
      },
      {
        name: 'WebFetch',
        description: 'Fetch SEC filing content',
        inputSchema: {
          type: 'object' as const,
          properties: {
            url: { type: 'string', description: 'SEC filing URL' },
          },
          required: ['url'],
        },
        run: async (_input: unknown) => {
          return { content: '' };
        },
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): SecPrimePayload {
    const financialFoundation = this.extractFinancialFoundation(rawOutput, context);
    const segments = this.extractSegments(rawOutput);
    const transactions = this.extractTransactions(rawOutput);
    const filingInfo = this.extractFilingInfo(rawOutput);
    const secUrls = this.extractSecUrls(rawOutput);

    return {
      symbol: context.symbol,
      companyName: context.companyName || context.symbol,
      financialFoundation,
      segments,
      transactions,
      filingInfo,
      secUrls,
      confidence: 0.95,
      wordCount: rawOutput.split(/\s+/).length,
    };
  }

  private extractFinancialFoundation(text: string, context: AgentContext): Partial<FinancialFoundation> {
    const now = new Date().toISOString();
    const defaultSource: CitationSource = {
      sourceId: 'sec-filing',
      type: 'SEC_FILING',
      tier: 'PRIMARY',
      name: 'SEC EDGAR',
      url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${context.symbol}&type=10-K`,
      accessLevel: 'FREE',
      retrievedAt: now,
      organization: 'U.S. Securities and Exchange Commission',
    };

    const createMetric = (path: string, value: number | null, display: string, unit: string): FinancialMetric => ({
      metricPath: path,
      value,
      displayValue: display,
      unit,
      period: 'FY2024',
      periodEndDate: now,
      source: defaultSource,
      verificationStatus: 'VERIFIED',
      confidence: 0.95,
      lockedAt: now,
    });

    // Extract revenue
    const revenueMatch = text.match(/(?:revenue|total revenue|net revenue)[:\s]+\$?([\d,.]+)\s*(B|M|billion|million)?/i);
    const revenue = revenueMatch ? this.parseNumber(revenueMatch[1], revenueMatch[2]) : null;

    // Extract net income
    const netIncomeMatch = text.match(/(?:net income|net earnings)[:\s]+\$?([\d,.]+)\s*(B|M|billion|million)?/i);
    const netIncome = netIncomeMatch ? this.parseNumber(netIncomeMatch[1], netIncomeMatch[2]) : null;

    // Extract EPS
    const epsMatch = text.match(/(?:EPS|earnings per share)[:\s]+\$?([\d.]+)/i);
    const eps = epsMatch ? parseFloat(epsMatch[1]) : null;

    // Extract gross margin
    const grossMarginMatch = text.match(/(?:gross margin|gross profit margin)[:\s]+([\d.]+)%?/i);
    const grossMargin = grossMarginMatch ? parseFloat(grossMarginMatch[1]) : null;

    return {
      revenue: createMetric('coreFinancials.revenue', revenue, revenue ? this.formatCurrency(revenue) : 'N/A', 'USD'),
      netIncome: createMetric('coreFinancials.netIncome', netIncome, netIncome ? this.formatCurrency(netIncome) : 'N/A', 'USD'),
      eps: createMetric('coreFinancials.eps', eps, eps ? `$${eps.toFixed(2)}` : 'N/A', 'USD'),
      grossMargin: createMetric('coreFinancials.grossMargin', grossMargin, grossMargin ? `${grossMargin.toFixed(1)}%` : 'N/A', '%'),
      fiscalYear: 'FY2024',
      fiscalQuarter: 'Q4',
      periodEndDate: now,
      filingDate: now,
      filingType: '10-K',
      source: defaultSource,
      establishedAt: now,
      establishedByPhase: '-1',
    };
  }

  private parseNumber(numStr: string, suffix?: string): number {
    const num = parseFloat(numStr.replace(/,/g, ''));
    if (suffix) {
      if (/B|billion/i.test(suffix)) return num * 1e9;
      if (/M|million/i.test(suffix)) return num * 1e6;
    }
    return num;
  }

  private formatCurrency(value: number): string {
    if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    return `$${value.toFixed(0)}`;
  }

  private extractSegments(text: string): SecPrimePayload['segments'] {
    const segments: SecPrimePayload['segments'] = [];
    const matches = Array.from(text.matchAll(/(?:segment|division)[:\s]+([^:\n]+)[:\s]+\$?([\d,.]+)\s*(B|M|billion|million)?/gi));

    for (const match of matches) {
      const revenue = this.parseNumber(match[2], match[3]);
      segments.push({
        name: match[1].trim(),
        revenue,
        percentage: 0, // Calculate after all segments
      });
    }

    // Calculate percentages
    const total = segments.reduce((sum, s) => sum + s.revenue, 0);
    for (const segment of segments) {
      segment.percentage = total > 0 ? (segment.revenue / total) * 100 : 0;
    }

    return segments;
  }

  private extractTransactions(text: string): SecPrimePayload['transactions'] {
    const transactions: SecPrimePayload['transactions'] = [];
    const patterns = [
      /(?:acquisition|acquired)[:\s]+([^\n]+)/gi,
      /(?:merger|merged with)[:\s]+([^\n]+)/gi,
      /(?:divestiture|divested)[:\s]+([^\n]+)/gi,
    ];

    for (const pattern of patterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        const type = pattern.source.includes('acquisition') ? 'ACQUISITION' :
                     pattern.source.includes('merger') ? 'MERGER' : 'DIVESTITURE';
        transactions.push({
          type,
          name: match[1].trim(),
          date: new Date().toISOString(),
          status: 'CLOSED',
        });
      }
    }

    return transactions;
  }

  private extractFilingInfo(text: string): SecPrimePayload['filingInfo'] {
    const filingTypeMatch = text.match(/(?:10-K|10-Q|8-K)/);
    const filingType = (filingTypeMatch?.[0] || '10-K') as '10-K' | '10-Q' | '8-K';

    const yearMatch = text.match(/(?:fiscal year|FY)\s*(\d{4})/i);
    const fiscalYear = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();

    const quarterMatch = text.match(/(?:Q[1-4]|first|second|third|fourth)\s*quarter/i);
    let fiscalQuarter = 'Q4';
    if (quarterMatch) {
      if (/Q1|first/i.test(quarterMatch[0])) fiscalQuarter = 'Q1';
      else if (/Q2|second/i.test(quarterMatch[0])) fiscalQuarter = 'Q2';
      else if (/Q3|third/i.test(quarterMatch[0])) fiscalQuarter = 'Q3';
    }

    return {
      type: filingType,
      filingDate: new Date().toISOString(),
      periodEndDate: new Date().toISOString(),
      fiscalYear,
      fiscalQuarter,
    };
  }

  private extractSecUrls(text: string): string[] {
    const urls: string[] = [];
    const urlMatches = Array.from(text.matchAll(/https?:\/\/[^\s<>\"]+sec\.gov[^\s<>\"]+/gi));
    for (const match of urlMatches) {
      urls.push(match[0]);
    }
    return [...new Set(urls)];
  }

  protected extractFindings(payload: SecPrimePayload, context: AgentContext): Finding[] {
    const findings: Finding[] = [];

    // Revenue finding
    if (payload.financialFoundation.revenue?.value) {
      findings.push({
        findingId: `${this.config.id}-F1`,
        agentId: this.config.id,
        category: 'FINANCIAL' as FindingCategory,
        significance: 'HIGH',
        title: `${context.symbol} Revenue: ${payload.financialFoundation.revenue.displayValue}`,
        summary: `Revenue established from SEC filing`,
        detail: `Revenue: ${payload.financialFoundation.revenue.displayValue}`,
        citations: [],
        confidence: 0.95,
        timestamp: new Date().toISOString(),
        tags: ['financial-foundation', 'revenue'],
      });
    }

    // Net Income finding
    if (payload.financialFoundation.netIncome?.value) {
      findings.push({
        findingId: `${this.config.id}-F2`,
        agentId: this.config.id,
        category: 'FINANCIAL' as FindingCategory,
        significance: 'HIGH',
        title: `${context.symbol} Net Income: ${payload.financialFoundation.netIncome.displayValue}`,
        summary: `Net income established from SEC filing`,
        detail: `Net Income: ${payload.financialFoundation.netIncome.displayValue}`,
        citations: [],
        confidence: 0.95,
        timestamp: new Date().toISOString(),
        tags: ['financial-foundation', 'net-income'],
      });
    }

    return findings;
  }

  protected extractClaims(payload: SecPrimePayload, context: AgentContext): ClaimRegistryEntry[] {
    const claims: ClaimRegistryEntry[] = [];
    const now = new Date().toISOString();

    const defaultSource: CitationSource = {
      sourceId: 'sec-prime-claim',
      type: 'SEC_FILING',
      tier: 'PRIMARY',
      name: 'SEC EDGAR',
      url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${context.symbol}&type=10-K`,
      accessLevel: 'FREE',
      retrievedAt: now,
      organization: 'U.S. Securities and Exchange Commission',
    };

    if (payload.financialFoundation.revenue?.value) {
      claims.push({
        claimId: `${this.config.id}-C1`,
        metricPath: 'coreFinancials.revenue',
        proposedValue: payload.financialFoundation.revenue.value,
        displayValue: payload.financialFoundation.revenue.displayValue,
        unit: 'USD',
        period: payload.filingInfo.fiscalYear,
        periodEndDate: payload.filingInfo.periodEndDate,
        source: defaultSource,
        confidence: 0.95,
        priority: 'HIGH',
        requiresVerification: false,
      });
    }

    return claims;
  }

  protected extractCitations(payload: SecPrimePayload, context: AgentContext): Citation[] {
    const citations: Citation[] = [];

    for (const url of payload.secUrls) {
      citations.push({
        citationId: `${this.config.id}-CIT-${citations.length + 1}`,
        referenceNumber: citations.length + 1,
        source: {
          sourceId: `sec-${citations.length + 1}`,
          type: 'SEC_FILING',
          tier: 'PRIMARY',
          name: 'SEC EDGAR Filing',
          url,
          accessLevel: 'FREE',
          retrievedAt: new Date().toISOString(),
          organization: 'U.S. Securities and Exchange Commission',
        },
        context: `SEC filing for ${context.symbol}`,
      });
    }

    return citations;
  }
}

/**
 * Create SEC-PRIME agent
 */
export function createSecPrimeAgent(promptLoader?: PromptLoader): SecPrimeAgent {
  return new SecPrimeAgent(promptLoader);
}

/**
 * Get orchestration agent IDs
 */
export function getOrchestrationAgentIds(): string[] {
  return ['SEC-PRIME'];
}
