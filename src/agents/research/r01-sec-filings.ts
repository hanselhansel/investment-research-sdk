/**
 * R01: SEC Filings Agent
 * Primary source extraction from official SEC filings
 */

import type { AgentConfig, AgentContext } from '../../types/agent.js';
import type { FindingCategory } from '../../types/finding.js';
import { ResearchAgent, type ResearchPayload } from '../research-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * SEC filing types
 */
type SECFilingType = '10-K' | '10-Q' | '8-K' | 'DEF-14A' | '13F' | 'Form-4' | '20-F';

/**
 * SEC filing metadata
 */
interface SECFiling {
  type: SECFilingType;
  filingDate: string;
  periodEndDate: string;
  url: string;
  accessionNumber: string;
}

/**
 * Key metrics extracted from SEC filings
 */
interface SECKeyMetrics {
  revenue?: number;
  revenueYoYChange?: number;
  netIncome?: number;
  grossMargin?: number;
  operatingMargin?: number;
  eps?: number;
  epsDiluted?: number;
  cashPosition?: number;
  totalDebt?: number;
  freeCashFlow?: number;
}

/**
 * Red flag from SEC filings
 */
interface SECRedFlag {
  flag: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  source: string;
  filing: SECFilingType;
}

/**
 * Extended payload for R01 agent
 */
export interface R01Payload extends ResearchPayload {
  /** Key financial metrics from SEC filings */
  keyMetrics: SECKeyMetrics;

  /** List of SEC filings analyzed */
  filingsAnalyzed: SECFiling[];

  /** Red flags identified */
  redFlags: SECRedFlag[];

  /** Data freshness - date of most recent filing */
  dataFreshness: string;
}

/**
 * R01 SEC Filings Agent
 * Extracts data from 10-K, 10-Q, 8-K, DEF 14A, and Form 4 filings
 */
export class R01SecFilingsAgent extends ResearchAgent {
  protected readonly researchCategory: FindingCategory = 'FINANCIAL';

  /** SEC EDGAR base URL */
  private readonly edgarBaseUrl = 'https://www.sec.gov/cgi-bin/browse-edgar';

  /** Minimum filings to analyze */
  protected readonly minFilings = 2;

  constructor(config?: Partial<AgentConfig>, promptLoader?: PromptLoader) {
    const defaultConfig: AgentConfig = {
      id: 'R01',
      name: 'SEC Filings Specialist',
      category: 'research',
      version: '1.0.0',
      description: 'Primary source extraction from official SEC filings',
      promptFile: 'research/R01-sec-filings.md',
      requiredTools: [
        { name: 'WebSearch', required: true, purpose: 'Search SEC EDGAR' },
        { name: 'WebFetch', required: true, purpose: 'Fetch SEC filing content' },
        { name: 'Read', required: true, purpose: 'Read portfolio context' },
      ],
      model: 'claude-sonnet-4-5-20250929',
      minWordCount: 1500,
      minFindings: 10,
      minCitations: 5,
      maxTurns: 15,
    };

    super({ ...defaultConfig, ...config }, promptLoader);
  }

  /**
   * Build SEC-specific search queries
   */
  protected buildSearchQueries(context: AgentContext): string[] {
    const symbol = context.symbol;
    const companyName = context.companyName || symbol;

    return [
      // 10-K/10-Q searches
      `site:sec.gov "${symbol}" 10-K`,
      `site:sec.gov "${symbol}" 10-Q`,
      `site:sec.gov "${companyName}" annual report SEC filing`,

      // 8-K searches
      `site:sec.gov "${symbol}" 8-K`,

      // Proxy statement
      `site:sec.gov "${symbol}" DEF 14A`,

      // Insider transactions
      `site:sec.gov "${symbol}" Form 4`,

      // General EDGAR search
      `SEC EDGAR ${symbol} filings 2025`,
    ];
  }

  /**
   * Get primary source URLs for SEC filings
   */
  protected getPrimarySourceUrls(context: AgentContext): string[] {
    const symbol = context.symbol;

    return [
      // EDGAR company search
      `${this.edgarBaseUrl}?action=getcompany&CIK=${symbol}&type=10-&dateb=&owner=include&count=10`,

      // EDGAR 10-K filings
      `${this.edgarBaseUrl}?action=getcompany&CIK=${symbol}&type=10-K&dateb=&owner=include&count=5`,

      // EDGAR 10-Q filings
      `${this.edgarBaseUrl}?action=getcompany&CIK=${symbol}&type=10-Q&dateb=&owner=include&count=4`,

      // EDGAR 8-K filings
      `${this.edgarBaseUrl}?action=getcompany&CIK=${symbol}&type=8-K&dateb=&owner=include&count=10`,
    ];
  }

