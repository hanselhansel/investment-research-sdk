/**
 * Fastify API Server
 * REST API for investment research system
 */

import Fastify, { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { PipelineOrchestrator, getPipelineOrchestrator } from '../pipelines/orchestrator.js';
import { getReportGenerator } from '../reports/index.js';
import { getAgentRegistry } from '../pipelines/agent-registry.js';
import { getCheckpointManager } from '../pipelines/checkpoint-manager.js';
import type { PipelineType } from '../types/pipeline.js';

/**
 * API Server configuration
 */
export interface ServerConfig {
  host: string;
  port: number;
  logger: boolean;
}

/**
 * Research request body
 */
interface ResearchRequest {
  symbol: string;
  pipeline?: PipelineType;
  options?: {
    resume?: boolean;
    sessionId?: string;
    verbose?: boolean;
  };
}

/**
 * Create and configure Fastify server
 */
export async function createServer(config: Partial<ServerConfig> = {}): Promise<FastifyInstance> {
  const server = Fastify({
    logger: config.logger ?? true,
  });

  // Register plugins
  await server.register(cors, {
    origin: true,
    credentials: true,
  });

  await server.register(websocket);

  // Health check
  server.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  // API version
  server.get('/api/v1', async () => {
    return {
      version: '1.0.0',
      name: 'Investment Research API',
      endpoints: [
        'GET /api/v1/agents',
        'GET /api/v1/agents/:id',
        'POST /api/v1/research',
        'GET /api/v1/research/:sessionId',
        'GET /api/v1/sessions',
        'GET /api/v1/sessions/:sessionId',
        'DELETE /api/v1/sessions/:sessionId',
        'GET /api/v1/reports/:symbol',
        'WS /api/v1/research/:sessionId/stream',
      ],
    };
  });

  // Get all agents
  server.get('/api/v1/agents', async () => {
    const registry = getAgentRegistry();
    await registry.initialize();
    const stats = registry.getStats();
    const agents = registry.getAgentIds().map(id => {
      const config = registry.getAgentConfig(id);
      return {
        id,
        name: config?.name,
        category: config?.category,
        description: config?.description,
      };
    });

    return {
      total: stats.total,
      byCategory: stats.byCategory,
      agents,
    };
  });

  // Get agent by ID
  server.get<{ Params: { id: string } }>('/api/v1/agents/:id', async (request, reply) => {
    const { id } = request.params;
    const registry = getAgentRegistry();
    await registry.initialize();

    const config = registry.getAgentConfig(id);
    if (!config) {
      reply.code(404);
      return { error: 'Agent not found', id };
    }

    return {
      id: config.id,
      name: config.name,
      category: config.category,
      description: config.description,
      version: config.version,
      requiredTools: config.requiredTools,
      model: config.model,
    };
  });

  // Start research
  server.post<{ Body: ResearchRequest }>('/api/v1/research', async (request, reply) => {
    const { symbol, pipeline = 'STOCK', options = {} } = request.body;

    if (!symbol) {
      reply.code(400);
      return { error: 'Symbol is required' };
    }

    const orchestrator = getPipelineOrchestrator();

    try {
      // Check for existing session to resume
      if (options.resume && options.sessionId) {
        const checkpointManager = getCheckpointManager();
        const checkpoint = await checkpointManager.loadCheckpoint(options.sessionId);
        if (checkpoint) {
          // Resume existing session
          const context = await orchestrator.resumePipeline(options.sessionId);
          return {
            sessionId: context.sessionId,
            symbol: context.symbol,
            pipeline: context.pipelineId,
            phase: context.currentPhase,
            status: 'resumed',
          };
        }
      }

      // Start new pipeline
      const context = await orchestrator.startPipeline(pipeline, symbol);

      return {
        sessionId: context.sessionId,
        symbol: context.symbol,
        pipeline: context.pipelineId,
        phase: context.currentPhase,
        status: 'started',
      };
    } catch (error) {
      reply.code(500);
      return {
        error: 'Failed to start research',
        message: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  });

  // Get research status
  server.get<{ Params: { sessionId: string } }>('/api/v1/research/:sessionId', async (request, reply) => {
    const { sessionId } = request.params;

    const checkpointManager = getCheckpointManager();
    const checkpoint = await checkpointManager.loadCheckpoint(sessionId);

    if (!checkpoint) {
      reply.code(404);
      return { error: 'Session not found', sessionId };
    }

    return {
      sessionId: checkpoint.sessionId,
      symbol: checkpoint.symbol,
      pipeline: checkpoint.pipeline,
      phase: checkpoint.currentPhase,
      status: checkpoint.status,
      startedAt: checkpoint.createdAt,
      lastUpdated: checkpoint.lastUpdated,
      phaseHistory: checkpoint.phaseHistory,
      metrics: checkpoint.metrics,
    };
  });

  // List all sessions
  server.get('/api/v1/sessions', async () => {
    const checkpointManager = getCheckpointManager();
    const sessions = await checkpointManager.listSessions();

    return {
      total: sessions.length,
      sessions: sessions.map((s) => ({
        sessionId: s.sessionId,
        symbol: s.symbol,
        pipeline: s.pipeline,
        status: s.status,
        createdAt: s.createdAt,
        lastUpdated: s.lastUpdated,
      })),
    };
  });

  // Get session by ID
  server.get<{ Params: { sessionId: string } }>('/api/v1/sessions/:sessionId', async (request, reply) => {
    const { sessionId } = request.params;

    const checkpointManager = getCheckpointManager();
    const checkpoint = await checkpointManager.loadCheckpoint(sessionId);

    if (!checkpoint) {
      reply.code(404);
      return { error: 'Session not found', sessionId };
    }

    return checkpoint;
  });

  // Delete session
  server.delete<{ Params: { sessionId: string } }>('/api/v1/sessions/:sessionId', async (request, reply) => {
    const { sessionId } = request.params;

    const checkpointManager = getCheckpointManager();
    const deleted = await checkpointManager.deleteSession(sessionId);

    if (!deleted) {
      reply.code(404);
      return { error: 'Session not found', sessionId };
    }

    return { success: true, sessionId };
  });

  // Get reports for symbol
  server.get<{ Params: { symbol: string } }>('/api/v1/reports/:symbol', async (request, reply) => {
    const { symbol } = request.params;

    // TODO: Implement report listing from data/research directory
    return {
      symbol: symbol.toUpperCase(),
      reports: [],
    };
  });

  // WebSocket for streaming research updates
  server.get<{ Params: { sessionId: string } }>(
    '/api/v1/research/:sessionId/stream',
    { websocket: true },
    (socket, request) => {
      const { sessionId } = request.params;

      socket.on('message', async (message: Buffer) => {
        const data = JSON.parse(message.toString());

        if (data.type === 'subscribe') {
          // Subscribe to session updates
          socket.send(JSON.stringify({
            type: 'subscribed',
            sessionId,
            timestamp: new Date().toISOString(),
          }));

          // TODO: Implement event streaming from orchestrator
        }
      });

      socket.on('close', () => {
        // Cleanup subscription
      });
    }
  );

  return server;
}

/**
 * Start the API server
 */
export async function startServer(config: Partial<ServerConfig> = {}): Promise<FastifyInstance> {
  const server = await createServer(config);

  const host = config.host ?? '0.0.0.0';
  const port = config.port ?? 3000;

  try {
    await server.listen({ port, host });
    console.log(`API server listening on http://${host}:${port}`);
    return server;
  } catch (error) {
    console.error('Failed to start server:', error);
    throw error;
  }
}

/**
 * Stop the API server
 */
export async function stopServer(server: FastifyInstance): Promise<void> {
  await server.close();
}
