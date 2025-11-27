/**
 * Verification Agents Index
 * VX (Web Verifier), CM (Consistency Matrix), AV (Arithmetic Verifier), VH (Hallucination Detector)
 * Implements v4.0 Triple-Lock Verification System
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Verification result for a single claim
 */
export interface ClaimVerification {
  claimId: string;
  claim: string;
  status: 'VERIFIED' | 'REFUTED' | 'UNVERIFIABLE' | 'NEEDS_CORRECTION';
  confidence: number;
  sources: string[];
  correctedValue?: string;
  notes?: string;
}

/**
 * Verification agent output payload
 */
export interface VerificationPayload {
  /** Agent that performed verification */
  verifierId: string;

  /** Claims that were verified */
  verifiedClaims: ClaimVerification[];

  /** Overall verification rate */
  verificationRate: number;

  /** Issues found */
  issues: Array<{
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    type: string;
    description: string;
    affectedClaims: string[];
  }>;

  /** Whether verification passed */
  passed: boolean;

  /** Iteration count (for looping verifiers) */
  iteration: number;

  /** Timestamp */
  timestamp: string;
}

/**
 * Base Verification Agent
 */
export abstract class VerificationAgent extends BaseAgent<VerificationPayload> {
  protected abstract readonly verificationType: 'PRIMARY_SOURCE' | 'CROSS_SOURCE' | 'ARITHMETIC' | 'HALLUCINATION';
  protected readonly maxIterations: number = 3;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected parseOutput(rawOutput: string, context: AgentContext): VerificationPayload {
    // Extract verification results
    const verifiedClaims = this.extractVerifications(rawOutput);

    // Calculate verification rate
    const verified = verifiedClaims.filter(c => c.status === 'VERIFIED').length;
    const verificationRate = verifiedClaims.length > 0 ? verified / verifiedClaims.length : 0;

    // Extract issues
    const issues = this.extractIssues(rawOutput);

    // Determine if passed
    const passed = verificationRate >= 1.0 && issues.filter(i => i.severity === 'CRITICAL').length === 0;

    return {
      verifierId: this.config.id,
      verifiedClaims,
      verificationRate,
      issues,
      passed,
      iteration: 1,
      timestamp: new Date().toISOString(),
    };
  }

  protected extractVerifications(text: string): ClaimVerification[] {
    const verifications: ClaimVerification[] = [];

    // Look for verification patterns
    const verifiedMatches = Array.from(
      text.matchAll(/(?:verified|confirmed)[:\s]+(.+?)(?:\n|$)/gi)
    );
    for (const match of verifiedMatches) {
      verifications.push({
        claimId: `claim-${verifications.length + 1}`,
        claim: match[1].trim(),
        status: 'VERIFIED',
        confidence: 0.95,
        sources: [],
      });
    }

    const refutedMatches = Array.from(
      text.matchAll(/(?:refuted|incorrect|false)[:\s]+(.+?)(?:\n|$)/gi)
    );
    for (const match of refutedMatches) {
      verifications.push({
        claimId: `claim-${verifications.length + 1}`,
        claim: match[1].trim(),
        status: 'REFUTED',
        confidence: 0.9,
        sources: [],
      });
    }

    const unverifiableMatches = Array.from(
      text.matchAll(/(?:unverifiable|cannot verify|unable to confirm)[:\s]+(.+?)(?:\n|$)/gi)
    );
    for (const match of unverifiableMatches) {
      verifications.push({
        claimId: `claim-${verifications.length + 1}`,
        claim: match[1].trim(),
        status: 'UNVERIFIABLE',
        confidence: 0.5,
        sources: [],
      });
    }

    return verifications;
  }

