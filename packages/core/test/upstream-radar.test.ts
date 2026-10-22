import { describe, it, expect } from 'vitest';
import {
  UpstreamRadarEngine,
  type INpmRegistryTransport,
} from '../src/radar/upstream-radar.js';

describe('UpstreamRadarEngine (Multi-Channel Upstream Intelligence)', () => {
  const mockTransport: INpmRegistryTransport = {
    async fetchPackageMetadata(pkg: string) {
      if (pkg === 'react-native-reanimated') {
        return {
          'dist-tags': {
            latest: '4.7.1',
            nightly: '4.8.0-nightly-20261022',
          },
          versions: {
            '4.6.0': {},
            '4.7.0': {},
            '4.7.1': {},
          },
        };
      }
      if (pkg === 'expo') {
        return {
          'dist-tags': {
            latest: '58.0.0',
            beta: '58.1.0-beta.2',
            next: '59.0.0-next.1',
          },
        };
      }
      if (pkg === 'my-internal-util') {
        return {
          'dist-tags': {
            latest: '1.2.0',
          },
        };
      }
      return null;
    },
  };

  const radar = new UpstreamRadarEngine(mockTransport);

  it('correctly classifies architectural tiers', () => {
    expect(radar.classifyTier('react-native-reanimated')).toBe(1);
    expect(radar.classifyTier('@shopify/react-native-skia')).toBe(1);
    expect(radar.classifyTier('expo')).toBe(2);
    expect(radar.classifyTier('react-native')).toBe(2);
    expect(radar.classifyTier('@supabase/supabase-js')).toBe(3);
    expect(radar.classifyTier('my-internal-util')).toBe(4);
  });

  it('detects latest updates and major drift', async () => {
    const res = await radar.evaluatePackage('react-native-reanimated', '3.16.1');
    expect(res.packageName).toBe('react-native-reanimated');
    expect(res.tier).toBe(1);
    expect(res.channels.latest).toBe('4.7.1');
    expect(res.channels.nightly).toBe('4.8.0-nightly-20261022');
    expect(res.drift.hasUpdate).toBe(true);
    expect(res.drift.majorDiff).toBe(1); // 4 - 3 = 1
  });

  it('detects preview channels (beta/next/rc) newer than latest', async () => {
    const res = await radar.evaluatePackage('expo', '58.0.0');
    expect(res.packageName).toBe('expo');
    expect(res.channels.latest).toBe('58.0.0');
    expect(res.channels.preview).toBe('59.0.0-next.1');
    expect(res.drift.hasUpdate).toBe(false); // installed == latest
    expect(res.drift.hasPreview).toBe(true);  // preview exists > installed
  });

  it('gracefully handles missing or offline packages', async () => {
    const res = await radar.evaluatePackage('unregistered-foo-bar', '1.0.0');
    expect(res.drift.hasUpdate).toBe(false);
    expect(res.drift.hasPreview).toBe(false);
    expect(res.channels.latest).toBeUndefined();
  });
});
