/**
 * Database Seeder
 * Populates initial data from portfolio.json
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { query, transaction, closePool, healthCheck } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Portfolio position from JSON
 */
interface PortfolioPositionJSON {
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice?: number;
  marketValue?: number;
  weight?: number;
  sector?: string;
  type: 'ETF' | 'Stock';
  tlhCandidate?: boolean;
}

/**
 * Portfolio JSON structure
 */
interface PortfolioJSON {
  positions: PortfolioPositionJSON[];
  lastUpdated?: string;
  totalValue?: number;
  cashBalance?: number;
}

/**
 * Seed portfolio positions
 */
async function seedPortfolio(): Promise<number> {
  // Try to load portfolio.json from data directory
  const dataDir = process.env.DATA_DIR || './data';
  const portfolioPath = join(dataDir, 'portfolio.json');

  let portfolio: PortfolioJSON;
  try {
    const content = await readFile(portfolioPath, 'utf-8');
    portfolio = JSON.parse(content);
  } catch (error) {
    console.log('No portfolio.json found, using default portfolio');
    // Use default portfolio from CLAUDE.md
    portfolio = {
      positions: [
        { symbol: 'SGOV', name: 'iShares 0-3 Month Treasury Bond ETF', shares: 380, avgCost: 100.44, currentPrice: 100.45, sector: 'Fixed Income', type: 'ETF' },
        { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', shares: 116, avgCost: 174.31, currentPrice: 286.20, sector: 'Broad Market', type: 'ETF' },
        { symbol: 'QQQM', name: 'Invesco NASDAQ 100 ETF', shares: 50, avgCost: 183.31, currentPrice: 220.26, sector: 'Technology', type: 'ETF' },
        { symbol: 'VOO', name: 'Vanguard S&P 500 ETF', shares: 12, avgCost: 452.25, currentPrice: 592.67, sector: 'Broad Market', type: 'ETF' },
        { symbol: 'NVDA', name: 'NVIDIA Corporation', shares: 50, avgCost: 10.82, currentPrice: 141.47, sector: 'Technology', type: 'Stock' },
        { symbol: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', shares: 2, avgCost: 354.00, currentPrice: 508.00, sector: 'Financials', type: 'Stock' },
        { symbol: 'GOOG', name: 'Alphabet Inc Class C', shares: 5, avgCost: 102.00, currentPrice: 195.62, sector: 'Technology', type: 'Stock' },
        { symbol: 'COIN', name: 'Coinbase Global Inc', shares: 2, avgCost: 263.00, currentPrice: 256.50, sector: 'Financials', type: 'Stock', tlhCandidate: true },
        { symbol: 'MU', name: 'Micron Technology Inc', shares: 2, avgCost: 124.00, currentPrice: 109.70, sector: 'Technology', type: 'Stock', tlhCandidate: true },
        { symbol: 'DFDV', name: 'Dimensional US Dividend Value ETF', shares: 1, avgCost: 52.00, currentPrice: 50.00, sector: 'Value', type: 'ETF', tlhCandidate: true },
      ],
      lastUpdated: new Date().toISOString(),
    };
  }

  // Calculate derived values
  let totalValue = 0;
  for (const pos of portfolio.positions) {
    pos.marketValue = (pos.currentPrice || pos.avgCost) * pos.shares;
    totalValue += pos.marketValue;
  }
  for (const pos of portfolio.positions) {
    pos.weight = pos.marketValue! / totalValue;
  }

  // Insert into database
  await transaction(async (client) => {
    // Clear existing positions
    await client.query('DELETE FROM portfolio_positions');

    // Insert new positions
    for (const pos of portfolio.positions) {
      await client.query(`
        INSERT INTO portfolio_positions (
          symbol, name, shares, avg_cost, current_price, market_value,
          weight, sector, position_type, tlh_candidate
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        pos.symbol,
        pos.name,
        pos.shares,
        pos.avgCost,
        pos.currentPrice,
        pos.marketValue,
        pos.weight,
        pos.sector,
        pos.type,
        pos.tlhCandidate || false,
      ]);
    }
  });

  return portfolio.positions.length;
}

/**
 * Run all seeds
 */
export async function runSeeds(): Promise<{
  portfolio: number;
  errors: string[];
}> {
  const result = {
    portfolio: 0,
    errors: [] as string[],
  };

  try {
    // Check database connection
    const health = await healthCheck();
    if (!health.connected) {
      throw new Error(`Cannot connect to database: ${health.error}`);
    }

    // Seed portfolio
    console.log('Seeding portfolio positions...');
    result.portfolio = await seedPortfolio();
    console.log(`✓ Seeded ${result.portfolio} portfolio positions`);

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    result.errors.push(errorMessage);
    console.error('Seed error:', errorMessage);
  }

  return result;
}

// CLI entry point
async function main(): Promise<void> {
  console.log('Running database seeds...\n');

  try {
    const result = await runSeeds();

    console.log('\nSeed Summary:');
    console.log(`  Portfolio positions: ${result.portfolio}`);

    if (result.errors.length > 0) {
      console.log(`  Errors: ${result.errors.length}`);
      for (const error of result.errors) {
        console.log(`    - ${error}`);
      }
      process.exit(1);
    }
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await closePool();
  }
}

// Run if executed directly
main();
