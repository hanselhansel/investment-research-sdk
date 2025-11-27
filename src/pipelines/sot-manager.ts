/**
 * Source of Truth (SoT) Manager
 * Manages v4.0 100% Accuracy Architecture with Financial Foundation
 */

import type { CitationSource, Citation } from '../types/finding.js';
import type {
  SourceOfTruth,
  FinancialFoundation,
  FinancialMetric,
  SegmentRegistry,
  TransactionRegistry,
  SoTClaim,
  ClaimVerificationResult,
  TripleLockResult,
  ISoTManager,
  SoTVerificationStatus,
} from '../types/sot.js';
import { SOT_VERSION, validateSegmentRegistry, isFoundationMetric } from '../types/sot.js';
import { query, transaction } from '../persistence/postgres/connection.js';

/**
 * Source of Truth Manager
 * Implements v4.0 100% Accuracy Architecture
 */
export class SoTManager implements ISoTManager {
  /**
   * Initialize SoT for a new session
   */
  async initializeSoT(sessionId: string, symbol: string): Promise<SourceOfTruth> {
    const now = new Date().toISOString();

    // Create empty SoT structure
    const sot: SourceOfTruth = {
      version: SOT_VERSION,
      sessionId,
      symbol,
      companyName: '',
      sector: '',
      industry: '',
      financialFoundation: {} as FinancialFoundation,
      segmentRegistry: {
        companyName: '',
        fiscalYear: '',
        quarter: '',
        segments: [],
        totalRevenue: 0,
        segmentSumValid: false,
        source: {} as CitationSource,
      },
      transactionRegistry: {
        companyName: '',
        transactions: [],
        source: {} as CitationSource,
      },
      valuation: {},
      technical: {
        lastUpdated: now,
      },
      additionalMetrics: {},
      verificationRate: 0,
      lastVerifiedAt: now,
      createdAt: now,
      lastUpdated: now,
      updatedByPhase: '-2',
    };

    return sot;
  }

  /**
   * Load SoT from database
   */
  async loadSoT(sessionId: string): Promise<SourceOfTruth | null> {
    // Load financial foundation
    const foundationResult = await query(
      'SELECT * FROM financial_foundations WHERE session_id = $1',
      [sessionId]
    );

    if (foundationResult.rows.length === 0) {
      return null;
    }

    const foundation = foundationResult.rows[0];

    // Load segment registry
    const segmentResult = await query(
      `SELECT sr.*, json_agg(bs.*) as segments
      FROM segment_registries sr
      LEFT JOIN business_segments bs ON sr.id = bs.registry_id
      WHERE sr.session_id = $1
      GROUP BY sr.id`,
      [sessionId]
    );

    // Load transaction registry
    const transactionResult = await query(
      `SELECT tr.*, json_agg(ct.*) as transactions
      FROM transaction_registries tr
      LEFT JOIN corporate_transactions ct ON tr.id = ct.registry_id
      WHERE tr.session_id = $1
      GROUP BY tr.id`,
      [sessionId]
    );

    // Load session metadata
    const sessionResult = await query(
      'SELECT symbol, company_name, sector FROM sessions WHERE session_id = $1',
      [sessionId]
    );

    if (sessionResult.rows.length === 0) {
      return null;
    }

    const session = sessionResult.rows[0];

    // Build SoT object
    return {
      version: SOT_VERSION,
      sessionId,
      symbol: session.symbol,
      companyName: session.company_name || '',
      sector: session.sector || '',
      industry: '',
      financialFoundation: this.buildFoundationFromRow(foundation),
      segmentRegistry: segmentResult.rows.length > 0
        ? this.buildSegmentRegistryFromRow(segmentResult.rows[0])
        : {
            companyName: '',
            fiscalYear: '',
            quarter: '',
            segments: [],
            totalRevenue: 0,
            segmentSumValid: false,
            source: {} as CitationSource,
          },
      transactionRegistry: transactionResult.rows.length > 0
        ? this.buildTransactionRegistryFromRow(transactionResult.rows[0])
        : {
            companyName: '',
            transactions: [],
            source: {} as CitationSource,
          },
      valuation: {},
      technical: { lastUpdated: new Date().toISOString() },
      additionalMetrics: {},
      verificationRate: 0,
      lastVerifiedAt: new Date().toISOString(),
      createdAt: foundation.established_at,
      lastUpdated: new Date().toISOString(),
      updatedByPhase: '1.5',
    };
  }

