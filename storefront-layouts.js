/* Registro de layouts por segmento do cardápio on-line.
   -----------------------------------------------------------------------
   Cada segmento (confeitaria, pizzaria, ...) tem um layout próprio, com textos,
   tipografia e formato de card pré-definidos. Para criar um novo layout:
     1. Chame AmanteigadosLayouts.register({ id: 'meu-segmento', ... }) abaixo
        (ou em outro arquivo carregado depois deste).
     2. Adicione o visual em storefront-layouts.css com body[data-segmento="meu-segmento"].
   O admin lista os segmentos a partir deste registro; o backend aceita qualquer
   id no formato a-z, 0-9 e hífen. Veja docs/storefront-layouts.md.

   Campos de um layout:
     id          identificador (= tema.segmento)
     label       nome exibido no admin
     tagline     frase curta sob o nome da loja
     cardLayout  'lista' | 'grade' (carrossel) | 'galeria' (2 colunas)
     copy        textos: ofertas, destaques, faixa de ofertas, busca, adicionar
     highlights  selos fixos do estabelecimento (ex.: "Produção artesanal")
*/
(function () {
  'use strict';

  const registry = new Map();

  const BASE_COPY = Object.freeze({
    offers: 'Em oferta',
    featured: 'Mais pedidos',
    bannerEyebrow: 'Ofertas da semana',
    search: 'Buscar no cardápio',
    add: 'Adicionar',
    menu: 'Cardápio',
  });

  function register(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z0-9-]{1,30}$/.test(def.id)) {
      throw new Error('layout inválido: id deve usar a-z, 0-9 e hífen');
    }
    registry.set(def.id, Object.freeze({
      label: def.id,
      tagline: '',
      cardLayout: 'lista',
      highlights: [],
      ...def,
      copy: Object.freeze({ ...BASE_COPY, ...(def.copy || {}) }),
    }));
  }

  function get(id) {
    return registry.get(String(id || '')) || registry.get('padrao');
  }

  function list() {
    return Array.from(registry.values()).map((def) => ({ id: def.id, label: def.label, cardLayout: def.cardLayout }));
  }

  /** Layout efetivo da loja: opção do admin (quando definida) vence o padrão do segmento. */
  function resolve(tema) {
    const def = get(tema?.segmento);
    const chosen = String(tema?.layout_cardapio || '').toLowerCase();
    const cardLayout = ['lista', 'grade', 'galeria'].includes(chosen) ? chosen : def.cardLayout;
    return { def, cardLayout, copy: def.copy };
  }

  /** Aplica o layout ao documento: atributos para o CSS (a tipografia é única, ver typography.css). */
  function apply(tema) {
    const { def, cardLayout } = resolve(tema);
    const body = document.body;
    if (!body) return resolve(tema);
    body.setAttribute('data-segmento', def.id);
    body.setAttribute('data-card-layout', cardLayout);
    document.documentElement.setAttribute('data-segmento', def.id);
    return resolve(tema);
  }

  register({
    id: 'padrao',
    label: 'Padrão (sem segmento)',
    cardLayout: 'lista',
  });

  register({
    id: 'confeitaria',
    label: 'Confeitaria e doces',
    tagline: 'Doces artesanais feitos com carinho',
    cardLayout: 'lista',
    copy: { offers: 'Em oferta', featured: 'Queridinhos da casa', bannerEyebrow: 'Ofertas da semana', search: 'Buscar doces e presentes', menu: 'Nossos doces' },
    highlights: ['Produção artesanal', 'Feito sob encomenda'],
  });

  register({
    id: 'pizzaria',
    label: 'Pizzaria',
    tagline: 'Massa fermentada e forno a lenha',
    cardLayout: 'lista',
    copy: { offers: 'Promoções do forno', featured: 'As mais pedidas', bannerEyebrow: 'Do forno para você', search: 'Buscar pizzas e bebidas', menu: 'Cardápio' },
    highlights: ['Massa artesanal', 'Ingredientes selecionados'],
  });

  register({
    id: 'hamburgueria',
    label: 'Hamburgueria',
    tagline: 'Blend artesanal, pão na chapa',
    cardLayout: 'lista',
    copy: { offers: 'Combos e promoções', featured: 'Os favoritos', bannerEyebrow: 'Combos da casa', search: 'Buscar lanches e combos', menu: 'Cardápio' },
    highlights: ['Blend artesanal', 'Feito na hora'],
  });

  register({
    id: 'acai',
    label: 'Açaí e sorvete',
    tagline: 'Cremoso, gelado e do seu jeito',
    cardLayout: 'galeria',
    copy: { offers: 'Promoções', featured: 'Mais pedidos', search: 'Buscar açaís e cremes', menu: 'Monte o seu' },
    highlights: ['Cremosidade de verdade'],
  });

  register({
    id: 'marmitaria',
    label: 'Marmitaria e refeições',
    tagline: 'Comida caseira todos os dias',
    cardLayout: 'lista',
    copy: { offers: 'Promoções do dia', featured: 'Pratos do dia', search: 'Buscar pratos', menu: 'Cardápio' },
    highlights: ['Tempero caseiro'],
  });

  register({
    id: 'mercado',
    label: 'Mercado e hortifruti',
    tagline: 'Fresquinho, direto para a sua casa',
    cardLayout: 'grade',
    copy: { offers: 'Ofertas da semana', featured: 'Mais comprados', search: 'Buscar produtos', menu: 'Departamentos' },
    highlights: ['Produtos selecionados'],
  });

  window.AmanteigadosLayouts = Object.freeze({ register, get, list, resolve, apply, BASE_COPY });

  // Qualquer página que carregue este arquivo (loja, sacola) aplica o layout assim que o tema chega.
  document.addEventListener('amanteigados:theme-ready', (event) => {
    apply(event.detail?.tema || {});
  });
  // Caso o tema tenha chegado antes deste arquivo (cache), aplica ao terminar de montar a página.
  document.addEventListener('DOMContentLoaded', () => {
    const theme = window.AmanteigadosStorefrontTheme;
    if (theme?.tema) apply(theme.tema);
  });
}());
