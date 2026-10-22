import { describe, it, expect } from 'vitest';
import {
  SmartUpgraderEngine,
  type UpgradeGranularity,
} from '../src/upgrades/smart-upgrader.js';
import type { INpmRegistryTransport } from '../src/radar/upstream-radar.js';

describe('SmartUpgraderEngine (Tiered Upgrades & Sacred Pin Protection)', () => {
  const mockTransport: INpmRegistryTransport = {
    async fetchPackageMetadata(pkg: string) {
      if (pkg === 'react-native-reanimated') {
        return { 'dist-tags': { latest: '5.0.0' } };
      }
      if (pkg === 'hono') {
        return { 'dist-tags': { latest: '4.6.8' } };
      }
      if (pkg === 'chalk') {
        return { 'dist-tags': { latest: '5.4.1' } };
      }
      return null;
    },
  };

  const upgrader = new SmartUpgraderEngine(mockTransport);

  it('strictly locks Sacred Native Pins against major breaking upgrades', () => {
    // Current is 4.7.1, latest is 5.0.0
    const item = upgrader.evaluateUpgrade(
      'react-native-reanimated',
      '4.7.1',
      '5.0.0',
      'major',
      false // no force
    );

    expect(item.status).toBe('LOCKED_SACRED_PIN');
    expect(item.targetVersion).toBe('4.7.1');
    expect(item.isSacredPin).toBe(true);
    expect(item.rationale).toContain('sever C++/JSI Fabric bridge');
  });

  it('allows sacred pin major bump only when forceSacredBreak is true', () => {
    const item = upgrader.evaluateUpgrade(
      'react-native-reanimated',
      '4.7.1',
      '5.0.0',
      'major',
      true // force
    );

    expect(item.status).toBe('UPGRADE');
    expect(item.targetVersion).toBe('5.0.0');
  });

  it('respects patch granularity (skips minor/major changes)', () => {
    // Current 4.6.1, latest 4.6.8 -> valid patch
    const patchItem = upgrader.evaluateUpgrade('hono', '4.6.1', '4.6.8', 'patch');
    expect(patchItem.status).toBe('UPGRADE');
    expect(patchItem.targetVersion).toBe('4.6.8');

    // Current 4.5.0, latest 4.6.8 -> minor change, should skip under --patch
    const skipItem = upgrader.evaluateUpgrade('hono', '4.5.0', '4.6.8', 'patch');
    expect(skipItem.status).toBe('SKIPPED');
    expect(skipItem.targetVersion).toBe('4.5.0');
  });

  it('respects minor granularity (allows minor and patch, skips major)', () => {
    // Current 4.5.0, latest 4.6.8 -> valid minor
    const minorItem = upgrader.evaluateUpgrade('hono', '4.5.0', '4.6.8', 'minor');
    expect(minorItem.status).toBe('UPGRADE');

    // Current 4.17.21, latest 5.4.1 -> major bump, should skip under --minor
    const skipMajor = upgrader.evaluateUpgrade('chalk', '4.17.21', '5.4.1', 'minor');
    expect(skipMajor.status).toBe('SKIPPED');
  });

  it('allows major bumps for non-sacred packages under --major', () => {
    const majorItem = upgrader.evaluateUpgrade('chalk', '4.17.21', '5.4.1', 'major');
    expect(majorItem.status).toBe('UPGRADE');
    expect(majorItem.targetVersion).toBe('5.4.1');
  });
});
