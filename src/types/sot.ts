/**
 * Source of Truth (SoT) Types for Investment Research SDK
 * Based on v4.0 100% Accuracy Architecture from source-of-truth-schema.md
 */

import type { Citation, CitationSource } from './finding.js';
import type { PhaseNumber } from './agent.js';

/**
 * SoT Version - v4.0 introduces Financial Foundation
 */
export const SOT_VERSION = '4.0';

/**
 * Verification status for metrics
 */
export type SoTVerificationStatus =
  | 'UNVERIFIED'   // Initial claim, not yet verified
  | 'VERIFIED'     // Confirmed by VX Triple-Lock
  | 'CORRECTED'    // Updated after cross-validation
  | 'LOCKED';      // Phase 4+, immutable

/**
 * Core financial metric - locked after Phase -1
 */
export interface FinancialMetric {
  readonly metricPath: string;
  readonly value: number | null;
  readonly displayValue: string;
  readonly unit: string;
  readonly period: string;
  readonly periodEndDate: string;
  readonly source: CitationSource;
  readonly verificationStatus: SoTVerificationStatus;
  readonly confidence: number;
  readonly lockedAt?: string;
}

/**
 * Business segment with revenue breakdown
 */
export interface BusinessSegment {
  readonly segmentId: string;
  readonly name: string;
  readonly revenue: number;
  readonly revenuePercent: number;
  readonly growthRate?: number;
  readonly operatingMargin?: number;
  readonly source: CitationSource;
}

/**
 * Segment Registry - prevents segment confusion
 */
export interface SegmentRegistry {
  readonly companyName: string;
  readonly fiscalYear: string;
  readonly quarter: string;
  readonly segments: BusinessSegment[];
  readonly totalRevenue: number;
  readonly segmentSumValid: boolean; // Must equal totalRevenue
  readonly source: CitationSource;
  readonly lockedAt?: string;
}

/**
 * Corporate transaction record
 */
export interface CorporateTransaction {
  readonly transactionId: string;
  readonly type: 'ACQUISITION' | 'DIVESTITURE' | 'MERGER' | 'SPINOFF' | 'JOINT_VENTURE';
  readonly name: string;
  readonly counterparty?: string;
  readonly value?: number;
  readonly announcedDate: string;
  readonly closedDate?: string;
  readonly status: 'ANNOUNCED' | 'PENDING' | 'CLOSED' | 'CANCELLED';
  readonly description: string;
  readonly source: CitationSource;
}

/**
 * Transaction Registry - prevents transaction conflation
 */
export interface TransactionRegistry {
  readonly companyName: string;
  readonly transactions: CorporateTransaction[];
  readonly source: CitationSource;
  readonly lockedAt?: string;
}

/**
 * Financial Foundation - established in Phase -1 by SEC-PRIME
 * These metrics are LOCKED and cannot be overridden by later phases
 */
export interface FinancialFoundation {
  // Revenue metrics
  readonly revenue: FinancialMetric;
  readonly revenueGrowthYoY: FinancialMetric;
  readonly revenueGrowthQoQ?: FinancialMetric;

  // Profitability
  readonly grossProfit: FinancialMetric;
  readonly grossMargin: FinancialMetric;
  readonly operatingIncome: FinancialMetric;
  readonly operatingMargin: FinancialMetric;
  readonly netIncome: FinancialMetric;
  readonly netMargin: FinancialMetric;

  // Per share
  readonly eps: FinancialMetric;
  readonly epsDiluted: FinancialMetric;

  // Balance sheet highlights
  readonly totalAssets?: FinancialMetric;
  readonly totalLiabilities?: FinancialMetric;
  readonly totalEquity?: FinancialMetric;
  readonly cashAndEquivalents?: FinancialMetric;
  readonly totalDebt?: FinancialMetric;

  // Cash flow highlights
  readonly operatingCashFlow?: FinancialMetric;
  readonly freeCashFlow?: FinancialMetric;
  readonly capex?: FinancialMetric;

  // Metadata
  readonly fiscalYear: string;
  readonly fiscalQuarter: string;
  readonly periodEndDate: string;
  readonly filingDate: string;
  readonly filingType: '10-K' | '10-Q' | '8-K';
  readonly source: CitationSource;
  readonly establishedAt: string;
  readonly establishedByPhase: '-1';
}

/**
 * Valuation metric
 */
export interface ValuationMetric {
  readonly metricPath: string;
  readonly value: number | null;
  readonly displayValue: string;
  readonly methodology?: string;
  readonly assumptions?: Record<string, number | string>;
  readonly source: CitationSource;
  readonly verificationStatus: SoTVerificationStatus;
  readonly confidence: number;
  readonly calculatedAt: string;
}

/**
 * Valuation section of SoT
 */
export interface ValuationSection {
  // Market data
  readonly marketCap?: ValuationMetric;
  readonly enterpriseValue?: ValuationMetric;
  readonly sharesOutstanding?: ValuationMetric;
  readonly currentPrice?: ValuationMetric;

  // Multiples
  readonly peRatio?: ValuationMetric;
  readonly forwardPe?: ValuationMetric;
  readonly pegRatio?: ValuationMetric;
  readonly evToRevenue?: ValuationMetric;
  readonly evToEbitda?: ValuationMetric;
  readonly priceToBook?: ValuationMetric;
  readonly priceToSales?: ValuationMetric;

  // DCF
  readonly dcfFairValue?: ValuationMetric;
  readonly dcfUpside?: ValuationMetric;

  // Targets
  readonly analystTargetMean?: ValuationMetric;
  readonly analystTargetHigh?: ValuationMetric;
  readonly analystTargetLow?: ValuationMetric;
}

/**
 * Technical analysis metrics
 */
