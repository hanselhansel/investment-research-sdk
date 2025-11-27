/**
 * Integration tests for Agent Registry
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { AgentRegistry, resetAgentRegistry } from '../../src/pipelines/agent-registry.js';
import { createPromptLoader } from '../../src/utils/prompt-loader.js';

describe('AgentRegistry', () => {
  let registry: AgentRegistry;

  beforeAll(async () => {
    // Reset singleton
    resetAgentRegistry();

    // Create registry with test prompt loader
    const promptLoader = createPromptLoader();
    registry = new AgentRegistry(promptLoader);
    await registry.initialize();
  });

  afterAll(() => {
    resetAgentRegistry();
  });

  describe('initialization', () => {
    it('should load all agent prompts', () => {
      const stats = registry.getStats();
      expect(stats.total).toBeGreaterThan(0);
    });

    it('should have agents by category', () => {
      const stats = registry.getStats();
      expect(stats.byCategory).toBeDefined();
      expect(Object.keys(stats.byCategory).length).toBeGreaterThan(0);
    });

    it('should have research agents', () => {
      const researchAgents = registry.getAgentsByCategory('research');
      expect(researchAgents.length).toBeGreaterThan(0);
    });
  });

  describe('agent lookup', () => {
    it('should get agent by ID', async () => {
      const agent = await registry.getAgent('R01');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('R01');
    });

    it('should return null for unknown agent', async () => {
      const agent = await registry.getAgent('UNKNOWN');
      expect(agent).toBeNull();
    });

    it('should check if agent exists', () => {
      expect(registry.hasAgent('R01')).toBe(true);
      expect(registry.hasAgent('UNKNOWN')).toBe(false);
    });
  });

  describe('agent configs', () => {
    it('should get agent config', () => {
      const config = registry.getAgentConfig('R01');
      expect(config).not.toBeNull();
      expect(config?.id).toBe('R01');
      expect(config?.name).toBeDefined();
      expect(config?.category).toBe('research');
    });

    it('should have required fields', () => {
      const config = registry.getAgentConfig('R01');
      expect(config).not.toBeNull();
      expect(config?.version).toBeDefined();
      expect(config?.description).toBeDefined();
      expect(config?.model).toBeDefined();
    });
  });

  describe('agent IDs', () => {
    it('should return all agent IDs', () => {
      const ids = registry.getAgentIds();
      expect(Array.isArray(ids)).toBe(true);
      expect(ids.length).toBeGreaterThan(0);
    });

    it('should include R01', () => {
      const ids = registry.getAgentIds();
      expect(ids).toContain('R01');
    });
  });
});
