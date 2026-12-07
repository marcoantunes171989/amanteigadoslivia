-- ============================================================================
-- 01 · Migrations 0013 a 0017 (tema do cardapio, horario, banner, detalhes do produto, logo)
-- Cole TUDO numa query NOVA no SQL Editor do Supabase. Idempotente e seguro em qualquer estado do banco
-- (banco novo OU ja migrado). Rode no HOMOLOG primeiro.
-- ============================================================================

-- >>>>>>>>>> 0013_tema_cardapio_segmento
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

-- >>>>>>>>>> 0014_tema_horario_layout_segmento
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

-- >>>>>>>>>> 0015_tema_banner_texto
-- 0015 SaaS: texto da faixa de ofertas da loja (opcional). Rode DEPOIS da 0014, no HOMOLOG primeiro.
-- Idempotente. O backend continua salvando antes desta migration (ignora 42703).
ALTER TABLE public.tab_empresa_tema
  ADD COLUMN IF NOT EXISTS banner_texto text NOT NULL DEFAULT '';

-- >>>>>>>>>> 0016_produto_detalhe
-- 0016 Detalhes do produto (ingredientes, alergenos, validade, conservacao, etc.)
-- Tabela ao lado do catalogo em public (sem alterar o schema app). Rode no SQL Editor, HOMOLOG primeiro.
-- Idempotente. O backend continua funcionando antes desta migration (detalhes ficam vazios).
--
-- Seguranca: o RLS fica LIGADO e so os roles do app tem politica; anon/authenticated (API publica do
-- Supabase) nao tem acesso. (Versao anterior desligava o RLS, o que causava "row-level security" no app
-- quando o Supabase religava o RLS, e deixava a tabela exposta.)

CREATE TABLE IF NOT EXISTS public.tab_produto_detalhe (
  id_produto       uuid PRIMARY KEY,
  detalhes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_atualizacao timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tab_produto_detalhe ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  nome text;
BEGIN
  FOREACH nome IN ARRAY ARRAY['amanteigados_prod_app', 'amanteigados_homolog_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = nome) THEN
      EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', nome);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO %I', nome);
      EXECUTE format('DROP POLICY IF EXISTS app_acesso_total_%s ON public.tab_produto_detalhe', nome);
      EXECUTE format(
        'CREATE POLICY app_acesso_total_%s ON public.tab_produto_detalhe AS PERMISSIVE FOR ALL TO %I USING (true) WITH CHECK (true)',
        nome, nome
      );
    END IF;
  END LOOP;

  FOREACH nome IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = nome) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.tab_produto_detalhe FROM %I', nome);
    END IF;
  END LOOP;
END $$;

-- >>>>>>>>>> 0017_tema_logo_padrao_vazio
-- 0017 Sem logo padrao no projeto: a logo da loja vem so do que foi enviado no admin.
-- Idempotente. Rode no SQL Editor (HOMOLOG primeiro).

ALTER TABLE public.tab_empresa_tema ALTER COLUMN logo_topo_url SET DEFAULT '';
ALTER TABLE public.tab_empresa_tema ALTER COLUMN logo_favicon_url SET DEFAULT '';

-- Limpa so os caminhos da logo antiga que foi removida do projeto (nao mexe em logos enviadas pelo admin).
UPDATE public.tab_empresa_tema
   SET logo_topo_url = '', data_atualizacao = now()
 WHERE logo_topo_url IN ('assets/brand/logo-topo.jpeg', '/assets/brand/logo-topo.jpeg', 'assets/logo.jpg');

UPDATE public.tab_empresa_tema
   SET logo_favicon_url = '', data_atualizacao = now()
 WHERE logo_favicon_url IN ('assets/brand/logo-topo.jpeg', '/assets/brand/logo-topo.jpeg', 'assets/logo.jpg');