export interface TechnicalSection {
  readonly price52WeekHigh?: number;
  readonly price52WeekLow?: number;
  readonly movingAverage50?: number;
  readonly movingAverage200?: number;
  readonly rsi14?: number;
  readonly beta?: number;
  readonly averageVolume?: number;
  readonly lastUpdated: string;
}

/**
 * Full Source of Truth for a research session
 */
export interface SourceOfTruth {
  // Metadata
  readonly version: typeof SOT_VERSION;
  readonly sessionId: string;
  readonly symbol: string;
  readonly companyName: string;
  readonly sector: string;
  readonly industry: string;

  // Financial Foundation (Phase -1, LOCKED)
  readonly financialFoundation: FinancialFoundation;

  // Registries (Phase -1, LOCKED)
  readonly segmentRegistry: SegmentRegistry;
  readonly transactionRegistry: TransactionRegistry;

  // Valuation (Phase 1-2, mutable until Phase 4)
  readonly valuation: ValuationSection;

  // Technical (live data, always mutable)
  readonly technical: TechnicalSection;

  // Additional metrics from research
  readonly additionalMetrics: Record<string, FinancialMetric>;

  // Verification state
  readonly verificationRate: number;
  readonly lockedAt?: string;
  readonly lastVerifiedAt: string;

  // Lineage
  readonly createdAt: string;
  readonly lastUpdated: string;
  readonly updatedByPhase: PhaseNumber;
}

/**
 * Claim from an agent to be verified before SoT entry
 */
export interface SoTClaim {
  readonly claimId: string;
  readonly agentId: string;
  readonly metricPath: string;
  readonly proposedValue: number | string | null;
  readonly displayValue: string;
  readonly unit?: string;
  readonly period?: string;
  readonly periodEndDate?: string;
  readonly source: CitationSource;
  readonly confidence: number;
  readonly priority: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly requiresVerification: boolean;
  readonly submittedAt: string;
  readonly phase: PhaseNumber;
}

/**
 * Claim verification result
 */
export interface ClaimVerificationResult {
  readonly claimId: string;
  readonly verified: boolean;
  readonly verificationMethod: 'PRIMARY_SOURCE' | 'CROSS_SOURCE' | 'ARITHMETIC';
  readonly matchedSources: CitationSource[];
  readonly discrepancies?: string[];
  readonly correctedValue?: number | string | null;
  readonly verifiedAt: string;
  readonly verifierAgent: string;
}

/**
 * SoT Manager interface
 */
export interface ISoTManager {
  // Initialization
  initializeSoT(sessionId: string, symbol: string): Promise<SourceOfTruth>;
  loadSoT(sessionId: string): Promise<SourceOfTruth | null>;
  saveSoT(sot: SourceOfTruth): Promise<void>;

  // Financial Foundation (Phase -1)
  establishFoundation(sessionId: string, foundation: FinancialFoundation): Promise<void>;
  setSegmentRegistry(sessionId: string, registry: SegmentRegistry): Promise<void>;
  setTransactionRegistry(sessionId: string, registry: TransactionRegistry): Promise<void>;

  // Claims and verification
  submitClaim(sessionId: string, claim: SoTClaim): Promise<void>;
  verifyClaim(sessionId: string, claimId: string, result: ClaimVerificationResult): Promise<void>;
  getPendingClaims(sessionId: string): Promise<SoTClaim[]>;

  // Metrics
  getMetric(sessionId: string, metricPath: string): Promise<FinancialMetric | null>;
  updateMetric(sessionId: string, metricPath: string, value: number | string | null, source: CitationSource): Promise<void>;

  // Locking
  lockFoundation(sessionId: string): Promise<void>;
  lockAllMetrics(sessionId: string): Promise<void>;
  isLocked(sessionId: string): Promise<boolean>;

  // Validation
  validateSegmentSum(sessionId: string): Promise<boolean>;
  getVerificationRate(sessionId: string): Promise<number>;
}

/**
 * Triple-Lock Verification requirements
 * All three must pass before metric enters verified SoT
 */
export interface TripleLockResult {
  readonly metricPath: string;

  // Lock 1: Primary Source Verification
  readonly primarySourceVerified: boolean;
  readonly primarySourceCitation?: Citation;

  // Lock 2: Cross-Source Verification
  readonly crossSourceVerified: boolean;
  readonly crossSourceCount: number;
  readonly crossSourceCitations: Citation[];

  // Lock 3: Arithmetic Verification
  readonly arithmeticVerified: boolean;
  readonly arithmeticCheck?: string;
  readonly arithmeticResult?: number;

  // Overall
  readonly allLocksPass: boolean;
  readonly verifiedAt: string;
}

/**
 * Validate segment registry sums to total revenue
 */
export function validateSegmentRegistry(registry: SegmentRegistry): boolean {
  const segmentSum = registry.segments.reduce((sum, seg) => sum + seg.revenue, 0);
  // Allow 0.1% tolerance for rounding
  const tolerance = registry.totalRevenue * 0.001;
  return Math.abs(segmentSum - registry.totalRevenue) <= tolerance;
}

/**
 * Check if a metric path belongs to Financial Foundation (locked)
 */
export function isFoundationMetric(metricPath: string): boolean {
  const foundationPaths = [
    'revenue', 'revenueGrowthYoY', 'revenueGrowthQoQ',
    'grossProfit', 'grossMargin', 'operatingIncome', 'operatingMargin',
    'netIncome', 'netMargin', 'eps', 'epsDiluted',
    'totalAssets', 'totalLiabilities', 'totalEquity',
    'cashAndEquivalents', 'totalDebt',
    'operatingCashFlow', 'freeCashFlow', 'capex'
  ];
  return foundationPaths.some(path => metricPath.startsWith(path));
}
