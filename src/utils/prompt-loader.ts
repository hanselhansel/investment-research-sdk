/**
 * Prompt Loader Utility
 * Loads agent prompts from external .md files with caching
 */

import { readFile, readdir, stat } from 'fs/promises';
import { join, basename, extname } from 'path';
import type { AgentCategory } from '../types/agent.js';

/**
 * Prompt metadata extracted from frontmatter
 */
export interface PromptMetadata {
  id: string;
  name: string;
  category: AgentCategory;
  version: string;
  description?: string;
  minWordCount?: number;
  minFindings?: number;
  minCitations?: number;
  maxTurns?: number;
  model?: string;
  requiredTools?: string[];
}

/**
 * Loaded prompt with metadata
 */
export interface LoadedPrompt {
  metadata: PromptMetadata;
  content: string;
  rawContent: string;
  filePath: string;
  loadedAt: Date;
}

/**
 * Cache entry with TTL
 */
interface CacheEntry {
  prompt: LoadedPrompt;
  expiresAt: number;
}

/**
 * Prompt loader configuration
 */
export interface PromptLoaderConfig {
  promptsDir: string;
  cacheTTLMs?: number; // Default 5 minutes
  watchForChanges?: boolean;
}

/**
 * Parse YAML-like frontmatter from markdown
 */
