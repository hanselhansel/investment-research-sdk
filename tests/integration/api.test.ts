/**
 * Integration tests for API Server
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { FastifyInstance } from 'fastify';
import { createServer } from '../../src/api/server.js';

describe('API Server', () => {
  let server: FastifyInstance;

  beforeAll(async () => {
    server = await createServer({ logger: false });
    await server.ready();
  });

  afterAll(async () => {
    await server.close();
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.status).toBe('ok');
      expect(body.timestamp).toBeDefined();
    });
  });

  describe('API Info', () => {
    it('should return API version and endpoints', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.version).toBe('1.0.0');
      expect(body.name).toBe('Investment Research API');
      expect(body.endpoints).toBeDefined();
      expect(Array.isArray(body.endpoints)).toBe(true);
    });
  });

  describe('Agents Endpoints', () => {
    it('should list all agents', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/agents',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.total).toBeGreaterThan(0);
      expect(body.agents).toBeDefined();
      expect(Array.isArray(body.agents)).toBe(true);
    });

    it('should get agent by ID', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/agents/R01',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.id).toBe('R01');
      expect(body.name).toBeDefined();
      expect(body.category).toBe('research');
    });

    it('should return 404 for unknown agent', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/agents/UNKNOWN',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Agent not found');
    });
  });

  describe('Research Endpoints', () => {
    it('should require symbol for research', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/research',
        payload: {},
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Symbol is required');
    });

    // Note: Full research tests would require mocking the Claude SDK
    // and are better suited for end-to-end tests
  });

  describe('Sessions Endpoints', () => {
    it('should list sessions (empty initially)', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/sessions',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.total).toBeDefined();
      expect(body.sessions).toBeDefined();
      expect(Array.isArray(body.sessions)).toBe(true);
    });

    it('should return 404 for unknown session', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/sessions/unknown-session-id',
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Session not found');
    });
  });

  describe('Reports Endpoints', () => {
    it('should return reports for symbol', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/reports/NVDA',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.symbol).toBe('NVDA');
      expect(body.reports).toBeDefined();
      expect(Array.isArray(body.reports)).toBe(true);
    });
  });
});
