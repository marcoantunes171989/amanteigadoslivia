-- ============================================================================
-- 08 · Corrige "new row violates row-level security policy" em public.tab_produto_detalhe
-- Causa (confirmada pelo erro do admin de producao): a tabela esta com RLS ligado e sem politica
-- para o role do app (amanteigados_prod_app), entao o INSERT/UPDATE e recusado.
--
-- Solucao segura: MANTER o RLS ligado, criar uma politica so para o role do app e retirar o acesso
-- de anon/authenticated (a API publica do Supabase nao deve ler nem gravar essa tabela).
-- Cole numa query NOVA no SQL Editor do projeto de PRODUCAO. Idempotente.
-- ============================================================================

ALTER TABLE public.tab_produto_detalhe ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO amanteigados_prod_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO amanteigados_prod_app;

DROP POLICY IF EXISTS app_acesso_total ON public.tab_produto_detalhe;
CREATE POLICY app_acesso_total ON public.tab_produto_detalhe
  AS PERMISSIVE FOR ALL
  TO amanteigados_prod_app
  USING (true)
  WITH CHECK (true);

-- Politica tambem para o role do homolog, se existir neste banco (no-op caso contrario)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'amanteigados_homolog_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO amanteigados_homolog_app;
    DROP POLICY IF EXISTS app_acesso_total_homolog ON public.tab_produto_detalhe;
    CREATE POLICY app_acesso_total_homolog ON public.tab_produto_detalhe
      AS PERMISSIVE FOR ALL TO amanteigados_homolog_app USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Fecha a tabela para a API publica do Supabase (anon / authenticated), se esses roles existirem
DO $$
DECLARE
  nome text;
BEGIN
  FOREACH nome IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = nome) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.tab_produto_detalhe FROM %I', nome);
    END IF;
  END LOOP;
END $$;

-- Detalhes dos produtos da Brasa Burger (por slug). Roda como dono da tabela, entao nao depende da politica.
INSERT INTO public.tab_produto_detalhe (id_produto, detalhes)
SELECT p.id_produto, d.detalhes
FROM app.tab_produto p
JOIN (VALUES
  ('brasa-classico', '{
    "ingredientes": "Blend bovino, queijo prato, maionese da casa, alface, tomate, pão brioche, manteiga.",
    "alergenos": ["Glúten", "Leite", "Ovos"],
    "contem_tracos": ["Mostarda"],
    "rendimento": "1 burger (aprox. 320 g)",
    "conservacao": "Consuma em até 30 minutos após receber, de preferência quente.",
    "ideias_presente": "Peça o combo casal com batata e bebidas para dividir."
  }'::jsonb),
  ('brasa-duplo-cheddar', '{
    "ingredientes": "Dois blends bovinos, cheddar, bacon, cebola caramelizada, pão brioche.",
    "alergenos": ["Glúten", "Leite", "Ovos"]
  }'::jsonb),
  ('brasa-veggie', '{
    "alergenos": ["Glúten", "Soja"],
    "contem_tracos": ["Amendoim"]
  }'::jsonb),
  ('brasa-combo-casal', '{
    "rendimento": "Serve 2 pessoas",
    "ideias_presente": "Ótimo para dividir em casal ou presentear."
  }'::jsonb)
) AS d(slug, detalhes) ON d.slug = p.slug_produto
ON CONFLICT (id_produto) DO UPDATE
  SET detalhes = EXCLUDED.detalhes, data_atualizacao = now();

-- Conferencia: RLS ligado, politicas e detalhes gravados
SELECT c.relrowsecurity AS rls_ligado, c.relowner::regrole AS dono
FROM pg_class c WHERE c.oid = 'public.tab_produto_detalhe'::regclass;

SELECT policyname, roles, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'tab_produto_detalhe';

SELECT p.slug_produto, d.detalhes
FROM public.tab_produto_detalhe d
JOIN app.tab_produto p ON p.id_produto = d.id_produto
ORDER BY p.slug_produto;
