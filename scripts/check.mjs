#!/usr/bin/env node
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extensions = new Set(['.js', '.mjs', '.cjs']);
async function sourceFiles(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'vendor' || entry.name === 'node_modules') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await sourceFiles(path));
    else if (entry.isFile() && extensions.has(extname(path))) result.push(path);
  }
  return result;
}

const files = (await Promise.all(['game', 'tests', 'scripts', 'studies'].map(name => sourceFiles(join(root, name))))).flat().sort();
let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0 || result.error) {
    failures++;
    console.error(`Syntax check failed: ${relative(root, file)}`);
    console.error(result.stderr || result.error?.message || 'Node could not check this file.');
  }
}
console.log(`${files.length} JavaScript source files checked; ${failures} failure${failures === 1 ? '' : 's'}.`);
if (failures) process.exitCode = 1;
