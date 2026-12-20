-- ==============================================================================
-- Migration 0001: Production Performance Indexes + PK Persistence & Push Tables
-- SAFE & IDEMPOTENT: Never drops or modifies existing user accounts, wallets,
-- VIP, charm, inventory, or room level data.
-- ==============================================================================

BEGIN;

-- 1. Persistent PK battle state table (survives server restarts & crashes)
CREATE TABLE IF NOT EXISTS public.room_pk_states (
  room_id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  running BOOLEAN NOT NULL DEFAULT FALSE,
  state_json JSONB NOT NULL,
  ends_at_ms BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS room_pk_states_running_idx
  ON public.room_pk_states (running, ends_at_ms)
  WHERE active = TRUE;

-- 2. Firebase Cloud Messaging (FCM) device token registry
CREATE TABLE IF NOT EXISTS public.push_device_tokens (
  id SERIAL PRIMARY KEY,
  user_uid TEXT NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'android',
  device_info TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS push_device_tokens_user_idx
  ON public.push_device_tokens (user_uid, updated_at DESC);

-- 3. High-traffic query indexes (hot paths for gifting, rooms, DMs, wallets, payments)
CREATE INDEX IF NOT EXISTS idx_gift_tx_room_created
  ON gift_transactions (room_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gift_tx_recipient_created
  ON gift_transactions (recipient_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gift_tx_sender_created
  ON gift_transactions (sender_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_thread_created
  ON messages (thread_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_room_created
  ON messages (room_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created
  ON wallet_transactions (user_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_room_participants_room_active
  ON room_participants (room_id, last_active_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user_status
  ON payment_orders (user_uid, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires
  ON user_sessions (expires_at);

-- Refresh planner statistics after adding indexes
ANALYZE;

COMMIT;
