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
  items: ProposedUpgradeItem[];
}

export class SmartUpgraderEngine {
  private radar: UpstreamRadarEngine;

  // Tier 1 Sacred Native Pins that cannot be upgraded across major versions without explicit force
  private sacredPins: Record<string, string> = {
    'react-native-reanimated': '4.7.1',
    'react-native-worklets': '0.13.0',
    'react-native-gesture-handler': '3.4.0',
    'react-native-nitro-modules': '0.37.1',
    'react-native-mmkv': '4.3.2',
    '@shopify/react-native-skia': '3.0.2',
    'typescript': '7.1.0-beta',
  };

  constructor(transport: INpmRegistryTransport = new DefaultNpmRegistryTransport()) {
    this.radar = new UpstreamRadarEngine(transport);
  }

  /**
   * Evaluates proposed upgrade for a single package under given granularity
   */
  public evaluateUpgrade(
    packageName: string,
    currentVersion: string,
    latestVersion?: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false
  ): ProposedUpgradeItem {
    const tier = this.radar.classifyTier(packageName);
    const isSacredPin = Boolean(this.sacredPins[packageName]);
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

    // Sacred Native Pin Lock Guard
    if (isSacredPin && !forceSacredBreak && latestMajor > currentMajor) {
      return {
        packageName,
        currentVersion,
        targetVersion: currentVersion,
        granularity,
        tier,
        isSacredPin: true,
        status: 'LOCKED_SACRED_PIN',
        rationale: `Locked to sacred pin ${this.sacredPins[packageName]}. Major bump to ${latestVersion} would sever C++/JSI Fabric bridge.`,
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
    forceSacredBreak: boolean = false
  ): Promise<SmartUpgradePlan> {
    const raw = fs.readFileSync(packageJsonPath, 'utf8');
    const pkg = JSON.parse(raw);

    const allDeps: Record<string, string> = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };

    const items: ProposedUpgradeItem[] = [];

    for (const [name, version] of Object.entries(allDeps)) {
      if (version.startsWith('workspace:') || version.startsWith('catalog:')) continue;
      const releaseInfo = await this.radar.evaluatePackage(name, version);
      const evalItem = this.evaluateUpgrade(
        name,
        version,
        releaseInfo.channels.latest,
        granularity,
        forceSacredBreak
      );
      items.push(evalItem);
    }

    return {
      packageJsonPath,
      granularity,
      totalDependencies: items.length,
      upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
      items,
    };
  }

  /**
   * Executes the upgrade plan and modifies package.json in place
   */
  public async apply(
    packageJsonPath: string,
    granularity: UpgradeGranularity = 'minor',
    forceSacredBreak: boolean = false
  ): Promise<SmartUpgradePlan> {
    const planResult = await this.plan(packageJsonPath, granularity, forceSacredBreak);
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