  /**
   * Save SoT to database
   */
  async saveSoT(sot: SourceOfTruth): Promise<void> {
    // Update session with company info
    await query(
      `UPDATE sessions SET
        company_name = $2,
        sector = $3,
        last_updated = NOW()
      WHERE session_id = $1`,
      [sot.sessionId, sot.companyName, sot.sector]
    );
  }

  /**
   * Establish Financial Foundation (Phase -1)
   */
  async establishFoundation(sessionId: string, foundation: FinancialFoundation): Promise<void> {
    await query(
      `INSERT INTO financial_foundations (
        session_id,
        revenue, revenue_display, revenue_growth_yoy, revenue_growth_qoq,
        gross_profit, gross_margin, operating_income, operating_margin,
        net_income, net_margin, eps, eps_diluted,
        total_assets, total_liabilities, total_equity,
        cash_and_equivalents, total_debt,
        operating_cash_flow, free_cash_flow, capex,
        fiscal_year, fiscal_quarter, period_end_date, filing_date, filing_type,
        source_url, established_at
      ) VALUES (
        $1,
        $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15, $16,
        $17, $18,
        $19, $20, $21,
        $22, $23, $24, $25, $26,
        $27, NOW()
      )
      ON CONFLICT (session_id) DO UPDATE SET
        revenue = EXCLUDED.revenue,
        revenue_display = EXCLUDED.revenue_display,
        revenue_growth_yoy = EXCLUDED.revenue_growth_yoy,
        gross_profit = EXCLUDED.gross_profit,
        gross_margin = EXCLUDED.gross_margin,
        operating_income = EXCLUDED.operating_income,
        operating_margin = EXCLUDED.operating_margin,
        net_income = EXCLUDED.net_income,
        net_margin = EXCLUDED.net_margin,
        eps = EXCLUDED.eps,
        eps_diluted = EXCLUDED.eps_diluted`,
      [
        sessionId,
        foundation.revenue?.value,
        foundation.revenue?.displayValue,
        foundation.revenueGrowthYoY?.value,
        foundation.revenueGrowthQoQ?.value,
        foundation.grossProfit?.value,
        foundation.grossMargin?.value,
        foundation.operatingIncome?.value,
        foundation.operatingMargin?.value,
        foundation.netIncome?.value,
        foundation.netMargin?.value,
        foundation.eps?.value,
        foundation.epsDiluted?.value,
        foundation.totalAssets?.value,
        foundation.totalLiabilities?.value,
        foundation.totalEquity?.value,
        foundation.cashAndEquivalents?.value,
        foundation.totalDebt?.value,
        foundation.operatingCashFlow?.value,
        foundation.freeCashFlow?.value,
        foundation.capex?.value,
        foundation.fiscalYear,
        foundation.fiscalQuarter,
        foundation.periodEndDate,
        foundation.filingDate,
        foundation.filingType,
        foundation.source?.url,
      ]
    );
  }

