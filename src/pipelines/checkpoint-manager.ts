/**
 * Checkpoint Manager
 * PostgreSQL-backed checkpoint persistence for v5.0 Anti-Drift Architecture
 */

import type { PhaseNumber, PipelineType } from '../types/agent.js';
import type {
  SessionCheckpoint,
  SessionStatus,
  PhaseStatus,
  MetricWithLineage,
  PhaseHistoryEntry,
  ICheckpointManager,
  SessionRegistryEntry,
  DebateRoundCheckpoint,
} from '../types/checkpoint.js';
import type { Citation } from '../types/finding.js';
import { generateSessionId, isSessionRecoverable } from '../types/checkpoint.js';
import { query, transaction } from '../persistence/postgres/connection.js';

/**
 * Checkpoint Manager
 * Implements per-phase checkpointing with full metric lineage
 */
export class CheckpointManager implements ICheckpointManager {
  /**
   * Create a new session
   */
  async createSession(symbol: string, pipeline: PipelineType): Promise<SessionCheckpoint> {
    const sessionId = generateSessionId(symbol, 'research');
    const now = new Date().toISOString();

    // Insert session record
    await query(
      `INSERT INTO sessions (
        session_id, symbol, pipeline, status, current_phase, phase_status,
        created_at, last_updated
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [sessionId, symbol, pipeline, 'initializing', '-2', 'pending', now, now]
    );

    // Return checkpoint object
    return {
      sessionId,
      symbol,
      pipeline,
      createdAt: now,
      lastUpdated: now,
      status: 'initializing',
      currentPhase: '-2',
      phaseStatus: 'pending',
      phaseHistory: [],
      metrics: {},
      metricsLocked: false,
      verificationRate: 0,
      citationCount: 0,
      noiCount: 0,
      outputFiles: {} as Record<PhaseNumber, string[]>,
      recoverable: true,
    };
  }

  /**
   * Load an existing session
   */
  async loadSession(sessionId: string): Promise<SessionCheckpoint | null> {
    const result = await query<{
      session_id: string;
      symbol: string;
      company_name: string | null;
      sector: string | null;
      pipeline: PipelineType;
      status: SessionStatus;
      current_phase: PhaseNumber;
      phase_status: PhaseStatus;
      metrics_locked: boolean;
      verification_rate: number;
      citation_count: number;
      noi_count: number;
      quality_score: number | null;
      final_conviction: number | null;
      final_action: string | null;
      recoverable: boolean;
      created_at: Date;
      last_updated: Date;
    }>(
      'SELECT * FROM sessions WHERE session_id = $1',
      [sessionId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];

    // Load phase history
    const phaseHistory = await this.loadPhaseHistory(sessionId);

    // Load metrics
    const metrics = await this.loadMetrics(sessionId);

    // Load debate rounds if applicable
    const debateRounds = await this.loadDebateRounds(sessionId);

    // Load verification gates
    const verificationGates = await this.loadVerificationGates(sessionId);

    return {
      sessionId: row.session_id,
      symbol: row.symbol,
      companyName: row.company_name || undefined,
      sector: row.sector || undefined,
      pipeline: row.pipeline,
      createdAt: row.created_at.toISOString(),
      lastUpdated: row.last_updated.toISOString(),
      status: row.status,
      currentPhase: row.current_phase,
      phaseStatus: row.phase_status,
      phaseHistory,
      metrics,
      metricsLocked: row.metrics_locked,
      verificationRate: row.verification_rate,
      citationCount: row.citation_count,
      noiCount: row.noi_count,
      qualityScore: row.quality_score || undefined,
      finalConviction: row.final_conviction || undefined,
      finalAction: row.final_action as SessionCheckpoint['finalAction'],
      debateRounds,
      verificationGates,
      outputFiles: {} as Record<PhaseNumber, string[]>,
      recoverable: row.recoverable,
    };
  }

  /**
   * Save checkpoint
   */
  async saveCheckpoint(checkpoint: SessionCheckpoint): Promise<void> {
    await query(
      `UPDATE sessions SET
        status = $2,
        current_phase = $3,
        phase_status = $4,
        metrics_locked = $5,
        verification_rate = $6,
        citation_count = $7,
        noi_count = $8,
        quality_score = $9,
        final_conviction = $10,
        final_action = $11,
        recoverable = $12,
        last_updated = NOW()
      WHERE session_id = $1`,
      [
        checkpoint.sessionId,
        checkpoint.status,
        checkpoint.currentPhase,
        checkpoint.phaseStatus,
        checkpoint.metricsLocked,
        checkpoint.verificationRate,
        checkpoint.citationCount,
        checkpoint.noiCount,
        checkpoint.qualityScore,
        checkpoint.finalConviction,
        checkpoint.finalAction,
        checkpoint.recoverable,
      ]
    );
  }

  /**
   * Complete a session
   */
  async completeSession(sessionId: string): Promise<void> {
    await query(
      `UPDATE sessions SET
        status = 'completed',
        completed_at = NOW(),
        last_updated = NOW()
      WHERE session_id = $1`,
      [sessionId]
    );
  }

  /**
   * Fail a session
   */
  async failSession(sessionId: string, reason: string): Promise<void> {
    await query(
      `UPDATE sessions SET
        status = 'failed',
        interruption_reason = $2,
        last_updated = NOW()
      WHERE session_id = $1`,
      [sessionId, reason]
    );
  }

  /**
   * Start a phase
   */
  async startPhase(sessionId: string, phase: PhaseNumber): Promise<void> {
    const now = new Date().toISOString();

    // Update session
    await query(
      `UPDATE sessions SET
        current_phase = $2,
        phase_status = 'in_progress',
        last_updated = NOW()
      WHERE session_id = $1`,
      [sessionId, phase]
    );

    // Insert phase history entry
    await query(
      `INSERT INTO phase_history (
        session_id, phase, status, started_at
      ) VALUES ($1, $2, 'in_progress', $3)`,
      [sessionId, phase, now]
    );
  }

  /**
   * Complete a phase
   */
  async completePhase(sessionId: string, phase: PhaseNumber, outputs: string[]): Promise<void> {
    const now = new Date().toISOString();

    // Update phase history
    await query(
      `UPDATE phase_history SET
        status = 'completed',
        completed_at = $3,
        output_files = $4,
        duration_ms = EXTRACT(EPOCH FROM ($3::timestamp - started_at)) * 1000
      WHERE session_id = $1 AND phase = $2 AND status = 'in_progress'`,
      [sessionId, phase, now, outputs]
    );

    // Update session
    await query(
      `UPDATE sessions SET
        phase_status = 'completed',
        last_updated = NOW()
      WHERE session_id = $1`,
      [sessionId]
    );
  }

  /**
   * Write a metric with lineage
   */
  async writeMetric(
    sessionId: string,
    metricPath: string,
    value: number | string | null,
    agent: string,
    citation?: Citation
  ): Promise<void> {
    const displayValue = value === null ? 'N/A' : String(value);
    const now = new Date().toISOString();

    // Check if metric exists
    const existing = await query(
      'SELECT id, current_value FROM metrics WHERE session_id = $1 AND metric_path = $2',
      [sessionId, metricPath]
    );

    if (existing.rows.length > 0) {
      // Update existing metric
      const metricId = existing.rows[0].id;
      const previousValue = existing.rows[0].current_value;

      await transaction(async (client) => {
        // Update metric
        await client.query(
          `UPDATE metrics SET
            current_value = $3,
            display_value = $4,
            written_at = $5,
            written_by_agent = $6
          WHERE session_id = $1 AND metric_path = $2`,
          [sessionId, metricPath, JSON.stringify(value), displayValue, now, agent]
        );

        // Insert history entry
        await client.query(
          `INSERT INTO metric_history (
            metric_id, session_id, phase, action, value, previous_value, agent, created_at
          ) VALUES ($1, $2, (SELECT current_phase FROM sessions WHERE session_id = $2), 'updated', $3, $4, $5, $6)`,
          [metricId, sessionId, JSON.stringify(value), previousValue, agent, now]
        );
      });
    } else {
      // Insert new metric
      await transaction(async (client) => {
        const insertResult = await client.query(
          `INSERT INTO metrics (
            session_id, metric_path, current_value, display_value,
            written_by_phase, written_at, written_by_agent, verification_status
          ) VALUES ($1, $2, $3, $4, (SELECT current_phase FROM sessions WHERE session_id = $1), $5, $6, 'UNVERIFIED')
          RETURNING id`,
          [sessionId, metricPath, JSON.stringify(value), displayValue, now, agent]
        );

        const metricId = insertResult.rows[0].id;

        // Insert history entry
        await client.query(
          `INSERT INTO metric_history (
            metric_id, session_id, phase, action, value, agent, created_at
          ) VALUES ($1, $2, (SELECT current_phase FROM sessions WHERE session_id = $2), 'created', $3, $4, $5)`,
          [metricId, sessionId, JSON.stringify(value), agent, now]
        );
      });
    }
  }

  /**
   * Lock all metrics (Phase 4+)
   */
  async lockMetrics(sessionId: string): Promise<void> {
    await transaction(async (client) => {
      // Update all metrics to locked
      await client.query(
        `UPDATE metrics SET
          mutable = false,
          verification_status = 'LOCKED'
        WHERE session_id = $1`,
        [sessionId]
      );

      // Update session
      await client.query(
        `UPDATE sessions SET
          metrics_locked = true,
          last_updated = NOW()
        WHERE session_id = $1`,
        [sessionId]
      );

      // Insert lock history for all metrics
      await client.query(
        `INSERT INTO metric_history (metric_id, session_id, phase, action, agent, created_at)
        SELECT id, session_id, '4', 'locked', 'SYSTEM', NOW()
        FROM metrics WHERE session_id = $1`,
        [sessionId]
      );
    });
  }

  /**
   * Find recoverable session for a symbol
   */
  async findRecoverableSession(symbol: string): Promise<SessionCheckpoint | null> {
    const result = await query<{ session_id: string }>(
      `SELECT session_id FROM sessions
      WHERE symbol = $1
        AND status IN ('in_progress', 'paused', 'interrupted')
        AND recoverable = true
        AND last_updated > NOW() - INTERVAL '24 hours'
      ORDER BY last_updated DESC
      LIMIT 1`,
      [symbol]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return this.loadSession(result.rows[0].session_id);
  }

  /**
   * Get recent sessions
   */
  async getRecentSessions(limit: number = 10): Promise<SessionRegistryEntry[]> {
    const result = await query<{
      session_id: string;
      symbol: string;
      pipeline: PipelineType;
      status: SessionStatus;
      current_phase: PhaseNumber;
      created_at: Date;
      last_updated: Date;
      completed_at: Date | null;
      quality_score: number | null;
      report_path: string | null;
    }>(
      `SELECT session_id, symbol, pipeline, status, current_phase,
        created_at, last_updated, completed_at, quality_score, report_path
      FROM sessions
      ORDER BY last_updated DESC
      LIMIT $1`,
      [limit]
    );

    return result.rows.map(row => ({
      sessionId: row.session_id,
      symbol: row.symbol,
      pipeline: row.pipeline,
      status: row.status,
      currentPhase: row.current_phase,
      createdAt: row.created_at.toISOString(),
      lastUpdated: row.last_updated.toISOString(),
      completedAt: row.completed_at?.toISOString(),
      qualityScore: row.quality_score || undefined,
      reportPath: row.report_path || undefined,
    }));
  }

  /**
   * Load phase history for a session
   */
  private async loadPhaseHistory(sessionId: string): Promise<PhaseHistoryEntry[]> {
    const result = await query<{
      phase: PhaseNumber;
      status: PhaseStatus;
      started_at: Date;
      completed_at: Date | null;
      duration_ms: number | null;
      agents_run: string[];
      output_files: string[];
      metrics_written: number;
      metrics_verified: number;
      findings_count: number;
      error_message: string | null;
    }>(
      `SELECT * FROM phase_history WHERE session_id = $1 ORDER BY started_at`,
      [sessionId]
    );

    return result.rows.map(row => ({
      phase: row.phase,
      status: row.status,
      startedAt: row.started_at.toISOString(),
      completedAt: row.completed_at?.toISOString(),
      durationMs: row.duration_ms || undefined,
      agentsRun: row.agents_run || [],
      outputFiles: row.output_files || [],
      metricsWritten: row.metrics_written,
      metricsVerified: row.metrics_verified,
      findingsCount: row.findings_count,
      errorMessage: row.error_message || undefined,
    }));
  }

  /**
   * Load metrics with lineage
   */
  private async loadMetrics(sessionId: string): Promise<Record<string, MetricWithLineage>> {
    const result = await query<{
      metric_path: string;
      current_value: unknown;
      display_value: string;
      unit: string | null;
      period: string | null;
      period_end_date: Date | null;
      written_by_phase: PhaseNumber;
      written_at: Date;
      written_by_agent: string;
      mutable: boolean;
      verification_status: MetricWithLineage['verificationStatus'];
      confidence: number;
    }>(
      'SELECT * FROM metrics WHERE session_id = $1',
      [sessionId]
    );

    const metrics: Record<string, MetricWithLineage> = {};

    for (const row of result.rows) {
      // Load history for this metric
      const historyResult = await query<{
        phase: PhaseNumber;
        action: string;
        value: unknown;
        previous_value: unknown;
        agent: string;
        created_at: Date;
      }>(
        `SELECT phase, action, value, previous_value, agent, created_at
        FROM metric_history
        WHERE session_id = $1 AND metric_id = (SELECT id FROM metrics WHERE session_id = $1 AND metric_path = $2)
        ORDER BY created_at`,
        [sessionId, row.metric_path]
      );

      metrics[row.metric_path] = {
        metricPath: row.metric_path,
        currentValue: row.current_value as number | string | null,
        displayValue: row.display_value,
        unit: row.unit || undefined,
        period: row.period || undefined,
        periodEndDate: row.period_end_date?.toISOString().split('T')[0],
        writtenByPhase: row.written_by_phase,
        writtenAt: row.written_at.toISOString(),
        writtenByAgent: row.written_by_agent,
        mutable: row.mutable,
        verificationStatus: row.verification_status,
        confidence: row.confidence,
        history: historyResult.rows.map(h => ({
          phase: h.phase,
          action: h.action as MetricWithLineage['history'][0]['action'],
          value: h.value as number | string | null,
          previousValue: h.previous_value as number | string | null | undefined,
          agent: h.agent,
          timestamp: h.created_at.toISOString(),
        })),
      };
    }

    return metrics;
  }

  /**
   * Load debate rounds
   */
  private async loadDebateRounds(sessionId: string): Promise<SessionCheckpoint['debateRounds']> {
    const result = await query<{
      round: number;
      status: PhaseStatus;
      agents_participated: string[];
      net_conviction: number;
      conviction_shift: number | null;
      consensus_action: string;
      bull_points: string[];
      bear_points: string[];
      completed_at: Date | null;
    }>(
      'SELECT * FROM debate_rounds WHERE session_id = $1 ORDER BY round',
      [sessionId]
    );

    if (result.rows.length === 0) {
      return undefined;
    }

    return result.rows.map(row => ({
      round: row.round as 1 | 2 | 3,
      status: row.status,
      agentsParticipated: row.agents_participated,
      netConviction: row.net_conviction,
      convictionShift: row.conviction_shift || undefined,
      consensusAction: row.consensus_action as DebateRoundCheckpoint['consensusAction'],
      bullPoints: row.bull_points,
      bearPoints: row.bear_points,
      completedAt: row.completed_at?.toISOString(),
    }));
  }

  /**
   * Load verification gates
   */
  private async loadVerificationGates(sessionId: string): Promise<SessionCheckpoint['verificationGates']> {
    const result = await query<{
      gate_name: string;
      passed: boolean;
      score: number;
      issues: string[];
      recommendations: string[];
      run_at: Date;
    }>(
      'SELECT * FROM verification_gates WHERE session_id = $1',
      [sessionId]
    );

    if (result.rows.length === 0) {
      return undefined;
    }

    return result.rows.map(row => ({
      gateName: row.gate_name as 'CM' | 'AV' | 'VH',
      passed: row.passed,
      score: row.score,
      issues: row.issues,
      recommendations: row.recommendations,
      runAt: row.run_at.toISOString(),
    }));
  }

  /**
   * Alias for loadSession - loads a checkpoint by session ID
   */
  async loadCheckpoint(sessionId: string): Promise<SessionCheckpoint | null> {
    return this.loadSession(sessionId);
  }

  /**
   * List all sessions (alias for getRecentSessions with higher limit)
   */
  async listSessions(): Promise<SessionRegistryEntry[]> {
    return this.getRecentSessions(100);
  }

  /**
   * Delete a session by ID
   */
  async deleteSession(sessionId: string): Promise<boolean> {
    try {
      await transaction(async (client) => {
        // Delete related data first
        await client.query('DELETE FROM debate_rounds WHERE session_id = $1', [sessionId]);
        await client.query('DELETE FROM verification_gates WHERE session_id = $1', [sessionId]);
        await client.query('DELETE FROM metrics WHERE session_id = $1', [sessionId]);
        await client.query('DELETE FROM phase_history WHERE session_id = $1', [sessionId]);
        await client.query('DELETE FROM sessions WHERE session_id = $1', [sessionId]);
      });
      return true;
    } catch (error) {
      console.error('Failed to delete session:', error);
      return false;
    }
  }
}

/**
 * Create a checkpoint manager instance
 */
export function createCheckpointManager(): CheckpointManager {
  return new CheckpointManager();
}

/**
 * Singleton instance
 */
let checkpointManagerInstance: CheckpointManager | null = null;

/**
 * Get the singleton checkpoint manager
 */
export function getCheckpointManager(): CheckpointManager {
  if (!checkpointManagerInstance) {
    checkpointManagerInstance = new CheckpointManager();
  }
  return checkpointManagerInstance;
}

/**
 * Reset the singleton (for testing)
 */
export function resetCheckpointManager(): void {
  checkpointManagerInstance = null;
}
