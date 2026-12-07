-- ============================================================================
-- 03 · Loja de teste "Brasa Burger" (segmento hamburgueria)
-- Cole TUDO numa query NOVA no SQL Editor do Supabase. Idempotente (pode rodar de novo).
-- Rode no HOMOLOG primeiro. Pre-requisito: o script 01 (ou 02) ja aplicado.
--
-- O que cria:
--   * empresa + tema escuro com dourado, horario 11h-23h, prazo, pedido minimo e faixa de ofertas;
--   * 4 categorias e 9 produtos com precos, ofertas, destaques e detalhes (se o editor puder gravar em app.*).
-- Se o editor NAO tiver permissao em app.*, o script avisa (NOTICE) e a loja fica sem produtos:
-- nesse caso cadastre os produtos pelo painel admin (ou use scripts/cadastrar-loja-hamburgueria.ps1).
-- Acesso: /loja/brasa-burger/produtos
-- ============================================================================

-- 0) Pre-checagem das migrations
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tab_empresa_tema' AND column_name = 'banner_texto'
  ) THEN
    RAISE EXCEPTION 'Faltam colunas do tema. Rode antes o script 01 (ou 02) das migrations.';
  END IF;
  IF to_regclass('public.tab_produto_detalhe') IS NULL THEN
    RAISE EXCEPTION 'Falta a tabela public.tab_produto_detalhe. Rode antes o script 01 (ou 02) das migrations.';
  END IF;
END $$;

-- 1) Empresa
INSERT INTO public.tab_empresa (id_empresa, slug, nome_fantasia, ativo)
VALUES ('b3000000-0000-4000-8000-000000000003', 'brasa-burger', 'Brasa Burger', true)
ON CONFLICT (id_empresa) DO UPDATE
  SET slug = EXCLUDED.slug,
      nome_fantasia = EXCLUDED.nome_fantasia,
      ativo = true,
      data_atualizacao = now();

-- 2) Tema (cores e contato). Sem logo: a loja mostra as iniciais "BB" ate a logo ser enviada no admin.
INSERT INTO public.tab_empresa_tema (
  id_empresa, nome_exibicao, cor_primaria, cor_primaria_escura, cor_fundo,
  cor_texto, cor_destaque, logo_topo_url, logo_favicon_url, whatsapp_telefone
) VALUES (
  'b3000000-0000-4000-8000-000000000003', 'Brasa Burger',
  '#1f2937', '#111827', '#100f0e', '#f4ede2', '#d4a24a',
  '', '', '5511999003003'
)
ON CONFLICT (id_empresa) DO UPDATE SET
  nome_exibicao = EXCLUDED.nome_exibicao,
  cor_primaria = EXCLUDED.cor_primaria,
  cor_primaria_escura = EXCLUDED.cor_primaria_escura,
  cor_fundo = EXCLUDED.cor_fundo,
  cor_texto = EXCLUDED.cor_texto,
  cor_destaque = EXCLUDED.cor_destaque,
  whatsapp_telefone = EXCLUDED.whatsapp_telefone,
  data_atualizacao = now();

-- 3) Opcoes do cardapio, horario e faixa de ofertas
UPDATE public.tab_empresa_tema
   SET segmento = 'hamburgueria',
       layout_cardapio = '',
       status_loja_modo = 'auto',
       prazo_texto = 'Entrega 30–45 min',
       pedido_minimo = 25,
       banner_texto = 'Combo casal com 20% off até domingo',
       mostrar_descricao = true,
       mostrar_selo = true,
       horario_funcionamento = '{
         "dom": [{"abre": "11:00", "fecha": "23:00"}],
         "seg": [{"abre": "11:00", "fecha": "23:00"}],
         "ter": [{"abre": "11:00", "fecha": "23:00"}],
         "qua": [{"abre": "11:00", "fecha": "23:00"}],
         "qui": [{"abre": "11:00", "fecha": "23:00"}],
         "sex": [{"abre": "11:00", "fecha": "23:00"}],
         "sab": [{"abre": "11:00", "fecha": "23:00"}]
       }'::jsonb,
       data_atualizacao = now()
 WHERE id_empresa = 'b3000000-0000-4000-8000-000000000003';