  /**
   * Set segment registry
   */
  async setSegmentRegistry(sessionId: string, registry: SegmentRegistry): Promise<void> {
    await transaction(async (client) => {
      // Insert registry
      const result = await client.query(
        `INSERT INTO segment_registries (
          session_id, company_name, fiscal_year, quarter, total_revenue,
          segment_sum_valid, source_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (session_id) DO UPDATE SET
          total_revenue = EXCLUDED.total_revenue,
          segment_sum_valid = EXCLUDED.segment_sum_valid
        RETURNING id`,
        [
          sessionId,
          registry.companyName,
          registry.fiscalYear,
          registry.quarter,
          registry.totalRevenue,
          validateSegmentRegistry(registry),
          registry.source?.url,
        ]
      );

      const registryId = result.rows[0].id;

      // Delete existing segments
      await client.query(
        'DELETE FROM business_segments WHERE registry_id = $1',
        [registryId]
      );

      // Insert segments
      for (const segment of registry.segments) {
        await client.query(
          `INSERT INTO business_segments (
            registry_id, segment_name, revenue, revenue_percent, growth_rate, operating_margin
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            registryId,
            segment.name,
            segment.revenue,
            segment.revenuePercent,
            segment.growthRate,
            segment.operatingMargin,
          ]
        );
      }
    });
  }

  /**
   * Set transaction registry
   */
  async setTransactionRegistry(sessionId: string, registry: TransactionRegistry): Promise<void> {
    await transaction(async (client) => {
      // Insert registry
      const result = await client.query(
        `INSERT INTO transaction_registries (session_id, company_name, source_url)
        VALUES ($1, $2, $3)
        ON CONFLICT (session_id) DO UPDATE SET
          company_name = EXCLUDED.company_name
        RETURNING id`,
        [sessionId, registry.companyName, registry.source?.url]
      );

      const registryId = result.rows[0].id;

      // Delete existing transactions
      await client.query(
        'DELETE FROM corporate_transactions WHERE registry_id = $1',
        [registryId]
      );

      // Insert transactions
      for (const txn of registry.transactions) {
        await client.query(
          `INSERT INTO corporate_transactions (
            registry_id, transaction_type, name, counterparty, value,
            announced_date, closed_date, status, description
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            registryId,
            txn.type,
            txn.name,
            txn.counterparty,
            txn.value,
            txn.announcedDate,
            txn.closedDate,
            txn.status,
            txn.description,
          ]
        );
      }
    });
  }

  /**
   * Submit a claim for verification
   */
  async submitClaim(sessionId: string, claim: SoTClaim): Promise<void> {
    // Claims are stored in the metrics table with UNVERIFIED status
    await query(
      `INSERT INTO metrics (
        session_id, metric_path, current_value, display_value,
        unit, period, period_end_date,
        written_by_phase, written_by_agent, verification_status, confidence
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'UNVERIFIED', $10)
      ON CONFLICT (session_id, metric_path) DO UPDATE SET
        current_value = EXCLUDED.current_value,
        display_value = EXCLUDED.display_value,
        confidence = EXCLUDED.confidence`,
      [
        sessionId,
        claim.metricPath,
        JSON.stringify(claim.proposedValue),
        claim.displayValue,
        claim.unit,
        claim.period,
        claim.periodEndDate,
        claim.phase,
        claim.agentId,
        claim.confidence,
      ]
    );
  }

  /**
   * Verify a claim
   */
  async verifyClaim(sessionId: string, claimId: string, result: ClaimVerificationResult): Promise<void> {
    const status: SoTVerificationStatus = result.verified ? 'VERIFIED' : 'UNVERIFIED';
    const value = result.correctedValue !== undefined
      ? result.correctedValue
      : null;

    await query(
      `UPDATE metrics SET
        verification_status = $3,
        current_value = COALESCE($4, current_value),
        confidence = GREATEST(confidence, 0.9)
      WHERE session_id = $1 AND metric_path LIKE $2`,
      [sessionId, `%${claimId}%`, status, value ? JSON.stringify(value) : null]
    );
  }

  /**
   * Get pending claims
   */
  async getPendingClaims(sessionId: string): Promise<SoTClaim[]> {
    const result = await query<{
      metric_path: string;
      current_value: unknown;
      display_value: string;
      unit: string | null;
      period: string | null;
      period_end_date: string | null;
      written_by_phase: string;
      written_by_agent: string;
      confidence: number;
    }>(
      `SELECT * FROM metrics
      WHERE session_id = $1 AND verification_status = 'UNVERIFIED'`,
      [sessionId]
    );

    return result.rows.map(row => ({
      claimId: `${row.written_by_agent}-${row.metric_path}`,
      agentId: row.written_by_agent,
      metricPath: row.metric_path,
      proposedValue: row.current_value as number | string | null,
      displayValue: row.display_value,
      unit: row.unit || undefined,
      period: row.period || undefined,
      periodEndDate: row.period_end_date || undefined,
      source: {} as CitationSource,
      confidence: row.confidence,
      priority: row.confidence > 0.8 ? 'HIGH' : row.confidence > 0.5 ? 'MEDIUM' : 'LOW',
      requiresVerification: true,
      submittedAt: new Date().toISOString(),
      phase: row.written_by_phase as SoTClaim['phase'],
    }));
  }

