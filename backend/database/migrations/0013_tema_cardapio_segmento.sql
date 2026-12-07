-- 0013 SaaS: opcoes de cardapio por empresa (segmento, layout, descricao, selo, prazo, pedido minimo)
-- Rode em query NOVA no SQL Editor (public). Idempotente. Nao altera schema app.
-- O backend continua funcionando antes desta migration (ignora o erro 42703).
-- As constraints abaixo ja estao na forma final (aceitam '' e galeria; segmento livre), entao
-- esta migration pode ser reaplicada em bancos que ja receberam a 0014 sem violar dados existentes.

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
  CHECK (layout_cardapio IN ('', 'lista', 'grade', 'galeria'));

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_segmento_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_segmento_chk
  CHECK (segmento ~ '^[a-z0-9-]{0,30}$');

ALTER TABLE public.tab_empresa_tema
  DROP CONSTRAINT IF EXISTS tab_empresa_tema_pedido_minimo_chk;
ALTER TABLE public.tab_empresa_tema
  ADD CONSTRAINT tab_empresa_tema_pedido_minimo_chk
  CHECK (pedido_minimo IS NULL OR pedido_minimo >= 0);