-- 4) Catalogo (schema app). Se o editor nao puder gravar em app.*, nada daqui e aplicado e o script avisa.
DO $$
BEGIN
  -- Categorias
  INSERT INTO app.tab_categoria (id_categoria, nome_categoria, slug_categoria, ordem_exibicao, ativo) VALUES
    ('b3000000-0000-4000-8000-000000000101', 'Burgers',  'brasa-burgers',  1, true),
    ('b3000000-0000-4000-8000-000000000102', 'Combos',   'brasa-combos',   2, true),
    ('b3000000-0000-4000-8000-000000000103', 'Porções',  'brasa-porcoes',  3, true),
    ('b3000000-0000-4000-8000-000000000104', 'Bebidas',  'brasa-bebidas',  4, true)
  ON CONFLICT (id_categoria) DO UPDATE
    SET nome_categoria = EXCLUDED.nome_categoria,
        ordem_exibicao = EXCLUDED.ordem_exibicao,
        ativo = true;

  INSERT INTO public.tab_categoria_empresa (id_categoria, id_empresa) VALUES
    ('b3000000-0000-4000-8000-000000000101', 'b3000000-0000-4000-8000-000000000003'),
    ('b3000000-0000-4000-8000-000000000102', 'b3000000-0000-4000-8000-000000000003'),
    ('b3000000-0000-4000-8000-000000000103', 'b3000000-0000-4000-8000-000000000003'),
    ('b3000000-0000-4000-8000-000000000104', 'b3000000-0000-4000-8000-000000000003')
  ON CONFLICT (id_categoria) DO NOTHING;

  -- Produtos
  INSERT INTO app.tab_produto (id_produto, id_categoria, nome_produto, slug_produto, descricao_produto, ativo, destaque, ordem_exibicao) VALUES
    ('b3000000-0000-4000-8000-000000000201', 'b3000000-0000-4000-8000-000000000101', 'Brasa Clássico 180g', 'brasa-classico',
     'Blend bovino de 180 g na brasa, queijo prato maturado, maionese da casa e pão brioche selado na manteiga.', true, true, 1),
    ('b3000000-0000-4000-8000-000000000202', 'b3000000-0000-4000-8000-000000000101', 'Duplo Cheddar', 'brasa-duplo-cheddar',
     'Dois blends de 120 g, cheddar cremoso, bacon crocante e cebola caramelizada.', true, false, 2),
    ('b3000000-0000-4000-8000-000000000203', 'b3000000-0000-4000-8000-000000000101', 'Burger Veggie', 'brasa-veggie',
     'Hambúrguer de grão-de-bico e cogumelos, rúcula, tomate confit e maionese verde.', true, false, 3),
    ('b3000000-0000-4000-8000-000000000204', 'b3000000-0000-4000-8000-000000000102', 'Combo Casal', 'brasa-combo-casal',
     '2 burgers clássicos, batata rústica grande e 2 refrigerantes lata.', true, true, 4),
    ('b3000000-0000-4000-8000-000000000205', 'b3000000-0000-4000-8000-000000000102', 'Combo Solo', 'brasa-combo-solo',
     '1 burger clássico, batata média e refrigerante lata.', true, false, 5),
    ('b3000000-0000-4000-8000-000000000206', 'b3000000-0000-4000-8000-000000000103', 'Batata Rústica', 'brasa-batata-rustica',
     'Batata com casca, alho e alecrim, acompanha maionese verde.', true, false, 6),
    ('b3000000-0000-4000-8000-000000000207', 'b3000000-0000-4000-8000-000000000103', 'Onion Rings', 'brasa-onion-rings',
     'Anéis de cebola empanados e crocantes, com molho barbecue.', true, false, 7),
    ('b3000000-0000-4000-8000-000000000208', 'b3000000-0000-4000-8000-000000000104', 'Cerveja Artesanal 355ml', 'brasa-cerveja',
     'Pilsen artesanal gelada.', true, false, 8),
    ('b3000000-0000-4000-8000-000000000209', 'b3000000-0000-4000-8000-000000000104', 'Refrigerante Lata', 'brasa-refri',
     'Lata 350 ml, vários sabores.', true, false, 9)
  ON CONFLICT (id_produto) DO UPDATE
    SET nome_produto = EXCLUDED.nome_produto,
        descricao_produto = EXCLUDED.descricao_produto,
        destaque = EXCLUDED.destaque,
        ordem_exibicao = EXCLUDED.ordem_exibicao,
        ativo = true,
        data_atualizacao = now();

  INSERT INTO public.tab_produto_empresa (id_produto, id_empresa)
  SELECT p.id, 'b3000000-0000-4000-8000-000000000003'::uuid
  FROM unnest(ARRAY[
    'b3000000-0000-4000-8000-000000000201', 'b3000000-0000-4000-8000-000000000202',
    'b3000000-0000-4000-8000-000000000203', 'b3000000-0000-4000-8000-000000000204',
    'b3000000-0000-4000-8000-000000000205', 'b3000000-0000-4000-8000-000000000206',
    'b3000000-0000-4000-8000-000000000207', 'b3000000-0000-4000-8000-000000000208',
    'b3000000-0000-4000-8000-000000000209'
  ]::uuid[]) AS p(id)
  ON CONFLICT (id_produto) DO NOTHING;

  -- Precos: normal (centavos) e promocional nos produtos em oferta
  DELETE FROM app.tab_produto_preco
   WHERE id_produto IN (
     SELECT id_produto FROM app.tab_produto WHERE slug_produto LIKE 'brasa-%'
   );

  INSERT INTO app.tab_produto_preco (id_preco, id_produto, valor_centavos, codigo_moeda, promocional, ativo) VALUES
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000201', 4200, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000201', 3600, 'BRL', true,  true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000202', 4900, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000203', 3800, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000204', 9400, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000204', 7900, 'BRL', true,  true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000205', 5900, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000206', 2200, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000206', 1900, 'BRL', true,  true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000207', 2400, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000208', 2600, 'BRL', false, true),
    (gen_random_uuid(), 'b3000000-0000-4000-8000-000000000209',  700, 'BRL', false, true);

  -- Detalhes (ingredientes, alergenos, validade, etc.)
  INSERT INTO public.tab_produto_detalhe (id_produto, detalhes) VALUES
    ('b3000000-0000-4000-8000-000000000201', '{
      "ingredientes": "Blend bovino, queijo prato, maionese da casa, alface, tomate, pão brioche, manteiga.",
      "alergenos": ["Glúten", "Leite", "Ovos"],
      "contem_tracos": ["Mostarda"],
      "rendimento": "1 burger (aprox. 320 g)",
      "conservacao": "Consuma em até 30 minutos após receber, de preferência quente.",
      "ideias_presente": "Peça o combo casal com batata e bebidas para dividir."
    }'::jsonb),
    ('b3000000-0000-4000-8000-000000000202', '{
      "ingredientes": "Dois blends bovinos, cheddar, bacon, cebola caramelizada, pão brioche.",
      "alergenos": ["Glúten", "Leite", "Ovos"]
    }'::jsonb),
    ('b3000000-0000-4000-8000-000000000203', '{
      "alergenos": ["Glúten", "Soja"],
      "contem_tracos": ["Amendoim"]
    }'::jsonb),
    ('b3000000-0000-4000-8000-000000000204', '{
      "rendimento": "Serve 2 pessoas",
      "ideias_presente": "Ótimo para dividir em casal ou presentear."
    }'::jsonb)
  ON CONFLICT (id_produto) DO UPDATE
    SET detalhes = EXCLUDED.detalhes, data_atualizacao = now();

  RAISE NOTICE 'Catalogo da Brasa Burger gravado (4 categorias, 9 produtos).';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Sem permissao para gravar em app.* neste editor. A loja, o tema e os horarios foram criados; cadastre categorias e produtos pelo painel admin da loja (ou rode scripts/cadastrar-loja-hamburgueria.ps1).';
END $$;

-- 5) Conferencia
SELECT e.slug, e.nome_fantasia, t.segmento, t.status_loja_modo, t.prazo_texto, t.pedido_minimo, t.banner_texto,
       (SELECT count(*) FROM public.tab_categoria_empresa c WHERE c.id_empresa = e.id_empresa) AS categorias,
       (SELECT count(*) FROM public.tab_produto_empresa p WHERE p.id_empresa = e.id_empresa) AS produtos
FROM public.tab_empresa e
JOIN public.tab_empresa_tema t ON t.id_empresa = e.id_empresa
WHERE e.slug = 'brasa-burger';
