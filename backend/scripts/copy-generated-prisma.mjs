import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Guarantees `dist/generated/prisma` exists before the server runs.
 *
 * `nest-cli.json` already copies the generated client as a build asset, but
 * that rule is easy to lose (it was previously pointed at `dist/src`) and a
 * missing client only shows up at runtime as MODULE_NOT_FOUND, after the
 * container has started. Copying explicitly makes the build fail here instead,
 * and replaces any stale files left in dist rather than merging into them.
 */
const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(backendDir, 'src/generated/prisma');
const destination = resolve(backendDir, 'dist/generated/prisma');

if (!existsSync(source)) {
  console.error(
    `[copy-generated-prisma] ${source} does not exist. ` +
      'Run `npx prisma generate` before building.',
  );
  process.exit(1);
}

rmSync(destination, { recursive: true, force: true });
cpSync(source, destination, { recursive: true });
console.log('[copy-generated-prisma] copied Prisma client into dist/generated/prisma');
