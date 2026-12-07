-- Validacao das migrations 0013 e 0014 (somente leitura). Rode no SQL Editor do Supabase HOMOLOG.
-- Mostra uma linha por checagem: status = OK ou FALTA.

-- 1) Colunas esperadas em public.tab_empresa_tema
WITH esperadas(coluna, tipo, padrao) AS (
  VALUES
    ('segmento', 'text', '''''::text'),
    ('layout_cardapio', 'text', '''''::text'),
    ('mostrar_descricao', 'boolean', 'true'),
    ('mostrar_selo', 'boolean', 'true'),
    ('prazo_texto', 'text', '''''::text'),
    ('pedido_minimo', 'numeric', NULL),
    ('horario_funcionamento', 'jsonb', '''{}''::jsonb'),
    ('status_loja_modo', 'text', '''auto''::text')
)
SELECT 'coluna: ' || e.coluna AS checagem,
       CASE WHEN c.column_name IS NULL THEN 'FALTA'
            WHEN c.data_type <> e.tipo THEN 'TIPO DIFERENTE (' || c.data_type || ')'
            ELSE 'OK' END AS status,
       c.column_default AS padrao_atual,
       c.is_nullable AS aceita_nulo
FROM esperadas e
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public' AND c.table_name = 'tab_empresa_tema' AND c.column_name = e.coluna
ORDER BY e.coluna;

-- 2) Constraints esperadas (a definicao mostra o que cada uma aceita)
WITH esperadas(nome) AS (
  VALUES
    ('tab_empresa_tema_layout_cardapio_chk'),
    ('tab_empresa_tema_segmento_chk'),
    ('tab_empresa_tema_pedido_minimo_chk'),
    ('tab_empresa_tema_status_loja_modo_chk')
)
SELECT 'constraint: ' || e.nome AS checagem,
       CASE WHEN k.conname IS NULL THEN 'FALTA' ELSE 'OK' END AS status,
       pg_get_constraintdef(k.oid) AS definicao
FROM esperadas e
LEFT JOIN pg_constraint k
  ON k.conname = e.nome AND k.conrelid = 'public.tab_empresa_tema'::regclass
ORDER BY e.nome;

-- 3) Dados atuais por empresa (conferir se o que foi salvo no admin chegou)
-- Usa to_jsonb(t): funciona mesmo antes das migrations (colunas que faltam simplesmente nao aparecem).
SELECT e.slug,
       to_jsonb(t) - 'id_empresa' - 'data_criacao' - 'data_atualizacao' AS tema
FROM public.tab_empresa e
LEFT JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
ORDER BY e.slug;

-- 4) Resumo: deve retornar 8 colunas e 4 constraints
SELECT
  (SELECT count(*) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tab_empresa_tema'
      AND column_name IN ('segmento','layout_cardapio','mostrar_descricao','mostrar_selo',
                          'prazo_texto','pedido_minimo','horario_funcionamento','status_loja_modo')) AS colunas_ok_de_8,
  (SELECT count(*) FROM pg_constraint
    WHERE conrelid = 'public.tab_empresa_tema'::regclass
      AND conname IN ('tab_empresa_tema_layout_cardapio_chk','tab_empresa_tema_segmento_chk',
                      'tab_empresa_tema_pedido_minimo_chk','tab_empresa_tema_status_loja_modo_chk')) AS constraints_ok_de_4;