  /**
   * Parse R01-specific output
   */
  protected parseOutput(rawOutput: string, context: AgentContext): R01Payload {
    // Try to parse JSON output first
    const jsonMatch = rawOutput.match(/```json\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        return this.normalizeR01Payload(parsed);
      } catch {
        // Fall through to base parsing
      }
    }

    // Use base class parsing and extend
    const basePayload = super.parseOutput(rawOutput, context);

    // Extract SEC-specific data
    const keyMetrics = this.extractKeyMetrics(rawOutput);
    const filingsAnalyzed = this.extractFilingsAnalyzed(rawOutput);
    const redFlags = this.extractRedFlags(rawOutput);
    const dataFreshness = this.determineDataFreshness(filingsAnalyzed);

    return {
      ...basePayload,
      keyMetrics,
      filingsAnalyzed,
      redFlags,
      dataFreshness,
    };
  }

  /**
   * Normalize R01 payload
   */
  private normalizeR01Payload(parsed: Partial<R01Payload>): R01Payload {
    const basePayload = this.normalizePayload(parsed);

    return {
      ...basePayload,
      keyMetrics: parsed.keyMetrics || {},
      filingsAnalyzed: parsed.filingsAnalyzed || [],
      redFlags: parsed.redFlags || [],
      dataFreshness: parsed.dataFreshness || new Date().toISOString().split('T')[0],
    };
  }

  /**
   * Extract key financial metrics from text
   */
  private extractKeyMetrics(text: string): SECKeyMetrics {
    const metrics: SECKeyMetrics = {};

    // Revenue patterns - using match instead of exec
    const revenueMatch = text.match(/revenue[^$]*\$?([\d,]+\.?\d*)\s*(billion|million|B|M)?/i);
    if (revenueMatch) {
      metrics.revenue = this.parseFinancialValue(revenueMatch[1], revenueMatch[2]);
    }

    // Revenue growth
    const growthMatch = text.match(/revenue[^%]*(\+|-)?(\d+\.?\d*)%\s*(YoY|year-over-year)?/i);
    if (growthMatch) {
      metrics.revenueYoYChange = parseFloat(growthMatch[2]) * (growthMatch[1] === '-' ? -1 : 1);
    }

    // Net income
    const netIncomeMatch = text.match(/net\s*income[^$]*\$?([\d,]+\.?\d*)\s*(billion|million|B|M)?/i);
    if (netIncomeMatch) {
      metrics.netIncome = this.parseFinancialValue(netIncomeMatch[1], netIncomeMatch[2]);
    }

    // Gross margin
    const grossMarginMatch = text.match(/gross\s*margin[^%]*(\d+\.?\d*)%/i);
    if (grossMarginMatch) {
      metrics.grossMargin = parseFloat(grossMarginMatch[1]) / 100;
    }

    // Operating margin
    const opMarginMatch = text.match(/operating\s*margin[^%]*(\d+\.?\d*)%/i);
    if (opMarginMatch) {
      metrics.operatingMargin = parseFloat(opMarginMatch[1]) / 100;
    }

    // EPS
    const epsMatch = text.match(/(?:diluted\s*)?EPS[^$]*\$?(\d+\.?\d*)/i);
    if (epsMatch) {
      metrics.epsDiluted = parseFloat(epsMatch[1]);
    }

    // Cash position
    const cashMatch = text.match(/cash[^$]*\$?([\d,]+\.?\d*)\s*(billion|million|B|M)?/i);
    if (cashMatch) {
      metrics.cashPosition = this.parseFinancialValue(cashMatch[1], cashMatch[2]);
    }

    // Total debt
    const debtMatch = text.match(/(?:total\s*)?debt[^$]*\$?([\d,]+\.?\d*)\s*(billion|million|B|M)?/i);
    if (debtMatch) {
      metrics.totalDebt = this.parseFinancialValue(debtMatch[1], debtMatch[2]);
    }

    return metrics;
  }

  /**
   * Parse financial value with magnitude
   */
  private parseFinancialValue(value: string, magnitude?: string): number {
    const num = parseFloat(value.replace(/,/g, ''));
    if (isNaN(num)) return 0;

    const mag = magnitude?.toLowerCase();
    if (mag === 'billion' || mag === 'b') return num * 1_000_000_000;
    if (mag === 'million' || mag === 'm') return num * 1_000_000;
    return num;
  }

  /**
   * Extract filings analyzed from text using matchAll
   */
  private extractFilingsAnalyzed(text: string): SECFiling[] {
    const filings: SECFiling[] = [];

    // Use matchAll for global matching
    const tenKMatches = Array.from(text.matchAll(/10-K[^a-z]*(?:FY|fiscal year)?\s*(\d{4})/gi));
    for (const match of tenKMatches) {
      filings.push({
        type: '10-K',
        filingDate: '',
        periodEndDate: match[1] || '',
        url: '',
        accessionNumber: '',
      });
    }

    const tenQMatches = Array.from(text.matchAll(/10-Q[^a-z]*Q(\d)\s*(?:FY|fiscal year)?\s*(\d{4})/gi));
    for (const match of tenQMatches) {
      filings.push({
        type: '10-Q',
        filingDate: '',
        periodEndDate: `Q${match[1]} ${match[2]}`,
        url: '',
        accessionNumber: '',
      });
    }

    const eightKMatches = Array.from(text.matchAll(/8-K[^a-z]*(\d{4}-\d{2}-\d{2})/gi));
    for (const match of eightKMatches) {
      filings.push({
        type: '8-K',
        filingDate: match[1],
        periodEndDate: match[1],
        url: '',
        accessionNumber: '',
      });
    }

    return filings;
  }

  /**
   * Extract red flags from text
   */
  private extractRedFlags(text: string): SECRedFlag[] {
    const redFlags: SECRedFlag[] = [];
    const lowerText = text.toLowerCase();

    // Keywords that indicate red flags
    const highSeverityKeywords = [
      'going concern', 'material weakness', 'restatement', 'fraud',
      'SEC investigation', 'delisting', 'audit qualification',
    ];

    const mediumSeverityKeywords = [
      'significant deficiency', 'related party', 'executive departure',
      'guidance reduction', 'lawsuit', 'regulatory action',
    ];

    // Check for high severity
    for (const keyword of highSeverityKeywords) {
      if (lowerText.includes(keyword)) {
        redFlags.push({
          flag: `Detected: ${keyword}`,
          severity: 'HIGH',
          source: 'SEC Filing',
          filing: '10-K',
        });
      }
    }

    // Check for medium severity
    for (const keyword of mediumSeverityKeywords) {
      if (lowerText.includes(keyword)) {
        redFlags.push({
          flag: `Detected: ${keyword}`,
          severity: 'MEDIUM',
          source: 'SEC Filing',
          filing: '10-K',
        });
      }
    }

    return redFlags.slice(0, 10); // Limit to 10 red flags
  }

  /**
   * Determine data freshness from filings
   */
  private determineDataFreshness(filings: SECFiling[]): string {
    if (filings.length === 0) {
      return 'UNKNOWN';
    }

    // Find most recent filing date
    const dates = filings
      .map(f => f.filingDate || f.periodEndDate)
      .filter(d => d)
      .sort()
      .reverse();

    return dates[0] || new Date().toISOString().split('T')[0];
  }
}

/**
 * Factory function to create R01 agent
 */
export function createR01Agent(promptLoader?: PromptLoader): R01SecFilingsAgent {
  return new R01SecFilingsAgent(undefined, promptLoader);
}

/**
 * Agent configuration for registration
 */
export const R01_CONFIG: AgentConfig = {
  id: 'R01',
  name: 'SEC Filings Specialist',
  category: 'research',
  version: '1.0.0',
  description: 'Primary source extraction from official SEC filings (10-K, 10-Q, 8-K, DEF 14A)',
  promptFile: 'research/R01-sec-filings.md',
  requiredTools: [
    { name: 'WebSearch', required: true, purpose: 'Search SEC EDGAR database' },
    { name: 'WebFetch', required: true, purpose: 'Fetch and parse SEC filing content' },
    { name: 'Read', required: true, purpose: 'Read portfolio context' },
  ],
  model: 'claude-sonnet-4-5-20250929',
  minWordCount: 1500,
  minFindings: 10,
  minCitations: 5,
  maxTurns: 15,
};
