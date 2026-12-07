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
