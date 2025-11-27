-- Investment Research SDK - Initial Schema
-- Version: 1.0.0
-- Based on v4.0 100% Accuracy Architecture + v5.0 Anti-Drift Checkpointing

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enum types
CREATE TYPE pipeline_type AS ENUM (
    'STOCK', 'SECTOR', 'THEME', 'MACRO', 'COMPARISON', 'PORTFOLIO', 'SCREENING'
);

CREATE TYPE session_status AS ENUM (
    'initializing', 'in_progress', 'paused', 'completed', 'failed', 'interrupted'
);

CREATE TYPE phase_status AS ENUM (
    'pending', 'in_progress', 'completed', 'failed', 'skipped'
);

CREATE TYPE verification_status AS ENUM (
    'UNVERIFIED', 'VERIFIED', 'CORRECTED', 'LOCKED'
);

CREATE TYPE reliability_tier AS ENUM (
    'PRIMARY', 'SECONDARY', 'TERTIARY'
);

CREATE TYPE source_type AS ENUM (
    'SEC_FILING', 'EARNINGS_CALL', 'COMPANY_WEBSITE', 'ANALYST_REPORT',
    'NEWS_ARTICLE', 'DATA_PROVIDER', 'SOCIAL_MEDIA', 'BLOG',
    'GOVERNMENT', 'ACADEMIC', 'OTHER'
);

CREATE TYPE consensus_action AS ENUM (
    'STRONG_BUY', 'BUY', 'HOLD', 'SELL', 'STRONG_SELL'
);

CREATE TYPE debate_position AS ENUM (
    'BULLISH', 'BEARISH', 'NEUTRAL', 'CONTRARIAN'
);

-- ============================================================================
-- SESSIONS TABLE
-- Core session tracking for research pipelines
-- ============================================================================
CREATE TABLE sessions (
    session_id VARCHAR(100) PRIMARY KEY,
    symbol VARCHAR(20) NOT NULL,
    company_name VARCHAR(255),
    sector VARCHAR(100),
    pipeline pipeline_type NOT NULL,
    status session_status NOT NULL DEFAULT 'initializing',
    current_phase VARCHAR(10) NOT NULL DEFAULT '-2',
    phase_status phase_status NOT NULL DEFAULT 'pending',

    -- Quality metrics
    metrics_locked BOOLEAN NOT NULL DEFAULT FALSE,
    verification_rate DECIMAL(5,4) DEFAULT 0,
    citation_count INTEGER DEFAULT 0,
    noi_count INTEGER DEFAULT 0,
    quality_score DECIMAL(5,4),
    primary_source_percent DECIMAL(5,4),
    hallucination_rate DECIMAL(5,4),

    -- Debate results
    final_conviction INTEGER,
    final_action consensus_action,

    -- Output paths
    report_path VARCHAR(500),
    portable_report_path VARCHAR(500),

    -- Recovery info
    recoverable BOOLEAN NOT NULL DEFAULT TRUE,
    last_successful_phase VARCHAR(10),
    interruption_reason TEXT,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,

    -- Indexes
    CONSTRAINT valid_phase CHECK (current_phase IN ('-2', '-1', '0', '1', '1.5', '2', '2.5', '2.7', '2.8', '3', '4', '5', '6'))
);

CREATE INDEX idx_sessions_symbol ON sessions(symbol);
CREATE INDEX idx_sessions_status ON sessions(status);
CREATE INDEX idx_sessions_created ON sessions(created_at DESC);
CREATE INDEX idx_sessions_symbol_status ON sessions(symbol, status);

