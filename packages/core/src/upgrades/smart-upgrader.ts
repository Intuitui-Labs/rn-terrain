/**
 * @file smart-upgrader.ts
 * Smart Tiered Dependency Upgrade Engine for React Native & Monorepos.
 *
 * Ingests & generalizes smart-upgrade-deps.mjs:
 * 1. Strictly protects Sacred Native Pins (Tier 1) from unintended breaking bumps
 * 2. Provides granular upgrade channels:
 *    - `patch`: Bugfix patches only (major and minor held constant)
 *    - `minor`: Backward-compatible feature and patch releases (major held constant)
 *    - `major`: Upstream major bumps, excluding locked sacred native pins
 * 3. Supports dry-run audit or direct in-place atomic writes to package.json
 */

import fs from 'node:fs';
import path from 'node:path';
import semver from 'semver';
import {
  UpstreamRadarEngine,
  type INpmRegistryTransport,
  DefaultNpmRegistryTransport,
} from '../radar/upstream-radar.js';

export type UpgradeGranularity = 'patch' | 'minor' | 'major';

export interface ProposedUpgradeItem {
  packageName: string;
  currentVersion: string;
  targetVersion: string;
  /** Advisory upstream version when a Sacred Pin is locked (suggestion only, never auto-applied) */
  suggestedVersion?: string;
  granularity: UpgradeGranularity;
  tier: 1 | 2 | 3 | 4;
  isSacredPin: boolean;
  status: 'UPGRADE' | 'LOCKED_SACRED_PIN' | 'UP_TO_DATE' | 'SKIPPED';
  rationale?: string;
}

export interface SmartUpgradePlan {
  packageJsonPath: string;
  granularity: UpgradeGranularity;
  totalDependencies: number;
  upgradesAvailable: number;
  sacredSuggestions: number;
  items: ProposedUpgradeItem[];
}

export class SmartUpgraderEngine {
  private radar: UpstreamRadarEngine;

  // Fallback Tier 1 Sacred Native Pins; dynamically augmented from scripts/lib/dependency-cohorts.mjs when present
  private sacredPins: Record<string, string> = {
    'react-native-reanimated': '4.8.0',
    'react-native-worklets': '0.14.0',
    'react-native-gesture-handler': '3.5.0',
    'react-native-nitro-modules': '0.37.2',
    'react-native-mmkv': '4.3.2',
    'react-native-skia': '^3.11.0',
    '@shopify/react-native-skia': '^3.11.0',
    'typescript': '7.1.0-beta',
  };

  constructor(transport: INpmRegistryTransport = new DefaultNpmRegistryTransport()) {
    this.radar = new UpstreamRadarEngine(transport);
  }

  /**
   * Loads SACRED_NATIVE pins from workspace scripts/lib/dependency-cohorts.mjs if present
   */
  public loadWorkspaceSacredPins(rootDir: string): Record<string, string> {
    const merged: Record<string, string> = { ...this.sacredPins };
    const cohortsPath = path.join(path.resolve(rootDir), 'scripts', 'lib', 'dependency-cohorts.mjs');
    if (!fs.existsSync(cohortsPath)) return merged;

    try {
      const raw = fs.readFileSync(cohortsPath, 'utf8');
      const block = raw.match(/SACRED_NATIVE\s*:\s*\{[\s\S]*?packages\s*:\s*\{([\s\S]*?)\}/);
      if (block && block[1]) {
        const entryRe = /['"]([^'"]+)['"]\s*:\s*['"]([^'"]+)['"]/g;
        let m: RegExpExecArray | null;
        while ((m = entryRe.exec(block[1])) !== null) {
          if (m[1] && m[2]) merged[m[1]] = m[2];
        }
      }
    } catch {}
    return merged;
  }

  /**
   * Evaluates proposed upgrade for a single package under given granularity
   */
  public evaluateUpgrade(
    packageName: string,
    currentVersion: string,
    latestVersion?: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false,
    sacredMap: Record<string, string> = this.sacredPins
  ): ProposedUpgradeItem {
    const tier = this.radar.classifyTier(packageName);
    const isSacredPin = Boolean(sacredMap[packageName]);
    const cleanCurrent = semver.clean(currentVersion) || semver.minVersion(currentVersion)?.version || '0.0.0';

    if (!latestVersion || !semver.valid(latestVersion)) {
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        granularity,
        tier,
        isSacredPin,
        status: 'UP_TO_DATE',
      };
    }

    if (!semver.gt(latestVersion, cleanCurrent)) {
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        granularity,
        tier,
        isSacredPin,
        status: 'UP_TO_DATE',
      };
    }

