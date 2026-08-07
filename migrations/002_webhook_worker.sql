ALTER TABLE webhook_deliveries
  DROP CONSTRAINT webhook_deliveries_status_check;

ALTER TABLE webhook_deliveries
  ADD CONSTRAINT webhook_deliveries_status_check
  CHECK (status IN ('pending', 'processing', 'retrying', 'delivered', 'failed'));

ALTER TABLE webhook_deliveries
  ADD COLUMN cycle_attempt_count INTEGER NOT NULL DEFAULT 0
    CHECK (cycle_attempt_count >= 0),
  ADD COLUMN processing_started_at TIMESTAMPTZ,
  ADD COLUMN last_error TEXT;

CREATE INDEX webhook_deliveries_processing_idx
  ON webhook_deliveries (processing_started_at, id)
  WHERE status = 'processing';

