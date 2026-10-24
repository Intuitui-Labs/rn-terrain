#!/usr/bin/env node
/**
 * @file test-stop-gate.mjs
 * Adversarial Verification Suite for .agents/stop-gate.mjs.
 *
 * Verifies all 3 stop-gate invariants:
 *   1. Clean Agent Modification -> ALLOW (Exit 0)
 *   2. Severed API Introduced in Turn (useAnimatedGestureHandler) -> REJECT (Exit 2)
 *   3. Legacy Debt Immunity: Pre-existing severed lines untouched -> ALLOW (Exit 0)
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawnSync } from 'node:child_process';

const tempDir = path.join(os.tmpdir(), `rn-terrain-stop-gate-test-${Date.now()}`);
const stopGateScriptPath = path.resolve('.agents', 'stop-gate.mjs');

console.log('═════════════════════════════════════════════════════════════════');
console.log('🧪 VERIFYING RN-TERRAIN STOP-GATE DIFF-SCOPED VERIFICATION');
console.log(`📁 Test Sandbox: ${tempDir}`);
console.log('═════════════════════════════════════════════════════════════════\n');

// 1. Initialize git sandbox
fs.mkdirSync(tempDir, { recursive: true });
execSync('git init', { cwd: tempDir, stdio: 'ignore' });
execSync('git config user.name "Test Agent"', { cwd: tempDir, stdio: 'ignore' });
execSync('git config user.email "agent@example.com"', { cwd: tempDir, stdio: 'ignore' });

// Copy stop-gate script into sandbox
fs.mkdirSync(path.join(tempDir, '.agents'), { recursive: true });
fs.copyFileSync(stopGateScriptPath, path.join(tempDir, '.agents', 'stop-gate.mjs'));

// Also replicate packages/scanner/dist if available
const localScannerDist = path.resolve('packages', 'scanner', 'dist', 'index.js');
if (fs.existsSync(localScannerDist)) {
  const destScannerDist = path.join(tempDir, 'packages', 'scanner', 'dist');
  fs.mkdirSync(destScannerDist, { recursive: true });
  fs.copyFileSync(localScannerDist, path.join(destScannerDist, 'index.js'));
}

function runStopGate() {
  return spawnSync('node', ['.agents/stop-gate.mjs'], {
    cwd: tempDir,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

let passed = 0;
let total = 0;

function assertInvariant(name, expectedCode, expectedOutputSubstr, action) {
  total++;
  process.stdout.write(`▶ ${total}. ${name}... `);
  try {
    action();
    const result = runStopGate();
    if (result.status !== expectedCode) {
      console.log(`✗ FAIL (Expected Exit ${expectedCode}, got ${result.status})`);
      if (result.stderr) console.log('  Stderr:', result.stderr.trim());
      if (result.stdout) console.log('  Stdout:', result.stdout.trim());
      return false;
    }
    const combinedOutput = (result.stdout || '') + (result.stderr || '');
    if (expectedOutputSubstr && !combinedOutput.includes(expectedOutputSubstr)) {
      console.log(`✗ FAIL (Missing expected output substring: "${expectedOutputSubstr}")`);
      console.log('  Output:', combinedOutput.trim());
      return false;
    }
    console.log(`✓ PASS (Exit ${result.status})`);
    passed++;
    return true;
  } catch (err) {
    console.log(`✗ ERROR: ${err.message}`);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────

// Test 1: Empty / Clean repository
assertInvariant(
  'Clean repository with no modified files (Expected: Exit 0)',
  0,
  '',
  () => {
    // No modifications
  }
);

// Test 2: Clean RN Component Added
assertInvariant(
  'Agent introduces clean modern RN component (Expected: Exit 0)',
  0,
  'All modified lines verified cleanly',
  () => {
    const cleanComp = `
import React from 'react';
import { View, Text } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

export function CleanComponent() {
  const pan = Gesture.Pan().onUpdate(() => {});
  return (
    <GestureDetector gesture={pan}>
      <View><Text>Clean</Text></View>
    </GestureDetector>
  );
}
`;
    fs.writeFileSync(path.join(tempDir, 'CleanComponent.tsx'), cleanComp, 'utf8');
  }
);

// Test 3: Commit Clean Component to establish git baseline
execSync('git add . && git commit -m "commit clean component"', { cwd: tempDir, stdio: 'ignore' });

// Test 4: Agent Introduces Severed API (useAnimatedGestureHandler) on untracked / modified lines
assertInvariant(
  'Agent introduces severed useAnimatedGestureHandler (Expected: Exit 2 Blocked)',
  2,
  'STOP GATE: TASK COMPLETION REJECTED',
  () => {
    const slopComp = `
import React from 'react';
import { View } from 'react-native';
import { useAnimatedGestureHandler } from 'react-native-reanimated';

export function BrokenComponent() {
  const handler = useAnimatedGestureHandler({});
  return <View />;
}
`;
    fs.writeFileSync(path.join(tempDir, 'BrokenComponent.tsx'), slopComp, 'utf8');
  }
);

// Clean up broken component
fs.unlinkSync(path.join(tempDir, 'BrokenComponent.tsx'));

// Test 5: Commit a legacy debt file with severed API
const legacyDebtComp = `// Legacy debt file committed in historical base
import React from 'react';
import { View, Text } from 'react-native';
import { useAnimatedGestureHandler } from 'react-native-reanimated';

export function LegacyComponent() {
  const oldHandler = useAnimatedGestureHandler({});
  return (
    <View>
      <Text>Legacy untouched line</Text>
    </View>
  );
}
`;
fs.writeFileSync(path.join(tempDir, 'LegacyComponent.tsx'), legacyDebtComp, 'utf8');
execSync('git add LegacyComponent.tsx && git commit -m "add legacy debt"', { cwd: tempDir, stdio: 'ignore' });

// Test 4: Legacy Debt Immunity: Agent edits ONLY line 11 (adding safe text), leaving line 6 intact
assertInvariant(
  'Legacy Debt Immunity: Agent edits untouched line in legacy file (Expected: Exit 0 Allowed)',
  0,
  'Skipped',
  () => {
    const updatedLegacy = legacyDebtComp.replace(
      '<Text>Legacy untouched line</Text>',
      '<Text>Legacy untouched line</Text>\n      <Text>Agent added safe line</Text>'
    );
    fs.writeFileSync(path.join(tempDir, 'LegacyComponent.tsx'), updatedLegacy, 'utf8');
  }
);

// Commit legacy component clean state
execSync('git add LegacyComponent.tsx && git commit -m "update legacy"', { cwd: tempDir, stdio: 'ignore' });

// Test 5: Bad Delete Guard: Component deleted but still imported by another file (Expected: Exit 2 Blocked)
assertInvariant(
  'Bad Delete Guard: File deleted while still imported elsewhere (Expected: Exit 2 Blocked)',
  2,
  'BAD DELETE / DANGLING DEPENDENCY DETECTED',
  () => {
    const helperCode = `export const calculateTax = (a: number) => a * 0.15;`;
    fs.writeFileSync(path.join(tempDir, 'taxHelper.ts'), helperCode, 'utf8');
    const consumerCode = `import { calculateTax } from './taxHelper';\nexport const total = calculateTax(100);`;
    fs.writeFileSync(path.join(tempDir, 'consumer.ts'), consumerCode, 'utf8');
    execSync('git add taxHelper.ts consumer.ts && git commit -m "add tax helper and consumer"', { cwd: tempDir, stdio: 'ignore' });

    // Agent deletes taxHelper.ts without updating consumer.ts
    fs.unlinkSync(path.join(tempDir, 'taxHelper.ts'));
  }
);

// Test 6: Clean Delete: Both helper and consumer import are cleanly deleted/updated (Expected: Exit 0 Allowed)
assertInvariant(
  'Clean Delete: Deleted file has zero dangling imports (Expected: Exit 0 Allowed)',
  0,
  'All modified lines verified cleanly',
  () => {
    // Also update consumer so it no longer imports taxHelper
    fs.writeFileSync(path.join(tempDir, 'consumer.ts'), 'export const total = 115;', 'utf8');
  }
);

// Clean up consumer & taxHelper
execSync('git add -A && git commit -m "clean delete taxHelper"', { cwd: tempDir, stdio: 'ignore' });

// Test 7: Anti-Truncation: Massive unverified line deletion (Expected: Exit 2 Blocked)
assertInvariant(
  'Anti-Truncation: 60 lines dropped without override (Expected: Exit 2 Blocked)',
  2,
  'UNVERIFIED MASSIVE TRUNCATION / BAD DELETE',
  () => {
    const bigFile = Array.from({ length: 80 }, (_, i) => `// line ${i + 1}\nexport const val${i} = ${i};`).join('\n');
    fs.writeFileSync(path.join(tempDir, 'bigFeature.ts'), bigFile, 'utf8');
    execSync('git add bigFeature.ts && git commit -m "add big feature"', { cwd: tempDir, stdio: 'ignore' });

    // Agent truncates to 3 lines without override
    fs.writeFileSync(path.join(tempDir, 'bigFeature.ts'), 'export const val0 = 0;\n', 'utf8');
  }
);

// Test 8: Verified Truncation: Massive deletion with @allow-truncation directive (Expected: Exit 0 Allowed)
assertInvariant(
  'Verified Truncation: Massive deletion with @allow-truncation (Expected: Exit 0 Allowed)',
  0,
  'All modified lines verified cleanly',
  () => {
    fs.writeFileSync(
      path.join(tempDir, 'bigFeature.ts'),
      '// @allow-truncation\nexport const val0 = 0;\n',
      'utf8'
    );
  }
);

// Summary
console.log('\n═════════════════════════════════════════════════════════════════');
if (passed === total) {
  console.log(`🎉 ALL ${total} STOP-GATE INVARIANT TESTS PASSED WITH 100% SUCCESS!`);
} else {
  console.log(`❌ ${total - passed} / ${total} TESTS FAILED.`);
  process.exit(1);
}

// Cleanup sandbox
try {
  fs.rmSync(tempDir, { recursive: true, force: true });
} catch {}
