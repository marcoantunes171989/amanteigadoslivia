# Painel: Meu estabelecimento

Tela única (menu Conteúdo > Meu estabelecimento) onde o dono da loja preenche e altera tudo:

| Seção | Campos |
|---|---|
| Identidade | logo (envio salva na hora), nome, slogan, "sobre a loja" |
| Aparência | cores com seletor e aviso de contraste, segmento, formato dos produtos, faixa de ofertas |
| Contato e redes | WhatsApp, telefone, e-mail, Instagram, Facebook, site |
| Endereço | CEP, rua, número, complemento, bairro, cidade, UF, referência, link do mapa |
| Atendimento | status, horários por dia, pedido mínimo, tempo de preparo, aviso de prazo |
| Entrega e pagamento | retirada/entrega, taxa, entrega grátis acima de, tempo, bairros, formas de pagamento |
| Dados internos | razão social, CNPJ, responsável, e-mail para avisos (nunca aparecem na loja) |

- Dados novos ficam em `public.tab_empresa_tema.perfil` (jsonb). Migration `0018` / script `scripts/supabase/09_empresa_perfil.sql`.
- Sem a coluna, o painel avisa e o restante do tema continua salvando.
- `/api/empresa` (loja pública) remove `perfil.interno`.
- Loja: menu > "Sobre a loja" (`store-about.js`); sacola usa retirada/entrega, taxa e formas de pagamento.
- A taxa de entrega é informativa (paga na entrega); não entra no total do pedido.
