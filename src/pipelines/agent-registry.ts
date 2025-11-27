/**
 * Agent Registry
 * Central registry for all agent instances
 */

import type { AgentConfig, AgentContext } from '../types/agent.js';
import { BaseAgent, type AgentExecutionResult, createAgentConfig } from '../agents/base-agent.js';
import { PromptLoader, createPromptLoader, type LoadedPrompt } from '../utils/prompt-loader.js';
import { R01SecFilingsAgent, createResearchAgentById, getResearchAgentIds } from '../agents/research/index.js';
import { createIntentAgent, getIntentAgentIds } from '../agents/intent/index.js';
import { createPerspectiveAgent, getPerspectiveAgentIds } from '../agents/perspective/index.js';
import { createNarrativeAgent, getNarrativeAgentIds } from '../agents/narrative/index.js';
import { createDebateAgent, getDebateAgentIds } from '../agents/debate/index.js';
import { createPipelineDebateAgent, getPipelineDebateAgentIds } from '../agents/debate/pipeline-debates.js';
import { createVerificationAgent, getVerificationAgentIds } from '../agents/verification/index.js';
import { createValidatorAgent, getValidatorAgentIds } from '../agents/validator/index.js';
import { createSectorExpertAgent, getSectorExpertAgentIds } from '../agents/sector-expert/index.js';
import { createSectorResearchAgent, getSectorResearchAgentIds } from '../agents/sector/index.js';
import { createThemeResearchAgent, getThemeResearchAgentIds } from '../agents/theme/index.js';
import { createMacroResearchAgent, getMacroResearchAgentIds } from '../agents/macro/index.js';
import { createComparisonAgent, getComparisonAgentIds } from '../agents/comparison/index.js';
import { createSecPrimeAgent, getOrchestrationAgentIds } from '../agents/orchestration/index.js';

/**
 * Agent factory function type
 */
type AgentFactory = (config: AgentConfig, promptLoader: PromptLoader) => BaseAgent;

/**
 * Registered agent with metadata
 */
interface RegisteredAgent {
  config: AgentConfig;
  factory?: AgentFactory;
  instance?: BaseAgent;
}

/**
 * Agent wrapper for registry
 * Provides unified interface for running agents
 */
export class AgentWrapper {
  private agent: BaseAgent;

  constructor(agent: BaseAgent) {
    this.agent = agent;
  }

  get id(): string {
    return this.agent.id;
  }

  get name(): string {
    return this.agent.name;
  }

  async runAgent(context: AgentContext, options: { verbose?: boolean } = {}): Promise<AgentExecutionResult> {
    return this.agent.execute(context, options);
  }
}

/**
 * Agent Registry
 * Manages agent registration, instantiation, and lookup
 */
export class AgentRegistry {
  private agents: Map<string, RegisteredAgent> = new Map();
  private promptLoader: PromptLoader;
  private initialized: boolean = false;

  constructor(promptLoader?: PromptLoader) {
    this.promptLoader = promptLoader || createPromptLoader();
  }

  /**
   * Initialize registry by loading all prompts
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Load all prompts
    const prompts = await this.promptLoader.loadAllPrompts();

    // Register each agent
    for (const [id, prompt] of prompts) {
      const config = createAgentConfig(prompt);
      this.agents.set(id, { config });
    }

    // Register built-in agents with factories
    this.registerBuiltInAgents();

    this.initialized = true;
  }

  /**
   * Register built-in agent implementations
   * Total: 91+ agents across all categories
   */
  private registerBuiltInAgents(): void {
    // R01 - SEC Filings (special implementation)
    this.registerFactory('R01', (config, loader) => new R01SecFilingsAgent(config, loader));

    // Research agents R02-R12 (11 agents)
    for (const id of getResearchAgentIds()) {
      if (id !== 'R01') {
        this.registerFactory(id, (_config, loader) => createResearchAgentById(id, loader)!);
      }
    }

    // Intent agents IC-00, IC-01 (2 agents)
    for (const id of getIntentAgentIds()) {
      this.registerFactory(id, (_config, loader) => createIntentAgent(id, loader)!);
    }

    // Perspective agents P01-P05 (5 agents)
    for (const id of getPerspectiveAgentIds()) {
      this.registerFactory(id, (_config, loader) => createPerspectiveAgent(id, loader)!);
    }

    // Narrative agents N01-N04 (4 agents)
    for (const id of getNarrativeAgentIds()) {
      this.registerFactory(id, (_config, loader) => createNarrativeAgent(id, loader)!);
    }

    // Debate agents D01-D07 (7 agents)
    for (const id of getDebateAgentIds()) {
      this.registerFactory(id, (_config, loader) => createDebateAgent(id, loader)!);
    }

    // Pipeline debate agents SD01-03, TD01-03, MD01-03, CAD01-04 (13 agents)
    for (const id of getPipelineDebateAgentIds()) {
      this.registerFactory(id, (_config, loader) => createPipelineDebateAgent(id, loader)!);
    }

    // Verification agents VX, CM, AV, VH (4 agents)
    for (const id of getVerificationAgentIds()) {
      this.registerFactory(id, (_config, loader) => createVerificationAgent(id, loader)!);
    }

    // Validator agents V01-V04 (4 agents)
    for (const id of getValidatorAgentIds()) {
      this.registerFactory(id, (_config, loader) => createValidatorAgent(id, loader)!);
    }

    // Sector expert agents S01-S05 (5 agents)
    for (const id of getSectorExpertAgentIds()) {
      this.registerFactory(id, (_config, loader) => createSectorExpertAgent(id, loader)!);
    }

    // Sector research agents SR01-SR08 (8 agents)
    for (const id of getSectorResearchAgentIds()) {
      this.registerFactory(id, (_config, loader) => createSectorResearchAgent(id, loader)!);
    }

    // Theme research agents TR01-TR06 (6 agents)
    for (const id of getThemeResearchAgentIds()) {
      this.registerFactory(id, (_config, loader) => createThemeResearchAgent(id, loader)!);
    }

    // Macro research agents MR01-MR05 (5 agents)
    for (const id of getMacroResearchAgentIds()) {
      this.registerFactory(id, (_config, loader) => createMacroResearchAgent(id, loader)!);
    }

    // Comparison agents CA01-CA04 (4 agents)
    for (const id of getComparisonAgentIds()) {
      this.registerFactory(id, (_config, loader) => createComparisonAgent(id, loader)!);
    }

    // Orchestration agents SEC-PRIME (1 agent)
    for (const id of getOrchestrationAgentIds()) {
      this.registerFactory(id, (_config, loader) => createSecPrimeAgent(loader));
    }
  }

