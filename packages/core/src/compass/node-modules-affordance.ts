/**
 * @file node-modules-affordance.ts
 * Local node_modules Affordance & Code Graph Extraction Engine.
 *
 * Allows AI agents to directly ground themselves on physically installed packages:
 *   - Resolves package root in node_modules (handling pnpm symlinks and virtual store)
 *   - Extracts installed version from package.json
 *   - Scans .d.ts declaration files to extract exported functions, hooks, and components
 *   - Scans README / examples for real code usage patterns
 *   - Produces a grounded AgentAffordanceCard preventing hallucinated Major-N APIs.
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { PhysicalCapabilityEngine } from '../capabilities/node-modules-inspector.js';

export interface ExportedSymbolAffordance {
  name: string;
  kind: 'function' | 'hook' | 'component' | 'type' | 'const' | 'unknown';
  signature?: string;
}

export interface AgentAffordanceCard {
  packageName: string;
  installedVersion: string;
  packagePath: string;
  typesEntrypoint: string | null;
  exportedSymbolsCount: number;
  exportedHooks: string[];
  exportedComponents: string[];
  exportedFunctions: string[];
  exportedTypes: string[];
  usageSnippet: string | null;
  preflightInstruction: string;
  /** What the export walk actually read, so a short list is never mistaken for the whole API. */
  coverage: ExportCoverage;
}

export interface ExportCoverage {
  filesFollowed: number;
  unread: { from: string; specifier: string; reason: string }[];
}

type ExportKind = 'type' | 'value';

const DECLARATION = /export\s+(?:declare\s+)?(?:abstract\s+)?(const|let|var|function|class|type|interface|enum|namespace|module)\s+([A-Za-z0-9_$]+)/g;
const NAMED_LIST = /export\s+(type\s+)?\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/g;
const STAR = /export\s+\*\s+(?:as\s+([A-Za-z0-9_$]+)\s+)?from\s*['"]([^'"]+)['"]/g;

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function resolveDeclarationFile(fromFile: string, specifier: string): string | null {
  // Declarations may name their siblings by the source extension (`./a.js`, `./a.ts`, `./a.mts`).
  const base = path.resolve(path.dirname(fromFile), specifier.replace(/\.(?:[mc]?[jt]s|[jt]sx)$/, ''));
  const candidates = [`${base}.d.ts`, `${base}.d.mts`, `${base}.d.cts`, path.join(base, 'index.d.ts'), path.join(base, 'index.d.mts')];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}

/**
 * Collects a declaration entry's exported names the way TypeScript resolves them: `export *`
 * is followed through any depth (never re-exporting a default), `export { a as b } from` yields
 * `b` without reading its source, and every re-export that could not be read is reported.
 */
export function collectExports(entry: string): { names: Map<string, ExportKind>; coverage: ExportCoverage } {
  const names = new Map<string, ExportKind>();
  const visited = new Set<string>();
  const unread: ExportCoverage['unread'] = [];
  const add = (name: string, kind: ExportKind) => {
    if (name && name !== 'default' && !names.has(name)) names.set(name, kind);
  };

  const walk = (file: string) => {
    if (visited.has(file)) return;
    visited.add(file);
    const source = stripComments(fs.readFileSync(file, 'utf-8'));

    for (const [, kind, name] of source.matchAll(DECLARATION)) {
      if (name) add(name, kind === 'type' || kind === 'interface' ? 'type' : 'value');
    }
    for (const [, typeOnly, list] of source.matchAll(NAMED_LIST)) {
      for (const raw of list?.split(',') ?? []) {
        const inlineType = /^\s*type\s+/.test(raw);
        const parts = raw.replace(/^\s*type\s+/, '').trim().split(/\s+as\s+/);
        add((parts[1] ?? parts[0] ?? '').trim(), typeOnly || inlineType ? 'type' : 'value');
      }
    }
    for (const [, namespace, specifier] of source.matchAll(STAR)) {
      if (!specifier) continue;
      if (namespace) {
        add(namespace, 'value');
        continue;
      }
      if (!specifier.startsWith('.')) {
        unread.push({ from: file, specifier, reason: 'external package not followed' });
        continue;
      }
      const target = resolveDeclarationFile(file, specifier);
      if (target) walk(target);
      else unread.push({ from: file, specifier, reason: 'declaration file not found' });
    }
  };

  walk(entry);
  return { names, coverage: { filesFollowed: visited.size, unread } };
}

