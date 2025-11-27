/**
 * Jest Test Setup
 */

import { config } from 'dotenv';

// Load environment variables
config({ path: '.env.test' });

// Set test environment defaults
process.env.NODE_ENV = 'test';
process.env.PROMPTS_DIR = process.env.PROMPTS_DIR || './prompts';
process.env.DATA_DIR = process.env.DATA_DIR || './data';

// Suppress console logs during tests unless DEBUG is set
if (!process.env.DEBUG) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    // Keep error for debugging test failures
    error: console.error,
  };
}

// Increase timeout for integration tests
jest.setTimeout(30000);