function parseFrontmatter(content: string): { metadata: Record<string, unknown>; content: string } {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (!match) {
    return { metadata: {}, content };
  }

  const yamlContent = match[1];
  const markdownContent = match[2];

  // Simple YAML parser for our use case
  const metadata: Record<string, unknown> = {};
  const lines = yamlContent.split('\n');

  for (const line of lines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;

    const key = line.slice(0, colonIndex).trim();
    const rawValue = line.slice(colonIndex + 1).trim();
    let value: unknown = rawValue;

    // Handle arrays (simple single-line format)
    if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
      value = rawValue.slice(1, -1).split(',').map((v: string) => v.trim().replace(/['"]/g, ''));
    }
    // Handle numbers
    else if (!isNaN(Number(rawValue)) && rawValue !== '') {
      value = Number(rawValue);
    }
    // Handle booleans
    else if (rawValue === 'true') {
      value = true;
    } else if (rawValue === 'false') {
      value = false;
    }
    // Handle quoted strings
    else if ((rawValue.startsWith('"') && rawValue.endsWith('"')) ||
             (rawValue.startsWith("'") && rawValue.endsWith("'"))) {
      value = rawValue.slice(1, -1);
    }

    metadata[key] = value;
  }

  return { metadata, content: markdownContent };
}

/**
 * Extract metadata from filename if frontmatter is missing
 */
function metadataFromFilename(filePath: string, category: AgentCategory): Partial<PromptMetadata> {
  const name = basename(filePath, extname(filePath));

  // Extract ID from common patterns like R01-sec-filings.md
  const idMatch = name.match(/^([A-Z]{1,3}\d{1,2})/);

  return {
    id: idMatch?.[1] || name,
    name: name.replace(/^[A-Z]{1,3}\d{1,2}-/, '').replace(/-/g, ' '),
    category,
    version: '1.0.0',
  };
}

/**
 * Prompt Loader Class
 */
export class PromptLoader {
  private cache: Map<string, CacheEntry> = new Map();
  private promptsDir: string;
  private cacheTTLMs: number;

  constructor(config: PromptLoaderConfig) {
    this.promptsDir = config.promptsDir;
    this.cacheTTLMs = config.cacheTTLMs ?? 5 * 60 * 1000; // 5 minutes default
  }

  /**
   * Load a prompt by agent ID
   */
  async loadPrompt(agentId: string, category?: AgentCategory): Promise<LoadedPrompt | null> {
    const cacheKey = `${category || 'any'}:${agentId}`;

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.prompt;
    }

    // Search for the prompt file
    const prompt = category
      ? await this.loadFromCategory(agentId, category)
      : await this.searchAllCategories(agentId);

    if (prompt) {
      this.cache.set(cacheKey, {
        prompt,
        expiresAt: Date.now() + this.cacheTTLMs,
      });
    }

    return prompt;
  }

  /**
   * Load prompt from a specific category
   */
  private async loadFromCategory(agentId: string, category: AgentCategory): Promise<LoadedPrompt | null> {
    const categoryDir = join(this.promptsDir, category);

    try {
      const files = await readdir(categoryDir);

      for (const file of files) {
        if (!file.endsWith('.md')) continue;

        // Check if file matches agent ID pattern
        if (file.toLowerCase().startsWith(agentId.toLowerCase())) {
          return await this.loadPromptFile(join(categoryDir, file), category);
        }
      }
    } catch {
      // Category directory doesn't exist
    }

    return null;
  }

  /**
   * Search all categories for an agent ID
   */
  private async searchAllCategories(agentId: string): Promise<LoadedPrompt | null> {
    const categories: AgentCategory[] = [
      'intent', 'research', 'perspective', 'validation', 'verification',
      'narrative', 'debate', 'sector', 'theme', 'macro', 'comparison', 'orchestration'
    ];

    for (const category of categories) {
      const prompt = await this.loadFromCategory(agentId, category);
      if (prompt) return prompt;
    }

    return null;
  }

  /**
   * Load and parse a prompt file
   */
  private async loadPromptFile(filePath: string, category: AgentCategory): Promise<LoadedPrompt> {
    const rawContent = await readFile(filePath, 'utf-8');
    const { metadata: frontmatter, content } = parseFrontmatter(rawContent);

    // Merge frontmatter with filename-derived metadata
    const filenameMetadata = metadataFromFilename(filePath, category);
    const metadata: PromptMetadata = {
      id: (frontmatter.id as string) || filenameMetadata.id!,
      name: (frontmatter.name as string) || filenameMetadata.name!,
      category: (frontmatter.category as AgentCategory) || category,
      version: (frontmatter.version as string) || filenameMetadata.version!,
      description: frontmatter.description as string,
      minWordCount: frontmatter.minWordCount as number,
      minFindings: frontmatter.minFindings as number,
      minCitations: frontmatter.minCitations as number,
      maxTurns: frontmatter.maxTurns as number,
      model: frontmatter.model as string,
      requiredTools: frontmatter.requiredTools as string[],
    };

    return {
      metadata,
      content: content.trim(),
      rawContent,
      filePath,
      loadedAt: new Date(),
    };
  }

  /**
   * Load all prompts from a category
   */
  async loadCategory(category: AgentCategory): Promise<LoadedPrompt[]> {
    const categoryDir = join(this.promptsDir, category);
    const prompts: LoadedPrompt[] = [];

    try {
      const files = await readdir(categoryDir);

      for (const file of files) {
        if (!file.endsWith('.md')) continue;

        try {
          const prompt = await this.loadPromptFile(join(categoryDir, file), category);
          prompts.push(prompt);
        } catch (error) {
          console.error(`Error loading prompt ${file}:`, error);
        }
      }
    } catch {
      // Category directory doesn't exist
    }

    return prompts;
  }

  /**
   * Load all prompts from all categories
   */
  async loadAllPrompts(): Promise<Map<string, LoadedPrompt>> {
    const allPrompts = new Map<string, LoadedPrompt>();

    const categories: AgentCategory[] = [
      'intent', 'research', 'perspective', 'validation', 'verification',
      'narrative', 'debate', 'sector', 'theme', 'macro', 'comparison', 'orchestration'
    ];

    for (const category of categories) {
      const prompts = await this.loadCategory(category);
      for (const prompt of prompts) {
        allPrompts.set(prompt.metadata.id, prompt);
      }
    }

    return allPrompts;
  }

  /**
   * Get prompt directory info
   */
  async getPromptStats(): Promise<{
    categories: Record<AgentCategory, number>;
    totalPrompts: number;
    lastModified: Date | null;
  }> {
    const stats: Record<string, number> = {};
    let totalPrompts = 0;
    let lastModified: Date | null = null;

    const categories: AgentCategory[] = [
      'intent', 'research', 'perspective', 'validation', 'verification',
      'narrative', 'debate', 'sector', 'theme', 'macro', 'comparison', 'orchestration'
    ];

    for (const category of categories) {
      const categoryDir = join(this.promptsDir, category);
      try {
        const files = await readdir(categoryDir);
        const mdFiles = files.filter(f => f.endsWith('.md'));
        stats[category] = mdFiles.length;
        totalPrompts += mdFiles.length;

        // Check modification times
        for (const file of mdFiles) {
          const fileStat = await stat(join(categoryDir, file));
          if (!lastModified || fileStat.mtime > lastModified) {
            lastModified = fileStat.mtime;
          }
        }
      } catch {
        stats[category] = 0;
      }
    }

    return {
      categories: stats as Record<AgentCategory, number>,
      totalPrompts,
      lastModified,
    };
  }

  /**
   * Clear the cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Invalidate a specific prompt cache entry
   */
  invalidate(agentId: string): void {
    for (const key of this.cache.keys()) {
      if (key.endsWith(`:${agentId}`)) {
        this.cache.delete(key);
      }
    }
  }
}

/**
 * Create a prompt loader with default configuration
 */
export function createPromptLoader(promptsDir?: string): PromptLoader {
  return new PromptLoader({
    promptsDir: promptsDir || process.env.PROMPTS_DIR || './prompts',
  });
}

/**
 * Singleton instance
 */
let defaultLoader: PromptLoader | null = null;

export function getDefaultPromptLoader(): PromptLoader {
  if (!defaultLoader) {
    defaultLoader = createPromptLoader();
  }
  return defaultLoader;
}