-- ============================================================================
-- PHASE HISTORY TABLE
-- Complete audit trail of phase executions
-- ============================================================================
CREATE TABLE phase_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    phase VARCHAR(10) NOT NULL,
    status phase_status NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_ms INTEGER,
    agents_run TEXT[] DEFAULT '{}',
    output_files TEXT[] DEFAULT '{}',
    metrics_written INTEGER DEFAULT 0,
    metrics_verified INTEGER DEFAULT 0,
    findings_count INTEGER DEFAULT 0,
    loop_iterations INTEGER,
    error_message TEXT,

    CONSTRAINT valid_phase CHECK (phase IN ('-2', '-1', '0', '1', '1.5', '2', '2.5', '2.7', '2.8', '3', '4', '5', '6'))
);

CREATE INDEX idx_phase_history_session ON phase_history(session_id);
CREATE INDEX idx_phase_history_session_phase ON phase_history(session_id, phase);

-- ============================================================================
-- METRICS TABLE
-- All metrics with full lineage tracking (v5.0 Anti-Drift)
-- ============================================================================
CREATE TABLE metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    metric_path VARCHAR(255) NOT NULL,
    current_value JSONB, -- Stores number, string, or null
    display_value VARCHAR(255) NOT NULL,
    unit VARCHAR(50),
    period VARCHAR(50),
    period_end_date DATE,
    written_by_phase VARCHAR(10) NOT NULL,
    written_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    written_by_agent VARCHAR(50) NOT NULL,
    mutable BOOLEAN NOT NULL DEFAULT TRUE,
    verification_status verification_status NOT NULL DEFAULT 'UNVERIFIED',
    confidence DECIMAL(5,4) NOT NULL DEFAULT 0,

    UNIQUE(session_id, metric_path),
    CONSTRAINT valid_phase CHECK (written_by_phase IN ('-2', '-1', '0', '1', '1.5', '2', '2.5', '2.7', '2.8', '3', '4', '5', '6'))
);

CREATE INDEX idx_metrics_session ON metrics(session_id);
CREATE INDEX idx_metrics_session_path ON metrics(session_id, metric_path);
CREATE INDEX idx_metrics_verification ON metrics(session_id, verification_status);

-- ============================================================================
-- METRIC HISTORY TABLE
-- Full lineage for each metric change
-- ============================================================================
CREATE TABLE metric_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_id UUID NOT NULL REFERENCES metrics(id) ON DELETE CASCADE,
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    phase VARCHAR(10) NOT NULL,
    action VARCHAR(20) NOT NULL, -- 'created', 'updated', 'corrected', 'locked'
    value JSONB,
    previous_value JSONB,
    agent VARCHAR(50) NOT NULL,
    reason TEXT,
    citation_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_metric_history_metric ON metric_history(metric_id);
CREATE INDEX idx_metric_history_session ON metric_history(session_id);

-- ============================================================================
-- CITATIONS TABLE
-- All sources with provenance tracking
-- ============================================================================
CREATE TABLE citations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    reference_number INTEGER NOT NULL,
    source_type source_type NOT NULL,
    reliability_tier reliability_tier NOT NULL,
    source_name VARCHAR(255) NOT NULL,
    url TEXT,
    access_level VARCHAR(50) DEFAULT 'FREE',
    publish_date DATE,
    retrieved_at TIMESTAMP WITH TIME ZONE NOT NULL,
    author VARCHAR(255),
    organization VARCHAR(255),
    quote TEXT,
    context TEXT NOT NULL,
    page_number INTEGER,
    line_number INTEGER,
    verified_at TIMESTAMP WITH TIME ZONE,
    verification_method VARCHAR(50),

    UNIQUE(session_id, reference_number)
);

CREATE INDEX idx_citations_session ON citations(session_id);
CREATE INDEX idx_citations_tier ON citations(session_id, reliability_tier);

-- ============================================================================
-- FINDINGS TABLE
-- Research findings from agents
-- ============================================================================
CREATE TABLE findings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    agent_id VARCHAR(50) NOT NULL,
    category VARCHAR(50) NOT NULL,
    significance VARCHAR(20) NOT NULL,
    title VARCHAR(500) NOT NULL,
    summary TEXT NOT NULL,
    detail TEXT NOT NULL,
    confidence DECIMAL(5,4) NOT NULL,
    tags TEXT[] DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_findings_session ON findings(session_id);
