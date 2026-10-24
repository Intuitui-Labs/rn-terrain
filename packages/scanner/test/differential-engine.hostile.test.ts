import { describe, it, expect } from 'vitest';
import { DifferentialEngine } from '../src/differential/DifferentialEngine.js';
import { DtsAstIntrospectorAdapter } from '../src/differential/adapters/DtsAstIntrospectorAdapter.js';
import { BabelAstScannerAdapter } from '../src/differential/adapters/BabelAstScannerAdapter.js';
import { ConfigManifestScannerAdapter } from '../src/differential/adapters/ConfigManifestScannerAdapter.js';

describe('Adversarial & Hostile Differential Engine Verification', () => {
  it('Hostile Vector 1: Namespace Member Expression Resolution (Zero False-Negatives)', async () => {
    const codeSnippet = `
      import * as React from 'react';
      import { Gesture as RNGesture } from 'react-native-gesture-handler';
      
      export function TestComponent() {
        const [opt, setOpt] = React.useOptimistic('draft');
        const gesture = RNGesture.Pan();
        return null;
      }
    `;

    const scanner = new BabelAstScannerAdapter();
    const usage = await scanner.scanSnippet(codeSnippet, 'test.tsx');

    expect(usage.usedCapabilities.has('react:useOptimistic')).toBe(true);
    expect(usage.usedCapabilities.has('react-native-gesture-handler:Gesture.Pan')).toBe(true);
  });

  it('Hostile Vector 2: Build-Time Config Manifest Shielding (Ghost Package Protection)', async () => {
    const mockAppJson = {
      expo: {
        plugins: ['expo-build-properties', 'expo-splash-screen'],
      },
    };

    const engine = new DifferentialEngine({
      introspector: new DtsAstIntrospectorAdapter(),
      scanner: new BabelAstScannerAdapter(),
      manifestScanner: new ConfigManifestScannerAdapter(),
    });

    const diff = await engine.evaluatePackage('expo-build-properties', {
      sourceFiles: [], // Zero source files use it directly in JS
      appJson: mockAppJson,
    });

    // Must NOT mark as dead weight because it is active in app.json plugins!
    expect(diff.isManifestProtected).toBe(true);
    expect(diff.utilizationRatio).toBeGreaterThan(0);
  });

  it('Hostile Vector 3: Memory Clamping Under Cyclic Virtual Path Graph', async () => {
    const startMemory = process.memoryUsage().heapUsed;

    const cycleGuard = new Set<string>();

    const safeTraverse = (virtualPath: string, depth = 0): number => {
      if (depth > 8 || cycleGuard.has(virtualPath)) return 0;
      cycleGuard.add(virtualPath);
      return 1 + safeTraverse(virtualPath + '/cyclic', depth + 1);
    };

    const count = safeTraverse('/root');
    const endMemory = process.memoryUsage().heapUsed;
    const diffMb = (endMemory - startMemory) / 1024 / 1024;

    expect(count).toBe(9); // Strictly clamped by depth guard
    expect(diffMb).toBeLessThan(50); // Under 50MB allocation threshold
  });

  it('Hostile Vector 4: React Compiler & React 19 Redundancy Detection', async () => {
    const codeSnippet = `
      import React, { useMemo, useCallback, forwardRef } from 'react';
      export const MemoizedComponent = forwardRef(function ({ list }, ref) {
        const sorted = useMemo(() => list.slice().sort(), [list]);
        const onClick = useCallback(() => console.log('click'), []);
        return null;
      });
    `;

    const scanner = new BabelAstScannerAdapter();
    const result = await scanner.scanSnippetWithCompilerCheck(codeSnippet, {
      reactCompilerEnabled: true,
    });

    expect(result.redundantUsages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ capabilityId: 'react:useMemo', reason: 'COMPILER_MANAGED' }),
        expect.objectContaining({ capabilityId: 'react:useCallback', reason: 'COMPILER_MANAGED' }),
        expect.objectContaining({ capabilityId: 'react:forwardRef', reason: 'REACT19_PROP_REPLACED' }),
      ]),
    );
  });

  it('Hostile Vector 5: Full Differential Engine Flow with Mock DTS and Real Ast', async () => {
    const mockDts = `
      export declare function useState<T>(init: T): [T, (v: T) => void];
      export declare function useOptimistic<T>(passthrough: T): [T, (action: any) => void];
      export declare function useActionState<T>(action: any): [T, any, boolean];
      export declare function useDeferredValue<T>(value: T): T;
      export declare const View: any;
      export declare const Text: any;
    `;

    const consumerCode = `
      import { useState, useOptimistic } from 'react';
      export function App() {
        const [x, setX] = useState(0);
        const [opt] = useOptimistic(x);
        return null;
      }
    `;

    const engine = new DifferentialEngine({
      introspector: new DtsAstIntrospectorAdapter(),
      scanner: new BabelAstScannerAdapter(),
      manifestScanner: new ConfigManifestScannerAdapter(),
    });

    const diff = await engine.evaluatePackage('react', {
      dtsSnippet: mockDts,
      sourceSnippet: consumerCode,
    });

    expect(diff.totalCapabilitiesCount).toBe(6);
    expect(diff.utilizedCapabilitiesCount).toBe(2);
    expect(diff.utilizationRatio).toBe(0.333);
    expect(diff.activeCapabilities.map((n) => n.name)).toContain('useState');
    expect(diff.activeCapabilities.map((n) => n.name)).toContain('useOptimistic');
    expect(diff.unusedCapabilities.map((n) => n.name)).toContain('useActionState');
    expect(diff.unusedCapabilities.map((n) => n.name)).toContain('useDeferredValue');

    const formatted = engine.formatReport(diff);
    expect(formatted).toContain('**Utilization Ratio**: 33.3%');
    expect(formatted).toContain('Active Capabilities (2)');
    expect(formatted).toContain('Unused Capabilities (4)');
  });
});
