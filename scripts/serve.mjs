#!/usr/bin/env node
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let directory = process.env.SERVE_DIR ?? '.';
let port = Number(process.env.PORT ?? 4173);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir' && args[i + 1]) directory = args[++i];
  else if (args[i] === '--port' && args[i + 1]) port = Number(args[++i]);
  else throw new Error('Usage: node scripts/serve.mjs [--dir dist] [--port 4173]');
}
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.');
const root = await realpath(resolve(projectRoot, directory));
if (!(await stat(root)).isDirectory()) throw new Error('The serving directory must be a directory.');

const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'], ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'], ['.webp', 'image/webp'], ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'], ['.woff2', 'font/woff2'], ['.ttf', 'font/ttf'], ['.otf', 'font/otf'],
  ['.wav', 'audio/wav'], ['.mp3', 'audio/mpeg'], ['.ogg', 'audio/ogg'],
  ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/plain; charset=utf-8'], ['.wasm', 'application/wasm'],
]);

function insideRoot(path) {
  const fromRoot = relative(root, path);
  return fromRoot === '' || (!isAbsolute(fromRoot) && fromRoot !== '..' && !fromRoot.startsWith(`..${sep}`));
}

function respond(res, status, text, method) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(method === 'HEAD' ? undefined : text);
}

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    respond(res, 405, 'Method not allowed.\n', req.method);
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const parts = pathname.split(/[\\/]/);
    if (pathname.includes('\0') || parts.some(part => part === '..' || (part.startsWith('.') && part !== '.nojekyll'))) {
      respond(res, 404, 'Not found.\n', req.method);
      return;
    }
    let filename = resolve(root, `.${pathname}`);
    if (!insideRoot(filename)) {
      respond(res, 404, 'Not found.\n', req.method);
      return;
    }
    let info = await stat(filename);
    if (info.isDirectory()) {
      filename = resolve(filename, 'index.html');
      info = await stat(filename);
    }
    filename = await realpath(filename);
    if (!info.isFile() || !insideRoot(filename)) {
      respond(res, 404, 'Not found.\n', req.method);
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime.get(extname(filename).toLowerCase()) ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(filename).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    respond(res, error instanceof URIError ? 400 : 404, error instanceof URIError ? 'Bad request.\n' : 'Not found.\n', req.method);
  }
});

server.on('error', error => {
  console.error(`Could not start Alasia: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, '0.0.0.0', () => {
  console.log(`Alasia is ready at http://localhost:${server.address().port}/`);
  console.log(`Serving ${relative(projectRoot, root) || 'the project root'}. Press Ctrl+C to stop.`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
