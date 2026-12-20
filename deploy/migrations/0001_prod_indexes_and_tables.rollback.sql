-- ==============================================================================
-- Rollback for Migration 0001
-- SAFE ROLLBACK: Only removes indexes and auxiliary tables introduced in 0001.
-- Never touches users, wallets, VIP, charm, inventory, rooms, or transactions.
-- ==============================================================================

BEGIN;

DROP INDEX IF EXISTS idx_user_sessions_expires;
DROP INDEX IF EXISTS idx_payment_orders_user_status;
DROP INDEX IF EXISTS idx_room_participants_room_active;
DROP INDEX IF EXISTS idx_notifications_user_created;
DROP INDEX IF EXISTS idx_wallet_tx_user_created;
DROP INDEX IF EXISTS idx_messages_room_created;
DROP INDEX IF EXISTS idx_messages_thread_created;
DROP INDEX IF EXISTS idx_gift_tx_sender_created;
DROP INDEX IF EXISTS idx_gift_tx_recipient_created;
DROP INDEX IF EXISTS idx_gift_tx_room_created;

DROP TABLE IF EXISTS push_device_tokens;
DROP TABLE IF EXISTS room_pk_states;

COMMIT;