  /**
   * Get a single metric
   */
  async getMetric(sessionId: string, metricPath: string): Promise<FinancialMetric | null> {
    const result = await query<{
      metric_path: string;
      current_value: unknown;
      display_value: string;
      unit: string | null;
      period: string | null;
      period_end_date: string | null;
      verification_status: SoTVerificationStatus;
      confidence: number;
    }>(
      'SELECT * FROM metrics WHERE session_id = $1 AND metric_path = $2',
      [sessionId, metricPath]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      metricPath: row.metric_path,
      value: row.current_value as number | null,
      displayValue: row.display_value,
      unit: row.unit || '',
      period: row.period || '',
      periodEndDate: row.period_end_date || '',
      source: {} as CitationSource,
      verificationStatus: row.verification_status,
      confidence: row.confidence,
    };
  }

  /**
   * Update a metric
   */
  async updateMetric(
    sessionId: string,
    metricPath: string,
    value: number | string | null,
    source: CitationSource
  ): Promise<void> {
    // Check if Foundation metric (should not be updated after Phase -1)
    if (isFoundationMetric(metricPath)) {
      const isLocked = await this.isLocked(sessionId);
      if (isLocked) {
        throw new Error(`Cannot update Foundation metric ${metricPath} after Phase 4`);
      }
    }

    await query(
      `UPDATE metrics SET
        current_value = $3,
        display_value = $4,
        verification_status = 'CORRECTED'
      WHERE session_id = $1 AND metric_path = $2`,
      [sessionId, metricPath, JSON.stringify(value), String(value)]
    );
  }

  /**
   * Lock Foundation (after Phase -1)
   */
  async lockFoundation(sessionId: string): Promise<void> {
    await query(
      `UPDATE financial_foundations SET locked_at = NOW() WHERE session_id = $1`,
      [sessionId]
    );

    await query(
      `UPDATE segment_registries SET locked_at = NOW() WHERE session_id = $1`,
      [sessionId]
    );

    await query(
      `UPDATE transaction_registries SET locked_at = NOW() WHERE session_id = $1`,
      [sessionId]
    );
  }

  /**
   * Lock all metrics (Phase 4+)
   */
  async lockAllMetrics(sessionId: string): Promise<void> {
    await query(
      `UPDATE metrics SET
        verification_status = 'LOCKED',
        mutable = false
      WHERE session_id = $1`,
      [sessionId]
    );

    await query(
      `UPDATE sessions SET metrics_locked = true WHERE session_id = $1`,
      [sessionId]
    );
  }

  /**
   * Check if SoT is locked
   */
  async isLocked(sessionId: string): Promise<boolean> {
    const result = await query<{ metrics_locked: boolean }>(
      'SELECT metrics_locked FROM sessions WHERE session_id = $1',
      [sessionId]
    );

    return result.rows.length > 0 && result.rows[0].metrics_locked;
  }

  /**
   * Validate segment sum
   */
  async validateSegmentSum(sessionId: string): Promise<boolean> {
    const result = await query<{ segment_sum_valid: boolean }>(
      'SELECT segment_sum_valid FROM segment_registries WHERE session_id = $1',
      [sessionId]
    );

    return result.rows.length > 0 && result.rows[0].segment_sum_valid;
  }

  /**
   * Get verification rate
   */
  async getVerificationRate(sessionId: string): Promise<number> {
    const result = await query<{ total: string; verified: string }>(
      `SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE verification_status IN ('VERIFIED', 'LOCKED')) as verified
      FROM metrics WHERE session_id = $1`,
      [sessionId]
    );

    const total = parseInt(result.rows[0].total, 10);
    const verified = parseInt(result.rows[0].verified, 10);

    return total > 0 ? verified / total : 0;
  }