  protected extractIssues(text: string): VerificationPayload['issues'] {
    const issues: VerificationPayload['issues'] = [];

    // Look for issue patterns
    const criticalMatches = Array.from(
      text.matchAll(/(?:critical|severe)[:\s]+(.+?)(?:\n|$)/gi)
    );
    for (const match of criticalMatches) {
      issues.push({
        severity: 'CRITICAL',
        type: 'verification_failure',
        description: match[1].trim(),
        affectedClaims: [],
      });
    }

    const warningMatches = Array.from(
      text.matchAll(/(?:warning|concern|issue)[:\s]+(.+?)(?:\n|$)/gi)
    );
    for (const match of warningMatches) {
      issues.push({
        severity: 'MEDIUM',
        type: 'verification_warning',
        description: match[1].trim(),
        affectedClaims: [],
      });
    }

    return issues;
  }

  protected extractFindings(payload: VerificationPayload, context: AgentContext): Finding[] {
    return payload.issues.map((issue, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: 'VERIFICATION' as FindingCategory,
      significance: issue.severity === 'CRITICAL' ? 'HIGH' : issue.severity === 'HIGH' ? 'MEDIUM' : 'LOW',
      title: issue.description.slice(0, 100),
      summary: issue.description,
      detail: `${issue.type}: ${issue.description}`,
      citations: [],
      confidence: 0.9,
      timestamp: new Date().toISOString(),
      tags: [this.verificationType],
    }));
  }

  protected extractClaims(payload: VerificationPayload, context: AgentContext): ClaimRegistryEntry[] {
    return []; // Verification agents don't produce new claims
  }

  protected extractCitations(payload: VerificationPayload, context: AgentContext): Citation[] {
    return []; // Verification agents use existing citations
  }
}

/**
 * VX: Web Verifier
 * Triple-Lock verification using web search
 */
class VXWebVerifierAgent extends VerificationAgent {
  protected readonly verificationType = 'PRIMARY_SOURCE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'VX',
        name: 'Web Verifier',
        category: 'verification',
        version: '4.0.0',
        description: 'Triple-Lock verification: Primary Source + Cross-Source + Arithmetic',
        promptFile: 'verification/VX-web-verifier.md',
        requiredTools: [
          { name: 'WebSearch', required: true, purpose: 'Search for verification sources' },
          { name: 'WebFetch', required: true, purpose: 'Fetch verification data' },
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
        description: 'Search the web for information to verify claims',
        inputSchema: {
          type: 'object' as const,
          properties: {
            query: { type: 'string', description: 'Search query' },
          },
          required: ['query'],
        },
        run: async (_input: unknown) => {
          // Tool implementation handled by SDK
          return { results: [] };
        },
      },
      {
        name: 'WebFetch',
        description: 'Fetch content from a URL',
        inputSchema: {
          type: 'object' as const,
          properties: {
            url: { type: 'string', description: 'URL to fetch' },
          },
          required: ['url'],
        },
        run: async (_input: unknown) => {
          // Tool implementation handled by SDK
          return { content: '' };
        },
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): VerificationPayload {
    const base = super.parseOutput(rawOutput, context);

    // VX does Triple-Lock verification
    // 1. Primary Source Check
    // 2. Cross-Source Check
    // 3. Arithmetic Check
    const primaryPassed = this.checkPrimarySource(rawOutput);
    const crossPassed = this.checkCrossSource(rawOutput);
    const arithmeticPassed = this.checkArithmetic(rawOutput);

    base.passed = primaryPassed && crossPassed && arithmeticPassed;

    if (!base.passed) {
      base.issues.push({
        severity: 'CRITICAL',
        type: 'triple_lock_failure',
        description: `Triple-Lock failed: Primary=${primaryPassed}, Cross=${crossPassed}, Arithmetic=${arithmeticPassed}`,
        affectedClaims: [],
      });
    }

    return base;
  }

  private checkPrimarySource(text: string): boolean {
    return /primary\s*source[:\s]+(?:verified|confirmed|passed)/i.test(text);
  }

  private checkCrossSource(text: string): boolean {
    return /cross[\-\s]*source[:\s]+(?:verified|confirmed|passed)/i.test(text);
  }

  private checkArithmetic(text: string): boolean {
    return /arithmetic[:\s]+(?:verified|confirmed|passed)/i.test(text);
  }
}