    const currentMajor = semver.major(cleanCurrent);
    const currentMinor = semver.minor(cleanCurrent);
    const latestMajor = semver.major(latestVersion);
    const latestMinor = semver.minor(latestVersion);

    // Sacred Native Pin Guard: never auto-upgrade without --force-sacred-break, but always surface advisory suggestion
    if (isSacredPin && !forceSacredBreak) {
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        suggestedVersion: latestVersion,
        granularity,
        tier,
        isSacredPin: true,
        status: 'LOCKED_SACRED_PIN',
        rationale: `Sacred pin (${sacredMap[packageName]}). Suggested upstream: ${latestVersion} (manual sign-off required; pass --force-sacred-break to apply).`,
      };
    }

    // Granularity Filters
    if (granularity === 'patch') {
      if (latestMajor === currentMajor && latestMinor === currentMinor) {
        return {
          packageName,
          currentVersion,
          targetVersion: latestVersion,
          granularity,
          tier,
          isSacredPin,
          status: 'UPGRADE',
        };
      }
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        granularity,
        tier,
        isSacredPin,
        status: 'SKIPPED',
        rationale: `Target ${latestVersion} is beyond patch scope.`,
      };
    }

    if (granularity === 'minor') {
      if (latestMajor === currentMajor) {
        return {
          packageName,
          currentVersion,
          targetVersion: latestVersion,
          granularity,
          tier,
          isSacredPin,
          status: 'UPGRADE',
        };
      }
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        granularity,
        tier,
        isSacredPin,
        status: 'SKIPPED',
        rationale: `Target ${latestVersion} is a major bump (requested --minor).`,
      };
    }

    // Granularity === 'major'
    return {
      packageName,
      currentVersion,
      targetVersion: latestVersion,
      granularity,
      tier,
      isSacredPin,
      status: 'UPGRADE',
    };
  }

  /**
   * Plan upgrades for a package.json file on disk
   */
  public async plan(
    packageJsonPath: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false,
    workspaceRoot?: string
  ): Promise<SmartUpgradePlan> {
    const raw = fs.readFileSync(packageJsonPath, 'utf8');
    const pkg = JSON.parse(raw);
    const sacredMap = this.loadWorkspaceSacredPins(workspaceRoot || path.dirname(packageJsonPath));

    const allDeps: Record<string, string> = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };

    const entries = Object.entries(allDeps).filter(
      ([, version]) => !version.startsWith('workspace:') && !version.startsWith('catalog:') && !version.startsWith('link:')
    );

    const items: ProposedUpgradeItem[] = [];
    const CONCURRENCY = 20;
    for (let i = 0; i < entries.length; i += CONCURRENCY) {
      const batch = entries.slice(i, i + CONCURRENCY);
      const batchItems = await Promise.all(
        batch.map(async ([name, version]) => {
          const releaseInfo = await this.radar.evaluatePackage(name, version);
          return this.evaluateUpgrade(
            name,
            version,
            releaseInfo.channels.latest,
            granularity,
            forceSacredBreak,
            sacredMap
          );
        })
      );
      items.push(...batchItems);
    }

    return {
      packageJsonPath,
      granularity,
      totalDependencies: items.length,
      upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
      sacredSuggestions: items.filter((i) => i.status === 'LOCKED_SACRED_PIN' && Boolean(i.suggestedVersion)).length,
      items,
    };
  }

  /**
   * Plan upgrades for pnpm-workspace.yaml overrides
   */
  public async planOverrides(
    rootDir: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false
  ): Promise<SmartUpgradePlan> {
    const wsYamlPath = path.join(path.resolve(rootDir), 'pnpm-workspace.yaml');
    const sacredMap = this.loadWorkspaceSacredPins(rootDir);
    const overrides = this.radar.parseWorkspaceOverrides(rootDir);
    const entries = Array.from(overrides.entries());

    const items: ProposedUpgradeItem[] = [];
    const CONCURRENCY = 20;
    for (let i = 0; i < entries.length; i += CONCURRENCY) {
      const batch = entries.slice(i, i + CONCURRENCY);
      const batchItems = await Promise.all(
        batch.map(async ([name, version]) => {
          const releaseInfo = await this.radar.evaluatePackage(name, version);
          return this.evaluateUpgrade(
            name,
            version,
            releaseInfo.channels.latest,
            granularity,
            forceSacredBreak,
            sacredMap
          );
        })
      );
      items.push(...batchItems);
    }

    return {
      packageJsonPath: wsYamlPath,
      granularity,
      totalDependencies: items.length,
      upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
      sacredSuggestions: items.filter((i) => i.status === 'LOCKED_SACRED_PIN' && Boolean(i.suggestedVersion)).length,
      items,
    };
  }

  /**
   * Applies upgrade plan to pnpm-workspace.yaml overrides in place
   */
  public async applyOverrides(
    rootDir: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false
  ): Promise<SmartUpgradePlan> {
    const planResult = await this.planOverrides(rootDir, granularity, forceSacredBreak);
    const wsYamlPath = planResult.packageJsonPath;
    if (!fs.existsSync(wsYamlPath) || planResult.upgradesAvailable === 0) return planResult;

    const upgrades = new Map<string, string>();
    for (const item of planResult.items) {
      if (item.status === 'UPGRADE') {
        const prefix = item.currentVersion.startsWith('^') ? '^' : item.currentVersion.startsWith('~') ? '~' : '';
        upgrades.set(item.packageName, `${prefix}${item.targetVersion}`);
      }
    }

    const lines = fs.readFileSync(wsYamlPath, 'utf8').split('\n');
    let inOverrides = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (/^overrides:\s*$/.test(line.trimEnd())) {
        inOverrides = true;
        continue;
      }
      if (inOverrides && /^[a-zA-Z]/.test(line)) {
        inOverrides = false;
        continue;
      }
      if (!inOverrides) continue;
      const m = line.match(/^(\s*)(['"]?)([^'":\s]+)\2(\s*:\s*)(['"]?)([^'"\s#]+)\5(.*)$/);
      if (!m) continue;
      const [, indent, q1, pkg, colon, q2, , rest] = m;
      if (pkg && upgrades.has(pkg)) {
        lines[i] = `${indent}${q1}${pkg}${q1}${colon}${q2}${upgrades.get(pkg)}${q2}${rest}`;
      }
    }

    fs.writeFileSync(wsYamlPath, lines.join('\n'), 'utf8');
    return planResult;
  }

  /**
   * Executes the upgrade plan and modifies package.json in place
   */
  public async apply(
    packageJsonPath: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false,
    workspaceRoot?: string
  ): Promise<SmartUpgradePlan> {
    const planResult = await this.plan(packageJsonPath, granularity, forceSacredBreak, workspaceRoot);
    const raw = fs.readFileSync(packageJsonPath, 'utf8');
    const pkg = JSON.parse(raw);

    for (const item of planResult.items) {
      if (item.status === 'UPGRADE') {
        const prefix = item.currentVersion.startsWith('^') ? '^' : item.currentVersion.startsWith('~') ? '~' : '';
        const newPin = `${prefix}${item.targetVersion}`;

        if (pkg.dependencies && pkg.dependencies[item.packageName]) {
          pkg.dependencies[item.packageName] = newPin;
        } else if (pkg.devDependencies && pkg.devDependencies[item.packageName]) {
          pkg.devDependencies[item.packageName] = newPin;
        }
      }
    }

    fs.writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    return planResult;
  }
}