// Specifiers come from third-party declaration files and the preflight text goes into an agent's
// prompt, so only names shaped like module specifiers are quoted; anything else is counted.
const MODULE_SPECIFIER = /^[@A-Za-z0-9._/-]{1,100}$/;

function describeUnread(unread: ExportCoverage['unread']): string {
  const shown = unread.map((u) => u.specifier).filter((s) => MODULE_SPECIFIER.test(s));
  const withheld = unread.length - shown.length;
  return [shown.length > 0 ? `unread: ${shown.join(', ')}` : '', withheld > 0 ? `${withheld} withheld, not module names` : '']
    .filter(Boolean)
    .join('; ');
}

/** The declaration file a `package.json#exports` entry points to, through any nesting of conditions. */
export function typesFromExportsEntry(entry: unknown): string | null {
  if (typeof entry === 'string') return /\.d\.[mc]?ts$/.test(entry) ? entry : null;
  if (!entry || typeof entry !== 'object') return null;
  const conditions = entry as Record<string, unknown>;
  if (typeof conditions.types === 'string') return conditions.types;
  for (const key of ['import', 'require', 'node', 'default']) {
    const found = typesFromExportsEntry(conditions[key]);
    if (found) return found;
  }
  return null;
}

export class NodeModulesAffordanceEngine {
  constructor(private readonly projectRoot: string = process.cwd()) {}