/**
 * CM: Consistency Matrix
 * Cross-section validation across all sources
 */
class CMConsistencyMatrixAgent extends VerificationAgent {
  protected readonly verificationType = 'CROSS_SOURCE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'CM',
        name: 'Consistency Matrix',
        category: 'verification',
        version: '1.0.0',
        description: 'Cross-section validation ensuring consistency across all research outputs',
        promptFile: 'verification/CM-consistency-matrix.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }

  protected getTools(): AgentTool[] {
    return []; // CM doesn't need external tools
  }

  protected parseOutput(rawOutput: string, context: AgentContext): VerificationPayload {
    const base = super.parseOutput(rawOutput, context);

    // Check for inconsistencies
    const inconsistencies = this.findInconsistencies(rawOutput);

    if (inconsistencies.length > 0) {
      base.passed = false;
      for (const inconsistency of inconsistencies) {
        base.issues.push({
          severity: 'HIGH',
          type: 'inconsistency',
          description: inconsistency,
          affectedClaims: [],
        });
      }
    }

    return base;
  }

  private findInconsistencies(text: string): string[] {
    const inconsistencies: string[] = [];

    const matches = Array.from(
      text.matchAll(/(?:inconsistenc|mismatch|conflict|discrepanc)[y|ies]*[:\s]+(.+?)(?:\n|$)/gi)
    );

    for (const match of matches) {
      inconsistencies.push(match[1].trim());
    }

    return inconsistencies;
  }
}

/**
 * AV: Arithmetic Verifier
 * Independent recalculation of all numerical claims
 */
class AVArithmeticVerifierAgent extends VerificationAgent {
  protected readonly verificationType = 'ARITHMETIC' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'AV',
        name: 'Arithmetic Verifier',
        category: 'verification',
        version: '1.0.0',
        description: 'Independent recalculation of all numerical claims and metrics',
        promptFile: 'verification/AV-arithmetic-verifier.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }

  protected getTools(): AgentTool[] {
    return []; // AV doesn't need external tools
  }

  protected parseOutput(rawOutput: string, context: AgentContext): VerificationPayload {
    const base = super.parseOutput(rawOutput, context);

    // Check arithmetic errors
    const arithmeticErrors = this.findArithmeticErrors(rawOutput);

    if (arithmeticErrors.length > 0) {
      base.passed = false;
      for (const error of arithmeticErrors) {
        base.issues.push({
          severity: 'CRITICAL',
          type: 'arithmetic_error',
          description: error.description,
          affectedClaims: [error.metric],
        });

        // Add correction
        const correctedClaim: ClaimVerification = {
          claimId: `correction-${base.verifiedClaims.length + 1}`,
          claim: error.metric,
          status: 'NEEDS_CORRECTION',
          confidence: 0.95,
          sources: ['independent_calculation'],
          correctedValue: error.correctValue,
          notes: `Original: ${error.originalValue}, Correct: ${error.correctValue}`,
        };
        base.verifiedClaims.push(correctedClaim);
      }
    }

    return base;
  }

  private findArithmeticErrors(text: string): Array<{
    metric: string;
    originalValue: string;
    correctValue: string;
    description: string;
  }> {
    const errors: Array<{
      metric: string;
      originalValue: string;
      correctValue: string;
      description: string;
    }> = [];

    // Look for calculation error patterns
    const errorMatches = Array.from(
      text.matchAll(/(?:error|incorrect)[:\s]+(.+?)\s+(?:should be|correct(?:ed)?)[:\s]+(.+?)(?:\n|$)/gi)
    );

    for (const match of errorMatches) {
      errors.push({
        metric: 'unknown',
        originalValue: match[1].trim(),
        correctValue: match[2].trim(),
        description: `Arithmetic error: ${match[1]} should be ${match[2]}`,
      });
    }

    return errors;
  }
}

/**
 * VH: Hallucination Detector
 * Final quality gate for detecting fabricated information
 */
