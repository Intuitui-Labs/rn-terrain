import { describe, it, expect } from 'vitest';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { AgentGuardrail, TreeSitterCodeMatcher } from '../src/index.js';

describe('Tree-sitter Pattern Matcher & Agent Pre-Flight Guardrail', () => {
  const guard = new AgentGuardrail();

  it('blocks severed Major-1 API (usePanGesture) with remediation prompt', () => {
    const verdict = guard.verify({
      packageName: 'react-native-gesture-handler',
      targetVersion: '2.16.0',
      codeSnippet: `
        import React from 'react';
        export function SwipeBox() {
          const pan = usePanGesture();
          return null;
        }
      `
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.status).toBe('BLOCKED_SEVERED_API');
    expect(verdict.severedViolations).toHaveLength(1);
    expect(verdict.severedViolations[0]?.matchedText).toBe('usePanGesture()');
    expect(verdict.severedViolations[0]?.replacement).toBe('Gesture.Pan()');
    expect(verdict.remediationPrompt).toContain('Gesture.Pan()');
    expect(verdict.latencyMs).toBeLessThan(100);
  });

  it('blocks severed RN Core API (AsyncStorage from react-native)', () => {
    const verdict = guard.verify({
      packageName: 'react-native',
      targetVersion: '0.76.0',
      codeSnippet: `
        import React from 'react';
        import { AsyncStorage } from 'react-native';
        export function Store() { return null; }
      `
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.status).toBe('BLOCKED_SEVERED_API');
    expect(verdict.severedViolations.some((v) => v.ruleId === 'rn-core-async-storage-removed')).toBe(true);
  });

  it('blocks mobile anti-slop raw fetch in useEffect', () => {
    const verdict = guard.verify({
      packageName: 'react-native',
      targetVersion: '0.76.0',
      codeSnippet: `
        import React, { useEffect } from 'react';
        import { View } from 'react-native';
        export function BadEffect() {
          useEffect(() => {
            fetch('https://api.example.com');
          }, []);
          return <View />;
        }
      `
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.status).toBe('BLOCKED_SEVERED_API');
    expect(verdict.severedViolations.some((v) => v.ruleId === 'RAW_EFFECT_FETCH')).toBe(true);
  });

  it('blocks mobile anti-slop unvirtualized collection in ScrollView', () => {
    const verdict = guard.verify({
      packageName: 'react-native',
      targetVersion: '0.76.0',
      codeSnippet: `
        import React from 'react';
        import { ScrollView, Text } from 'react-native';
        export function BadList({ items }: { items: string[] }) {
          return (
            <ScrollView style={{ flex: 1 }}>
              {items.map((it, idx) => <Text key={idx}>{it}</Text>)}
            </ScrollView>
          );
        }
      `
    });

    expect(verdict.allowed).toBe(false);
    expect(verdict.status).toBe('BLOCKED_SEVERED_API');
    expect(verdict.severedViolations.some((v) => v.ruleId === 'UNVIRTUALIZED_COLLECTION')).toBe(true);
  });

  it('passes modern API (Gesture.Pan()) cleanly', () => {
    const verdict = guard.verify({
      packageName: 'react-native-gesture-handler',
      targetVersion: '2.16.0',
      codeSnippet: `
        import React from 'react';
        import { Gesture } from 'react-native-gesture-handler';
        export function ModernBox() {
          const pan = Gesture.Pan();
          return null;
        }
      `
    });

    expect(verdict.allowed).toBe(true);
    expect(verdict.status).toBe('PASSED');
    expect(verdict.severedViolations).toHaveLength(0);
  });

  describe('Agent Pre-Write Gate Parity (.agents/gate.mjs vs AgentGuardrail)', () => {
    const gateScript = path.resolve(process.cwd(), '.agents', 'gate.mjs');
    const tempDir = path.join(os.tmpdir(), `rn-terrain-parity-${Date.now()}`);
    const stateDir = path.join(tempDir, '.agents', 'state');
    const receiptPath = path.join(stateDir, 'receipt.json');

    function prepareSandbox(packages: string[]) {
      fs.mkdirSync(stateDir, { recursive: true });
      const timestamp = new Date().toISOString();
      const receipt: any = { lastGrounding: timestamp, lastAction: 'test', packages: {} };
      for (const p of packages) {
        receipt.packages[p] = { version: '1.0.0', timestamp };
      }
      fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), 'utf8');
    }

    function runGate(targetPath: string) {
      return spawnSync('node', [gateScript, targetPath], {
        cwd: tempDir,
        encoding: 'utf8',
        env: { ...process.env, NODE_PATH: path.resolve(process.cwd(), 'node_modules') },
      });
    }

    it('enforces 1:1 blocking parity on severed usePanGesture', () => {
      prepareSandbox(['react-native-gesture-handler']);
      const snippet = `
        import React from 'react';
        import { usePanGesture } from 'react-native-gesture-handler';
        export const Box = () => { const p = usePanGesture(); return null; };
      `;
      const testFile = path.join(tempDir, 'Box.tsx');
      fs.writeFileSync(testFile, snippet, 'utf8');

      // 1. In-process AgentGuardrail
      const guardVerdict = guard.verify({
        packageName: 'react-native-gesture-handler',
        targetVersion: '2.16.0',
        codeSnippet: snippet,
        filePath: testFile,
      });

      // 2. Out-of-process .agents/gate.mjs hook
      const gateResult = runGate(testFile);

      expect(guardVerdict.allowed).toBe(false);
      expect(guardVerdict.status).toBe('BLOCKED_SEVERED_API');
      expect(gateResult.status).toBe(2);
      expect(gateResult.stderr).toContain('ACTION BLOCKED');
      expect(gateResult.stderr).toContain('usePanGesture');
    });

    it('enforces 1:1 blocking parity on severed AsyncStorage from react-native', () => {
      prepareSandbox(['react-native']);
      const snippet = `
        import React from 'react';
        import { AsyncStorage, View } from 'react-native';
        export const StorageComp = () => <View />;
      `;
      const testFile = path.join(tempDir, 'Storage.tsx');
      fs.writeFileSync(testFile, snippet, 'utf8');

      const guardVerdict = guard.verify({
        packageName: 'react-native',
        targetVersion: '0.76.0',
        codeSnippet: snippet,
        filePath: testFile,
      });

      const gateResult = runGate(testFile);

      expect(guardVerdict.allowed).toBe(false);
      expect(guardVerdict.status).toBe('BLOCKED_SEVERED_API');
      expect(gateResult.status).toBe(2);
      expect(gateResult.stderr).toContain('AsyncStorage');
    });

    it('enforces 1:1 pass parity on clean modern code', () => {
      prepareSandbox(['react-native', 'react-native-gesture-handler', 'react-native-reanimated']);
      const snippet = `
        import React from 'react';
        import { View } from 'react-native';
        import { Gesture, GestureDetector } from 'react-native-gesture-handler';
        import { useSharedValue } from 'react-native-reanimated';
        export const Clean = () => {
          const val = useSharedValue(0);
          const pan = Gesture.Pan();
          return <GestureDetector gesture={pan}><View style={{ flex: 1 }} /></GestureDetector>;
        };
      `;
      const testFile = path.join(tempDir, 'Clean.tsx');
      fs.writeFileSync(testFile, snippet, 'utf8');

      const guardVerdict = guard.verify({
        packageName: 'react-native',
        targetVersion: '0.76.0',
        codeSnippet: snippet,
        filePath: testFile,
      });

      const gateResult = runGate(testFile);

      expect(guardVerdict.allowed).toBe(true);
      expect(guardVerdict.status).toBe('PASSED');
      expect(gateResult.status).toBe(0);
    });
  });
});
