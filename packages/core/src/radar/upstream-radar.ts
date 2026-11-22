/**
 * @file upstream-radar.ts
 * Multi-Channel Upstream Dependency & Environment Radar Engine.
 *
 * Full-spectrum intelligence across the entire development substrate:
 * 1. Multi-channel remote package releases:
 *    - `latest`: Stable production releases
 *    - `preview`: True future prereleases (beta, rc, next, canary, alpha) strictly newer than latest
 *    - `nightly`: Upstream snapshots
 * 2. Monorepo dependency universe scanning (dependencies, devDependencies, peerDependencies)
 * 3. Architectural Weight & Tiers:
 *    - Tier 1: Critical Native Architecture (Sacred Pins: Reanimated, RNGH, Worklets, Nitro, Skia, TypeScript)
 *    - Tier 2: Framework Runtime Matrix (Expo SDK, React Native, React)
 *    - Tier 3: Database, ORM & Contracts (Kysely, Drizzle, Zod, Supabase)
 *    - Tier 4: Utilities, UI Primitives & Linters
 */

import semver from 'semver';
import fs from 'node:fs';
import path from 'node:path';

export interface UpstreamPackageReleaseInfo {
  packageName: string;
  installedVersion: string;
  allDeclaredVersions?: string[];
  hasVersionDivergence?: boolean;
  tier: 1 | 2 | 3 | 4;
  sources?: string[];
  channels: {
    latest?: string;
    preview?: string;
    nightly?: string;
  };
  drift: {
    hasUpdate: boolean;
    hasPreview: boolean;
    isAheadOfLatest: boolean;
    majorDiff: number;
  };
}

export interface WorkspaceDivergenceEntry {
  packageName: string;
  versions: Array<{ version: string; sources: string[] }>;
}

export interface UpstreamRadarReport {
  timestamp: string;
  packagesScanned: number;
  totalWithUpdates: number;
  totalWithPreviews: number;
  results: UpstreamPackageReleaseInfo[];
}

export interface WorkspaceRadarOptions {
  /** Glob/substring filter on workspace relative path or package name (e.g. "gurudevi-mobile", "packages/core") */
  filter?: string;
  /** Include pnpm-workspace.yaml overrides (default: true) */
  includeOverrides?: boolean;
  /** Filter to a specific architectural tier (1-4) */
  tier?: 1 | 2 | 3 | 4;
  /** Only return packages with updates or previews */
  updatesOnly?: boolean;
}

export interface WorkspaceRadarReport extends UpstreamRadarReport {
  rootDir: string;
  manifestsScanned: number;
  overridesScanned: number;
  totalDivergentPackages: number;
  divergences: WorkspaceDivergenceEntry[];
}

export interface INpmRegistryTransport {
  fetchPackageMetadata(packageName: string): Promise<any>;
}

export class DefaultNpmRegistryTransport implements INpmRegistryTransport {
  private cache = new Map<string, any>();

