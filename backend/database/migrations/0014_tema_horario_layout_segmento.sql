-- 0014 SaaS: horario de atendimento, modo de status e layouts por segmento
-- Rode em query NOVA no SQL Editor (public), DEPOIS da 0013. Idempotente. Nao altera schema app.
-- O backend continua salvando antes desta migration (ignora 42703/23514 nesses campos).

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS horario_funcionamento jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS status_loja_modo text NOT NULL DEFAULT 'auto';

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_status_loja_modo_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_status_loja_modo_chk
  CHECK (status_loja_modo IN ('auto', 'aberto', 'fechado'));

-- Layout: '' = automatico (o layout do segmento); lista, grade ou galeria = escolha do admin.
ALTER TABLE public.tab_empresa_tema
  ALTER COLUMN layout_cardapio SET DEFAULT '';

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_layout_cardapio_chk;
UPDATE public.tab_empresa_tema SET layout_cardapio = '' WHERE layout_cardapio = 'lista';
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_layout_cardapio_chk
  CHECK (layout_cardapio IN ('', 'lista', 'grade', 'galeria'));

-- Segmento livre (novos layouts nao exigem migration): a-z, 0-9 e hifen, ate 30 caracteres.
ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_segmento_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_segmento_chk
  CHECK (segmento ~ '^[a-z0-9-]{0,30}$');
