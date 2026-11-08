import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DifferentialEngine } from '../src/differential/DifferentialEngine.js';
import { BabelAstScannerAdapter } from '../src/differential/adapters/BabelAstScannerAdapter.js';
import { DtsAstIntrospectorAdapter } from '../src/differential/adapters/DtsAstIntrospectorAdapter.js';

// oRPC and Hono put most of their API behind sub-paths (`@orpc/server/fetch`, `hono/cors`);
// a differential that reads only the main entry cannot see what is used from them.
describe('capability differential across package sub-paths', () => {
  let root: string;
  const write = (rel: string, body: string) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'caps-subpaths-'));
    write('package.json', JSON.stringify({ name: 'consumer' }));
    const pkg = 'node_modules/mock-sub-kit';
    write(
      `${pkg}/package.json`,
      JSON.stringify({
        name: 'mock-sub-kit',
        version: '5.0.0',
        exports: {
          '.': { types: './dist/index.d.ts', default: './dist/index.js' },
          './cors': { types: './dist/cors/index.d.ts', default: './dist/cors/index.js' },
          // No types condition: the declarations sit beside the JS.
          './plugins': { import: './dist/plugins.js', default: './dist/plugins.js' },
          './missing': { types: './dist/missing.d.ts', default: './dist/missing.js' },
          './*': './dist/*.js',
        },
      }),
    );
    write(`${pkg}/dist/index.d.ts`, 'export declare class Root {}\n');
    write(`${pkg}/dist/cors/index.d.ts`, 'export declare function cors(): void;\nexport type CorsOptions = { origin: string };\n');
    write(`${pkg}/dist/plugins.d.ts`, "export * from './plugins/timeout.ts';\n");
    write(
      `${pkg}/dist/plugins/timeout.d.ts`,
      'export declare class TimeoutPlugin {}\nexport declare function unusedHelper(): void;\n',
    );
    write(
      'src/app.ts',
      [
        "import { Root } from 'mock-sub-kit';",
        "import { cors } from 'mock-sub-kit/cors';",
        "import { TimeoutPlugin } from 'mock-sub-kit/plugins';",
        'new Root(); cors(); new TimeoutPlugin();',
      ].join('\n'),
    );
  });

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('declares and counts names exported from every sub-path, and reports what it could not read', async () => {
    const engine = new DifferentialEngine({
      introspector: new DtsAstIntrospectorAdapter(),
      scanner: new BabelAstScannerAdapter(),
    });
    const diff = await engine.evaluatePackage('mock-sub-kit', {
      packageDir: path.join(root, 'node_modules/mock-sub-kit'),
      sourceFiles: [path.join(root, 'src/app.ts')],
      projectRoot: root,
    });

    const active = diff.activeCapabilities.map((c) => c.name);
    const unused = diff.unusedCapabilities.map((c) => c.name);
    expect(active).toEqual(expect.arrayContaining(['Root', 'cors', 'TimeoutPlugin', './cors', './plugins']));
    expect(unused).toContain('unusedHelper');
    // Type-only names are not capabilities here, as for the main entry.
    expect([...active, ...unused]).not.toContain('CorsOptions');
    expect(diff.activeCapabilities.find((c) => c.name === 'cors')?.subpath).toBe('./cors');
    expect(diff.unreadSubpaths).toEqual(['./*', './missing']);
  });
});
