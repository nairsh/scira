import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const manifestPath = resolve(import.meta.dirname, '..', '.next', 'server', 'functions-config-manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

delete manifest.functions['/_middleware'];

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
