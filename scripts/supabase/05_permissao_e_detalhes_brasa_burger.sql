-- ============================================================================
-- 05 · Permissao da tabela de detalhes + detalhes dos produtos da Brasa Burger
-- Cole TUDO numa query NOVA no SQL Editor do Supabase (projeto onde a loja foi cadastrada). Idempotente.
--
-- Contexto: ao salvar um produto com "Detalhes" o admin respondeu "aplique a migration 0016",
-- ou seja, o role do app nao conseguiu gravar em public.tab_produto_detalhe (tabela ausente ou sem GRANT).
-- Este script: (1) garante a tabela, (2) concede acesso a quem escreve em app.tab_produto,
-- (3) grava os detalhes dos produtos da Brasa Burger pelo slug, (4) mostra o resultado.
-- ============================================================================

-- 1) Tabela (no-op se ja existe)
CREATE TABLE IF NOT EXISTS public.tab_produto_detalhe (
  id_produto       uuid PRIMARY KEY,
  detalhes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_atualizacao timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.tab_produto_detalhe DISABLE ROW LEVEL SECURITY;

-- 2) GRANT para os roles que escrevem em app.tab_produto (mostra cada um em NOTICE)
DO $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT grantee::text AS grantee
    FROM information_schema.role_table_grants
    WHERE table_schema = 'app'
      AND table_name = 'tab_produto'
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND grantee::text NOT IN ('PUBLIC')
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO %I', r.grantee);
    RAISE NOTICE 'GRANT concedido a: %', r.grantee;
    n := n + 1;
  END LOOP;
  IF n = 0 THEN
    RAISE NOTICE 'Nenhum role com escrita em app.tab_produto foi encontrado. Veja o resultado do bloco 4.';
  END IF;
END $$;

-- 3) Detalhes por slug (so grava nos produtos que existem)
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

-- 4) Resultado
-- 4a) Quem tem acesso a tabela de detalhes (deve incluir o role do app)
SELECT grantee, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = 'tab_produto_detalhe'
GROUP BY grantee
ORDER BY grantee;

-- 4b) Detalhes gravados por produto
SELECT p.slug_produto, d.detalhes
FROM public.tab_produto_detalhe d
JOIN app.tab_produto p ON p.id_produto = d.id_produto
ORDER BY p.slug_produto;
