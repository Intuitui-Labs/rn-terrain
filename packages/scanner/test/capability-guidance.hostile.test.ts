import { describe, it, expect } from 'vitest';
import { SemanticGuidanceAdapter } from '../src/differential/adapters/SemanticGuidanceAdapter.js';
import { DifferentialEngine } from '../src/differential/DifferentialEngine.js';
import { DtsAstIntrospectorAdapter } from '../src/differential/adapters/DtsAstIntrospectorAdapter.js';
import { BabelAstScannerAdapter } from '../src/differential/adapters/BabelAstScannerAdapter.js';

describe('Hostile Red-Team: Semantic Capability Guidance & Affordance Contracts', () => {
  it('Hostile Vector 1: Malformed JSDoc Deprecation Sanitization (Zero Bogus Contamination)', () => {
    const maliciousDts = `
      /**
       * Old component
       * @deprecated don't use this lol
       */
      export declare const BogusComp: any;

      /**
       * Script injection attempt in deprecation
       * @deprecated <script>alert('xss')</script> Use \`ModernAction\` instead
       */
      export declare function MaliciousFunc(): void;

      /**
       * Empty deprecation
       * @deprecated
       */
      export declare function EmptyDep(): void;
    `;

    const guidance = new SemanticGuidanceAdapter();
    const synthesized = guidance.synthesizeGuidanceFromDts('test-pkg', maliciousDts);

    expect(synthesized).toHaveLength(3);

    const bogus = synthesized.find((s) => s.symbolName === 'BogusComp');
    expect(bogus).toBeDefined();
    // Must NOT adopt "lol" or "this" as a displacement target
    expect(bogus?.displaces).toEqual([]);
    expect(bogus?.displacementStatus).toBeUndefined();

    const malicious = synthesized.find((s) => s.symbolName === 'MaliciousFunc');
    expect(malicious).toBeDefined();
    // Must cleanly extract "ModernAction" and ignore script tag
    expect(malicious?.displaces).toEqual(['ModernAction']);
    expect(malicious?.displacementStatus?.displacedBy).toBe('ModernAction');

    const empty = synthesized.find((s) => s.symbolName === 'EmptyDep');
    expect(empty?.antiPatterns).toContain('Do NOT use EmptyDep; it is deprecated upstream');
  });

  it('Hostile Vector 2: React Compiler Redundancy & Guidance Discrimination', () => {
    const guidance = new SemanticGuidanceAdapter();

    const useActionStateGuide = guidance.getGuidance('react:useActionState');
    expect(useActionStateGuide).toBeDefined();
    expect(useActionStateGuide?.reactCompilerStatus).toBe('MANAGED');
    expect(useActionStateGuide?.canonicalSnippet).toContain('useActionState');
    expect(useActionStateGuide?.antiPatterns[0]).toContain('formAction');

    const useCallbackGuide = guidance.getGuidance('react:useCallback');
    expect(useCallbackGuide).toBeDefined();
    expect(useCallbackGuide?.reactCompilerStatus).toBe('MANUAL_REQUIRED');
    expect(useCallbackGuide?.antiPatterns[0]).toContain('React Compiler is active');
  });

  it('Hostile Vector 3: Strict Symbol-Level Displacement (Non-Circular)', () => {
    const guidance = new SemanticGuidanceAdapter();

    const flatListGuide = guidance.getGuidance('react-native:FlatList');
    expect(flatListGuide).toBeDefined();
    expect(flatListGuide?.displacementStatus?.isDisplaced).toBe(true);
    expect(flatListGuide?.displacementStatus?.displacedBy).toBe('@shopify/flash-list');

    // Displacement must be symbol-scoped: package react-native itself is not displaced
    const rnPackages = guidance.getGuidanceForPackage('react-native');
    expect(rnPackages.some((p) => p.symbolName === 'FlatList')).toBe(true);
    expect(rnPackages.some((p) => p.symbolName === 'EventTarget' && !p.displacementStatus?.isDisplaced)).toBe(true);
  });

  it('Hostile Vector 4: Sub-30ms High-Velocity Clamping Under 10,000 Symbol Lookups', () => {
    const guidance = new SemanticGuidanceAdapter();

    const t0 = performance.now();
    for (let i = 0; i < 10000; i++) {
      const res = guidance.getGuidance('react:useActionState');
      if (!res) throw new Error('Guidance lookup failed');
    }
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(30); // Strictly under 30ms latency budget
  });

  it('Hostile Vector 5: End-to-End Differential Engine Guidance Dossier Synthesis', async () => {
    const mockDts = `
      export declare function useState<T>(init: T): [T, (v: T) => void];
      export declare function useActionState<T>(action: any): [T, any, boolean];
      export declare function useOptimistic<T>(passthrough: T): [T, (action: any) => void];
    `;

    const consumerCode = `
      import { useState } from 'react';
      export function App() {
        const [x, setX] = useState(0);
        return null;
      }
    `;

    const engine = new DifferentialEngine({
      introspector: new DtsAstIntrospectorAdapter(),
      scanner: new BabelAstScannerAdapter(),
      guidance: new SemanticGuidanceAdapter(),
    });

    const diff = await engine.evaluatePackage('react', {
      dtsSnippet: mockDts,
      sourceSnippet: consumerCode,
    });

    expect(diff.guidanceDossier).toBeDefined();
    expect(diff.guidanceDossier?.length).toBeGreaterThan(0);

    const actionState = diff.guidanceDossier?.find((g) => g.symbolName === 'useActionState');
    expect(actionState).toBeDefined();
    expect(actionState?.intent).toContain('async action transitions');

    const formatted = engine.formatReport(diff);
    expect(formatted).toContain('🧠 Agent Guidance Dossier');
    expect(formatted).toContain('react:useActionState');
    expect(formatted).toContain('Canonical Snippet');
  });
});
