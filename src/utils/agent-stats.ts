/**
 * Agent Statistics Utility
 * Counts and categorizes all agents in the system
 */

import { getIntentAgentIds } from '../agents/intent/index.js';
import { getResearchAgentIds } from '../agents/research/index.js';
import { getNarrativeAgentIds } from '../agents/narrative/index.js';
import { getPerspectiveAgentIds } from '../agents/perspective/index.js';
import { getValidatorAgentIds } from '../agents/validator/index.js';
import { getSectorExpertAgentIds } from '../agents/sector-expert/index.js';
import { getDebateAgentIds } from '../agents/debate/index.js';
import { getVerificationAgentIds } from '../agents/verification/index.js';
import { getSectorResearchAgentIds } from '../agents/sector/index.js';
import { getThemeResearchAgentIds } from '../agents/theme/index.js';
import { getMacroResearchAgentIds } from '../agents/macro/index.js';
import { getComparisonAgentIds } from '../agents/comparison/index.js';
import { getPipelineDebateAgentIds } from '../agents/debate/pipeline-debates.js';

/**
 * Agent category statistics
 */
export interface AgentCategoryStats {
  category: string;
  count: number;
  ids: string[];
}

/**
 * Overall agent statistics
 */
export interface AgentStats {
  total: number;
  categories: AgentCategoryStats[];
}

/**
 * Get all agent statistics
 */
export function getAgentStats(): AgentStats {
  const categories: AgentCategoryStats[] = [
    {
      category: 'Intent Classification',
      ids: getIntentAgentIds(),
      count: getIntentAgentIds().length,
    },
    {
      category: 'Research (Stock)',
      ids: getResearchAgentIds(),
      count: getResearchAgentIds().length,
    },
    {
      category: 'Narrative',
      ids: getNarrativeAgentIds(),
      count: getNarrativeAgentIds().length,
    },
    {
      category: 'Perspective',
      ids: getPerspectiveAgentIds(),
      count: getPerspectiveAgentIds().length,
    },
    {
      category: 'Validator',
      ids: getValidatorAgentIds(),
      count: getValidatorAgentIds().length,
    },
    {
      category: 'Sector Expert',
      ids: getSectorExpertAgentIds(),
      count: getSectorExpertAgentIds().length,
    },
    {
      category: 'Debate (Stock)',
      ids: getDebateAgentIds(),
      count: getDebateAgentIds().length,
    },
    {
      category: 'Verification',
      ids: getVerificationAgentIds(),
      count: getVerificationAgentIds().length,
    },
    {
      category: 'Sector Research',
      ids: getSectorResearchAgentIds(),
      count: getSectorResearchAgentIds().length,
    },
    {
      category: 'Theme Research',
      ids: getThemeResearchAgentIds(),
      count: getThemeResearchAgentIds().length,
    },
    {
      category: 'Macro Research',
      ids: getMacroResearchAgentIds(),
      count: getMacroResearchAgentIds().length,
    },
    {
      category: 'Comparison',
      ids: getComparisonAgentIds(),
      count: getComparisonAgentIds().length,
    },
    {
      category: 'Pipeline Debates',
      ids: getPipelineDebateAgentIds(),
      count: getPipelineDebateAgentIds().length,
    },
  ];

  const total = categories.reduce((sum, cat) => sum + cat.count, 0);

  return { total, categories };
}

/**
 * Print agent statistics
 */
export function printAgentStats(): void {
  const stats = getAgentStats();

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('                    AGENT STATISTICS                        ');
  console.log('═══════════════════════════════════════════════════════════\n');

  for (const cat of stats.categories) {
    console.log(`${cat.category}: ${cat.count} agents`);
    console.log(`  ${cat.ids.join(', ')}`);
    console.log('');
  }

  console.log('───────────────────────────────────────────────────────────');
  console.log(`TOTAL: ${stats.total} AGENTS`);
  console.log('═══════════════════════════════════════════════════════════\n');
}

/**
 * Get all agent IDs
 */
export function getAllAgentIds(): string[] {
  return [
    ...getIntentAgentIds(),
    ...getResearchAgentIds(),
    ...getNarrativeAgentIds(),
    ...getPerspectiveAgentIds(),
    ...getValidatorAgentIds(),
    ...getSectorExpertAgentIds(),
    ...getDebateAgentIds(),
    ...getVerificationAgentIds(),
    ...getSectorResearchAgentIds(),
    ...getThemeResearchAgentIds(),
    ...getMacroResearchAgentIds(),
    ...getComparisonAgentIds(),
    ...getPipelineDebateAgentIds(),
  ];
}
