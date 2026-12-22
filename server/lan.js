// npm start: serves the built game and its rooms to every phone and PC on this network
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { addresses, attach } from './node.js';

const root = normalize(fileURLToPath(new URL('../dist', import.meta.url)));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
if (!existsSync(join(root, 'index.html'))) { console.error('dist folder missing. Run: npm run build'); process.exit(1); }

const server = http.createServer((req, res) => {
  let path; try { path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { res.writeHead(400).end(); return; }
  if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
  if (existsSync(path) && statSync(path).isDirectory() && existsSync(join(path, 'index.html'))) path = join(path, 'index.html'); // /admin/
  // page links like /play or /admin/players are the app itself: send its page, it shows the right screen
  if (!existsSync(path) || statSync(path).isDirectory()) { if (extname(path)) { res.writeHead(404).end(); return; } path = join(root, path.startsWith(join(root, 'admin')) ? 'admin/index.html' : 'index.html'); }
  res.writeHead(200, { 'content-type': TYPE[extname(path)] || 'application/octet-stream', 'cache-control': /[\\/](assets|fonts)[\\/]/.test(path) ? 'public,max-age=31536000' : /[\\/]chars[\\/]/.test(path) ? 'public,max-age=86400' : 'no-cache' });
  createReadStream(path).pipe(res);
});
let port = +process.env.PORT || 5173;
server.on('error', e => { if (e.code === 'EADDRINUSE') server.listen(++port, '0.0.0.0'); else throw e; });
server.on('listening', () => {
  console.log(`\n  RUNO is running\n\n  This computer:            http://localhost:${port}`);
  addresses(port).forEach(a => console.log(`  Same Wi-Fi or hotspot:    ${a}`));
  console.log('\n  Close this window to stop.\n');
  if (process.argv.includes('--open')) exec(`start http://localhost:${port}`);
});
attach(server); server.listen(port, '0.0.0.0');
