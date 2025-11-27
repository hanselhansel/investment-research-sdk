/**
 * Unit tests for Debate Agents
 */

import { describe, it, expect } from '@jest/globals';
import {
  createDebateAgent,
  getDebateAgentIds,
  DEBATE_ROUNDS,
} from '../../src/agents/debate/index.js';

describe('Debate Agents', () => {
  describe('getDebateAgentIds', () => {
    it('should return all 7 debate agent IDs', () => {
      const ids = getDebateAgentIds();
      expect(ids).toHaveLength(7);
      expect(ids).toContain('D01');
      expect(ids).toContain('D02');
      expect(ids).toContain('D03');
      expect(ids).toContain('D04');
      expect(ids).toContain('D05');
      expect(ids).toContain('D06');
      expect(ids).toContain('D07');
    });
  });

  describe('createDebateAgent', () => {
    it('should create D01 Bull Advocate', () => {
      const agent = createDebateAgent('D01');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D01');
      expect(agent?.name).toBe('Bull Advocate');
    });

    it('should create D02 Bear Advocate', () => {
      const agent = createDebateAgent('D02');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D02');
      expect(agent?.name).toBe('Bear Advocate');
    });

    it('should create D03 Valuation Judge', () => {
      const agent = createDebateAgent('D03');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D03');
      expect(agent?.name).toBe('Valuation Judge');
    });

    it('should create D04 Risk Arbiter', () => {
      const agent = createDebateAgent('D04');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D04');
      expect(agent?.name).toBe('Risk Arbiter');
    });

    it('should create D05 Synthesis', () => {
      const agent = createDebateAgent('D05');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D05');
      expect(agent?.name).toBe('Synthesis');
    });

    it('should create D06 Devils Advocate', () => {
      const agent = createDebateAgent('D06');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D06');
      expect(agent?.name).toBe("Devil's Advocate");
    });

    it('should create D07 Scenario Planner', () => {
      const agent = createDebateAgent('D07');
      expect(agent).not.toBeNull();
      expect(agent?.id).toBe('D07');
      expect(agent?.name).toBe('Scenario Planner');
    });

    it('should return null for unknown agent', () => {
      const agent = createDebateAgent('D99');
      expect(agent).toBeNull();
    });
  });

  describe('DEBATE_ROUNDS', () => {
    it('should have 3 rounds', () => {
      expect(DEBATE_ROUNDS).toHaveLength(3);
    });

    it('should have round 1 Opening Arguments', () => {
      const round1 = DEBATE_ROUNDS[0];
      expect(round1.roundNumber).toBe(1);
      expect(round1.name).toBe('Opening Arguments');
      expect(round1.participants).toContain('D01');
      expect(round1.participants).toContain('D02');
    });

    it('should have round 2 Rebuttal', () => {
      const round2 = DEBATE_ROUNDS[1];
      expect(round2.roundNumber).toBe(2);
      expect(round2.name).toBe('Rebuttal');
      expect(round2.participants).toContain('D06');
    });

    it('should have round 3 Convergence', () => {
      const round3 = DEBATE_ROUNDS[2];
      expect(round3.roundNumber).toBe(3);
      expect(round3.name).toBe('Convergence');
      expect(round3.participants).toContain('D05');
    });
  });

  describe('agent categories', () => {
    it('should all be debate category', () => {
      const ids = getDebateAgentIds();
      for (const id of ids) {
        const agent = createDebateAgent(id);
        expect(agent?.category).toBe('debate');
      }
    });
  });
});
