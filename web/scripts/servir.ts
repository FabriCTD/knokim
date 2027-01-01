import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve } from 'node:path';

const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain', '.xml': 'text/xml' };

export function servir(carpeta: string, puerto: number): Promise<Server> {
  const raiz = resolve(carpeta);
  const s = createServer((q, r) => {
    let f = join(raiz, decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!f.startsWith(raiz) || !existsSync(f)) return void r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream' });
    createReadStream(f).pipe(r);
  });
  return new Promise((ok) => s.listen(puerto, '127.0.0.1', () => ok(s)));
}
