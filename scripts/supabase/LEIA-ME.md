# Scripts para o SQL Editor do Supabase

Todos são SQL puro: abra o **SQL Editor** do projeto certo, crie uma **query nova**, cole o arquivo inteiro e execute.
Todos são idempotentes (podem ser executados mais de uma vez).

> Confira o nome do projeto no topo do Supabase antes de executar. Ordem de segurança:
> **HOMOLOG primeiro** (`amanteigados-livia-homolog`), produção só depois de validar.

| Ordem | Arquivo | Para quê |
|---|---|---|
| 1 | `01_migrations_0013_a_0017.sql` | Banco novo (ex.: homolog): cria tudo do tema, horário, banner, detalhes do produto e logo vazia |
| 1 | `02_migrations_pendentes_0015_0016_0017.sql` | Banco que já recebeu a 0013 e a 0014 (como a produção): aplica só o que falta |
| 2 | `03_loja_hamburgueria_brasa_burger.sql` | Cadastra a loja de teste Brasa Burger (segmento hamburgueria) |
| 3 | `04_validacao.sql` | Somente leitura: confere colunas, tabelas, constraints, logo antiga e a Brasa Burger |
| 4 | `05_permissao_e_detalhes_brasa_burger.sql` | Concede ao role do app acesso a `tab_produto_detalhe` (corrige "aplique a migration 0016" no admin) e grava os detalhes dos produtos da Brasa Burger pelo slug |
| 5 | `06_diagnostico_permissao_detalhes.sql` | Se o 05 não resolver: confirma o banco, concede acesso ao role do app lendo o catálogo do Postgres e mostra quem pode gravar |
| 6 | `07_grant_amanteigados_prod_app.sql` | GRANT direto ao role do app (não bastou: o bloqueio era o RLS) |
| 7 | `08_rls_detalhes_politica_do_app.sql` | **Corrige o erro de RLS**: mantém o RLS ligado, cria a política do role do app, fecha anon/authenticated e grava os detalhes da Brasa Burger |
| 8 | `09_empresa_perfil.sql` | Coluna `perfil` do estabelecimento (contato, endereço, entrega, pagamento) |

Use **01 ou 02**, não os dois.

## Observações
- **Brasa Burger:** o tema, os horários e a faixa de ofertas são criados em `public`. Categorias, produtos e preços ficam em `app`; se o editor do
  Supabase não tiver permissão de escrita em `app`, o script avisa com um `NOTICE` e a loja fica sem produtos. Nesse caso cadastre os produtos pelo
  painel admin da loja (ou use `scripts\cadastrar-loja-hamburgueria.ps1` com a conexão do role do app).
- **Acesso à loja:** `/loja/brasa-burger/produtos` (ex.: `https://cardapio.pedidoprime.com.br/loja/brasa-burger/produtos`).
- **Logo:** a loja nasce sem logo (aparecem as iniciais "BB"). Envie a logo no admin, em Branding.
- Os scripts `.ps1` da pasta `scripts` continuam disponíveis, mas não são necessários para o Supabase.