class VHHallucinationDetectorAgent extends VerificationAgent {
  protected readonly verificationType = 'HALLUCINATION' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'VH',
        name: 'Hallucination Detector',
        category: 'verification',
        version: '1.0.0',
        description: 'Final quality gate detecting fabricated or unsupported claims',
        promptFile: 'verification/VH-hallucination-detector.md',
        requiredTools: [
          { name: 'WebSearch', required: true, purpose: 'Verify claim existence' },
        ],
        model: 'claude-sonnet-4-5-20250929',
        maxTurns: 15,
      },
      promptLoader
    );
  }

  protected getTools(): AgentTool[] {
    return [
      {
        name: 'WebSearch',
        description: 'Search for evidence supporting or refuting claims',
        inputSchema: {
          type: 'object' as const,
          properties: {
            query: { type: 'string', description: 'Search query to verify claim' },
          },
          required: ['query'],
        },
        run: async (_input: unknown) => {
          return { results: [] };
        },
      },
    ];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): VerificationPayload {
    const base = super.parseOutput(rawOutput, context);

    // Check for hallucinations
    const hallucinations = this.detectHallucinations(rawOutput);

    if (hallucinations.length > 0) {
      base.passed = false;
      base.verificationRate = 0;

      for (const hallucination of hallucinations) {
        base.issues.push({
          severity: 'CRITICAL',
          type: 'hallucination',
          description: hallucination,
          affectedClaims: [],
        });
      }
    }

    return base;
  }

  private detectHallucinations(text: string): string[] {
    const hallucinations: string[] = [];

    // Look for hallucination indicators
    const patterns = [
      /(?:hallucination|fabricat|invent|made up)[:\s]+(.+?)(?:\n|$)/gi,
      /(?:no evidence|cannot find|does not exist)[:\s]+(.+?)(?:\n|$)/gi,
      /(?:unsupported claim)[:\s]+(.+?)(?:\n|$)/gi,
    ];

    for (const pattern of patterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        hallucinations.push(match[1].trim());
      }
    }

    return hallucinations;
  }
}

/**
 * Create verification agent by ID
 */
export function createVerificationAgent(agentId: string, promptLoader?: PromptLoader): VerificationAgent | null {
  switch (agentId) {
    case 'VX':
      return new VXWebVerifierAgent(promptLoader);
    case 'CM':
      return new CMConsistencyMatrixAgent(promptLoader);
    case 'AV':
      return new AVArithmeticVerifierAgent(promptLoader);
    case 'VH':
      return new VHHallucinationDetectorAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all verification agent IDs
 */
export function getVerificationAgentIds(): string[] {
  return ['VX', 'CM', 'AV', 'VH'];
}

/**
 * Triple Gate configuration
 * All three must pass for Phase 4 completion
 */
export const TRIPLE_GATE_AGENTS = ['CM', 'AV', 'VH'] as const;

/**
 * Run Triple Gate verification
 * Returns true only if all three pass
 */
export async function runTripleGate(
  context: AgentContext,
  promptLoader?: PromptLoader
): Promise<{ passed: boolean; results: Map<string, VerificationPayload> }> {
  const results = new Map<string, VerificationPayload>();
  let allPassed = true;

  for (const agentId of TRIPLE_GATE_AGENTS) {
    const agent = createVerificationAgent(agentId, promptLoader);
    if (!agent) {
      allPassed = false;
      continue;
    }

    try {
      const result = await agent.execute(context);
      const payload = result.output?.payload as VerificationPayload;
      results.set(agentId, payload);

      if (!payload.passed) {
        allPassed = false;
      }
    } catch (error) {
      allPassed = false;
      results.set(agentId, {
        verifierId: agentId,
        verifiedClaims: [],
        verificationRate: 0,
        issues: [{
          severity: 'CRITICAL',
          type: 'execution_error',
          description: error instanceof Error ? error.message : 'Unknown error',
          affectedClaims: [],
        }],
        passed: false,
        iteration: 1,
        timestamp: new Date().toISOString(),
      });
    }
  }

  return { passed: allPassed, results };
}

// VerificationAgent already exported above
