/**
 * Report Generator
 * Generates comprehensive narrative reports in dual format (ASCII + Portable)
 * Per v3.3 default report format specification
 */

import type { AgentContext } from '../types/agent.js';
import type { PipelineExecutionContext } from '../types/pipeline.js';
import type { Citation, Finding, NonObviousInsight } from '../types/finding.js';
import type { SourceOfTruth } from '../types/sot.js';
import type { DebatePayload } from '../agents/debate/index.js';
import type { NarrativePayload } from '../agents/narrative/index.js';
import type { VerificationPayload } from '../agents/verification/index.js';
import { promises as fs } from 'fs';
import { join } from 'path';

/**
 * Report format type
 */
export type ReportFormat = 'ascii' | 'portable';

/**
 * Quality Box metrics
 */
export interface QualityBox {
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D' | 'F';
  score: number;
  verificationPct: number;
  primarySourcePct: number;
  freshnessDays: number;
  hallucinationPct: number;
  noiCount: number;
}

/**
 * Report section
 */
export interface ReportSection {
  title: string;
  content: string;
  wordCount: number;
}

/**
 * Generated report
 */
export interface GeneratedReport {
  symbol: string;
  title: string;
  format: ReportFormat;
  qualityBox: QualityBox;
  sections: ReportSection[];
  totalWordCount: number;
  totalLineCount: number;
  citationCount: number;
  generatedAt: string;
  filePath?: string;
}

/**
 * Report Generator
 */
export class ReportGenerator {
  private readonly outputDir: string;

  constructor(outputDir: string = 'data/research') {
    this.outputDir = outputDir;
  }

  /**
   * Generate dual-format report from pipeline context
   */
  async generateReport(
    context: PipelineExecutionContext,
    options: { saveToFile?: boolean } = {}
  ): Promise<{ ascii: GeneratedReport; portable: GeneratedReport }> {
    // Generate both formats
    const ascii = this.generateAsciiReport(context);
    const portable = this.generatePortableReport(context);

    // Save to files if requested
    if (options.saveToFile) {
      const date = new Date().toISOString().split('T')[0];
      const baseName = `${context.symbol}_${date}_research`;

      ascii.filePath = join(this.outputDir, `${baseName}.md`);
      portable.filePath = join(this.outputDir, `${baseName}_portable.md`);

      await this.saveReport(ascii);
      await this.saveReport(portable);
    }

    return { ascii, portable };
  }