  /**
   * Register an agent factory
   */
  registerFactory(agentId: string, factory: AgentFactory): void {
    const existing = this.agents.get(agentId);
    if (existing) {
      existing.factory = factory;
    } else {
      this.agents.set(agentId, {
        config: this.createDefaultConfig(agentId),
        factory,
      });
    }
  }

  /**
   * Register an agent instance directly
   */
  registerInstance(agentId: string, agent: BaseAgent): void {
    const existing = this.agents.get(agentId);
    if (existing) {
      existing.instance = agent;
    } else {
      this.agents.set(agentId, {
        config: this.createDefaultConfig(agentId),
        instance: agent,
      });
    }
  }

  /**
   * Get an agent wrapper by ID
   */
  async getAgent(agentId: string): Promise<AgentWrapper | null> {
    // Initialize if needed
    if (!this.initialized) {
      await this.initialize();
    }

    const registered = this.agents.get(agentId);
    if (!registered) {
      return null;
    }

    // Return existing instance
    if (registered.instance) {
      return new AgentWrapper(registered.instance);
    }

    // Create from factory
    if (registered.factory) {
      const instance = registered.factory(registered.config, this.promptLoader);
      registered.instance = instance;
      return new AgentWrapper(instance);
    }

    // Create generic agent
    const instance = await this.createGenericAgent(agentId, registered.config);
    if (instance) {
      registered.instance = instance;
      return new AgentWrapper(instance);
    }

    return null;
  }

  /**
   * Create a generic agent from prompt
   */
  private async createGenericAgent(agentId: string, config: AgentConfig): Promise<BaseAgent | null> {
    // For agents without specific implementations, create a generic one
    // This uses the base research agent pattern
    const prompt = await this.promptLoader.loadPrompt(agentId);
    if (!prompt) {
      return null;
    }

    // Determine agent type from category
    const category = prompt.metadata.category;

    // For now, return null for unimplemented agents
    // They will be logged as missing
    console.warn(`Agent ${agentId} has no implementation, using prompt-only mode`);
    return null;
  }

  /**
   * Create default config for an agent
   */
  private createDefaultConfig(agentId: string): AgentConfig {
    return {
      id: agentId,
      name: agentId,
      category: 'research',
      version: '1.0.0',
      description: '',
      promptFile: '',
      requiredTools: [],
      model: 'claude-sonnet-4-5-20250929',
    };
  }

  /**
   * Get all registered agent IDs
   */
  getAgentIds(): string[] {
    return Array.from(this.agents.keys());
  }

  /**
   * Get agent config by ID
   */
  getAgentConfig(agentId: string): AgentConfig | null {
    return this.agents.get(agentId)?.config || null;
  }

  /**
   * Check if agent is registered
   */
  hasAgent(agentId: string): boolean {
    return this.agents.has(agentId);
  }

  /**
   * Get agents by category
   */
  getAgentsByCategory(category: string): AgentConfig[] {
    return Array.from(this.agents.values())
      .filter(a => a.config.category === category)
      .map(a => a.config);
  }

  /**
   * Get registration stats
   */
  getStats(): {
    total: number;
    withFactory: number;
    withInstance: number;
    byCategory: Record<string, number>;
  } {
    let withFactory = 0;
    let withInstance = 0;
    const byCategory: Record<string, number> = {};

    for (const agent of this.agents.values()) {
      if (agent.factory) withFactory++;
      if (agent.instance) withInstance++;

      const cat = agent.config.category;
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    }

    return {
      total: this.agents.size,
      withFactory,
      withInstance,
      byCategory,
    };
  }
}

/**
 * Singleton registry instance
 */
let defaultRegistry: AgentRegistry | null = null;

export function getAgentRegistry(): AgentRegistry {
  if (!defaultRegistry) {
    defaultRegistry = new AgentRegistry();
  }
  return defaultRegistry;
}

export function resetAgentRegistry(): void {
  defaultRegistry = null;
}