  /**
   * Resolves the real directory of an installed package in node_modules
   */
  public resolvePackageDir(packageName: string): string | null {
    // 1. Module resolution via createRequire at project root
    try {
      const rootPkg = path.resolve(this.projectRoot, 'package.json');
      if (fs.existsSync(rootPkg)) {
        const req = createRequire(rootPkg);
        const resolved = req.resolve(`${packageName}/package.json`);
        return path.dirname(resolved);
      }
    } catch {}

    // 2. Direct node_modules check
    const directPath = path.resolve(this.projectRoot, 'node_modules', packageName);
    if (fs.existsSync(directPath)) {
      try {
        return fs.realpathSync(directPath);
      } catch {
        return directPath;
      }
    }

    // 3. Search monorepo subpackages (packages/*, apps/*)
    for (const sub of ['packages', 'apps', 'modules']) {
      const subDir = path.resolve(this.projectRoot, sub);
      if (fs.existsSync(subDir) && fs.statSync(subDir).isDirectory()) {
        try {
          for (const entry of fs.readdirSync(subDir)) {
            const subPkg = path.resolve(subDir, entry, 'package.json');
            if (fs.existsSync(subPkg)) {
              try {
                const req = createRequire(subPkg);
                const resolved = req.resolve(`${packageName}/package.json`);
                return path.dirname(resolved);
              } catch {}
            }
          }
        } catch {}
      }
    }

    // 4. Check parent directories for monorepo roots
    let current = this.projectRoot;
    for (let i = 0; i < 4; i++) {
      const parentNodeModules = path.resolve(current, 'node_modules', packageName);
      if (fs.existsSync(parentNodeModules)) {
        try {
          return fs.realpathSync(parentNodeModules);
        } catch {
          return parentNodeModules;
        }
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }

    return null;
  }

  /**
   * Generates a grounded affordance card for an installed package
   */
  public generateAffordance(packageName: string): AgentAffordanceCard {
    const pkgDir = this.resolvePackageDir(packageName);

    if (!pkgDir || !fs.existsSync(pkgDir)) {
      throw new Error(`Package '${packageName}' is not installed in node_modules at ${this.projectRoot}`);
    }

    const pkgJsonPath = path.join(pkgDir, 'package.json');
    let installedVersion = 'unknown';
    let typesPath: string | null = null;

    if (fs.existsSync(pkgJsonPath)) {
      try {
        const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
        installedVersion = pkgJson.version ?? 'unknown';

        if (pkgJson.types) {
          typesPath = path.resolve(pkgDir, pkgJson.types);
        } else if (pkgJson.typings) {
          typesPath = path.resolve(pkgDir, pkgJson.typings);
        } else {
          const fromExports = typesFromExportsEntry(pkgJson.exports?.['.']);
          if (fromExports) typesPath = path.resolve(pkgDir, fromExports);
        }
      } catch {
        // Fallback
      }
    }

    // Default types entrypoint fallback
    if (!typesPath || !fs.existsSync(typesPath)) {
      const candidateIndex = path.join(pkgDir, 'index.d.ts');
      const candidateDist = path.join(pkgDir, 'dist', 'index.d.ts');
      const candidateLib = path.join(pkgDir, 'lib', 'typescript', 'index.d.ts');

      if (fs.existsSync(candidateIndex)) typesPath = candidateIndex;
      else if (fs.existsSync(candidateDist)) typesPath = candidateDist;
      else if (fs.existsSync(candidateLib)) typesPath = candidateLib;
    }

    const exportedHooks: string[] = [];
    const exportedComponents: string[] = [];
    const exportedFunctions: string[] = [];
    const exportedTypes: string[] = [];

    let coverage: ExportCoverage = { filesFollowed: 0, unread: [] };
    if (typesPath && fs.existsSync(typesPath)) {
      const collected = collectExports(typesPath);
      coverage = collected.coverage;
      for (const [sym, kind] of collected.names) {
        if (kind === 'type') exportedTypes.push(sym);
        else if (sym.startsWith('use')) exportedHooks.push(sym);
        else if (/^[A-Z]/.test(sym) && !sym.endsWith('Props') && !sym.endsWith('Type')) exportedComponents.push(sym);
        else if (/^[a-z]/.test(sym)) exportedFunctions.push(sym);
        else exportedTypes.push(sym);
      }
    } else {
      coverage.unread.push({ from: pkgDir, specifier: packageName, reason: 'no declaration entry found' });
    }

    // Extract usage snippet from README.md
    let usageSnippet: string | null = null;
    const readmePath = path.join(pkgDir, 'README.md');
    if (fs.existsSync(readmePath)) {
      try {
        const readme = fs.readFileSync(readmePath, 'utf-8');
        const codeBlockMatch = readme.match(/```(?:tsx?|jsx?|javascript|typescript)\s*([\s\S]*?)```/);
        if (codeBlockMatch && codeBlockMatch[1]) {
          const lines = codeBlockMatch[1].trim().split('\n').slice(0, 15);
          usageSnippet = lines.join('\n');
        }
      } catch {
        // Skip
      }
    }

    const totalSymbols = exportedHooks.length + exportedComponents.length + exportedFunctions.length + exportedTypes.length;

    const preflightInstruction = [
      `[PHYSICAL NODE_MODULES AFFORDANCE: ${packageName}@${installedVersion}]`,
      `Located at: ${pkgDir}`,
      `Grounded in real .d.ts declarations (${totalSymbols} symbols detected):`,
      exportedHooks.length > 0 ? `  • Valid Hooks: ${exportedHooks.slice(0, 8).join(', ')}` : null,
      exportedComponents.length > 0 ? `  • Valid Components: ${exportedComponents.slice(0, 8).join(', ')}` : null,
      exportedFunctions.length > 0 ? `  • Valid Functions: ${exportedFunctions.slice(0, 8).join(', ')}` : null,
      `Coverage: Followed ${coverage.filesFollowed} declaration files; ${coverage.unread.length} re-export${coverage.unread.length === 1 ? '' : 's'} not read.`,
      coverage.unread.length === 0
        ? 'CRITICAL: Any API not declared in the real .d.ts will fail at compile time. DO NOT hallucinate older Major-N APIs.'
        : `INCOMPLETE: this list is partial (${describeUnread(coverage.unread)}). Check the installed .d.ts before treating a missing API as absent.`
    ].filter(Boolean).join('\n');

    return {
      packageName,
      installedVersion,
      packagePath: pkgDir,
      typesEntrypoint: typesPath,
      exportedSymbolsCount: totalSymbols,
      exportedHooks,
      exportedComponents,
      exportedFunctions,
      exportedTypes,
      usageSnippet,
      preflightInstruction,
      coverage
    };
  }

  /**
   * Inspects physical package.json and native assets to determine if the package is New Architecture (Fabric / TurboModules) ready.
   */
  public static checkNewArchSupport(packageName: string, projectRoot: string = process.cwd()): boolean {
    try {
      const inspector = new PhysicalCapabilityEngine(projectRoot);
      const pkgDir = inspector.resolvePackageDir(packageName);
      if (!pkgDir) return false;
      const pkgJsonPath = path.join(pkgDir, 'package.json');
      if (!fs.existsSync(pkgJsonPath)) return false;

      const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
      const native = inspector.inspectNativeProfile(pkgDir, pkgJson);
      return native.isFabric || native.isTurboModule || native.hasCxxBridge;
    } catch {
      return false;
    }
  }

  public checkNewArchSupport(packageName: string): boolean {
    return NodeModulesAffordanceEngine.checkNewArchSupport(packageName, this.projectRoot);
  }
}

