import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('controle de quantidade premium sob a foto, na largura dela', () => {
  const css = read('storefront-premium.css');
  assert.match(css, /--thumb:\s*clamp\(/, 'largura da foto acompanha a tela');
  assert.match(css, /\.product-card__side \{[^}]*flex-direction:\s*column/, 'controle abaixo da foto');
  assert.match(css, /\.qty-add--wide/, 'botão Adicionar na largura da foto');
  assert.match(css, /body\.app-storefront \.qty-ctrl \{[^}]*border: 1px solid var\(--dourado\)/, 'pílula com fio dourado');
  assert.doesNotMatch(css, /\.product-card__side \.qty-(add|ctrl)[^{]*\{[^}]*position:\s*absolute/, 'sem controle flutuando sobre a foto');
  const js = read('produtos.js');
  assert.match(js, /createQtyControl\(product, \{ wide: true \}\)/, 'lista usa o controle largo');
  assert.match(js, /plus\.disabled = max !== null/, 'limite máximo desabilita o +');
});

test('carrinho só pela barra do rodapé: sem ícone no topo e barra só com itens', () => {
  assert.doesNotMatch(read('produtos.html'), /app-header__cart/);
  assert.doesNotMatch(read('acompanhar.html'), /app-header__cart/);
  assert.match(read('produtos.js'), /els\.orderBar\.hidden = empty/);
});

test('scripts SQL do Supabase: migrations, loja de teste e validação', () => {
  const all = read('scripts/supabase/01_migrations_0013_a_0017.sql');
  const pending = read('scripts/supabase/02_migrations_pendentes_0015_0016_0017.sql');
  for (const name of [
    '0013_tema_cardapio_segmento',
    '0014_tema_horario_layout_segmento',
    '0015_tema_banner_texto',
    '0016_produto_detalhe',
    '0017_tema_logo_padrao_vazio',
  ]) {
    assert.ok(all.includes(name), `01 inclui ${name}`);
  }
  assert.ok(!pending.includes('0013_tema') && !pending.includes('0014_tema'), '02 só tem as pendentes');
  assert.ok(pending.includes('0015_tema_banner_texto'));
  const seed = read('scripts/supabase/03_loja_hamburgueria_brasa_burger.sql');
  assert.ok(seed.includes("segmento = 'hamburgueria'"));
  assert.ok(seed.includes("'brasa-burger'"));
  assert.ok(seed.includes('EXCEPTION WHEN insufficient_privilege'), 'avisa quando não pode gravar em app.*');
  assert.ok(seed.includes('ON CONFLICT'), 'idempotente');
  const validation = read('scripts/supabase/04_validacao.sql').replace(/--[^\n]*/g, '');
  assert.doesNotMatch(validation, /\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/i, 'validação é somente leitura');
});

test('produto sem foto usa imagem neutra embutida (sem caminho relativo que quebra em /loja/{slug})', () => {
  for (const file of ['produtos.js', 'carrinho.js']) {
    const js = read(file);
    assert.ok(!js.includes("'assets/demo-products/tradicional.svg'"), `${file}: sem imagem relativa`);
    assert.ok(js.includes('FALLBACK_IMG'), `${file}: usa a imagem neutra`);
  }
});