CREATE INDEX idx_findings_agent ON findings(session_id, agent_id);
CREATE INDEX idx_findings_category ON findings(session_id, category);

-- ============================================================================
-- FINDING CITATIONS TABLE (Junction)
-- Links findings to their citations
-- ============================================================================
CREATE TABLE finding_citations (
    finding_id UUID NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
    citation_id UUID NOT NULL REFERENCES citations(id) ON DELETE CASCADE,
    PRIMARY KEY (finding_id, citation_id)
);

-- ============================================================================
-- NON-OBVIOUS INSIGHTS TABLE
-- Tracked separately for quality scoring (target: 5+ per report)
-- ============================================================================
CREATE TABLE nois (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    finding_id UUID REFERENCES findings(id) ON DELETE SET NULL,
    category VARCHAR(50) NOT NULL, -- BUSINESS_MODEL, COMPETITIVE, VALUATION, CATALYST, RISK, MANAGEMENT
    insight TEXT NOT NULL,
    evidence TEXT[] NOT NULL,
    actionability TEXT NOT NULL,
    testability TEXT NOT NULL,
    surprise_factor INTEGER NOT NULL CHECK (surprise_factor BETWEEN 1 AND 10),
    confidence DECIMAL(5,4) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_nois_session ON nois(session_id);
CREATE INDEX idx_nois_category ON nois(session_id, category);

-- ============================================================================
-- FINANCIAL FOUNDATION TABLE
-- Core financials locked in Phase -1 (v4.0 100% Accuracy)
-- ============================================================================
CREATE TABLE financial_foundations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL UNIQUE REFERENCES sessions(session_id) ON DELETE CASCADE,

    -- Revenue metrics
    revenue DECIMAL(20,2),
    revenue_display VARCHAR(50),
    revenue_growth_yoy DECIMAL(10,4),
    revenue_growth_qoq DECIMAL(10,4),

    -- Profitability
    gross_profit DECIMAL(20,2),
    gross_margin DECIMAL(10,4),
    operating_income DECIMAL(20,2),
    operating_margin DECIMAL(10,4),
    net_income DECIMAL(20,2),
    net_margin DECIMAL(10,4),

    -- Per share
    eps DECIMAL(10,4),
    eps_diluted DECIMAL(10,4),

    -- Balance sheet
    total_assets DECIMAL(20,2),
    total_liabilities DECIMAL(20,2),
    total_equity DECIMAL(20,2),
    cash_and_equivalents DECIMAL(20,2),
    total_debt DECIMAL(20,2),

    -- Cash flow
    operating_cash_flow DECIMAL(20,2),
    free_cash_flow DECIMAL(20,2),
    capex DECIMAL(20,2),

    -- Metadata
    fiscal_year VARCHAR(10) NOT NULL,
    fiscal_quarter VARCHAR(10) NOT NULL,
    period_end_date DATE NOT NULL,
    filing_date DATE NOT NULL,
    filing_type VARCHAR(10) NOT NULL,
    source_url TEXT,
    established_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMP WITH TIME ZONE
);

-- ============================================================================
-- SEGMENT REGISTRY TABLE
-- Business segment tracking (v4.0)
-- ============================================================================
CREATE TABLE segment_registries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL UNIQUE REFERENCES sessions(session_id) ON DELETE CASCADE,
    company_name VARCHAR(255) NOT NULL,
    fiscal_year VARCHAR(10) NOT NULL,
    quarter VARCHAR(10) NOT NULL,
    total_revenue DECIMAL(20,2) NOT NULL,
    segment_sum_valid BOOLEAN NOT NULL DEFAULT FALSE,
    source_url TEXT,
    locked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE business_segments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    registry_id UUID NOT NULL REFERENCES segment_registries(id) ON DELETE CASCADE,
    segment_name VARCHAR(255) NOT NULL,
    revenue DECIMAL(20,2) NOT NULL,
    revenue_percent DECIMAL(10,4) NOT NULL,
    growth_rate DECIMAL(10,4),
    operating_margin DECIMAL(10,4)
);

