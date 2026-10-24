import { describe, it, expect } from 'vitest';
import {
  createTokenHash,
  resolveTargetRange,
  DEBOUNCE_DELAY_MS,
} from '../src/drift-resolver.js';

describe('VS Code Extension Hostile Resiliency & Token-Hash Invariants', () => {
  it('enforces 250ms trailing debounce budget to protect Extension Host event loop', () => {
    expect(DEBOUNCE_DELAY_MS).toBe(250);
  });

  describe('Token Hash Generation', () => {
    it('generates deterministic 8-character token hash', () => {
      const hash1 = createTokenHash('usePanGesture()');
      const hash2 = createTokenHash('usePanGesture()');
      const hashDiff = createTokenHash('Gesture.Pan()');

      expect(hash1).toHaveLength(8);
      expect(hash1).toBe(hash2);
      expect(hash1).not.toBe(hashDiff);
    });

    it('normalizes whitespace in token hashing', () => {
      const h1 = createTokenHash('  AsyncStorage.getItem  ');
      const h2 = createTokenHash('AsyncStorage.getItem');
      expect(h1).toBe(h2);
    });
  });

  describe('Line Drift & Corruption Prevention (resolveTargetRange)', () => {
    const baseCode = [
      "import React from 'react';",
      "import { View } from 'react-native';",
      "export function MyCard() {",
      "  const pan = usePanGesture();",
      "  return <View />;",
      "}",
    ];

    it('resolves exact match when line and column have not moved', () => {
      const range = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(baseCode, range, 'usePanGesture()');

      expect(resolved).toEqual(range);
    });

    it('resolves shifted column on the same line', () => {
      const modifiedCode = [
        "import React from 'react';",
        "import { View } from 'react-native';",
        "export function MyCard() {",
        "  const customPrefix = usePanGesture();",
        "  return <View />;",
        "}",
      ];

      const staleRange = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(modifiedCode, staleRange, 'usePanGesture()');

      expect(resolved).not.toBeNull();
      expect(resolved?.line).toBe(3);
      expect(resolved?.startCol).toBe(23);
      expect(resolved?.endCol).toBe(23 + 'usePanGesture()'.length);
    });

    it('detects and recovers from line drift (+2 lines inserted above)', () => {
      const linesInsertedCode = [
        "import React from 'react';",
        "// Newly added comment",
        "// Another inserted line",
        "import { View } from 'react-native';",
        "export function MyCard() {",
        "  const pan = usePanGesture();",
        "  return <View />;",
        "}",
      ];

      // Stale diagnostic says line 3, but target is now at line 5
      const staleRange = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(linesInsertedCode, staleRange, 'usePanGesture()');

      expect(resolved).not.toBeNull();
      expect(resolved?.line).toBe(5);
      expect(resolved?.startCol).toBe(14);
    });

    it('detects and recovers from upward line drift (-1 line deleted above)', () => {
      const lineDeletedCode = [
        "import { View } from 'react-native';",
        "export function MyCard() {",
        "  const pan = usePanGesture();",
        "  return <View />;",
        "}",
      ];

      // Stale diagnostic says line 3, but target is now at line 2
      const staleRange = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(lineDeletedCode, staleRange, 'usePanGesture()');

      expect(resolved).not.toBeNull();
      expect(resolved?.line).toBe(2);
      expect(resolved?.startCol).toBe(14);
    });

    it('rejects stale fix with null when symbol was deleted or edited (prevents code corruption)', () => {
      const editedCode = [
        "import React from 'react';",
        "import { View } from 'react-native';",
        "export function MyCard() {",
        "  const pan = Gesture.Pan();", // Already migrated!
        "  return <View />;",
        "}",
      ];

      const staleRange = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(editedCode, staleRange, 'usePanGesture()');

      // Crucial: Must return null so QuickFix does NOT overwrite Gesture.Pan()!
      expect(resolved).toBeNull();
    });

    it('rejects stale fix with null when drift exceeds window (> 3 lines)', () => {
      const massiveInsertCode = [
        "import React from 'react';",
        "// 1",
        "// 2",
        "// 3",
        "// 4",
        "// 5",
        "import { View } from 'react-native';",
        "export function MyCard() {",
        "  const pan = usePanGesture();",
        "  return <View />;",
        "}",
      ];

      const staleRange = { line: 3, startCol: 14, endCol: 29 };
      const resolved = resolveTargetRange(massiveInsertCode, staleRange, 'usePanGesture()', 3);

      expect(resolved).toBeNull();
    });
  });
});
