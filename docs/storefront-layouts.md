# Layouts do cardápio por segmento

Cada estabelecimento tem um **segmento** (confeitaria, pizzaria, hamburgueria, açaí,
marmitaria, mercado, ...). O segmento define o layout da loja: formato dos produtos,
tipografia, textos e acabamento visual. As cores da marca continuam vindo do tema da
empresa (admin → identidade).

## Peças

| Arquivo | Papel |
|---|---|
| `storefront-layouts.js` | Registro de layouts (`AmanteigadosLayouts`): id, rótulo, frase, formato padrão, textos e selos fixos |
| `typography.css` | Tipografia única (Nunito) de todo o projeto: não existe fonte por empresa nem por segmento |
| `storefront-layouts.css` | Visual de cada segmento (`body[data-segmento="..."]`) e peças comuns (cartão da loja, galeria) |
| `store-hours.js` | Horário de atendimento e status aberto/fechado (fuso de Brasília) |
| `produtos.js` | Monta a loja usando o layout resolvido |
| `backend/src/empresa.js` | Valida e grava as opções do tema (`segmento`, `layout_cardapio`, `horario_funcionamento`, `status_loja_modo`, ...) |
| `backend/database/migrations/0013..0014` | Colunas em `tab_empresa_tema` |

## Formatos de produto

- `lista`: foto à esquerda, nome, descrição, unidade e preço
- `galeria`: 2 colunas (3 no tablet, 4 no desktop), foto grande
- `grade`: carrossel horizontal de cards

No admin, "Formato dos produtos" em **Automático** usa o formato padrão do segmento.
Escolher um formato manualmente vale só para aquela empresa.

## Criar um novo layout (novo segmento)

1. Em `storefront-layouts.js`, chame `register({ id: 'cafeteria', label: 'Cafeteria', tagline: '...',
   cardLayout: 'galeria', copy: { offers: '...', featured: '...',
   search: '...', menu: '...' }, highlights: ['...'] })`.
   O `id` usa apenas `a-z`, `0-9` e hífen (até 30 caracteres).
2. Em `storefront-layouts.css`, crie `body[data-segmento="cafeteria"] { ... }` com o que for
   específico (raios, tokens `--oferta`/`--oferta-bg`, tipografia, selos).
3. Pronto: o segmento aparece no admin automaticamente (a lista vem do registro) e o
   backend já aceita o id. Não precisa de migration.

O acabamento compartilhado (título com fio dourado) vale para todo
segmento diferente de `padrao`. Um segmento desconhecido cai no layout `padrao`.

## Horário e status

`tema.horario_funcionamento` guarda, por dia (`seg`..`dom`), uma lista de intervalos
`{ abre: "09:00", fecha: "18:00" }`. Se `fecha <= abre`, o intervalo termina no dia seguinte.
`tema.status_loja_modo`: `auto` (segue o horário), `aberto` ou `fechado` (força o status).
Sem horário e em `auto`, a loja não mostra status.

## Futuro

Parâmetros por empresa (cores de selo, ordem das seções, textos próprios) podem entrar em
`tab_empresa_tema` sem mudar o registro: `uiConfig()` em `produtos.js` já combina o layout do
segmento com as opções da empresa.
