import type { APIRoute } from 'astro';
import { PAGINAS } from '../sitio.ts';

export const GET: APIRoute = ({ site }) => {
  const abs = (x: string): string => new URL(x, site).href;
  const filas = PAGINAS.flatMap(({ es, en, fecha }) =>
    [es, en].map((u) => `<url><loc>${abs(u)}</loc><lastmod>${fecha}</lastmod><xhtml:link rel="alternate" hreflang="es" href="${abs(es)}"/><xhtml:link rel="alternate" hreflang="en" href="${abs(en)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${abs(en)}"/></url>`),
  );
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${filas.join('\n')}\n</urlset>\n`, { headers: { 'content-type': 'application/xml' } });
};
