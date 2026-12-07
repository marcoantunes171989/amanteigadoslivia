-- 0018 Perfil do estabelecimento (contato, endereço, entrega, pagamento, dados internos)
-- Coluna jsonb ao lado do tema, em public (não altera o schema app). Rode no SQL Editor, HOMOLOG primeiro.
-- Idempotente. O painel e a loja continuam funcionando antes desta migration (perfil fica vazio).
ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS perfil jsonb NOT NULL DEFAULT '{}'::jsonb;
