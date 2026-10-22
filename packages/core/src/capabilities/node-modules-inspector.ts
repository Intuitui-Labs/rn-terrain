/**
 * @file node-modules-inspector.ts
 * Physical Ground-Truth Package Capability & AST Verification Engine.
 *
 * Inspects physically installed node_modules to extract:
 * 1. Metro-compliant conditional exports & entrypoints
 * 2. Native Fabric, TurboModule, C++ JSI specs, & OS permissions
 * 3. Bounded transitive star-export symbol graphs
 * 4. AST reverse-auditing against application code to catch phantom imports
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export interface NativeArchitectureProfile {
  isFabric: boolean;
  isTurboModule: boolean;
  hasBridgelessSupport: boolean;
  hasCxxBridge: boolean;
  codegenSpecName?: string;
  nativePermissions: string[];
  manifestIssues: string[];
}

export interface PackageExportTopology {
  entrypoints: Record<string, string>;
  namedExports: string[];
  typeExports: string[];
  hooks: string[];
  components: string[];
  functions: string[];
  transitiveDepthReached: number;
}

export interface GroundedPackageProfile {
  packageName: string;
  installedVersion: string;
  packageRoot: string;
  entrypointFile: string | null;
  typesFile: string | null;
  native: NativeArchitectureProfile;
  exports: PackageExportTopology;
}

export interface CodebaseImportViolation {
  filePath: string;
  line: number;
  column: number;
  packageName: string;
  importedSymbol: string;
  subpath?: string;
  kind: 'PHANTOM_IMPORT' | 'UNEXPORTED_SUBPATH' | 'TYPE_ONLY_VIOLATION' | 'UNINSTALLED_PACKAGE';
  suggestion?: string;
}

export interface ResolvedEntrypoint {
  entrypointRelative: string;
  resolvedAbsolute: string;
  matchedCondition: string;
}

export class PhysicalCapabilityEngine {
  constructor(private readonly projectRoot: string = process.cwd()) {}

  /**
   * Resolves the canonical root directory of an installed package in node_modules,
   * handling pnpm virtual stores, symlinks, and monorepos.
   */
  public resolvePackageDir(packageName: string): string | null {
    // 1. Direct require.resolve from projectRoot package.json
    try {
      const rootPkg = path.resolve(this.projectRoot, 'package.json');
      if (fs.existsSync(rootPkg)) {
        const req = createRequire(rootPkg);
        const resolved = req.resolve(`${packageName}/package.json`);
        return fs.realpathSync(path.dirname(resolved));
      }
    } catch {}

    // 2. Direct node_modules check with realpath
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
                return fs.realpathSync(path.dirname(resolved));
              } catch {}
            }
          }
        } catch {}
      }
    }

    // 4. Check parent directories for hoisted monorepos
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
   * Resolves the entrypoint of a package respecting React Native / Metro condition precedence:
   * 1. 'react-native'
   * 2. 'browser'
   * 3. 'import'
   * 4. 'default'
   * 5. 'require'
   */
  public resolvePackageEntrypoint(packageName: string): ResolvedEntrypoint | null {
    const pkgDir = this.resolvePackageDir(packageName);
    if (!pkgDir) return null;

    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) return null;

    try {
      const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
      const metroConditions = ['react-native', 'browser', 'import', 'default', 'require'];

      // Check package.json#exports
      if (pkgJson.exports) {
        const rootExport = typeof pkgJson.exports === 'string'
          ? pkgJson.exports
          : pkgJson.exports['.'] ?? pkgJson.exports;

        if (typeof rootExport === 'string') {
          return {
            entrypointRelative: rootExport,
            resolvedAbsolute: path.resolve(pkgDir, rootExport),
            matchedCondition: 'exact'
          };
        }

        if (typeof rootExport === 'object' && rootExport !== null) {
          for (const cond of metroConditions) {
            const candidate = rootExport[cond];
            if (typeof candidate === 'string') {
              return {
                entrypointRelative: candidate,
                resolvedAbsolute: path.resolve(pkgDir, candidate),
                matchedCondition: cond
              };
            }
            if (typeof candidate === 'object' && candidate !== null && candidate.default) {
              return {
                entrypointRelative: candidate.default,
                resolvedAbsolute: path.resolve(pkgDir, candidate.default),
                matchedCondition: `${cond}.default`
              };
            }
          }
        }
      }

      // Fallbacks in package.json top-level fields
      if (pkgJson['react-native']) {
        return {
          entrypointRelative: pkgJson['react-native'],
          resolvedAbsolute: path.resolve(pkgDir, pkgJson['react-native']),
          matchedCondition: 'react-native'
        };
      }
      if (pkgJson.module) {
        return {
          entrypointRelative: pkgJson.module,
          resolvedAbsolute: path.resolve(pkgDir, pkgJson.module),
          matchedCondition: 'module'
        };
      }
      if (pkgJson.main) {
        return {
          entrypointRelative: pkgJson.main,
          resolvedAbsolute: path.resolve(pkgDir, pkgJson.main),
          matchedCondition: 'main'
        };
      }

      // Default index.js
      const candidateIndex = path.join(pkgDir, 'index.js');
      if (fs.existsSync(candidateIndex)) {
        return {
          entrypointRelative: './index.js',
          resolvedAbsolute: candidateIndex,
          matchedCondition: 'fallback'
        };
      }
    } catch {}

    return null;
  }

  /**
   * Inspects native platform assets (Android, iOS, C++ specs, Manifest permissions).
   */
  public inspectNativeProfile(pkgDir: string, pkgJson: Record<string, any>): NativeArchitectureProfile {
    let isFabric = false;
    let isTurboModule = false;
    let hasBridgelessSupport = false;
    let hasCxxBridge = false;
    let codegenSpecName: string | undefined = undefined;
    const nativePermissions: string[] = [];
    const manifestIssues: string[] = [];

    // 1. codegenConfig check
    if (pkgJson.codegenConfig) {
      isTurboModule = true;
      if (pkgJson.codegenConfig.name) {
        codegenSpecName = pkgJson.codegenConfig.name;
      }
    }

    if (pkgJson.fabric === true) isFabric = true;
    if (pkgJson.turbo === true) isTurboModule = true;

    // 2. Dependencies check
    const allDeps = { ...pkgJson.dependencies, ...pkgJson.peerDependencies };
    if (allDeps['react-native-nitro-modules'] || allDeps['react-native-worklets']) {
      isTurboModule = true;
      hasCxxBridge = true;
    }

    // 3. Android directory inspection
    const androidDir = path.join(pkgDir, 'android');
    if (fs.existsSync(androidDir)) {
      const cmakePath = path.join(androidDir, 'CMakeLists.txt');
      const cppCmakePath = path.join(pkgDir, 'cpp', 'CMakeLists.txt');
      if (fs.existsSync(cmakePath) || fs.existsSync(cppCmakePath)) {
        hasCxxBridge = true;
        isTurboModule = true;
      }

      // AndroidManifest inspection
      const manifestCandidates = [
        path.join(androidDir, 'src', 'main', 'AndroidManifest.xml'),
        path.join(androidDir, 'AndroidManifest.xml')
      ];
      for (const mPath of manifestCandidates) {
        if (fs.existsSync(mPath)) {
          try {
            const content = fs.readFileSync(mPath, 'utf-8');
            const permRegex = /<uses-permission[^>]+android:name=["']([^"']+)["']/g;
            let match;
            while ((match = permRegex.exec(content)) !== null) {
              if (match[1] && !nativePermissions.includes(match[1])) {
                nativePermissions.push(match[1]);
              }
            }
          } catch {}
          break;
        }
      }
    }

    // 4. iOS directory inspection
    try {
      const files = fs.readdirSync(pkgDir);
      const podspecFile = files.find((f) => f.endsWith('.podspec'));
      if (podspecFile) {
        const podContent = fs.readFileSync(path.join(pkgDir, podspecFile), 'utf-8');
        if (podContent.includes('React-Codegen') || podContent.includes('RCT_NEW_ARCH_ENABLED')) {
          isFabric = true;
          isTurboModule = true;
        }
        if (podContent.includes('.mm') || podContent.includes('.cpp')) {
          hasCxxBridge = true;
        }
      }
    } catch {}

    // Bridgeless inference
    if (isTurboModule && isFabric) {
      hasBridgelessSupport = true;
    }

    return {
      isFabric,
      isTurboModule,
      hasBridgelessSupport,
      hasCxxBridge,
      codegenSpecName,
      nativePermissions,
      manifestIssues
    };
  }

  /**
   * Extracts physical TypeScript declarations with bounded transitive star-export traversal.
   */
  public extractPhysicalExports(packageName: string): PackageExportTopology {
    const pkgDir = this.resolvePackageDir(packageName);
    const result: PackageExportTopology = {
      entrypoints: {},
      namedExports: [],
      typeExports: [],
      hooks: [],
      components: [],
      functions: [],
      transitiveDepthReached: 0
    };

    if (!pkgDir) return result;

    const pkgJsonPath = path.join(pkgDir, 'package.json');
    let typesPath: string | null = null;
    let pkgJson: Record<string, any> = {};

    if (fs.existsSync(pkgJsonPath)) {
      try {
        pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
        const extractEntrypoint = (v: any): string | undefined => {
          if (typeof v === 'string') return v;
          if (typeof v === 'object' && v !== null) {
            const target = v['react-native'] ?? v.import ?? v.default ?? v.require ?? v.types;
            return extractEntrypoint(target);
          }
          return undefined;
        };

        if (pkgJson.exports) {
          if (typeof pkgJson.exports === 'object') {
            for (const [key, val] of Object.entries(pkgJson.exports)) {
              const ep = extractEntrypoint(val);
              if (ep) result.entrypoints[key] = ep;
            }
          }
        }

        const rawTypes = pkgJson.types ?? pkgJson.typings ?? pkgJson.exports?.['.']?.types ?? pkgJson.exports?.types;
        if (typeof rawTypes === 'string') {
          typesPath = path.resolve(pkgDir, rawTypes);
          // If types field points to a directory (e.g. "types": "types"), check for index.d.ts inside
          if (fs.existsSync(typesPath) && fs.statSync(typesPath).isDirectory()) {
            const nestedIndex = path.join(typesPath, 'index.d.ts');
            if (fs.existsSync(nestedIndex)) {
              typesPath = nestedIndex;
            }
          }
        } else if (typeof rawTypes === 'object' && rawTypes !== null) {
          const t = rawTypes['react-native'] ?? rawTypes['import'] ?? rawTypes['default'] ?? rawTypes['expo-source'];
          if (typeof t === 'string') {
            typesPath = path.resolve(pkgDir, t);
            if (fs.existsSync(typesPath) && fs.statSync(typesPath).isDirectory()) {
              const nestedIndex = path.join(typesPath, 'index.d.ts');
              if (fs.existsSync(nestedIndex)) {
                typesPath = nestedIndex;
              }
            }
          }
        }

        // Also check if exports['.'] points directly to a source or definition file
        if (!typesPath && typeof pkgJson.exports?.['.'] === 'string') {
          const expCandidate = path.resolve(pkgDir, pkgJson.exports['.']);
          if (fs.existsSync(expCandidate)) {
            typesPath = expCandidate;
          }
        }
        if (!typesPath && typeof pkgJson.main === 'string' && (pkgJson.main.endsWith('.ts') || pkgJson.main.endsWith('.tsx') || pkgJson.main.endsWith('.d.ts'))) {
          const mainCandidate = path.resolve(pkgDir, pkgJson.main);
          if (fs.existsSync(mainCandidate)) {
            typesPath = mainCandidate;
          }
        }
      } catch {}
    }

    if (!typesPath || !fs.existsSync(typesPath)) {
      const candidates = [
        path.join(pkgDir, 'index.d.ts'),
        path.join(pkgDir, 'dist', 'index.d.ts'),
        path.join(pkgDir, 'lib', 'typescript', 'index.d.ts'),
        path.join(pkgDir, 'src', 'index.d.ts'),
        path.join(pkgDir, 'src', 'index.ts'),
        path.join(pkgDir, 'src', 'index.tsx'),
        path.join(pkgDir, 'index.ts'),
        path.join(pkgDir, 'index.tsx')
      ];
      for (const cand of candidates) {
        if (fs.existsSync(cand)) {
          typesPath = cand;
          break;
        }
      }
    }

    // Fallback: check @types/<packageName> in node_modules
    if (!typesPath || !fs.existsSync(typesPath)) {
      const typesPkgName = packageName.startsWith('@')
        ? packageName.replace('@', '').replace('/', '__')
        : packageName;
      const atTypesDir = this.resolvePackageDir(`@types/${typesPkgName}`);
      if (atTypesDir) {
        const candidateAtTypes = path.join(atTypesDir, 'index.d.ts');
        if (fs.existsSync(candidateAtTypes)) {
          typesPath = candidateAtTypes;
        }
      }
    }

    if (!typesPath || !fs.existsSync(typesPath)) {
      const entry = this.resolvePackageEntrypoint(packageName);
      if (entry?.resolvedAbsolute && fs.existsSync(entry.resolvedAbsolute)) {
        typesPath = entry.resolvedAbsolute;
      }
    }

    if (!typesPath || !fs.existsSync(typesPath)) {
      return result;
    }

    // Bounded transitive traversal
    const visited = new Set<string>();
    const namedSet = new Set<string>();
    const typeSet = new Set<string>();
    const hookSet = new Set<string>();
    const componentSet = new Set<string>();
    const funcSet = new Set<string>();

    const traverse = (filePath: string, depth: number) => {
      if (depth > 5 || visited.has(filePath) || !fs.existsSync(filePath)) return;
      visited.add(filePath);
      if (depth > result.transitiveDepthReached) {
        result.transitiveDepthReached = depth;
      }

      try {
        const rawContent = fs.readFileSync(filePath, 'utf-8');
        const content = rawContent.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

        // 1. export declare function / const / class / type / interface / namespace symbols
        const exportDeclRegex = /\b(?:export\s+)?(?:declare\s+)?(function|const|class|type|interface|var|let|namespace)\s+([A-Za-z0-9_$]+)/g;
        let match;
        while ((match = exportDeclRegex.exec(content)) !== null) {
          const kind = match[1];
          const sym = match[2];
          if (!sym) continue;

          namedSet.add(sym);
          if (kind === 'type' || kind === 'interface') {
            typeSet.add(sym);
          } else if (sym.startsWith('use')) {
            hookSet.add(sym);
          } else if (/^[A-Z]/.test(sym) && !sym.endsWith('Props') && !sym.endsWith('Type')) {
            componentSet.add(sym);
          } else {
            funcSet.add(sym);
          }
        }

        const resolveCandidates = (rel: string): string[] => {
          if (rel.startsWith('.')) {
            const dir = path.dirname(filePath);
            const cleanRel = rel.replace(/\.[cm]?[jt]sx?$/, '');
            return [
              path.resolve(dir, `${cleanRel}.d.ts`),
              path.resolve(dir, `${cleanRel}.d.mts`),
              path.resolve(dir, `${cleanRel}.ts`),
              path.resolve(dir, `${cleanRel}.tsx`),
              path.resolve(dir, `${cleanRel}.js`),
              path.resolve(dir, `${cleanRel}.mjs`),
              path.resolve(dir, `${cleanRel}.cjs`),
              path.resolve(dir, cleanRel, 'index.d.ts'),
              path.resolve(dir, cleanRel, 'index.ts'),
              path.resolve(dir, cleanRel, 'index.tsx'),
              path.resolve(dir, cleanRel, 'index.js'),
              path.resolve(dir, `${rel}.d.ts`),
              path.resolve(dir, `${rel}.ts`),
              path.resolve(dir, `${rel}.js`),
              path.resolve(dir, rel)
            ];
          }

          // Handle self-referential package imports (e.g. from '@repo/form-builder/screens' inside @repo/form-builder)
          if (rel === packageName || rel.startsWith(packageName + '/')) {
            const relAfterPkg = rel === packageName ? '' : rel.slice(packageName.length + 1);
            const cands: string[] = [];

            if (pkgJson.exports && typeof pkgJson.exports === 'object') {
              const subKey = rel === packageName ? '.' : `./${relAfterPkg}`;
              const expVal = pkgJson.exports[subKey];
              if (typeof expVal === 'string') {
                cands.push(path.resolve(pkgDir, expVal));
              } else if (typeof expVal === 'object' && expVal !== null) {
                const subT = expVal.types ?? expVal['react-native'] ?? expVal.import ?? expVal.default;
                if (typeof subT === 'string') cands.push(path.resolve(pkgDir, subT));
              }
            }

            const candidateBases = [
              path.resolve(pkgDir, 'src', relAfterPkg),
              path.resolve(pkgDir, relAfterPkg)
            ];
            for (const b of candidateBases) {
              const cleanB = b.replace(/\.[cm]?[jt]sx?$/, '');
              cands.push(
                `${cleanB}.d.ts`,
                `${cleanB}.d.mts`,
                `${cleanB}.ts`,
                `${cleanB}.tsx`,
                `${cleanB}.js`,
                path.resolve(cleanB, 'index.d.ts'),
                path.resolve(cleanB, 'index.ts'),
                path.resolve(cleanB, 'index.tsx'),
                path.resolve(cleanB, 'index.js'),
                `${b}.d.ts`,
                `${b}.ts`,
                `${b}.js`
              );
            }
            return cands;
          }

          return [];
        };

        const resolveExternalTarget = (rel: string): string | null => {
          try {
            const req = createRequire(filePath);
            const resolved = req.resolve(rel);
            const cleanRes = resolved.replace(/\.[cm]?[jt]sx?$/, '');
            const cands = [
              `${cleanRes}.d.ts`,
              path.join(path.dirname(resolved), `${path.basename(resolved, path.extname(resolved))}.d.ts`),
              path.resolve(cleanRes, 'index.d.ts'),
              path.resolve(path.dirname(resolved), 'types', `${path.basename(resolved, path.extname(resolved))}.d.ts`),
              path.resolve(path.dirname(resolved), 'types', 'index.d.ts'),
              resolved
            ];
            for (const c of cands) {
              if (fs.existsSync(c)) return c;
            }
          } catch {}
          return null;
        };

        // 2. export { Foo, Bar as Baz } from './rel' or export type { Foo } from './rel'
        const namedExportRegex = /export\s+(?:type\s+)?\{\s*([^}]+)\s*\}(?:\s*from\s*['"]([^'"]+)['"])?/g;
        while ((match = namedExportRegex.exec(content)) !== null) {
          const isTypeOnly = match[0].startsWith('export type');
          const names = match[1]?.split(',') ?? [];
          const rel = match[2];
          for (const rawName of names) {
            const parts = rawName.trim().split(/\s+as\s+/);
            const clean = (parts.length > 1 ? parts[1] : parts[0])?.trim();
            if (!clean) continue;
            const pureSymbol = clean.replace(/^type\s+/, '');

            namedSet.add(pureSymbol);
            if (isTypeOnly || clean.startsWith('type ')) {
              typeSet.add(pureSymbol);
            } else if (pureSymbol.startsWith('use')) {
              hookSet.add(pureSymbol);
            } else if (/^[A-Z]/.test(pureSymbol) && !pureSymbol.endsWith('Props') && !pureSymbol.endsWith('Type')) {
              componentSet.add(pureSymbol);
            } else {
              funcSet.add(pureSymbol);
            }
          }

          if (rel) {
            const candidates = resolveCandidates(rel);
            let traversed = false;
            for (const cand of candidates) {
              if (fs.existsSync(cand)) {
                traverse(cand, depth + 1);
                traversed = true;
                break;
              }
            }
            if (!traversed && depth < 3 && !rel.startsWith('.')) {
              const extTarget = resolveExternalTarget(rel);
              if (extTarget) {
                traverse(extTarget, depth + 1);
              } else {
                try {
                  const pkgPart = rel.startsWith('@') ? rel.split('/').slice(0, 2).join('/') : rel.split('/')[0]!;
                  const extProf = this.extractPhysicalExports(pkgPart);
                  for (const n of extProf.namedExports) namedSet.add(n);
                  for (const t of extProf.typeExports) typeSet.add(t);
                  for (const h of extProf.hooks) hookSet.add(h);
                  for (const c of extProf.components) componentSet.add(c);
                  for (const f of extProf.functions) funcSet.add(f);
                } catch {}
              }
            }
          }
        }

        // 3. export * from './rel' or export type * from './rel'
        const starExportRegex = /export\s+(?:type\s+)?\*\s+from\s+['"]([^'"]+)['"]/g;
        while ((match = starExportRegex.exec(content)) !== null) {
          const rel = match[1];
          if (!rel) continue;

          const candidates = resolveCandidates(rel);
          let traversed = false;
          for (const cand of candidates) {
            if (fs.existsSync(cand)) {
              traverse(cand, depth + 1);
              traversed = true;
              break;
            }
          }
          if (!traversed && depth < 3 && !rel.startsWith('.')) {
            const extTarget = resolveExternalTarget(rel);
            if (extTarget) {
              traverse(extTarget, depth + 1);
            } else {
              try {
                const pkgPart = rel.startsWith('@') ? rel.split('/').slice(0, 2).join('/') : rel.split('/')[0]!;
                const extProf = this.extractPhysicalExports(pkgPart);
                for (const n of extProf.namedExports) namedSet.add(n);
                for (const t of extProf.typeExports) typeSet.add(t);
                for (const h of extProf.hooks) hookSet.add(h);
                for (const c of extProf.components) componentSet.add(c);
                for (const f of extProf.functions) funcSet.add(f);
              } catch {}
            }
          }
        }

        // 4. declare namespace Foo { ... } (e.g. declare namespace React in @types/react)
        const nsHeaderRegex = /declare\s+namespace\s+([A-Za-z0-9_$]+)\s*\{/g;
        let nsHeaderMatch;
        while ((nsHeaderMatch = nsHeaderRegex.exec(content)) !== null) {
          const startIndex = nsHeaderMatch.index + nsHeaderMatch[0].length;
          let braceDepth = 1;
          let endIndex = startIndex;
          while (endIndex < content.length && braceDepth > 0) {
            const char = content[endIndex];
            if (char === '{') braceDepth++;
            else if (char === '}') braceDepth--;
            endIndex++;
          }
          const nsBody = content.substring(startIndex, endIndex - 1);
          const innerDeclRegex = /(?:function|const|class|type|interface|var|let)\s+([A-Za-z0-9_$]+)/g;
          let innerMatch;
          while ((innerMatch = innerDeclRegex.exec(nsBody)) !== null) {
            const sym = innerMatch[1];
            if (!sym) continue;
            namedSet.add(sym);
            if (sym.startsWith('use')) hookSet.add(sym);
            else if (/^[A-Z]/.test(sym) && !sym.endsWith('Props') && !sym.endsWith('Type')) componentSet.add(sym);
            else funcSet.add(sym);
          }
        }
      } catch {}
    };

    traverse(typesPath, 0);

    result.namedExports = Array.from(namedSet);
    result.typeExports = Array.from(typeSet);
    result.hooks = Array.from(hookSet);
    result.components = Array.from(componentSet);
    result.functions = Array.from(funcSet);

    return result;
  }

  /**
   * Produces a comprehensive grounded capability profile for a package.
   */
  public inspectPackage(packageName: string): GroundedPackageProfile {
    const pkgDir = this.resolvePackageDir(packageName);
    if (!pkgDir) {
      throw new Error(`Package '${packageName}' is not installed in node_modules at ${this.projectRoot}`);
    }

    const pkgJsonPath = path.join(pkgDir, 'package.json');
    let pkgJson: Record<string, any> = {};
    let installedVersion = 'unknown';

    if (fs.existsSync(pkgJsonPath)) {
      try {
        pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
        installedVersion = pkgJson.version ?? 'unknown';
      } catch {}
    }

    const entry = this.resolvePackageEntrypoint(packageName);
    const native = this.inspectNativeProfile(pkgDir, pkgJson);
    const exports = this.extractPhysicalExports(packageName);

    return {
      packageName,
      installedVersion,
      packageRoot: pkgDir,
      entrypointFile: entry?.entrypointRelative ?? null,
      typesFile: typeof pkgJson.types === 'string'
        ? pkgJson.types
        : typeof pkgJson.typings === 'string'
        ? pkgJson.typings
        : typeof pkgJson.exports?.['.']?.types === 'string'
        ? pkgJson.exports['.'].types
        : (pkgJson.exports?.['.']?.types?.default ?? null),
      native,
      exports
    };
  }
}

