-- ============================================================================
-- 06 · Diagnostico e correcao de permissao da tabela public.tab_produto_detalhe
-- Cole TUDO numa query NOVA no SQL Editor do Supabase do projeto de PRODUCAO. Idempotente.
--
-- Por que existe: o script 05 descobria os roles pelo information_schema, que so mostra grants
-- visiveis ao usuario do editor. Aqui usamos o catalogo do Postgres (pg_class/aclexplode), que mostra
-- todos os roles, e tambem concedemos aos nomes conhecidos do app.
-- Resultado esperado no fim: o role do app aparece com pode_gravar = true.
-- ============================================================================

-- 0) Confirma que e o banco certo (deve ser 1 na producao onde a Brasa Burger foi cadastrada)
SELECT current_database() AS banco,
       (SELECT count(*) FROM public.tab_empresa WHERE slug = 'brasa-burger') AS brasa_burger_existe,
       to_regclass('public.tab_produto_detalhe') IS NOT NULL AS tabela_detalhe_existe;

-- 1) Garante a tabela e desliga RLS
CREATE TABLE IF NOT EXISTS public.tab_produto_detalhe (
  id_produto       uuid PRIMARY KEY,
  detalhes         jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_atualizacao timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tab_produto_detalhe DISABLE ROW LEVEL SECURITY;

-- 2) Concede a quem escreve em app.tab_produto (lido do catalogo, sem depender do information_schema)
DO $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT pg_get_userbyid((a).grantee) AS role_name
    FROM (
      SELECT aclexplode(c.relacl) AS a
      FROM pg_class c
      JOIN pg_namespace ns ON ns.oid = c.relnamespace
      WHERE ns.nspname = 'app' AND c.relname = 'tab_produto'
    ) t
    WHERE (a).privilege_type IN ('INSERT', 'UPDATE') AND (a).grantee <> 0
  LOOP
    BEGIN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO %I', r.role_name);
      RAISE NOTICE 'GRANT concedido a: %', r.role_name;
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'GRANT FALHOU para % (%)', r.role_name, SQLERRM;
    END;
  END LOOP;
  IF n = 0 THEN
    RAISE NOTICE 'Nenhum role com escrita em app.tab_produto encontrado no catalogo.';
  END IF;
END $$;

-- 3) Nomes conhecidos do role do app (ignora os que nao existem)
DO $$
DECLARE
  nome text;
BEGIN
  FOREACH nome IN ARRAY ARRAY['amanteigados_prod_app', 'amanteigados_homolog_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = nome) THEN
      BEGIN
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO %I', nome);
        RAISE NOTICE 'GRANT concedido a: %', nome;
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'GRANT FALHOU para % (%)', nome, SQLERRM;
      END;
    END IF;
  END LOOP;
END $$;

-- 4) Detalhes dos produtos da Brasa Burger (por slug; so grava nos que existem)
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

-- 5) Verificacao: quem pode gravar na tabela de detalhes (o role do app deve aparecer com true)
SELECT r.rolname AS role,
       has_table_privilege(r.oid, 'public.tab_produto_detalhe', 'INSERT') AS pode_gravar,
       has_table_privilege(r.oid, 'public.tab_produto_detalhe', 'SELECT') AS pode_ler
FROM pg_roles r
WHERE r.rolname IN ('amanteigados_prod_app', 'amanteigados_homolog_app')
   OR r.oid IN (
     SELECT (a).grantee
     FROM (SELECT aclexplode(c.relacl) AS a FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
           WHERE ns.nspname = 'app' AND c.relname = 'tab_produto') t
     WHERE (a).privilege_type IN ('INSERT', 'UPDATE') AND (a).grantee <> 0
   )
ORDER BY r.rolname;

-- 6) Detalhes gravados
SELECT p.slug_produto, d.detalhes
FROM public.tab_produto_detalhe d
JOIN app.tab_produto p ON p.id_produto = d.id_produto
ORDER BY p.slug_produto;
