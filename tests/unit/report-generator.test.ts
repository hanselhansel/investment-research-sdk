/**
 * Unit tests for Report Generator
 */

import { describe, it, expect } from '@jest/globals';
import { ReportGenerator } from '../../src/reports/report-generator.js';
import type { PipelineExecutionContext } from '../../src/types/pipeline.js';

describe('ReportGenerator', () => {
  const generator = new ReportGenerator('/tmp/test-reports');

  // Create a minimal mock context
  const createMockContext = (): PipelineExecutionContext => ({
    sessionId: 'test-session-123',
    symbol: 'NVDA',
    pipeline: 'STOCK',
    currentPhase: '5',
    phases: [],
    startedAt: new Date().toISOString(),
    lastUpdated: new Date().toISOString(),
    status: 'completed',
    agentOutputs: new Map(),
    sourceOfTruth: {
      sessionId: 'test-session-123',
      symbol: 'NVDA',
      financialFoundation: {
        source: 'SEC-PRIME',
        filings: [],
        coreFinancials: {
          revenue: 60000000000,
          netIncome: 29000000000,
          eps: 1.17,
          sharesOutstanding: 24800000000,
          marketCap: 3500000000000,
          period: 'Q3 2024',
        },
        segments: [],
        transactions: [],
        lockedAt: new Date().toISOString(),
      },
      claimRegistry: [],
      verificationResults: [],
      consistencyMatrix: [],
      lockedMetrics: [],
      lastUpdated: new Date().toISOString(),
    },
  });

  describe('generateReport', () => {
    it('should generate both ASCII and portable formats', async () => {
      const context = createMockContext();
      const { ascii, portable } = await generator.generateReport(context, { saveToFile: false });

      expect(ascii).toBeDefined();
      expect(portable).toBeDefined();
      expect(ascii.format).toBe('ascii');
      expect(portable.format).toBe('portable');
    });

    it('should include quality box', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      expect(ascii.qualityBox).toBeDefined();
      expect(ascii.qualityBox.grade).toBeDefined();
      expect(ascii.qualityBox.score).toBeDefined();
      expect(ascii.qualityBox.verificationPct).toBeDefined();
    });

    it('should have multiple sections', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      expect(ascii.sections).toBeDefined();
      expect(ascii.sections.length).toBeGreaterThan(0);
    });

    it('should set correct symbol', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      expect(ascii.symbol).toBe('NVDA');
    });

    it('should include timestamp', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      expect(ascii.generatedAt).toBeDefined();
      expect(new Date(ascii.generatedAt).getTime()).not.toBeNaN();
    });
  });

  describe('validateReport', () => {
    it('should flag low word count', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      // Artificially set low word count
      ascii.totalWordCount = 1000;
      const validation = generator.validateReport(ascii);

      expect(validation.valid).toBe(false);
      expect(validation.issues.some(i => i.includes('Word count'))).toBe(true);
    });

    it('should flag low line count', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      // Artificially set low line count
      ascii.totalLineCount = 100;
      const validation = generator.validateReport(ascii);

      expect(validation.valid).toBe(false);
      expect(validation.issues.some(i => i.includes('Line count'))).toBe(true);
    });

    it('should flag low citation count', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      ascii.citationCount = 10;
      const validation = generator.validateReport(ascii);

      expect(validation.valid).toBe(false);
      expect(validation.issues.some(i => i.includes('Citation count'))).toBe(true);
    });
  });

  describe('quality box calculation', () => {
    it('should calculate grade based on score', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      const grade = ascii.qualityBox.grade;
      const validGrades = ['A+', 'A', 'B+', 'B', 'C', 'D', 'F'];
      expect(validGrades).toContain(grade);
    });

    it('should track NOI count', async () => {
      const context = createMockContext();
      const { ascii } = await generator.generateReport(context, { saveToFile: false });

      expect(typeof ascii.qualityBox.noiCount).toBe('number');
      expect(ascii.qualityBox.noiCount).toBeGreaterThanOrEqual(0);
    });
  });
});
