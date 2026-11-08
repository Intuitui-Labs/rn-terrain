/**
 * @file DtsAstIntrospectorAdapter.ts
 * Upstream Package Introspector implementing ICapabilityIntrospectorPort.
 * Extracts functions, hooks, components, subpaths, and deprecations from
 * package.json#exports and TypeScript declarations (.d.ts).
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  collectExports,
  PhysicalCapabilityEngine,
  typesFromExportsEntry,
} from '@intuitui-labs/rn-terrain-core';
import type { ICapabilityIntrospectorPort } from '../ports/ICapabilityIntrospectorPort.js';
import type {
  UpstreamCapabilityGraph,
  PackageCapabilityNode,
  CapabilityKind,
  DifferentialEngineOptions,
} from '../models/CapabilityTypes.js';

export class DtsAstIntrospectorAdapter implements ICapabilityIntrospectorPort {
  private visitedPaths = new Set<string>();

  public async introspectPackage(
    packageDirOrName: string,
    options?: DifferentialEngineOptions,
  ): Promise<UpstreamCapabilityGraph> {
    let packageName = packageDirOrName;
    let projectRoot = process.cwd();

    const isDir = fs.existsSync(packageDirOrName) && fs.statSync(packageDirOrName).isDirectory();
    let pkgDir = isDir ? path.resolve(packageDirOrName) : '';

    if (isDir) {
      const pkgJsonPath = path.join(pkgDir, 'package.json');
      if (fs.existsSync(pkgJsonPath)) {
        try {
          const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
          if (pkgJson.name) packageName = pkgJson.name;
        } catch {}
      }
      const nmIdx = pkgDir.lastIndexOf('node_modules');
      if (nmIdx !== -1) {
        projectRoot = pkgDir.substring(0, nmIdx);
      } else {
        projectRoot = path.dirname(pkgDir);
      }
    }

    // 1. Primary Physical Inspection via PhysicalCapabilityEngine (Affordance Grounding)
    try {
      const engine = new PhysicalCapabilityEngine(projectRoot);
      const profile = engine.inspectPackage(packageName);

      const nodes = new Map<string, PackageCapabilityNode>();
      const subpaths: string[] = [];

      // Subpaths
      for (const entryKey of Object.keys(profile.exports.entrypoints)) {
        subpaths.push(entryKey);
        const nodeId = `${packageName}:${entryKey}`;
        nodes.set(nodeId, {
          id: nodeId,
          packageName,
          subpath: entryKey,
          name: entryKey,
          kind: 'SUBPATH_EXPORT',
          isDeprecated: false,
        });
      }
      if (!subpaths.includes('.')) subpaths.push('.');

      // Hooks
      for (const hook of profile.exports.hooks) {
        const id = `${packageName}:${hook}`;
        nodes.set(id, {
          id,
          packageName,
          subpath: '.',
          name: hook,
          kind: 'HOOK',
          isDeprecated: false,
        });
      }

      // Components
      for (const comp of profile.exports.components) {
        const id = `${packageName}:${comp}`;
        nodes.set(id, {
          id,
          packageName,
          subpath: '.',
          name: comp,
          kind: 'COMPONENT',
          isDeprecated: false,
        });
      }

      // Functions
      for (const func of profile.exports.functions) {
        const id = `${packageName}:${func}`;
        nodes.set(id, {
          id,
          packageName,
          subpath: '.',
          name: func,
          kind: 'FUNCTION',
          isDeprecated: false,
        });
      }

      // Named Exports
      for (const named of profile.exports.namedExports) {
        const id = `${packageName}:${named}`;
        if (!nodes.has(id)) {
          const isComp = /^[A-Z][a-zA-Z0-9]*$/.test(named);
          const isHk = /^use[A-Z]/.test(named);
          nodes.set(id, {
            id,
            packageName,
            subpath: '.',
            name: named,
            kind: isHk ? 'HOOK' : isComp ? 'COMPONENT' : 'FUNCTION',
            isDeprecated: false,
          });
        }
      }

      const unreadSubpaths = this.addSubpathNames(packageName, pkgDir, subpaths, nodes);

      if (nodes.size > 0) {
        return {
          packageName,
          version: profile.installedVersion,
          totalCapabilities: nodes.size,
          nodes,
          subpaths,
          unreadSubpaths,
        };
      }
    } catch {
      // Fallback to direct directory DTS parsing below if package not in node_modules
    }

    if (!pkgDir) {
      pkgDir = path.resolve(packageDirOrName);
    }
    const pkgJsonPath = path.join(pkgDir, 'package.json');

    if (!fs.existsSync(pkgJsonPath)) {
      throw new Error(`Package manifest not found at ${pkgJsonPath}`);
    }

    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    packageName = pkgJson.name || path.basename(pkgDir);
    const version = pkgJson.version || '0.0.0';

    const nodes = new Map<string, PackageCapabilityNode>();
    const subpaths: string[] = [];

    // 1. Inspect package.json exports map
    if (pkgJson.exports && typeof pkgJson.exports === 'object') {
      for (const [subpathKey, target] of Object.entries(pkgJson.exports)) {
        subpaths.push(subpathKey);
        const nodeId = `${packageName}:${subpathKey}`;
        nodes.set(nodeId, {
          id: nodeId,
          packageName,
          subpath: subpathKey,
          name: subpathKey,
          kind: 'SUBPATH_EXPORT',
          isDeprecated: false,
        });

        // Resolve DTS target for subpath
        const dtsFile = this.resolveDtsFromExportTarget(pkgDir, target, options?.platform);
        if (dtsFile && fs.existsSync(dtsFile)) {
          this.parseDtsFile(packageName, subpathKey, dtsFile, nodes);
        }
      }
    } else {
      subpaths.push('.');
    }

    // 2. Fallback to candidate typings file if exports didn't yield DTS nodes
    const candidateTypings = [
      pkgJson.types,
      pkgJson.typings,
      'index.d.ts',
      'types_generated/index.d.ts',
      'types/index.d.ts',
      'types_DEPRECATED/index.d.ts',
    ].filter(Boolean);

    for (const mainDts of candidateTypings) {
      const mainDtsPath = path.join(pkgDir, mainDts);
      if (fs.existsSync(mainDtsPath)) {
        this.parseDtsFile(packageName, '.', mainDtsPath, nodes);
        break;
      }
    }

    // 3. Fallback to @types/<packageName> (e.g. for react, lodash, etc.)
    const hasCodeSymbols = Array.from(nodes.values()).some((n) => n.kind !== 'SUBPATH_EXPORT');
    if (!hasCodeSymbols) {
      const typesCandidates = [
        path.join(path.dirname(pkgDir), '@types', packageName, 'index.d.ts'),
        path.join(pkgDir, 'node_modules', '@types', packageName, 'index.d.ts'),
        path.join(path.dirname(path.dirname(pkgDir)), '@types', packageName, 'index.d.ts'),
      ];
      for (const cand of typesCandidates) {
        if (fs.existsSync(cand)) {
          this.parseDtsFile(packageName, '.', cand, nodes);
          break;
        }
      }
    }

    return {
      packageName,
      version,
      totalCapabilities: nodes.size,
      nodes,
      subpaths,
    };
  }

  public introspectFromDtsSnippet(
    packageName: string,
    dtsSource: string,
    _options?: DifferentialEngineOptions,
  ): UpstreamCapabilityGraph {
    const nodes = new Map<string, PackageCapabilityNode>();
    this.extractNodesFromContent(packageName, '.', dtsSource, nodes);

    return {
      packageName,
      version: '1.0.0',
      totalCapabilities: nodes.size,
      nodes,
      subpaths: ['.'],
    };
  }

  /**
   * Adds the value names each sub-path exports (`hono/cors` → `cors`), which the consumer scanner
   * records by name. Returns, sorted, the sub-paths whose names could not all be read.
   */
  private addSubpathNames(
    packageName: string,
    pkgDir: string,
    subpaths: string[],
    nodes: Map<string, PackageCapabilityNode>,
  ): string[] {
    const keys = subpaths.filter((key) => key !== '.' && key !== './package.json');
    if (!pkgDir) return keys.sort();
    const exportsMap: unknown = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')).exports;
    const unread: string[] = [];

    for (const key of keys) {
      const entry = exportsMap && typeof exportsMap === 'object' ? (exportsMap as Record<string, unknown>)[key] : undefined;
      // A pattern key (`./*`) names files, not a fixed API, so it is reported rather than expanded.
      const dts = key.includes('*') ? null : this.subpathDeclarations(pkgDir, entry);
      if (!dts) {
        unread.push(key);
        continue;
      }
      const { names, coverage } = collectExports(dts);
      if (coverage.unread.length > 0) unread.push(key);
      for (const [name, kind] of names) {
        const id = `${packageName}:${name}`;
        if (kind === 'type' || nodes.has(id)) continue;
        nodes.set(id, {
          id,
          packageName,
          subpath: key,
          name,
          kind: /^use[A-Z]/.test(name) ? 'HOOK' : /^[A-Z][a-zA-Z0-9]*$/.test(name) ? 'COMPONENT' : 'FUNCTION',
          isDeprecated: false,
        });
      }
    }
    return unread.sort();
  }

  /** The `types` condition, or else the declaration file beside the runtime file. */
  private subpathDeclarations(pkgDir: string, entry: unknown): string | null {
    const typed = typesFromExportsEntry(entry);
    if (typed) {
      const file = path.resolve(pkgDir, typed);
      return fs.existsSync(file) ? file : null;
    }
    const runtime = this.runtimeTarget(entry);
    if (!runtime) return null;
    const base = path.resolve(pkgDir, runtime).replace(/\.(?:[mc]?js)$/, '');
    return ['.d.ts', '.d.mts', '.d.cts'].map((ext) => base + ext).find((f) => fs.existsSync(f)) ?? null;
  }

  private runtimeTarget(entry: unknown): string | null {
    if (typeof entry === 'string') return entry;
    if (!entry || typeof entry !== 'object') return null;
    const conditions = entry as Record<string, unknown>;
    for (const key of ['import', 'require', 'node', 'default']) {
      const found = this.runtimeTarget(conditions[key]);
      if (found) return found;
    }
    return null;
  }

  private resolveDtsFromExportTarget(
    pkgDir: string,
    target: any,
    platform: string = 'native',
  ): string | null {
    if (typeof target === 'string') {
      return target.endsWith('.d.ts') ? path.join(pkgDir, target) : null;
    }
    if (typeof target === 'object' && target !== null) {
      // Prioritize platform condition, then types, then default
      const candidate =
        target.types ||
        (target[platform] && typeof target[platform] === 'object' ? target[platform].types : null) ||
        target.default;

      if (typeof candidate === 'string') {
        const resolved = path.join(pkgDir, candidate);
        if (resolved.endsWith('.d.ts')) return resolved;
        const dtsVariant = resolved.replace(/\.js$/, '.d.ts');
        if (fs.existsSync(dtsVariant)) return dtsVariant;
      }
    }
    return null;
  }

  private parseDtsFile(
    packageName: string,
    subpath: string,
    filePath: string,
    nodes: Map<string, PackageCapabilityNode>,
    depth = 0,
  ): void {
    if (depth > 8) return; // Cycle and depth guard
    const canonicalPath = path.resolve(filePath);
    if (this.visitedPaths.has(canonicalPath)) return;
    this.visitedPaths.add(canonicalPath);

    try {
      const content = fs.readFileSync(canonicalPath, 'utf8');
      this.extractNodesFromContent(packageName, subpath, content, nodes);

      // Follow relative export / import references
      const relativeExportRegex = /export\s+\*\s+from\s+['"](\.[^'"]+)['"]/g;
      let match: RegExpExecArray | null;
      while ((match = relativeExportRegex.exec(content)) !== null) {
        const relTarget = match[1];
        if (!relTarget) continue;
        const dir = path.dirname(canonicalPath);
        const candidate1 = path.resolve(dir, relTarget + '.d.ts');
        const candidate2 = path.resolve(dir, relTarget, 'index.d.ts');

        if (fs.existsSync(candidate1)) {
          this.parseDtsFile(packageName, subpath, candidate1, nodes, depth + 1);
        } else if (fs.existsSync(candidate2)) {
          this.parseDtsFile(packageName, subpath, candidate2, nodes, depth + 1);
        }
      }
    } catch {
      // Ignore unreadable files
    }
  }

  private extractNodesFromContent(
    packageName: string,
    subpath: string,
    content: string,
    nodes: Map<string, PackageCapabilityNode>,
  ): void {
    const isAmbientNamespace =
      content.includes('declare namespace') ||
      content.includes('export as namespace') ||
      content.includes('export =');

    // 1. Exported functions & hooks & components & classes
    const funcRegex = isAmbientNamespace
      ? /(?:\/\*\*([\s\S]*?)\*\/\s*)?(?:export\s+)?(?:declare\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g
      : /(?:\/\*\*([\s\S]*?)\*\/\s*)?export\s+(?:declare\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g;
    let match: RegExpExecArray | null;

    while ((match = funcRegex.exec(content)) !== null) {
      const docstring = match[1] || '';
      const name = match[2];
      if (!name || name === 'default') continue;
      const isDeprecated = /@deprecated/i.test(docstring);
      const isHook = /^use[A-Z]/.test(name);
      const isComponent = /^[A-Z][a-zA-Z0-9]*$/.test(name);

      let kind: CapabilityKind = 'FUNCTION';
      if (isHook) kind = 'HOOK';
      else if (isComponent) kind = 'COMPONENT';

      const id = `${packageName}:${name}`;
      if (!nodes.has(id)) {
        nodes.set(id, {
          id,
          packageName,
          subpath,
          name,
          kind,
          isDeprecated,
          deprecationNotice: isDeprecated ? this.extractDeprecationNotice(docstring) : undefined,
        });
      }
    }

    // 2. Export named block: export { a, b as c, d } or export { default as X }
    const namedBlockRegex = /export\s*\{([^}]+)\}/g;
    while ((match = namedBlockRegex.exec(content)) !== null) {
      if (!match[1]) continue;
      const symbols = match[1].split(',');
      for (const rawSym of symbols) {
        const parts = rawSym.trim().split(/\s+as\s+/);
        const name = (parts[1] || parts[0] || '').trim();
        if (!name || name === 'default' || name.startsWith('type ')) continue;

        const isHook = /^use[A-Z]/.test(name);
        const isComponent = /^[A-Z][a-zA-Z0-9]*$/.test(name);

        let kind: CapabilityKind = 'FUNCTION';
        if (isHook) kind = 'HOOK';
        else if (isComponent) kind = 'COMPONENT';

        const id = `${packageName}:${name}`;
        if (!nodes.has(id)) {
          nodes.set(id, {
            id,
            packageName,
            subpath,
            name,
            kind,
            isDeprecated: false,
          });
        }
      }
    }

    // 3. Exported classes & namespaces
    const classOrNsRegex =
      /(?:\/\*\*([\s\S]*?)\*\/\s*)?export\s+(?:declare\s+)?(?:class|namespace)\s+([A-Za-z0-9_$]+)/g;
    while ((match = classOrNsRegex.exec(content)) !== null) {
      const docstring = match[1] || '';
      const name = match[2];
      if (!name) continue;
      const isDeprecated = /@deprecated/i.test(docstring);
      const id = `${packageName}:${name}`;

      if (!nodes.has(id)) {
        nodes.set(id, {
          id,
          packageName,
          subpath,
          name,
          kind: 'NAMESPACE',
          isDeprecated,
          deprecationNotice: isDeprecated ? this.extractDeprecationNotice(docstring) : undefined,
        });
      }
    }
  }

  private extractDeprecationNotice(docstring: string): string | undefined {
    const depMatch = /@deprecated\s+([^\n*]+)/i.exec(docstring);
    return depMatch && depMatch[1] ? depMatch[1].trim() : undefined;
  }
}
