-- ============================================================================
-- 09 · Perfil do estabelecimento (migration 0018)
-- Cria a coluna public.tab_empresa_tema.perfil (jsonb) onde o painel guarda contato, endereço,
-- entrega, formas de pagamento e dados internos. Cole numa query NOVA no SQL Editor do Supabase
-- (HOMOLOG primeiro, depois PRODUCAO). Idempotente.
-- ============================================================================
ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS perfil jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Conferencia: deve listar a coluna perfil (jsonb)
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'tab_empresa_tema' AND column_name = 'perfil';
