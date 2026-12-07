const base = 'https://amanteigadoslivia.vercel.app';

async function check(slug) {
  const res = await fetch(`${base}/api/empresa?slug=${slug}`);
  const json = await res.json();
  return json?.empresa?.slug === slug ? json : null;
}

for (let i = 1; i <= 36; i += 1) {
  const aurora = await check('doce-aurora');
  const norte = await check('padaria-norte');
  if (aurora && norte) {
    console.log('FOUND', JSON.stringify({
      aurora: { slug: aurora.empresa.slug, cor: aurora.tema.cor_primaria },
      norte: { slug: norte.empresa.slug, cor: norte.tema.cor_primaria },
    }));
    process.exit(0);
  }
  console.log(`try ${i}: waiting`);
  await new Promise((r) => setTimeout(r, 5000));
}
console.log('NOT_YET');
process.exit(2);
