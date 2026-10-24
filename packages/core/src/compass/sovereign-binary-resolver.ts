/**
 * @file sovereign-binary-resolver.ts
 * Resolves sovereign Rust binaries (rg, fd) from system PATH or local editor installations.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const cachedBinaries = new Map<string, string | null>();

export function resolveSovereignBinary(tool: 'rg' | 'fd'): string | null {
  if (cachedBinaries.has(tool)) {
    return cachedBinaries.get(tool) ?? null;
  }

  // 1. Try PATH
  try {
    execFileSync(tool, ['--version'], { stdio: 'ignore', shell: false });
    cachedBinaries.set(tool, tool);
    return tool;
  } catch {}

  // 2. Windows specific fallbacks (e.g. VS Code bundled ripgrep)
  if (process.platform === 'win32') {
    if (tool === 'rg') {
      const vsCodeBase = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code');
      if (fs.existsSync(vsCodeBase)) {
        try {
          const entries = fs.readdirSync(vsCodeBase);
          for (const e of entries) {
            const cand = path.join(
              vsCodeBase,
              e,
              'resources',
              'app',
              'node_modules.asar.unpacked',
              '@vscode',
              'ripgrep-universal',
              'bin',
              'win32-x64',
              'rg.exe'
            );
            if (fs.existsSync(cand)) {
              try {
                execFileSync(cand, ['--version'], { stdio: 'ignore', shell: false });
                cachedBinaries.set(tool, cand);
                return cand;
              } catch {}
            }
          }
        } catch {}
      }
    }
  }

  cachedBinaries.set(tool, null);
  return null;
}
