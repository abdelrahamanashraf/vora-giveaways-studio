import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

if (
  fs.existsSync('src/main.tsx') &&
  fs.existsSync('public/uploads/brand/vora-logo.png')
) {
  process.exit(0);
}

const repo = process.env.VORA_GIT_REPO || 'abdelrahamanashraf/vora-giveaways-studio';
const ref = process.env.VORA_GIT_REF || 'main';
const url = `https://codeload.github.com/${repo}/tar.gz/${ref}`;

console.log(`[prebuild] Hydrating repository source from ${url} ...`);
const res = await fetch(url);
if (!res.ok) {
  throw new Error(`Failed to fetch repository archive (${res.status})`);
}
const buf = Buffer.from(await res.arrayBuffer());
const stamp = Date.now();
const tmpTar = path.join('/tmp', `vora-src-${stamp}.tar.gz`);
const tmpDir = path.join('/tmp', `vora-extract-${stamp}`);
fs.mkdirSync(tmpDir, { recursive: true });
fs.writeFileSync(tmpTar, buf);

execFileSync('tar', ['-xzf', tmpTar, '-C', tmpDir, '--strip-components=1'], {
  stdio: 'inherit',
});
fs.cpSync(tmpDir, process.cwd(), { recursive: true, force: false });
fs.rmSync(tmpTar, { force: true });
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('[prebuild] Assets hydrated.');
