-- 0013 + 0014 juntas, na ordem correta, para colar de uma vez no SQL Editor do Supabase HOMOLOG.
-- Idempotente: pode rodar mais de uma vez. NAO rodar em producao antes da aprovacao.

-- 0013 SaaS: opcoes de cardapio por empresa (segmento, layout, descricao, selo, prazo, pedido minimo)
-- Rode em query NOVA no SQL Editor (public). Idempotente. Nao altera schema app.
-- O backend continua funcionando antes desta migration (ignora o erro 42703).

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS segmento text NOT NULL DEFAULT '';

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS layout_cardapio text NOT NULL DEFAULT 'lista';

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS mostrar_descricao boolean NOT NULL DEFAULT true;

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS mostrar_selo boolean NOT NULL DEFAULT true;

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS prazo_texto text NOT NULL DEFAULT '';

ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS pedido_minimo numeric(10,2) NULL;

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_layout_cardapio_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_layout_cardapio_chk
  CHECK (layout_cardapio IN ('lista', 'grade'));

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_segmento_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_segmento_chk
  CHECK (segmento IN ('', 'confeitaria', 'pizzaria', 'hamburgueria', 'acai', 'marmitaria', 'mercado'));

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_pedido_minimo_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_pedido_minimo_chk
  CHECK (pedido_minimo IS NULL OR pedido_minimo >= 0);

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
