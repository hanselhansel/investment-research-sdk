/**
 * Validator Agents
 * V01-V04: Source Validator, Fact Checker, Bias Detector, Data Quality
 */

import type { AgentConfig, AgentContext, ClaimRegistryEntry } from '../../types/agent.js';
import type { Citation, Finding, FindingCategory } from '../../types/finding.js';
import { BaseAgent, type AgentTool } from '../base-agent.js';
import type { PromptLoader } from '../../utils/prompt-loader.js';

/**
 * Validation result payload
 */
export interface ValidatorPayload {
  /** Validator type */
  validatorType: 'SOURCE' | 'FACT' | 'BIAS' | 'DATA_QUALITY';

  /** Overall validation score */
  score: number;

  /** Validation passed */
  passed: boolean;

  /** Issues found */
  issues: Array<{
    id: string;
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    type: string;
    description: string;
    recommendation: string;
  }>;

  /** Validated items */
  validatedItems: Array<{
    item: string;
    status: 'VALID' | 'INVALID' | 'UNCERTAIN';
    notes: string;
  }>;

  /** Summary */
  summary: string;
}

/**
 * Base Validator Agent
 */
export abstract class ValidatorAgent extends BaseAgent<ValidatorPayload> {
  protected abstract readonly validatorType: ValidatorPayload['validatorType'];
  protected readonly passThreshold: number = 0.9;

  constructor(config: AgentConfig, promptLoader?: PromptLoader) {
    super(config, promptLoader);
  }

  protected getTools(): AgentTool[] {
    return [];
  }

  protected parseOutput(rawOutput: string, context: AgentContext): ValidatorPayload {
    const issues = this.extractIssues(rawOutput);
    const validatedItems = this.extractValidatedItems(rawOutput);
    const score = this.calculateScore(issues, validatedItems);

    return {
      validatorType: this.validatorType,
      score,
      passed: score >= this.passThreshold,
      issues,
      validatedItems,
      summary: this.generateSummary(issues, validatedItems, score),
    };
  }