/**
 * Reverse AST Import Auditor.
 * Scans application files and validates imported symbols against physical package capabilities.
 */
export class AstImportAuditor {
  private packageCache = new Map<string, GroundedPackageProfile | null>();
  private pathAliases = new Map<string, string[]>();

  constructor(
    private readonly engine: PhysicalCapabilityEngine,
    private readonly projectRoot: string = process.cwd()
  ) {
    this.loadTsConfigAliases();
  }

  private loadTsConfigAliases(): void {
    const tsconfigPath = path.resolve(this.projectRoot, 'tsconfig.json');
    if (fs.existsSync(tsconfigPath)) {
      try {
        const raw = fs.readFileSync(tsconfigPath, 'utf-8');
        const stripped = raw.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
        const parsed = JSON.parse(stripped);
        if (parsed.compilerOptions?.paths) {
          for (const [alias, targets] of Object.entries(parsed.compilerOptions.paths)) {
            if (Array.isArray(targets)) {
              this.pathAliases.set(alias, targets as string[]);
            }
          }
        }
      } catch {}
    }
  }

  private isPathAliased(importPath: string): boolean {
    if (importPath.startsWith('@/') || importPath.startsWith('~/') || importPath.startsWith('@/..')) {
      return true;
    }
    for (const [aliasPattern, targets] of this.pathAliases.entries()) {
      if (aliasPattern.endsWith('/*')) {
        const prefix = aliasPattern.slice(0, -2);
        if (importPath.startsWith(prefix)) {
          const remainder = importPath.slice(prefix.length).replace(/^\//, '');
          for (const target of targets) {
            const cleanTarget = target.replace(/\*$/, '');
            const candidatePath = path.resolve(this.projectRoot, cleanTarget, remainder);
            if (
              fs.existsSync(candidatePath) ||
              fs.existsSync(`${candidatePath}.ts`) ||
              fs.existsSync(`${candidatePath}.tsx`) ||
              fs.existsSync(`${candidatePath}.js`) ||
              fs.existsSync(`${candidatePath}.jsx`) ||
              fs.existsSync(path.join(candidatePath, 'index.ts')) ||
              fs.existsSync(path.join(candidatePath, 'index.tsx'))
            ) {
              return true;
            }
          }
        }
      } else if (aliasPattern === importPath) {
        return true;
      }
    }
    return false;
  }

  private getProfile(packageName: string): GroundedPackageProfile | null {
    if (this.packageCache.has(packageName)) {
      return this.packageCache.get(packageName)!;
    }
    try {
      const profile = this.engine.inspectPackage(packageName);
      this.packageCache.set(packageName, profile);
      return profile;
    } catch {
      this.packageCache.set(packageName, null);
      return null;
    }
  }

  /**
   * Audits a source code string and returns any detected phantom imports or unexported subpaths.
   */
  public auditSourceCode(sourceCode: string, filePath: string): CodebaseImportViolation[] {
    const violations: CodebaseImportViolation[] = [];
    const lines = sourceCode.split('\n');

    // Regex parsing import statements:
    // import { A, B as C } from 'package/subpath';
    const importRegex = /import\s+(?:type\s+)?(?:([A-Za-z0-9_$]+)\s*,?\s*)?(?:\{\s*([^}]+)\s*\})?\s*from\s*['"]([^'"]+)['"]/g;

    let match;
    while ((match = importRegex.exec(sourceCode)) !== null) {
      const defaultSpecifier = match[1]?.trim();
      const namedSpecifiers = match[2];
      const importPath = match[3];

      if (
        !importPath ||
        importPath.startsWith('.') ||
        importPath.startsWith('/') ||
        importPath.startsWith('node:') ||
        importPath.startsWith('https://') ||
        importPath.startsWith('http://') ||
        importPath.startsWith('npm:')
      ) {
        continue;
      }

      // Check for path aliases (e.g. @/*, @repo/* mapped in tsconfig.json)
      if (this.isPathAliased(importPath)) {
        continue;
      }

      // Calculate line number
      const matchIndex = match.index;
      let line = 1;
      let col = 1;
      let charCount = 0;
      for (let i = 0; i < lines.length; i++) {
        const currentLine = lines[i] ?? '';
        const lineLen = currentLine.length + 1;
        if (charCount + lineLen > matchIndex) {
          line = i + 1;
          col = matchIndex - charCount + 1;
          break;
        }
        charCount += lineLen;
      }

      // Split into packageName and optional subpath
      // Examples: 'react-native-reanimated', '@babel/core', 'react-native-gesture-handler/sub'
      let packageName = importPath;
      let subpath: string | undefined = undefined;

      if (importPath.startsWith('@')) {
        const parts = importPath.split('/');
        if (parts.length > 2 && parts[0] && parts[1]) {
          packageName = `${parts[0]}/${parts[1]}`;
          subpath = parts.slice(2).join('/');
        }
      } else {
        const parts = importPath.split('/');
        if (parts.length > 1 && parts[0]) {
          packageName = parts[0];
          subpath = parts.slice(1).join('/');
        }
      }

      const profile = this.getProfile(packageName);

      // 1. Uninstalled package check
      if (!profile) {
        violations.push({
          filePath,
          line,
          column: col,
          packageName,
          importedSymbol: importPath,
          subpath,
          kind: 'UNINSTALLED_PACKAGE',
          suggestion: `Package '${packageName}' is not found in node_modules. Run your package manager install command.`
        });
        continue;
      }

      // 2. Unexported subpath check
      if (subpath) {
        const relativeSub = `./${subpath}`;
        let hasDeclaredExport = profile.exports.entrypoints[relativeSub] !== undefined;
        if (!hasDeclaredExport) {
          // Check wildcard export patterns (e.g. "./src/icons/*", "./*")
          for (const pattern of Object.keys(profile.exports.entrypoints)) {
            if (pattern.endsWith('/*')) {
              const prefix = pattern.slice(0, -1);
              if (relativeSub.startsWith(prefix)) {
                hasDeclaredExport = true;
                break;
              }
            }
          }
        }
        const physicalSubExists = fs.existsSync(path.join(profile.packageRoot, subpath)) ||
          fs.existsSync(path.join(profile.packageRoot, `${subpath}.js`)) ||
          fs.existsSync(path.join(profile.packageRoot, `${subpath}.ts`)) ||
          fs.existsSync(path.join(profile.packageRoot, `${subpath}.tsx`)) ||
          fs.existsSync(path.join(profile.packageRoot, `${subpath}.d.ts`));

        if (!hasDeclaredExport && !physicalSubExists) {
          violations.push({
            filePath,
            line,
            column: col,
            packageName,
            importedSymbol: subpath,
            subpath,
            kind: 'UNEXPORTED_SUBPATH',
            suggestion: `Subpath '${subpath}' is neither declared in package.json#exports nor exists as a physical file in ${profile.packageRoot}.`
          });
          continue;
        }
      }

      // 3. Named imports verification
      if (namedSpecifiers && !subpath) {
        const symbols = namedSpecifiers.split(',').map((s) => {
          const parts = s.trim().split(/\s+as\s+/);
          return (parts[0] ?? '').trim().replace(/^type\s+/, '');
        }).filter(Boolean);

        for (const sym of symbols) {
          if (!profile.exports.namedExports.includes(sym) && !profile.exports.typeExports.includes(sym)) {
            violations.push({
              filePath,
              line,
              column: col,
              packageName,
              importedSymbol: sym,
              kind: 'PHANTOM_IMPORT',
              suggestion: `Symbol '${sym}' is not exported by '${packageName}@${profile.installedVersion}'. Verified exports: ${profile.exports.namedExports.slice(0, 5).join(', ')}...`
            });
          }
        }
      }
    }

    return violations;
  }

  /**
   * Audits all source files in a directory recursively.
   */
  public auditDirectory(dirPath: string, extensions: string[] = ['.ts', '.tsx', '.js', '.jsx']): CodebaseImportViolation[] {
    const violations: CodebaseImportViolation[] = [];
    if (!fs.existsSync(dirPath)) return violations;

    const walk = (currentDir: string) => {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          const name = entry.name;
          if (
            name === 'node_modules' ||
            name === 'output' ||
            name === 'artifacts' ||
            name === 'temp' ||
            name === 'tmp' ||
            name.startsWith('.') ||
            name.startsWith('dist') ||
            name.startsWith('build') ||
            name === 'android' ||
            name === 'ios' ||
            name === 'coverage' ||
            name === 'supabase'
          ) {
            continue;
          }
          walk(fullPath);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name);
          if (extensions.includes(ext) && !entry.name.endsWith('.d.ts')) {
            try {
              const code = fs.readFileSync(fullPath, 'utf-8');
              const fileViolations = this.auditSourceCode(code, fullPath);
              violations.push(...fileViolations);
            } catch {}
          }
        }
      }
    };

    walk(dirPath);
    return violations;
  }
}
