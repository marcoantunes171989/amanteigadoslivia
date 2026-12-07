# Brasa Burger: cadastro de categorias e produtos pelo admin

A loja já existe (`/loja/brasa-burger/produtos`) com tema escuro, horário e faixa de ofertas. Falta o catálogo.

## Como entrar na empresa certa
1. Abra `https://cardapio.pedidoprime.com.br/admin` e entre com um usuário **Super Admin**.
2. Em **Conteúdo → Branding**, use o seletor **Empresa** e escolha **Brasa Burger** (ou use **Gestão → Empresas**).
3. Confirme que o nome da empresa no menu lateral é "Brasa Burger" antes de cadastrar, para não criar produtos na loja errada.

## 1) Categorias (Catálogo → Categorias → Nova categoria)
| Ordem | Nome | Slug |
|---|---|---|
| 1 | Burgers | brasa-burgers |
| 2 | Combos | brasa-combos |
| 3 | Porções | brasa-porcoes |
| 4 | Bebidas | brasa-bebidas |

Deixe todas **ativas**.

## 2) Produtos (Catálogo → Produtos → Novo produto)
Preço normal e, quando houver, preço promocional (marque a oferta). "Destaque" = aparece em "Os favoritos".

| # | Nome | Categoria | Normal | Promoção | Destaque | Descrição |
|---|---|---|---|---|---|---|
| 1 | Brasa Clássico 180g | Burgers | 42,00 | 36,00 | Sim | Blend bovino de 180 g na brasa, queijo prato maturado, maionese da casa e pão brioche selado na manteiga. |
| 2 | Duplo Cheddar | Burgers | 49,00 | — | Não | Dois blends de 120 g, cheddar cremoso, bacon crocante e cebola caramelizada. |
| 3 | Burger Veggie | Burgers | 38,00 | — | Não | Hambúrguer de grão-de-bico e cogumelos, rúcula, tomate confit e maionese verde. |
| 4 | Combo Casal | Combos | 94,00 | 79,00 | Sim | 2 burgers clássicos, batata rústica grande e 2 refrigerantes lata. |
| 5 | Combo Solo | Combos | 59,00 | — | Não | 1 burger clássico, batata média e refrigerante lata. |
| 6 | Batata Rústica | Porções | 22,00 | 19,00 | Não | Batata com casca, alho e alecrim, acompanha maionese verde. |
| 7 | Onion Rings | Porções | 24,00 | — | Não | Anéis de cebola empanados e crocantes, com molho barbecue. |
| 8 | Cerveja Artesanal 355ml | Bebidas | 26,00 | — | Não | Pilsen artesanal gelada. |
| 9 | Refrigerante Lata | Bebidas | 7,00 | — | Não | Lata 350 ml, vários sabores. |

Slugs sugeridos: brasa-classico, brasa-duplo-cheddar, brasa-veggie, brasa-combo-casal, brasa-combo-solo,
brasa-batata-rustica, brasa-onion-rings, brasa-cerveja, brasa-refri.

## 3) Detalhes do produto (cartão "Detalhes do produto" no formulário)
Preencha para validar a tela cheia do produto:

- **Brasa Clássico 180g**
  - Ingredientes: Blend bovino, queijo prato, maionese da casa, alface, tomate, pão brioche, manteiga.
  - Rendimento: 1 burger (aprox. 320 g)
  - Alérgenos: Glúten, Leite, Ovos. Pode conter traços de: Mostarda.
  - Conservação: Consuma em até 30 minutos após receber, de preferência quente.
  - Ideias para presentear: Peça o combo casal com batata e bebidas para dividir.
- **Duplo Cheddar**: ingredientes (dois blends bovinos, cheddar, bacon, cebola caramelizada, pão brioche); alérgenos Glúten, Leite, Ovos.
- **Burger Veggie**: alérgenos Glúten, Soja; pode conter traços de Amendoim.
- **Combo Casal**: rendimento "Serve 2 pessoas".

Fotos: use 1 a 3 fotos adicionais no Brasa Clássico para ver a galeria deslizante.

## 4) O que conferir depois
Abra `/loja/brasa-burger/produtos` no celular: ofertas com selo e "Economize", controle de quantidade sob a foto, barra do rodapé só com itens, sacola com descontos e tela do produto com detalhes.