  /**
   * Generate ASCII format report (rich terminal display)
   */
  private generateAsciiReport(context: PipelineExecutionContext): GeneratedReport {
    const sections: ReportSection[] = [];

    // Quality Box
    const qualityBox = this.calculateQualityBox(context);
    sections.push({
      title: 'Quality Box',
      content: this.renderAsciiQualityBox(qualityBox),
      wordCount: 50,
    });

    // Part I: The Investment Story
    sections.push(this.generatePartI(context, 'ascii'));

    // Part II: Fundamental Analysis
    sections.push(this.generatePartII(context, 'ascii'));

    // Part III: Valuation Analysis
    sections.push(this.generatePartIII(context, 'ascii'));

    // Part IV: The Conviction Debate
    sections.push(this.generatePartIV(context, 'ascii'));

    // Part V: Portfolio Implementation
    sections.push(this.generatePartV(context, 'ascii'));

    // Part VI: Sources & Methodology
    sections.push(this.generatePartVI(context, 'ascii'));

    // Appendices
    sections.push(this.generateAppendices(context, 'ascii'));

    const totalWordCount = sections.reduce((sum, s) => sum + s.wordCount, 0);
    const content = sections.map(s => s.content).join('\n\n');
    const totalLineCount = content.split('\n').length;

    return {
      symbol: context.symbol,
      title: `${context.symbol} Investment Research Report`,
      format: 'ascii',
      qualityBox,
      sections,
      totalWordCount,
      totalLineCount,
      citationCount: this.countCitations(context),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Generate portable format report (Google Docs compatible)
   */
  private generatePortableReport(context: PipelineExecutionContext): GeneratedReport {
    const sections: ReportSection[] = [];

    // Quality Box (portable format)
    const qualityBox = this.calculateQualityBox(context);
    sections.push({
      title: 'Quality Box',
      content: this.renderPortableQualityBox(qualityBox),
      wordCount: 50,
    });

    // Part I: The Investment Story
    sections.push(this.generatePartI(context, 'portable'));

    // Part II: Fundamental Analysis
    sections.push(this.generatePartII(context, 'portable'));

    // Part III: Valuation Analysis
    sections.push(this.generatePartIII(context, 'portable'));

    // Part IV: The Conviction Debate
    sections.push(this.generatePartIV(context, 'portable'));

    // Part V: Portfolio Implementation
    sections.push(this.generatePartV(context, 'portable'));

    // Part VI: Sources & Methodology
    sections.push(this.generatePartVI(context, 'portable'));

    // Appendices
    sections.push(this.generateAppendices(context, 'portable'));

    const totalWordCount = sections.reduce((sum, s) => sum + s.wordCount, 0);
    const content = sections.map(s => s.content).join('\n\n');
    const totalLineCount = content.split('\n').length;

    return {
      symbol: context.symbol,
      title: `${context.symbol} Investment Research Report`,
      format: 'portable',
      qualityBox,
      sections,
      totalWordCount,
      totalLineCount,
      citationCount: this.countCitations(context),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Calculate quality box metrics
   */
  private calculateQualityBox(context: PipelineExecutionContext): QualityBox {
    const verificationResults = context.agentOutputs?.get('verification') as Map<string, VerificationPayload> | undefined;

    // Calculate verification percentage
    let verificationPct = 100;
    let hallucinationPct = 0;
    if (verificationResults) {
      const vx = verificationResults.get('VX');
      if (vx) {
        verificationPct = Math.round(vx.verificationRate * 100);
      }
      const vh = verificationResults.get('VH');
      if (vh) {
        hallucinationPct = vh.passed ? 0 : 5;
      }
    }

    // Count NOIs
    const noiCount = this.countNOIs(context);

    // Calculate primary source percentage
    const primarySourcePct = this.calculatePrimarySourcePct(context);

    // Calculate freshness
    const freshnessDays = this.calculateFreshness(context);

    // Calculate overall score
    const score = this.calculateScore(verificationPct, primarySourcePct, freshnessDays, hallucinationPct, noiCount);

    // Determine grade
    const grade = this.determineGrade(score);

    return {
      grade,
      score,
      verificationPct,
      primarySourcePct,
      freshnessDays,
      hallucinationPct,
      noiCount,
    };
  }

  /**
   * Render ASCII quality box
   */
  private renderAsciiQualityBox(qb: QualityBox): string {
    return `
┌──────────────────────────────────────────────────────────────────────────────┐
│                              QUALITY BOX                                      │
├──────────┬─────────┬───────────────┬──────────┬───────────┬──────────┬───────┤
│  Grade   │  Score  │ Verification% │ Primary% │ Freshness │ Halluc.% │  NOI  │
├──────────┼─────────┼───────────────┼──────────┼───────────┼──────────┼───────┤
│    ${qb.grade.padEnd(5)} │  ${String(qb.score).padStart(3)}%  │     ${String(qb.verificationPct).padStart(3)}%      │   ${String(qb.primarySourcePct).padStart(3)}%   │  ${String(qb.freshnessDays).padStart(2)} days  │   ${String(qb.hallucinationPct).padStart(2)}%   │  ${String(qb.noiCount).padStart(2)}   │
└──────────┴─────────┴───────────────┴──────────┴───────────┴──────────┴───────┘
`;
  }

  /**
   * Render portable quality box
   */
  private renderPortableQualityBox(qb: QualityBox): string {
    return `
## Quality Box

| Metric | Value |
|--------|-------|
| Grade | ${qb.grade} |
| Score | ${qb.score}% |
| Verification | ${qb.verificationPct}% |
| Primary Sources | ${qb.primarySourcePct}% |
| Freshness | ${qb.freshnessDays} days |
| Hallucination Rate | ${qb.hallucinationPct}% |
| NOI Count | ${qb.noiCount} |
`;
  }

  /**
   * Generate Part I: The Investment Story
   */
  private generatePartI(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    const narrativeOutputs = context.agentOutputs?.get('narrative') as Map<string, NarrativePayload> | undefined;

    let content = format === 'ascii'
      ? this.asciiHeader('PART I: THE INVESTMENT STORY')
      : '# Part I: The Investment Story\n\n';

    // N01 Investment Story
    const n01 = narrativeOutputs?.get('N01');
    if (n01) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 1: Investment Thesis')
        : '## Chapter 1: Investment Thesis\n\n';
      content += n01.narrative + '\n\n';
    }

    // N02 Company Journey
    const n02 = narrativeOutputs?.get('N02');
    if (n02) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 2: Company Journey')
        : '## Chapter 2: Company Journey\n\n';
      content += n02.narrative + '\n\n';
    }

    // N03 Market Context
    const n03 = narrativeOutputs?.get('N03');
    if (n03) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 3: Market Context')
        : '## Chapter 3: Market Context\n\n';
      content += n03.narrative + '\n\n';
    }

    return {
      title: 'Part I: The Investment Story',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Part II: Fundamental Analysis
   */
  private generatePartII(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('PART II: FUNDAMENTAL ANALYSIS')
      : '# Part II: Fundamental Analysis\n\n';

    // Financial Overview (from R01, R02, R10)
    content += format === 'ascii'
      ? this.asciiSubheader('Chapter 4: Financial Overview')
      : '## Chapter 4: Financial Overview\n\n';

    // Extract from SoT
    const sot = context.sourceOfTruth as SourceOfTruth | undefined;
    if (sot?.financialFoundation) {
      const ff = sot.financialFoundation;
      content += `**Revenue**: ${ff.revenue?.displayValue ?? 'N/A'}\n`;
      content += `**Net Income**: ${ff.netIncome?.displayValue ?? 'N/A'}\n`;
      content += `**EPS**: ${ff.eps?.displayValue ?? 'N/A'}\n\n`;
    }

    // Competitive Position (from R06)
    content += format === 'ascii'
      ? this.asciiSubheader('Chapter 5: Competitive Position')
      : '## Chapter 5: Competitive Position\n\n';
    content += this.extractResearchContent(context, 'R06') + '\n\n';

    return {
      title: 'Part II: Fundamental Analysis',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Part III: Valuation Analysis
   */
  private generatePartIII(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('PART III: VALUATION ANALYSIS')
      : '# Part III: Valuation Analysis\n\n';

    // Valuation (from R07)
    content += format === 'ascii'
      ? this.asciiSubheader('Chapter 6: Valuation Multiples')
      : '## Chapter 6: Valuation Multiples\n\n';
    content += this.extractResearchContent(context, 'R07') + '\n\n';

    // Fair Value (from D03)
    const debateOutputs = context.agentOutputs?.get('debate') as Map<string, DebatePayload> | undefined;
    const d03 = debateOutputs?.get('D03');
    if (d03?.scenarios) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 7: Fair Value Scenarios')
        : '## Chapter 7: Fair Value Scenarios\n\n';

      if (format === 'ascii') {
        content += '┌────────────┬─────────────┬──────────────┐\n';
        content += '│  Scenario  │ Probability │ Price Target │\n';
        content += '├────────────┼─────────────┼──────────────┤\n';
        for (const scenario of d03.scenarios) {
          content += `│ ${scenario.name.padEnd(10)} │    ${(scenario.probability * 100).toFixed(0).padStart(3)}%    │   $${scenario.priceTarget.toFixed(0).padStart(6)}   │\n`;
        }
        content += '└────────────┴─────────────┴──────────────┘\n\n';
      } else {
        content += '| Scenario | Probability | Price Target |\n';
        content += '|----------|-------------|-------------|\n';
        for (const scenario of d03.scenarios) {
          content += `| ${scenario.name} | ${(scenario.probability * 100).toFixed(0)}% | $${scenario.priceTarget.toFixed(0)} |\n`;
        }
        content += '\n';
      }
    }

    return {
      title: 'Part III: Valuation Analysis',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Part IV: The Conviction Debate
   */
  private generatePartIV(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('PART IV: THE CONVICTION DEBATE')
      : '# Part IV: The Conviction Debate\n\n';

    const debateOutputs = context.agentOutputs?.get('debate') as Map<string, DebatePayload> | undefined;

    // Bull Case (D01)
    const d01 = debateOutputs?.get('D01');
    if (d01) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 8: Bull Case')
        : '## Chapter 8: Bull Case\n\n';
      content += d01.argument + '\n\n';
    }

    // Bear Case (D02)
    const d02 = debateOutputs?.get('D02');
    if (d02) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 9: Bear Case')
        : '## Chapter 9: Bear Case\n\n';
      content += d02.argument + '\n\n';
    }

    // Synthesis (D05)
    const d05 = debateOutputs?.get('D05');
    if (d05) {
      content += format === 'ascii'
        ? this.asciiSubheader('Chapter 10: Final Synthesis')
        : '## Chapter 10: Final Synthesis\n\n';
      content += d05.argument + '\n\n';

      if (d05.recommendation) {
        const rec = d05.recommendation;
        content += `**Recommendation**: ${rec.action}\n`;
        content += `**Confidence**: ${(rec.confidence * 100).toFixed(0)}%\n`;
        content += `**Timeframe**: ${rec.timeframe}\n`;
        if (rec.positionSize) {
          content += `**Position Size**: ${rec.positionSize}%\n`;
        }
        content += '\n';
      }
    }

    return {
      title: 'Part IV: The Conviction Debate',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Part V: Portfolio Implementation
   */
  private generatePartV(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('PART V: PORTFOLIO IMPLEMENTATION')
      : '# Part V: Portfolio Implementation\n\n';

    // Risk/Reward (from D04)
    const debateOutputs = context.agentOutputs?.get('debate') as Map<string, DebatePayload> | undefined;
    const d04 = debateOutputs?.get('D04');
    if (d04?.riskReward) {
      const rr = d04.riskReward;
      content += format === 'ascii'
        ? this.asciiSubheader('Risk/Reward Analysis')
        : '## Risk/Reward Analysis\n\n';
      content += `**Upside**: ${rr.upside}%\n`;
      content += `**Downside**: ${rr.downside}%\n`;
      content += `**Probability of Success**: ${(rr.probability * 100).toFixed(0)}%\n`;
      content += `**Risk/Reward Ratio**: ${(rr.upside / rr.downside).toFixed(2)}:1\n\n`;
    }

    // Action Plan
    content += format === 'ascii'
      ? this.asciiSubheader('Action Plan')
      : '## Action Plan\n\n';
    content += 'See recommendation in Final Synthesis above.\n\n';

    return {
      title: 'Part V: Portfolio Implementation',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Part VI: Sources & Methodology
   */
  private generatePartVI(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('PART VI: SOURCES & METHODOLOGY')
      : '# Part VI: Sources & Methodology\n\n';

    // Citation list
    content += format === 'ascii'
      ? this.asciiSubheader('Citations')
      : '## Citations\n\n';

    const citations = this.collectCitations(context);
    let citationNum = 1;
    for (const citation of citations) {
      content += `[${citationNum}] ${citation.source.name}`;
      if (citation.source.url) {
        content += ` - ${citation.source.url}`;
      }
      content += '\n';
      citationNum++;
    }
    content += '\n';

    // Methodology
    content += format === 'ascii'
      ? this.asciiSubheader('Methodology')
      : '## Methodology\n\n';
    content += 'This report was generated using a multi-agent research system with:\n';
    content += '- 12 Research Agents (R01-R12)\n';
    content += '- 4 Narrative Agents (N01-N04)\n';
    content += '- 7 Debate Agents (D01-D07)\n';
    content += '- 4 Verification Agents (VX, CM, AV, VH)\n';
    content += '- Triple-Lock Verification (Primary + Cross-Source + Arithmetic)\n\n';

    return {
      title: 'Part VI: Sources & Methodology',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  /**
   * Generate Appendices
   */
  private generateAppendices(context: PipelineExecutionContext, format: ReportFormat): ReportSection {
    let content = format === 'ascii'
      ? this.asciiHeader('APPENDICES')
      : '# Appendices\n\n';

    // Appendix A: Financial Data
    content += format === 'ascii'
      ? this.asciiSubheader('Appendix A: Financial Data')
      : '## Appendix A: Financial Data\n\n';
    content += 'See Part II for financial details.\n\n';

    // Appendix B: Technical Analysis
    content += format === 'ascii'
      ? this.asciiSubheader('Appendix B: Technical Analysis')
      : '## Appendix B: Technical Analysis\n\n';
    content += this.extractResearchContent(context, 'R04') + '\n\n';

    // Appendix C: Scenario Analysis
    content += format === 'ascii'
      ? this.asciiSubheader('Appendix C: Scenario Analysis')
      : '## Appendix C: Scenario Analysis\n\n';
    content += 'See Chapter 7 for scenarios.\n\n';

    // Appendix D: Non-Obvious Insights
    content += format === 'ascii'
      ? this.asciiSubheader('Appendix D: Non-Obvious Insights')
      : '## Appendix D: Non-Obvious Insights\n\n';

    const nois = this.collectNOIs(context);
    let noiNum = 1;
    for (const noi of nois) {
      content += `**NOI-${noiNum}** (${noi.category}): ${noi.insight}\n`;
      content += `- Surprise Factor: ${noi.surpriseFactor}/10\n`;
      content += `- Confidence: ${(noi.confidenceScore * 100).toFixed(0)}%\n\n`;
      noiNum++;
    }

    return {
      title: 'Appendices',
      content,
      wordCount: content.split(/\s+/).length,
    };
  }

  // Helper methods

  private asciiHeader(title: string): string {
    const line = '═'.repeat(80);
    return `\n${line}\n  ${title}\n${line}\n\n`;
  }

  private asciiSubheader(title: string): string {
    return `\n### ${title}\n${'─'.repeat(40)}\n\n`;
  }

  private formatCurrency(value: number): string {
    if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    return `$${value.toLocaleString()}`;
  }

  private extractResearchContent(context: PipelineExecutionContext, agentId: string): string {
    const researchOutputs = context.agentOutputs?.get('research');
    if (!researchOutputs) return 'Research data not available.';

    const output = (researchOutputs as Map<string, any>).get(agentId);
    if (!output) return `${agentId} research not available.`;

    return output.summary || output.narrative || 'No content available.';
  }

  private collectCitations(context: PipelineExecutionContext): Citation[] {
    const citations: Citation[] = [];
    const seen = new Set<string>();

    // Collect from all agent outputs
    if (context.agentOutputs) {
      for (const [category, outputs] of context.agentOutputs) {
        if (outputs instanceof Map) {
          for (const [agentId, output] of outputs) {
            if (output.citations && Array.isArray(output.citations)) {
              for (const citation of output.citations) {
                const key = citation.url || citation.sourceTitle;
                if (!seen.has(key)) {
                  seen.add(key);
                  citations.push(citation);
                }
              }
            }
          }
        }
      }
    }

    return citations;
  }

  private countCitations(context: PipelineExecutionContext): number {
    return this.collectCitations(context).length;
  }

  private collectNOIs(context: PipelineExecutionContext): NonObviousInsight[] {
    const nois: NonObviousInsight[] = [];

    // From narrative outputs
    const narrativeOutputs = context.agentOutputs?.get('narrative') as Map<string, NarrativePayload> | undefined;
    if (narrativeOutputs) {
      for (const [agentId, output] of narrativeOutputs) {
        if (output.insights) {
          nois.push(...output.insights);
        }
      }
    }

    return nois;
  }

  private countNOIs(context: PipelineExecutionContext): number {
    return this.collectNOIs(context).length;
  }

  private calculatePrimarySourcePct(context: PipelineExecutionContext): number {
    const citations = this.collectCitations(context);
    if (citations.length === 0) return 0;

    const primary = citations.filter(c =>
      c.source.tier === 'PRIMARY' ||
      c.source.url?.includes('sec.gov') ||
      c.source.url?.includes('yahoo.com') ||
      c.source.url?.includes('google.com/finance')
    );

    return Math.round((primary.length / citations.length) * 100);
  }

  private calculateFreshness(context: PipelineExecutionContext): number {
    const citations = this.collectCitations(context);
    if (citations.length === 0) return 30;

    const now = new Date();
    let totalDays = 0;
    let count = 0;

    for (const citation of citations) {
      if (citation.source.publishDate) {
        const citationDate = new Date(citation.source.publishDate);
        const days = Math.floor((now.getTime() - citationDate.getTime()) / (1000 * 60 * 60 * 24));
        totalDays += days;
        count++;
      }
    }

    return count > 0 ? Math.round(totalDays / count) : 30;
  }

  private calculateScore(
    verificationPct: number,
    primarySourcePct: number,
    freshnessDays: number,
    hallucinationPct: number,
    noiCount: number
  ): number {
    // Weighted scoring
    const verificationScore = verificationPct * 0.3;
    const primaryScore = primarySourcePct * 0.25;
    const freshnessScore = Math.max(0, 100 - freshnessDays * 2) * 0.15;
    const hallucinationScore = (100 - hallucinationPct * 10) * 0.2;
    const noiScore = Math.min(noiCount * 10, 100) * 0.1;

    return Math.round(verificationScore + primaryScore + freshnessScore + hallucinationScore + noiScore);
  }

  private determineGrade(score: number): QualityBox['grade'] {
    if (score >= 95) return 'A+';
    if (score >= 90) return 'A';
    if (score >= 85) return 'B+';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }

  /**
   * Save report to file
   */
  private async saveReport(report: GeneratedReport): Promise<void> {
    if (!report.filePath) return;

    const content = report.sections.map(s => s.content).join('\n\n');

    // Ensure directory exists
    const dir = report.filePath.substring(0, report.filePath.lastIndexOf('/'));
    await fs.mkdir(dir, { recursive: true });

    await fs.writeFile(report.filePath, content, 'utf-8');
  }

  /**
   * Validate report meets minimum requirements
   */
  validateReport(report: GeneratedReport): { valid: boolean; issues: string[] } {
    const issues: string[] = [];

    // Line count >= 800
    if (report.totalLineCount < 800) {
      issues.push(`Line count ${report.totalLineCount} < 800 minimum`);
    }

    // Word count >= 15,000
    if (report.totalWordCount < 15000) {
      issues.push(`Word count ${report.totalWordCount} < 15,000 minimum`);
    }

    // Citations >= 50
    if (report.citationCount < 50) {
      issues.push(`Citation count ${report.citationCount} < 50 minimum`);
    }

    // Quality box present
    if (!report.qualityBox) {
      issues.push('Quality box missing');
    }

    // NOI count >= 5
    if (report.qualityBox.noiCount < 5) {
      issues.push(`NOI count ${report.qualityBox.noiCount} < 5 target`);
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  }
}

/**
 * Create singleton report generator
 */
let defaultGenerator: ReportGenerator | null = null;

export function getReportGenerator(outputDir?: string): ReportGenerator {
  if (!defaultGenerator) {
    defaultGenerator = new ReportGenerator(outputDir);
  }
  return defaultGenerator;
}
