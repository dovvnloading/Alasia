#!/usr/bin/env node
import { cp, lstat, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destination = join(root, 'dist');
const staging = join(root, `.dist-build-${process.pid}`);
const entries = ['index.html', '.nojekyll', 'LICENSE', 'game', 'studies'];
const required = ['game/main.js', 'game/vendor/three.module.js', 'game/vendor/three.core.min.js', 'game/vendor/THREE-LICENSE.txt'];

async function inspect(path) {
  const info = await lstat(path);
  if (info.isSymbolicLink()) throw new Error(`Static builds cannot contain symlinks: ${path}`);
  if (info.isDirectory()) {
    let files = 0;
    let bytes = 0;
    for (const child of await readdir(path)) {
      const size = await inspect(join(path, child));
      files += size.files;
      bytes += size.bytes;
    }
    return { files, bytes };
  }
  if (!info.isFile()) throw new Error(`Unsupported build entry: ${path}`);
  return { files: 1, bytes: info.size };
}

try {
  for (const path of required) {
    if (!(await stat(join(root, path))).isFile()) throw new Error(`Missing required application file: ${path}`);
  }
  await mkdir(staging, { recursive: true });
  let files = 0;
  let bytes = 0;
  for (const entry of entries) {
    const source = join(root, entry);
    const size = await inspect(source);
    files += size.files;
    bytes += size.bytes;
    await cp(source, join(staging, entry), { recursive: true });
  }
  await rm(destination, { recursive: true, force: true });
  await rename(staging, destination);
  console.log(`Built dist: ${files} files, ${(bytes / 1024 / 1024).toFixed(2)} MiB.`);
  console.log('Preview with: npm run dev -- --dir dist');
} catch (error) {
  await rm(staging, { recursive: true, force: true });
  console.error(`Build failed: ${error.message}`);
  process.exitCode = 1;
}
