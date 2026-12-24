-- PostgreSQL. Заготовка для будущих платежей, приложением пока НЕ используется.
CREATE TABLE payments (
  id UUID PRIMARY KEY, user_id TEXT NOT NULL, provider TEXT NOT NULL, provider_payment_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE, amount_minor BIGINT NOT NULL CHECK (amount_minor > 0), currency CHAR(3) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CREATED','PENDING','PAID','FAILED','CANCELLED','REFUNDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_payment_id));
CREATE TABLE payment_events (provider TEXT, event_id TEXT, payload JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (provider, event_id));
CREATE TABLE payment_ledger (id BIGSERIAL PRIMARY KEY, payment_id UUID NOT NULL REFERENCES payments(id),
  kind TEXT NOT NULL CHECK (kind IN ('CREDIT','REFUND')), delta BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (payment_id, kind));
