-- 0017 Sem logo padrao no projeto: a logo da loja vem so do que foi enviado no admin.
-- Idempotente. Rode no SQL Editor (HOMOLOG primeiro).

ALTER TABLE public.tab_empresa_tema ALTER COLUMN logo_topo_url SET DEFAULT '';
ALTER TABLE public.tab_empresa_tema ALTER COLUMN logo_favicon_url SET DEFAULT '';

-- Limpa so os caminhos da logo antiga que foi removida do projeto (nao mexe em logos enviadas pelo admin).
UPDATE public.tab_empresa_tema
   SET logo_topo_url = '', data_atualizacao = now()
 WHERE logo_topo_url IN ('assets/brand/logo-topo.jpeg', '/assets/brand/logo-topo.jpeg', 'assets/logo.jpg');

UPDATE public.tab_empresa_tema
   SET logo_favicon_url = '', data_atualizacao = now()
 WHERE logo_favicon_url IN ('assets/brand/logo-topo.jpeg', '/assets/brand/logo-topo.jpeg', 'assets/logo.jpg');
