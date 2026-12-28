// Builds the Rust core and leaves the .wasm where the web app imports it.
import { execFileSync } from 'node:child_process';
import { copyFileSync, statSync } from 'node:fs';

const cwd = new URL('../core/', import.meta.url);
const log = execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--message-format=json'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const file = log.split('\n').filter(Boolean).map(l => JSON.parse(l)).flatMap(m => m.filenames ?? []).find(f => f.endsWith('.wasm'));
const target = new URL('../src/core.wasm', import.meta.url);
copyFileSync(file, target);
console.log(`src/core.wasm: ${statSync(target).size} bytes`);