  protected extractIssues(text: string): ValidatorPayload['issues'] {
    const issues: ValidatorPayload['issues'] = [];
    let issueNum = 0;

    const criticalMatches = Array.from(text.matchAll(/(?:critical|severe)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of criticalMatches) {
      issues.push({
        id: `issue-${++issueNum}`,
        severity: 'CRITICAL',
        type: this.validatorType.toLowerCase(),
        description: match[1].trim(),
        recommendation: 'Immediate correction required',
      });
    }

    const highMatches = Array.from(text.matchAll(/(?:high|major)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of highMatches) {
      issues.push({
        id: `issue-${++issueNum}`,
        severity: 'HIGH',
        type: this.validatorType.toLowerCase(),
        description: match[1].trim(),
        recommendation: 'Should be addressed before publication',
      });
    }

    const mediumMatches = Array.from(text.matchAll(/(?:warning|medium|concern)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of mediumMatches) {
      issues.push({
        id: `issue-${++issueNum}`,
        severity: 'MEDIUM',
        type: this.validatorType.toLowerCase(),
        description: match[1].trim(),
        recommendation: 'Consider addressing',
      });
    }

    return issues;
  }

  protected extractValidatedItems(text: string): ValidatorPayload['validatedItems'] {
    const items: ValidatorPayload['validatedItems'] = [];

    const validMatches = Array.from(text.matchAll(/(?:valid|verified|confirmed)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of validMatches) {
      items.push({
        item: match[1].trim(),
        status: 'VALID',
        notes: '',
      });
    }

    const invalidMatches = Array.from(text.matchAll(/(?:invalid|incorrect|error)[:\s]+(.+?)(?:\n|$)/gi));
    for (const match of invalidMatches) {
      items.push({
        item: match[1].trim(),
        status: 'INVALID',
        notes: '',
      });
    }

    return items;
  }

  protected calculateScore(issues: ValidatorPayload['issues'], items: ValidatorPayload['validatedItems']): number {
    // Start with 100, deduct based on issues
    let score = 100;

    for (const issue of issues) {
      switch (issue.severity) {
        case 'CRITICAL':
          score -= 25;
          break;
        case 'HIGH':
          score -= 15;
          break;
        case 'MEDIUM':
          score -= 5;
          break;
        case 'LOW':
          score -= 2;
          break;
      }
    }

    // Consider invalid items
    const invalidCount = items.filter(i => i.status === 'INVALID').length;
    score -= invalidCount * 10;

    return Math.max(0, Math.min(100, score)) / 100;
  }

  protected generateSummary(
    issues: ValidatorPayload['issues'],
    items: ValidatorPayload['validatedItems'],
    score: number
  ): string {
    const criticalCount = issues.filter(i => i.severity === 'CRITICAL').length;
    const validCount = items.filter(i => i.status === 'VALID').length;
    const invalidCount = items.filter(i => i.status === 'INVALID').length;

    return `Validation score: ${(score * 100).toFixed(0)}%. ` +
      `Found ${issues.length} issues (${criticalCount} critical). ` +
      `Validated ${items.length} items (${validCount} valid, ${invalidCount} invalid).`;
  }

  protected extractFindings(payload: ValidatorPayload, context: AgentContext): Finding[] {
    return payload.issues.map((issue, i) => ({
      findingId: `${this.config.id}-F${i + 1}`,
      agentId: this.config.id,
      category: 'VALIDATION' as FindingCategory,
      significance: issue.severity === 'CRITICAL' ? 'HIGH' : issue.severity === 'HIGH' ? 'MEDIUM' : 'LOW',
      title: `${this.validatorType} Issue: ${issue.description.slice(0, 50)}`,
      summary: issue.description,
      detail: `Recommendation: ${issue.recommendation}`,
      citations: [],
      confidence: 0.9,
      timestamp: new Date().toISOString(),
      tags: [this.validatorType.toLowerCase(), issue.severity.toLowerCase()],
    }));
  }

  protected extractClaims(payload: ValidatorPayload, context: AgentContext): ClaimRegistryEntry[] {
    return [];
  }

  protected extractCitations(payload: ValidatorPayload, context: AgentContext): Citation[] {
    return [];
  }
}

/**
 * V01: Source Validator
 */
class V01SourceValidatorAgent extends ValidatorAgent {
  protected readonly validatorType = 'SOURCE' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'V01',
        name: 'Source Validator',
        category: 'validator',
        version: '1.0.0',
        description: 'Validates source quality, reliability tier, and citation accuracy',
        promptFile: 'validation/V01-source-validator.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * V02: Fact Checker
 */
class V02FactCheckerAgent extends ValidatorAgent {
  protected readonly validatorType = 'FACT' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'V02',
        name: 'Fact Checker',
        category: 'validator',
        version: '1.0.0',
        description: 'Verifies factual claims against primary sources',
        promptFile: 'validation/V02-fact-checker.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * V03: Bias Detector
 */
class V03BiasDetectorAgent extends ValidatorAgent {
  protected readonly validatorType = 'BIAS' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'V03',
        name: 'Bias Detector',
        category: 'validator',
        version: '1.0.0',
        description: 'Identifies confirmation bias, selection bias, and narrative skew',
        promptFile: 'validation/V03-bias-detector.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * V04: Data Quality Validator
 */
class V04DataQualityAgent extends ValidatorAgent {
  protected readonly validatorType = 'DATA_QUALITY' as const;

  constructor(promptLoader?: PromptLoader) {
    super(
      {
        id: 'V04',
        name: 'Data Quality Validator',
        category: 'validator',
        version: '1.0.0',
        description: 'Validates data freshness, completeness, and consistency',
        promptFile: 'validation/V04-data-quality.md',
        requiredTools: [],
        model: 'claude-sonnet-4-5-20250929',
      },
      promptLoader
    );
  }
}

/**
 * Create validator agent by ID
 */
export function createValidatorAgent(agentId: string, promptLoader?: PromptLoader): ValidatorAgent | null {
  switch (agentId) {
    case 'V01':
      return new V01SourceValidatorAgent(promptLoader);
    case 'V02':
      return new V02FactCheckerAgent(promptLoader);
    case 'V03':
      return new V03BiasDetectorAgent(promptLoader);
    case 'V04':
      return new V04DataQualityAgent(promptLoader);
    default:
      return null;
  }
}

/**
 * Get all validator agent IDs
 */
export function getValidatorAgentIds(): string[] {
  return ['V01', 'V02', 'V03', 'V04'];
}

// ValidatorAgent already exported above