CREATE INDEX idx_segments_registry ON business_segments(registry_id);

-- ============================================================================
-- TRANSACTION REGISTRY TABLE
-- Corporate transactions (v4.0 - prevents conflation)
-- ============================================================================
CREATE TABLE transaction_registries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL UNIQUE REFERENCES sessions(session_id) ON DELETE CASCADE,
    company_name VARCHAR(255) NOT NULL,
    source_url TEXT,
    locked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE corporate_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    registry_id UUID NOT NULL REFERENCES transaction_registries(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL,
    name VARCHAR(500) NOT NULL,
    counterparty VARCHAR(255),
    value DECIMAL(20,2),
    announced_date DATE NOT NULL,
    closed_date DATE,
    status VARCHAR(50) NOT NULL,
    description TEXT
);

CREATE INDEX idx_transactions_registry ON corporate_transactions(registry_id);

-- ============================================================================
-- DEBATE ROUNDS TABLE
-- Conviction debate tracking (Phase 3)
-- ============================================================================
CREATE TABLE debate_rounds (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    round INTEGER NOT NULL CHECK (round BETWEEN 1 AND 3),
    status phase_status NOT NULL DEFAULT 'pending',
    agents_participated TEXT[] DEFAULT '{}',
    net_conviction INTEGER DEFAULT 0,
    conviction_shift INTEGER,
    consensus_action consensus_action,
    bull_points TEXT[] DEFAULT '{}',
    bear_points TEXT[] DEFAULT '{}',
    completed_at TIMESTAMP WITH TIME ZONE,

    UNIQUE(session_id, round)
);

CREATE INDEX idx_debate_rounds_session ON debate_rounds(session_id);

-- ============================================================================
-- DEBATE ARGUMENTS TABLE
-- Individual arguments in debate
-- ============================================================================
CREATE TABLE debate_arguments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    round_id UUID NOT NULL REFERENCES debate_rounds(id) ON DELETE CASCADE,
    agent_id VARCHAR(50) NOT NULL,
    position debate_position NOT NULL,
    main_thesis TEXT NOT NULL,
    supporting_points TEXT[] NOT NULL,
    counterarguments TEXT[] DEFAULT '{}',
    conviction INTEGER NOT NULL CHECK (conviction BETWEEN -100 AND 100),
    confidence DECIMAL(5,4) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_debate_arguments_round ON debate_arguments(round_id);
CREATE INDEX idx_debate_arguments_session ON debate_arguments(session_id);

-- ============================================================================
-- DEBATE SCENARIOS TABLE
-- Bull/Base/Bear scenarios from D07
-- ============================================================================
CREATE TABLE debate_scenarios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    scenario_name VARCHAR(20) NOT NULL, -- BULL, BASE, BEAR
    probability DECIMAL(5,4) NOT NULL CHECK (probability BETWEEN 0 AND 1),
    description TEXT NOT NULL,
    key_assumptions TEXT[] NOT NULL,
    price_target DECIMAL(10,2),
    expected_return DECIMAL(10,4),
    time_horizon VARCHAR(50),
    triggers TEXT[] DEFAULT '{}',
    risks TEXT[] DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    UNIQUE(session_id, scenario_name)
);

CREATE INDEX idx_scenarios_session ON debate_scenarios(session_id);

-- ============================================================================
-- VERIFICATION GATES TABLE
-- Triple gate results (CM + AV + VH)
-- ============================================================================
CREATE TABLE verification_gates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    gate_name VARCHAR(10) NOT NULL, -- CM, AV, VH
    passed BOOLEAN NOT NULL,
    score DECIMAL(5,4) NOT NULL,
    issues TEXT[] DEFAULT '{}',
    recommendations TEXT[] DEFAULT '{}',
    run_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    UNIQUE(session_id, gate_name)
);

