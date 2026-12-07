-- 0010d: vincula vendas órfãs em public.tab_venda_empresa (empresa padrão).
-- Não usa app.tab_venda.id_empresa (coluna draft 0009b — pode não existir).
-- Idempotente. Rode no SQL Editor após 0010/0010b/0010c.

INSERT INTO public.tab_venda_empresa (id_venda, id_empresa)
SELECT v.id_venda, 'a0000000-0000-4000-8000-000000000001'::uuid
FROM app.tab_venda v
WHERE NOT EXISTS (
  SELECT 1 FROM public.tab_venda_empresa ve WHERE ve.id_venda = v.id_venda
)
ON CONFLICT (id_venda) DO NOTHING;

-- Conferência
SELECT
  (SELECT count(*)::int FROM app.tab_venda) AS vendas,
  (SELECT count(*)::int FROM public.tab_venda_empresa) AS vinculadas,
  (SELECT count(*)::int
   FROM app.tab_venda v
   WHERE NOT EXISTS (
     SELECT 1 FROM public.tab_venda_empresa ve WHERE ve.id_venda = v.id_venda
   )) AS orfas;
