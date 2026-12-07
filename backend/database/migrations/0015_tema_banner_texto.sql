-- 0015 SaaS: texto da faixa de ofertas da loja (opcional). Rode DEPOIS da 0014, no HOMOLOG primeiro.
-- Idempotente. O backend continua salvando antes desta migration (ignora 42703).
ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS banner_texto text NOT NULL DEFAULT '';
