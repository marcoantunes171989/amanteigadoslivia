-- ============================================================================
-- 04 · Validacao (SOMENTE LEITURA). Cole numa query NOVA no SQL Editor do Supabase.
-- Cada bloco devolve linhas OK / FALTA. Rode no mesmo projeto em que aplicou os scripts.
-- ============================================================================

-- 1) Colunas do tema (esperado: 9 linhas OK)
WITH esperadas(coluna) AS (
  VALUES ('segmento'), ('layout_cardapio'), ('mostrar_descricao'), ('mostrar_selo'), ('prazo_texto'),
         ('pedido_minimo'), ('horario_funcionamento'), ('status_loja_modo'), ('banner_texto')
)
SELECT 'coluna: ' || e.coluna AS checagem,
       CASE WHEN c.column_name IS NULL THEN 'FALTA' ELSE 'OK' END AS status
FROM esperadas e
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public' AND c.table_name = 'tab_empresa_tema' AND c.column_name = e.coluna
ORDER BY e.coluna;

-- 2) Tabela de detalhes do produto e constraints (esperado: OK em tudo)
SELECT 'tabela: public.tab_produto_detalhe' AS checagem,
       CASE WHEN to_regclass('public.tab_produto_detalhe') IS NULL THEN 'FALTA' ELSE 'OK' END AS status
UNION ALL
SELECT 'constraint: ' || n,
       CASE WHEN EXISTS (
         SELECT 1 FROM pg_constraint k
         WHERE k.conname = n AND k.conrelid = 'public.tab_empresa_tema'::regclass
       ) THEN 'OK' ELSE 'FALTA' END
FROM unnest(ARRAY[
  'tab_empresa_tema_layout_cardapio_chk', 'tab_empresa_tema_segmento_chk',
  'tab_empresa_tema_pedido_minimo_chk', 'tab_empresa_tema_status_loja_modo_chk'
]) AS n;

-- 3) Logo padrao removida (esperado: 0 lojas apontando para o arquivo antigo)
SELECT count(*) AS lojas_com_logo_antiga
FROM public.tab_empresa_tema
WHERE logo_topo_url IN ('assets/brand/logo-topo.jpeg', '/assets/brand/logo-topo.jpeg', 'assets/logo.jpg');

-- 4) Empresas e o que cada uma tem configurado (to_jsonb funciona mesmo se faltar coluna)
SELECT e.slug,
       to_jsonb(t) - 'id_empresa' - 'data_criacao' - 'data_atualizacao' AS tema
FROM public.tab_empresa e
LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
ORDER BY e.slug;

-- 5) Brasa Burger (se ja cadastrada): categorias, produtos, detalhes e ofertas vigentes
SELECT e.slug,
       (SELECT count(*) FROM public.tab_categoria_empresa c WHERE c.id_empresa = e.id_empresa) AS categorias,
       (SELECT count(*) FROM public.tab_produto_empresa p WHERE p.id_empresa = e.id_empresa) AS produtos,
       (SELECT count(*) FROM public.tab_produto_detalhe d
          JOIN public.tab_produto_empresa pe ON pe.id_produto = d.id_produto
         WHERE pe.id_empresa = e.id_empresa) AS produtos_com_detalhes
FROM public.tab_empresa e
WHERE e.slug = 'brasa-burger';
