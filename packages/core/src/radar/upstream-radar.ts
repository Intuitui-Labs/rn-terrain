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
  tier: 1 | 2 | 3 | 4;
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

export interface UpstreamRadarReport {
  timestamp: string;
  packagesScanned: number;
  totalWithUpdates: number;
  totalWithPreviews: number;
  results: UpstreamPackageReleaseInfo[];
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
      '@shopify/react-native-skia',
      'typescript',
    ];
    if (tier1.includes(packageName)) return 1;

    const tier2 = ['expo', 'expo-router', 'react-native', 'react', 'react-dom'];
    if (tier2.includes(packageName) || packageName.startsWith('@expo/')) return 2;

    const tier3 = ['kysely', 'drizzle-orm', 'zod', '@supabase/supabase-js', 'zenstack'];
    if (tier3.includes(packageName) || packageName.startsWith('@supabase/')) return 3;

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

    const results: UpstreamPackageReleaseInfo[] = [];

    for (const [name, version] of Object.entries(allDeps)) {
      if (version.startsWith('workspace:') || version.startsWith('catalog:')) continue;
      const info = await this.evaluatePackage(name, version);
      results.push(info);
    }

    return {
      timestamp: new Date().toISOString(),
      packagesScanned: results.length,
      totalWithUpdates: results.filter((r) => r.drift.hasUpdate).length,
      totalWithPreviews: results.filter((r) => r.drift.hasPreview).length,
      results,
    };
  }
}