CREATE INDEX idx_gates_session ON verification_gates(session_id);

-- ============================================================================
-- AGENT OUTPUTS TABLE
-- Raw outputs from each agent execution
-- ============================================================================
CREATE TABLE agent_outputs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    agent_id VARCHAR(50) NOT NULL,
    agent_name VARCHAR(100) NOT NULL,
    phase VARCHAR(10) NOT NULL,
    word_count INTEGER NOT NULL,
    execution_duration_ms INTEGER NOT NULL,
    output_file_path TEXT,
    quality_confidence DECIMAL(5,4),
    primary_source_count INTEGER DEFAULT 0,
    secondary_source_count INTEGER DEFAULT 0,
    tertiary_source_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_outputs_session ON agent_outputs(session_id);
CREATE INDEX idx_agent_outputs_agent ON agent_outputs(session_id, agent_id);

-- ============================================================================
-- PORTFOLIO TABLE
-- Current portfolio holdings (loaded at Phase 0)
-- ============================================================================
CREATE TABLE portfolio_positions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    symbol VARCHAR(20) NOT NULL,
    name VARCHAR(255) NOT NULL,
    shares DECIMAL(20,8) NOT NULL,
    avg_cost DECIMAL(20,4) NOT NULL,
    current_price DECIMAL(20,4),
    market_value DECIMAL(20,4),
    weight DECIMAL(10,6),
    sector VARCHAR(100),
    position_type VARCHAR(20) NOT NULL, -- ETF, Stock
    tlh_candidate BOOLEAN DEFAULT FALSE,
    last_updated TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    UNIQUE(symbol)
);

CREATE INDEX idx_portfolio_sector ON portfolio_positions(sector);

-- ============================================================================
-- PRIOR RESEARCH TABLE
-- Historical research for context
-- ============================================================================
CREATE TABLE prior_research (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(100) NOT NULL,
    symbol VARCHAR(20) NOT NULL,
    research_date DATE NOT NULL,
    quality_score DECIMAL(5,4),
    summary TEXT NOT NULL,
    key_findings TEXT[] NOT NULL,
    recommendation VARCHAR(50),
    report_path TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prior_research_symbol ON prior_research(symbol);
CREATE INDEX idx_prior_research_date ON prior_research(symbol, research_date DESC);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to update last_updated timestamp
CREATE OR REPLACE FUNCTION update_last_updated()
RETURNS TRIGGER AS $$
BEGIN
    NEW.last_updated = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for sessions table
CREATE TRIGGER sessions_update_timestamp
    BEFORE UPDATE ON sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_last_updated();

-- Function to validate segment sum
CREATE OR REPLACE FUNCTION validate_segment_sum()
RETURNS TRIGGER AS $$
DECLARE
    segment_sum DECIMAL(20,2);
    registry_total DECIMAL(20,2);
BEGIN
    SELECT SUM(revenue) INTO segment_sum
    FROM business_segments
    WHERE registry_id = NEW.registry_id;

    SELECT total_revenue INTO registry_total
    FROM segment_registries
    WHERE id = NEW.registry_id;

    -- Update segment_sum_valid flag (0.1% tolerance)
    UPDATE segment_registries
    SET segment_sum_valid = (ABS(segment_sum - registry_total) <= registry_total * 0.001)
    WHERE id = NEW.registry_id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for segment validation
CREATE TRIGGER validate_segments_after_insert
    AFTER INSERT ON business_segments
    FOR EACH ROW
    EXECUTE FUNCTION validate_segment_sum();

-- ============================================================================
-- INITIAL DATA
-- ============================================================================

-- This will be populated by seed.ts with actual portfolio data
