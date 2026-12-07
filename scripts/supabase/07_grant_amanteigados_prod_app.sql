-- ============================================================================
-- 07 · GRANT direto para o role que o app usa em producao: amanteigados_prod_app
-- (nome confirmado pelo erro 42501 devolvido pelo admin de producao).
-- Cole numa query NOVA no SQL Editor do projeto de PRODUCAO. Sem blocos que escondem erro:
-- se algo falhar, a mensagem aparece. Idempotente.
-- ============================================================================

-- 1) Mostra dono da tabela e o banco (so para conferir)
SELECT current_database() AS banco, current_user AS quem_esta_rodando, t.tablename, t.tableowner
FROM pg_tables t
WHERE t.schemaname = 'public' AND t.tablename = 'tab_produto_detalhe';

-- 2) Acesso ao schema e a tabela
GRANT USAGE ON SCHEMA public TO amanteigados_prod_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tab_produto_detalhe TO amanteigados_prod_app;

-- 3) Confere (as tres colunas devem ser true)
SELECT has_schema_privilege('amanteigados_prod_app', 'public', 'USAGE')                             AS usa_schema,
       has_table_privilege('amanteigados_prod_app', 'public.tab_produto_detalhe', 'SELECT')          AS le,
       has_table_privilege('amanteigados_prod_app', 'public.tab_produto_detalhe', 'INSERT')          AS grava;