  public async fetchPackageMetadata(packageName: string): Promise<any> {
    if (this.cache.has(packageName)) {
      return this.cache.get(packageName);
    }

    try {
      // Encode scoped packages properly (@foo/bar -> @foo%2Fbar)
      const encoded = packageName.startsWith('@')
        ? `@${encodeURIComponent(packageName.slice(1))}`
        : encodeURIComponent(packageName);

      const url = `https://registry.npmjs.org/${encoded}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8' },
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) return null;
      const data = await res.json();
      this.cache.set(packageName, data);
      return data;
    } catch {
      return null;
    }
  }
}

export class UpstreamRadarEngine {
  constructor(private transport: INpmRegistryTransport = new DefaultNpmRegistryTransport()) {}

  /**
   * Classify package into architectural weight tiers
   */
  public classifyTier(packageName: string): 1 | 2 | 3 | 4 {
    const tier1 = [
      'react-native-reanimated',
      'react-native-gesture-handler',
      'react-native-worklets',
      'react-native-mmkv',
      'react-native-nitro-modules',
      'react-native-skia',
      '@shopify/react-native-skia',
      'typescript',
    ];
    if (tier1.includes(packageName)) return 1;

    const tier2 = ['expo', 'expo-router', 'react-native', 'react', 'react-dom'];
    if (tier2.includes(packageName) || packageName.startsWith('@expo/') || packageName.startsWith('expo-')) return 2;

    const tier3 = ['kysely', 'drizzle-orm', 'zod', '@supabase/supabase-js', 'zenstack', '@op-engineering/op-sqlite'];
    if (
      tier3.includes(packageName) ||
      packageName.startsWith('@supabase/') ||
      packageName.startsWith('@powersync/') ||
      packageName.startsWith('@zenstackhq/')
    ) {
      return 3;
    }

    return 4;
  }

  /**
   * Evaluate upstream releases for a single package
   */
  public async evaluatePackage(
    packageName: string,
    installedVersion: string,
    metadataOverride?: any
  ): Promise<UpstreamPackageReleaseInfo> {
    const tier = this.classifyTier(packageName);
    const cleanInstalled = semver.clean(installedVersion) || semver.minVersion(installedVersion)?.version || '0.0.0';

    const meta = metadataOverride ?? (await this.transport.fetchPackageMetadata(packageName));
    const distTags = meta?.['dist-tags'] || {};
    const versions = meta?.versions ? Object.keys(meta.versions) : [];

    const latest = distTags.latest;
    let preview: string | undefined = undefined;
    let nightly: string | undefined = undefined;

    // Detect candidate previews newer than latest
    const previewCandidates: string[] = [];
    for (const tag of ['beta', 'rc', 'next', 'canary', 'alpha']) {
      if (distTags[tag] && semver.valid(distTags[tag])) {
        previewCandidates.push(distTags[tag]);
      }
    }

    // Sort preview candidates and take highest
    if (previewCandidates.length > 0) {
      previewCandidates.sort((a, b) => semver.rcompare(a, b));
      const highestCandidate = previewCandidates[0];
      if (highestCandidate && (!latest || semver.gt(highestCandidate, latest))) {
        preview = highestCandidate;
      }
    }

    if (distTags.nightly) nightly = distTags.nightly;
    if (distTags.dev) nightly = distTags.dev;

    // Calculate drift metrics
    const cleanLatest = latest && semver.valid(latest) ? latest : undefined;
    const hasUpdate = Boolean(cleanLatest && semver.gt(cleanLatest, cleanInstalled));
    const hasPreview = Boolean(preview && semver.gt(preview, cleanInstalled));
    const isAheadOfLatest = Boolean(cleanLatest && semver.gt(cleanInstalled, cleanLatest));

    let majorDiff = 0;
    if (cleanLatest && semver.valid(cleanInstalled)) {
      majorDiff = Math.max(0, semver.major(cleanLatest) - semver.major(cleanInstalled));
    }

    return {
      packageName,
      installedVersion,
      tier,
      channels: {
        latest,
        preview,
        nightly,
      },
      drift: {
        hasUpdate,
        hasPreview,
        isAheadOfLatest,
        majorDiff,
      },
    };
  }

  /**
   * Scans a package.json file on disk and runs radar across all dependencies
   */
  public async scanPackageJson(packageJsonPath: string): Promise<UpstreamRadarReport> {
    const raw = fs.readFileSync(packageJsonPath, 'utf8');
    const pkg = JSON.parse(raw);

    const allDeps: Record<string, string> = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
      ...(pkg.peerDependencies || {}),
    };

    const entries = Object.entries(allDeps).filter(
      ([, version]) => !version.startsWith('workspace:') && !version.startsWith('catalog:') && !version.startsWith('link:')
    );

    const results = await this.evaluateEntriesInBatches(entries.map(([name, version]) => ({ name, version })));

    return {
      timestamp: new Date().toISOString(),
      packagesScanned: results.length,
      totalWithUpdates: results.filter((r) => r.drift.hasUpdate).length,
      totalWithPreviews: results.filter((r) => r.drift.hasPreview).length,
      results,
    };
  }

  /**
   * Discovers workspace package.json paths from pnpm-workspace.yaml or root package.json
   */
  public collectWorkspaceManifests(rootDir: string, filter?: string): string[] {
    const resolvedRoot = path.resolve(rootDir);
    const manifests = new Set<string>();
    const rootPkgPath = path.join(resolvedRoot, 'package.json');
    if (fs.existsSync(rootPkgPath)) manifests.add(rootPkgPath);

    const patterns: string[] = [];
    const wsYamlPath = path.join(resolvedRoot, 'pnpm-workspace.yaml');
    if (fs.existsSync(wsYamlPath)) {
      const lines = fs.readFileSync(wsYamlPath, 'utf8').split(/\r?\n/);
      let inPackages = false;
      for (const line of lines) {
        if (/^packages:\s*$/.test(line.trimEnd())) {
          inPackages = true;
          continue;
        }
        if (inPackages && /^[a-zA-Z]/.test(line)) {
          inPackages = false;
          continue;
        }
        if (!inPackages) continue;
        const m = line.match(/^\s*-\s*(['"]?)([^'"\s#]+)\1/);
        if (m && m[2]) patterns.push(m[2]);
      }
    } else if (fs.existsSync(rootPkgPath)) {
      try {
        const rootJson = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
        if (Array.isArray(rootJson.workspaces)) {
          patterns.push(...rootJson.workspaces);
        }
      } catch {}
    }

    for (const pattern of patterns) {
      if (pattern.startsWith('!')) continue;
      if (pattern.includes('**')) {
        const prefix = pattern.split('**')[0]!.replace(/\/$/, '');
        const baseDir = prefix ? path.join(resolvedRoot, prefix) : resolvedRoot;
        if (!fs.existsSync(baseDir)) continue;
        const walk = (dir: string) => {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.tmp-worktrees') continue;
            const full = path.join(dir, entry.name);
            const pkgJson = path.join(full, 'package.json');
            if (fs.existsSync(pkgJson)) manifests.add(pkgJson);
            walk(full);
          }
        };
        walk(baseDir);
      } else if (pattern.endsWith('/*')) {
        const baseDir = path.join(resolvedRoot, pattern.slice(0, -2));
        if (!fs.existsSync(baseDir)) continue;
        for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
          if (!entry.isDirectory() || entry.name === 'node_modules') continue;
          const pkgJson = path.join(baseDir, entry.name, 'package.json');
          if (fs.existsSync(pkgJson)) manifests.add(pkgJson);
        }
      } else {
        const pkgJson = path.join(resolvedRoot, pattern, 'package.json');
        if (fs.existsSync(pkgJson)) manifests.add(pkgJson);
      }
    }

    const all = Array.from(manifests);
    if (!filter) return all;

    const needle = filter.toLowerCase();
    return all.filter((manifestPath) => {
      const rel = path.relative(resolvedRoot, manifestPath).replace(/\\/g, '/').toLowerCase();
      if (rel.includes(needle)) return true;
      try {
        const pkg = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        return typeof pkg.name === 'string' && pkg.name.toLowerCase().includes(needle);
      } catch {
        return false;
      }
    });
  }

  /**
   * Parses pnpm-workspace.yaml overrides into a package -> version map
   */
  public parseWorkspaceOverrides(rootDir: string): Map<string, string> {
    const overrides = new Map<string, string>();
    const wsYamlPath = path.join(path.resolve(rootDir), 'pnpm-workspace.yaml');
    if (!fs.existsSync(wsYamlPath)) return overrides;

    const lines = fs.readFileSync(wsYamlPath, 'utf8').split(/\r?\n/);
    let inOverrides = false;
    for (const line of lines) {
      if (/^overrides:\s*$/.test(line.trimEnd())) {
        inOverrides = true;
        continue;
      }
      if (inOverrides && /^[a-zA-Z]/.test(line)) {
        inOverrides = false;
        continue;
      }
      if (!inOverrides) continue;
      const m = line.match(/^\s*(['"]?)([^'":\s]+)\1\s*:\s*(['"]?)([^'"\s#]+)\3/);
      if (!m) continue;
      const [, , name, , rawVer] = m;
      if (!name || !rawVer || name.includes('>') || rawVer === '*' || rawVer.startsWith('link:') || rawVer.startsWith('npm:')) continue;
      overrides.set(name, rawVer);
    }
    return overrides;
  }

  /**
   * Scans the full monorepo workspace (all manifests + pnpm-workspace.yaml overrides)
   */
  public async scanWorkspace(
    rootDir: string,
    options: WorkspaceRadarOptions = {}
  ): Promise<WorkspaceRadarReport> {
    const resolvedRoot = path.resolve(rootDir);
    const manifests = this.collectWorkspaceManifests(resolvedRoot, options.filter);
    const aggregated = new Map<string, { versions: Map<string, Set<string>>; sources: Set<string> }>();

    const recordDep = (name: string, version: string, source: string) => {
      if (
        !version ||
        version.startsWith('workspace:') ||
        version.startsWith('catalog:') ||
        version.startsWith('link:') ||
        version.startsWith('npm:') ||
        version === '*'
      ) {
        return;
      }
      if (!aggregated.has(name)) {
        aggregated.set(name, { versions: new Map(), sources: new Set() });
      }
      const entry = aggregated.get(name)!;
      if (!entry.versions.has(version)) entry.versions.set(version, new Set());
      entry.versions.get(version)!.add(source);
      entry.sources.add(source);
    };

    for (const manifestPath of manifests) {
      try {
        const pkg = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const rel = path.relative(resolvedRoot, manifestPath).replace(/\\/g, '/') || 'package.json';
        for (const sec of ['dependencies', 'devDependencies', 'peerDependencies']) {
          const section = pkg[sec];
          if (!section || typeof section !== 'object') continue;
          for (const [name, version] of Object.entries(section)) {
            if (typeof version === 'string') recordDep(name, version, rel);
          }
        }
      } catch {}
    }

    let overridesScanned = 0;
    if (options.includeOverrides !== false && !options.filter) {
      const overrides = this.parseWorkspaceOverrides(resolvedRoot);
      overridesScanned = overrides.size;
      for (const [name, version] of overrides.entries()) {
        recordDep(name, version, 'pnpm-workspace.yaml (overrides)');
      }
    }

    const divergences: WorkspaceDivergenceEntry[] = [];
    const entries = Array.from(aggregated.entries())
      .filter(([name]) => !options.tier || this.classifyTier(name) === options.tier)
      .map(([name, data]) => {
        const allDeclaredVersions = Array.from(data.versions.keys());
        const hasVersionDivergence = allDeclaredVersions.length > 1;
        if (hasVersionDivergence) {
          divergences.push({
            packageName: name,
            versions: allDeclaredVersions.map((ver) => ({
              version: ver,
              sources: Array.from(data.versions.get(ver)!),
            })),
          });
        }
        return {
          name,
          version: allDeclaredVersions[0] || '0.0.0',
          allDeclaredVersions,
          hasVersionDivergence,
          sources: Array.from(data.sources),
        };
      });

    const evaluated = await this.evaluateEntriesInBatches(entries);
    const results = options.updatesOnly
      ? evaluated.filter((r) => r.drift.hasUpdate || r.drift.hasPreview)
      : evaluated;

    return {
      timestamp: new Date().toISOString(),
      rootDir: resolvedRoot,
      manifestsScanned: manifests.length,
      overridesScanned,
      packagesScanned: evaluated.length,
      totalWithUpdates: evaluated.filter((r) => r.drift.hasUpdate).length,
      totalWithPreviews: evaluated.filter((r) => r.drift.hasPreview).length,
      totalDivergentPackages: divergences.length,
      divergences,
      results,
    };
  }

  private async evaluateEntriesInBatches(
    entries: Array<{
      name: string;
      version: string;
      allDeclaredVersions?: string[];
      hasVersionDivergence?: boolean;
      sources?: string[];
    }>,
    concurrency: number = 20
  ): Promise<UpstreamPackageReleaseInfo[]> {
    const results: UpstreamPackageReleaseInfo[] = [];
    for (let i = 0; i < entries.length; i += concurrency) {
      const batch = entries.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(async (item) => {
          const info = await this.evaluatePackage(item.name, item.version);
          if (item.sources) info.sources = item.sources;
          if (item.allDeclaredVersions && item.allDeclaredVersions.length > 1) {
            info.allDeclaredVersions = item.allDeclaredVersions;
            info.hasVersionDivergence = true;
          }
          return info;
        })
      );
      results.push(...batchResults);
    }
    return results;
  }
}
