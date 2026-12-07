import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

const PAGES = ['produtos.html', 'carrinho.html', 'acompanhar.html', 'admin.html', 'landing.html', 'pedido-prime.html', 'index.html'];

test('toda página bloqueia zoom no viewport', () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /maximum-scale=1/, `${page}: maximum-scale=1`);
    assert.match(html, /user-scalable=no/, `${page}: user-scalable=no`);
  }
});

test('páginas interativas carregam no-zoom.js e typography.css', () => {
  for (const page of ['produtos.html', 'carrinho.html', 'acompanhar.html', 'admin.html', 'landing.html', 'pedido-prime.html']) {
    const html = read(page);
    assert.match(html, /no-zoom\.js/, `${page}: no-zoom.js`);
    assert.match(html, /typography\.css/, `${page}: typography.css`);
  }
});

test('tipografia única: Nunito em todo o projeto, sem Inter/Fraunces', () => {
  assert.match(read('typography.css'), /--font-sans:\s*"Nunito"/);
  for (const file of ['storefront.css', 'admin.css', 'styles.css']) {
    const css = read(file);
    assert.doesNotMatch(css, /--(sans|serif):\s*"(Inter|Fraunces)"/, `${file}: sem fonte própria`);
    assert.match(css, /--sans:\s*var\(--font-sans/, `${file}: usa a fonte única`);
  }
  assert.doesNotMatch(read('admin.html'), /Fraunces|family=Inter/);
  assert.doesNotMatch(read('storefront-theme.js'), /fonte_titulo|fonte_corpo|googleFontsHref/);
  assert.doesNotMatch(read('storefront-layouts.js'), /titleFont|fonts\.googleapis/);
});

test('não há logo padrão no projeto', () => {
  assert.equal(existsSync(new URL('../../assets/brand/logo-topo.jpeg', import.meta.url)), false);
  assert.equal(existsSync(new URL('../../assets/logo.jpg', import.meta.url)), false);
  for (const file of ['produtos.html', 'carrinho.html', 'acompanhar.html', 'admin.html', 'storefront-theme.js', 'sw.js', 'manifest.webmanifest']) {
    assert.doesNotMatch(read(file), /logo-topo\.jpeg|assets\/logo\.jpg/, `${file}: sem referência à logo inicial`);
  }
});

test('catálogo tem busca só pelo nome e categorias que seguem a rolagem', () => {
  assert.match(read('produtos.html'), /id="catalogSearch"/);
  const js = read('produtos.js');
  assert.match(js, /normalizeText\(p\.name\)/, 'busca usa só o nome');
  assert.doesNotMatch(js, /normalizeText\(descriptionOf/, 'busca não usa a descrição');
  assert.match(js, /updateCategoryFromScroll/);
  assert.match(js, /bindScrollSpy/);
});

test('layout premium: faixa de ofertas, detalhe em tela cheia e sacola', () => {
  assert.match(read('produtos.html'), /id="promoBanner"/);
  assert.match(read('produtos.js'), /Combina com/);
  assert.match(read('carrinho.html'), /Complete seu pedido/);
  assert.match(read('carrinho.js'), /Descontos de oferta|cartDiscountRow/);
  assert.match(read('storefront-premium.css'), /data-segmento="hamburgueria"/);
});

test('carrinho mostra a economia em texto pequeno', () => {
  assert.match(read('carrinho.html'), /id="cartSavings"/);
  assert.match(read('carrinho.js'), /Você economizou/);
});

test('rodapé fixo: a barra da sacola fica colada na base, sem flutuar', () => {
  const css = read('storefront-premium.css');
  const bar = css.match(/\.order-bar \{[^}]*\}/)?.[0] || '';
  assert.match(bar, /position:\s*fixed/);
  assert.match(bar, /bottom:\s*0;/);
  assert.match(bar, /width:\s*min\(100%/);
  assert.doesNotMatch(bar, /bottom:\s*calc\(0\.6rem/, 'sem margem inferior flutuante');
});
