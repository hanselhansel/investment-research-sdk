/**
 * Finding and Citation Types for Investment Research SDK
 * Based on citation system from CLAUDE.md
 */

/**
 * Source type classification
 */
export type SourceType =
  | 'SEC_FILING'       // 10-K, 10-Q, 8-K, DEF 14A
  | 'EARNINGS_CALL'    // Earnings transcripts
  | 'COMPANY_WEBSITE'  // Investor relations, press releases
  | 'ANALYST_REPORT'   // Sell-side research
  | 'NEWS_ARTICLE'     // Bloomberg, Reuters, WSJ
  | 'DATA_PROVIDER'    // Yahoo Finance, Google Finance
  | 'SOCIAL_MEDIA'     // Twitter, Reddit, StockTwits
  | 'BLOG'             // Seeking Alpha, Substack
  | 'GOVERNMENT'       // Fed, Treasury, BLS
  | 'ACADEMIC'         // Research papers
  | 'OTHER';

/**
 * Reliability tier based on source quality
 * - Primary: 90-100% reliability (SEC filings, earnings transcripts)
 * - Secondary: 70-90% reliability (Bloomberg, analyst reports)
 * - Tertiary: 40-70% reliability (Blogs, social media)
 */
export type ReliabilityTier = 'PRIMARY' | 'SECONDARY' | 'TERTIARY';

/**
 * Access level for source
 */
export type AccessLevel = 'FREE' | 'FREE_WITH_REGISTRATION' | 'PAYWALL' | 'SUBSCRIPTION';

/**
 * Citation source with full provenance
 */
export interface CitationSource {
  readonly sourceId: string;
  readonly type: SourceType;
  readonly tier: ReliabilityTier;
  readonly name: string;
  readonly url?: string;
  readonly accessLevel: AccessLevel;
  readonly publishDate?: string;
  readonly retrievedAt: string;
  readonly author?: string;
  readonly organization?: string;
}

/**
 * Citation with inline reference format
 * Format: "Revenue grew 94% YoY to $18.1B [1], beating consensus [2]."
 */
export interface Citation {
  readonly citationId: string;
  readonly referenceNumber: number;
  readonly source: CitationSource;
  readonly quote?: string;
  readonly context: string;
  readonly pageNumber?: number;
  readonly lineNumber?: number;
  readonly verifiedAt?: string;
  readonly verificationMethod?: 'MANUAL' | 'AUTOMATED' | 'CROSS_REFERENCE';
}

/**
 * Finding category aligned with research agent types
 */
export type FindingCategory =
  | 'FINANCIAL'        // Revenue, earnings, margins
  | 'VALUATION'        // Multiples, DCF, fair value
  | 'COMPETITIVE'      // Market share, moat, peers
  | 'TECHNICAL'        // Charts, indicators, signals
  | 'SENTIMENT'        // News sentiment, social
  | 'INSTITUTIONAL'    // 13F, insider trades
  | 'MACRO'            // Economic factors, fed policy
  | 'RISK'             // Risk factors, concerns
  | 'CATALYST'         // Upcoming events, triggers
  | 'MANAGEMENT'       // Leadership, governance
  | 'OPERATIONAL'      // Unit economics, margins
  | 'HISTORICAL'       // Company history, M&A
  | 'NARRATIVE'        // Investment story elements
  | 'INSIGHT';         // Non-obvious insights (NOI)

/**
 * Finding significance level
 */
export type FindingSignificance = 'HIGH' | 'MEDIUM' | 'LOW';

/**
 * Non-Obvious Insight (NOI) classification
 * Target: 5+ insights per report (Good: 7, Excellent: 10+)
 */
export type NOICategory =
  | 'BUSINESS_MODEL'   // Hidden revenue drivers
  | 'COMPETITIVE'      // Overlooked moat elements
  | 'VALUATION'        // Mispricing signals
  | 'CATALYST'         // Under-radar triggers
  | 'RISK'             // Unappreciated risks
  | 'MANAGEMENT';      // Leadership insights

/**
 * Non-Obvious Insight structure
 */
export interface NonObviousInsight {
  readonly noiId: string;
  readonly category: NOICategory;
  readonly insight: string;
  readonly evidence: string[];
  readonly actionability: string;
  readonly testability: string;
  readonly surpriseFactor: number; // 1-10 scale
  readonly confidenceScore: number; // 0-1
  readonly citations: Citation[];
}

/**
 * Research finding from an agent
 */
export interface Finding {
  readonly findingId: string;
  readonly agentId: string;
  readonly category: FindingCategory;
  readonly significance: FindingSignificance;
  readonly title: string;
  readonly summary: string;
  readonly detail: string;
  readonly citations: Citation[];
  readonly metrics?: FindingMetric[];
  readonly noi?: NonObviousInsight;
  readonly confidence: number;
  readonly timestamp: string;
  readonly tags?: string[];
}

/**
 * Metric extracted from a finding
 */
export interface FindingMetric {
  readonly metricPath: string;
  readonly value: number | string;
  readonly displayValue: string;
  readonly unit?: string;
  readonly period?: string;
  readonly periodEndDate?: string;
  readonly yoyChange?: number;
  readonly qoqChange?: number;
  readonly citation: Citation;
}

/**
 * Aggregated findings from multiple agents
 */
export interface FindingsCollection {
  readonly sessionId: string;
  readonly symbol: string;
  readonly phase: string;
  readonly findings: Finding[];
  readonly totalCount: number;
  readonly byCategory: Record<FindingCategory, Finding[]>;
  readonly byAgent: Record<string, Finding[]>;
  readonly highSignificanceCount: number;
  readonly noiCount: number;
  readonly citationCount: number;
  readonly collectedAt: string;
}

/**
 * Citation reliability score calculation
 */
export function calculateReliabilityScore(tier: ReliabilityTier): number {
  switch (tier) {
    case 'PRIMARY':
      return 0.95; // 90-100%
    case 'SECONDARY':
      return 0.80; // 70-90%
    case 'TERTIARY':
      return 0.55; // 40-70%
  }
}

/**
 * Check if source is primary (SEC, earnings, company official)
 */
export function isPrimarySource(type: SourceType): boolean {
  return ['SEC_FILING', 'EARNINGS_CALL', 'COMPANY_WEBSITE', 'GOVERNMENT'].includes(type);
}