  /**
   * Build foundation from database row
   */
  private buildFoundationFromRow(row: Record<string, unknown>): FinancialFoundation {
    const buildMetric = (value: unknown, display: string): FinancialMetric => ({
      metricPath: '',
      value: value as number | null,
      displayValue: display || String(value),
      unit: 'USD',
      period: row.fiscal_quarter as string,
      periodEndDate: row.period_end_date as string,
      source: {} as CitationSource,
      verificationStatus: 'VERIFIED',
      confidence: 0.95,
    });

    return {
      revenue: buildMetric(row.revenue, row.revenue_display as string),
      revenueGrowthYoY: buildMetric(row.revenue_growth_yoy, `${row.revenue_growth_yoy}%`),
      revenueGrowthQoQ: row.revenue_growth_qoq
        ? buildMetric(row.revenue_growth_qoq, `${row.revenue_growth_qoq}%`)
        : undefined,
      grossProfit: buildMetric(row.gross_profit, ''),
      grossMargin: buildMetric(row.gross_margin, `${row.gross_margin}%`),
      operatingIncome: buildMetric(row.operating_income, ''),
      operatingMargin: buildMetric(row.operating_margin, `${row.operating_margin}%`),
      netIncome: buildMetric(row.net_income, ''),
      netMargin: buildMetric(row.net_margin, `${row.net_margin}%`),
      eps: buildMetric(row.eps, `$${row.eps}`),
      epsDiluted: buildMetric(row.eps_diluted, `$${row.eps_diluted}`),
      fiscalYear: row.fiscal_year as string,
      fiscalQuarter: row.fiscal_quarter as string,
      periodEndDate: row.period_end_date as string,
      filingDate: row.filing_date as string,
      filingType: row.filing_type as '10-K' | '10-Q' | '8-K',
      source: {
        sourceId: 'SEC',
        type: 'SEC_FILING',
        tier: 'PRIMARY',
        name: `SEC ${row.filing_type}`,
        url: row.source_url as string,
        accessLevel: 'FREE',
        retrievedAt: new Date().toISOString(),
      },
      establishedAt: row.established_at as string,
      establishedByPhase: '-1',
    };
  }

  /**
   * Build segment registry from database row
   */
  private buildSegmentRegistryFromRow(row: Record<string, unknown>): SegmentRegistry {
    const segments = (row.segments as Array<Record<string, unknown>> || [])
      .filter(s => s !== null)
      .map(s => ({
        segmentId: String(s.id),
        name: s.segment_name as string,
        revenue: s.revenue as number,
        revenuePercent: s.revenue_percent as number,
        growthRate: s.growth_rate as number | undefined,
        operatingMargin: s.operating_margin as number | undefined,
        source: {} as CitationSource,
      }));

    return {
      companyName: row.company_name as string,
      fiscalYear: row.fiscal_year as string,
      quarter: row.quarter as string,
      segments,
      totalRevenue: row.total_revenue as number,
      segmentSumValid: row.segment_sum_valid as boolean,
      source: {
        sourceId: 'SEC',
        type: 'SEC_FILING',
        tier: 'PRIMARY',
        name: 'SEC 10-K',
        url: row.source_url as string,
        accessLevel: 'FREE',
        retrievedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Build transaction registry from database row
   */
  private buildTransactionRegistryFromRow(row: Record<string, unknown>): TransactionRegistry {
    const transactions = (row.transactions as Array<Record<string, unknown>> || [])
      .filter(t => t !== null)
      .map(t => ({
        transactionId: String(t.id),
        type: t.transaction_type as TransactionRegistry['transactions'][0]['type'],
        name: t.name as string,
        counterparty: t.counterparty as string | undefined,
        value: t.value as number | undefined,
        announcedDate: t.announced_date as string,
        closedDate: t.closed_date as string | undefined,
        status: t.status as TransactionRegistry['transactions'][0]['status'],
        description: t.description as string,
        source: {} as CitationSource,
      }));

    return {
      companyName: row.company_name as string,
      transactions,
      source: {
        sourceId: 'SEC',
        type: 'SEC_FILING',
        tier: 'PRIMARY',
        name: 'SEC 8-K',
        url: row.source_url as string,
        accessLevel: 'FREE',
        retrievedAt: new Date().toISOString(),
      },
    };
  }
}

/**
 * Create a SoT manager instance
 */
export function createSoTManager(): SoTManager {
  return new SoTManager();
}

/**
 * Singleton instance
 */
let sotManagerInstance: SoTManager | null = null;

/**
 * Get the singleton SoT manager
 */
export function getSoTManager(): SoTManager {
  if (!sotManagerInstance) {
    sotManagerInstance = new SoTManager();
  }
  return sotManagerInstance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetSoTManager(): void {
  sotManagerInstance = null;
}
