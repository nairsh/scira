import { cp, lstat, mkdir, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');
const openNext = resolve(root, '.open-next');

await rm(output, { recursive: true, force: true });
await mkdir(resolve(output, 'server'), { recursive: true });
await cp(openNext, resolve(output, 'server'), {
  recursive: true,
  dereference: true,
  filter: async (source) => {
    if (!(await lstat(source)).isSymbolicLink()) return true;

    try {
      await stat(source);
      return true;
    } catch {
      return false;
    }
  },
});
await cp(resolve(openNext, 'worker.js'), resolve(output, 'server', 'index.js'));
await cp(resolve(openNext, 'assets'), resolve(output, 'assets'), { recursive: true });
