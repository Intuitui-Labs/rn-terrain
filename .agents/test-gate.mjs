#!/usr/bin/env node
/**
 * @file test-gate.mjs
 * Automated Verification Suite for .agents/gate.mjs.
 *
 * Verifies all 6 gate invariants:
 *   1. Non-code files (Markdown) -> ALLOW (Exit 0)
 *   2. Non-RN code files (backend TS) -> ALLOW (Exit 0)
 *   3. Word boundary protection (export keyword does NOT match expo) -> ALLOW (Exit 0)
 *   4. RN code file without receipt (Strict Mode) -> DENIED (Exit 2)
 *   5. RN code file with fresh receipt -> ALLOW (Exit 0)
 *   6. RN code file in Auto-Grounding Mode -> ALLOW (Exit 0) + Receipt written
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const tempDir = path.join(os.tmpdir(), `rn-terrain-gate-test-${Date.now()}`);
const stateDir = path.join(tempDir, '.agents', 'state');
const receiptPath = path.join(stateDir, 'receipt.json');
const gateScriptPath = path.resolve('.agents', 'gate.mjs');

fs.mkdirSync(stateDir, { recursive: true });

console.log('═════════════════════════════════════════════════════════════════');
console.log('🧪 VERIFYING RN-TERRAIN PRE-TOOL GROUNDING GATE');
console.log(`📁 Test Sandbox: ${tempDir}`);
console.log('═════════════════════════════════════════════════════════════════\n');

function runGate(targetPath, extraArgs = [], env = {}) {
  return spawnSync('node', [gateScriptPath, targetPath, ...extraArgs], {
    cwd: tempDir,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function cutReceipt(packageName = 'react-native-reanimated', ageMinutes = 0) {
  const timestamp = new Date(Date.now() - ageMinutes * 60 * 1000).toISOString();
  let receipt = {
    lastGrounding: timestamp,
    lastAction: 'tcdi_compass',
    packages: {},
  };
  if (fs.existsSync(receiptPath)) {
    try {
      receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
    } catch {}
  }
  const pkgs = Array.isArray(packageName) ? packageName : [packageName];
  receipt.packages = receipt.packages || {};
  for (const p of pkgs) {
    receipt.packages[p] = { version: '4.7.1', timestamp };
  }
  receipt.lastGrounding = timestamp;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), 'utf8');
}

function clearReceipt() {
  if (fs.existsSync(receiptPath)) {
    fs.unlinkSync(receiptPath);
  }
}

// ── Test Cases ────────────────────────────────────────────────────────────────

const tests = [
  {
    name: '1. Non-code Markdown documentation (README.md)',
    run: () => {
      clearReceipt();
      const testFile = path.join(tempDir, 'README.md');
      fs.writeFileSync(testFile, '# My App', 'utf8');
      const res = runGate(testFile);
      return { pass: res.status === 0, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '2. Non-RN TypeScript backend utility (src/backend/server.ts)',
    run: () => {
      clearReceipt();
      const testFile = path.join(tempDir, 'server.ts');
      fs.writeFileSync(testFile, "import express from 'express'; const app = express();", 'utf8');
      const res = runGate(testFile);
      return { pass: res.status === 0, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '3. Word-boundary protection: "export" keyword does NOT trigger RN surface',
    run: () => {
      clearReceipt();
      const testFile = path.join(tempDir, 'math-utils.ts');
      fs.writeFileSync(testFile, 'export const calculateRatio = (a, b) => a / b;', 'utf8');
      const res = runGate(testFile);
      return { pass: res.status === 0, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '4. React Native component WITHOUT receipt in Strict Mode (Expected: Exit 2 Blocked)',
    run: () => {
      clearReceipt();
      const testFile = path.join(tempDir, 'AnimatedCard.tsx');
      fs.writeFileSync(testFile, "import Animated from 'react-native-reanimated';", 'utf8');
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('ACTION BLOCKED');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '5. React Native component WITH fresh receipt (Expected: Exit 0 Allowed)',
    run: () => {
      cutReceipt('react-native-reanimated', 0); // 0m old
      const testFile = path.join(tempDir, 'AnimatedCard.tsx');
      fs.writeFileSync(testFile, "import Animated from 'react-native-reanimated';", 'utf8');
      const res = runGate(testFile);
      return { pass: res.status === 0, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '6. React Native component with EXPIRED receipt (> 60m) (Expected: Exit 2 Blocked)',
    run: () => {
      clearReceipt();
      cutReceipt('react-native-reanimated', 90); // 90m old (TTL is 60m)
      const testFile = path.join(tempDir, 'AnimatedCard.tsx');
      fs.writeFileSync(testFile, "import Animated from 'react-native-reanimated';", 'utf8');
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && (res.stderr.includes('ACTION BLOCKED') || res.stderr.includes('RECEIPT EXPIRED'));
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '7. Auto-Grounding Mode: Self-healing ungrounded edit (Expected: Exit 0 + Receipt cut)',
    run: () => {
      clearReceipt();
      const testFile = path.join(tempDir, 'AnimatedCard.tsx');
      fs.writeFileSync(testFile, "import Animated from 'react-native-reanimated';", 'utf8');
      const res = runGate(testFile, ['--auto-ground']);
      const receiptExists = fs.existsSync(receiptPath);
      const isPassed = res.status === 0 && receiptExists && res.stderr.includes('AUTO-GROUND');
      return { pass: isPassed, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '8. Parametric Hallucination Honeypot: AsyncStorage.multiGetBatch (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('@react-native-async-storage/async-storage', 0);
      const testFile = path.join(tempDir, 'StorageService.ts');
      fs.writeFileSync(
        testFile,
        "import AsyncStorage from '@react-native-async-storage/async-storage';\nexport const get = () => AsyncStorage.multiGetBatch(['key']);",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('PARAMETRIC HALLUCINATION TRAPDOOR');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '9. Headless Yoga Layout Prover: Unconstrained ScrollView 0px collapse (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'FeedScreen.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { ScrollView, Text } from 'react-native';\nexport const Feed = () => <ScrollView><Text>Item</Text></ScrollView>;",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('YOGA VIRTUAL LAYOUT PROVER');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '10. Nitro C++ Auditor: NativeModules.MMKV confabulation (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'MMKVStore.ts');
      fs.writeFileSync(
        testFile,
        "import { NativeModules } from 'react-native';\nconst { MMKV } = NativeModules;\nexport const getVal = () => MMKV.getString('k');",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('NITRO C++ NATIVE ARCHITECTURE VETO');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '11. Headless Hermes Sentry: Strictness/syntax violation (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'HermesBug.ts');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { View } from 'react-native';\nexport function bad() {\n  var obj = { a: 1, a: 2 };\n}",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && (res.stderr.includes('HERMES') || res.stderr.includes('ACTION BLOCKED'));
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '12. Severed Core API: AsyncStorage from react-native (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'LegacyStorage.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { AsyncStorage, Text, View } from 'react-native';\nexport const S = () => <View><Text>Storage</Text></View>;",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('AsyncStorage');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '13. Severed Reanimated API: useAnimatedGestureHandler (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native-reanimated', 0);
      const testFile = path.join(tempDir, 'LegacyGesture.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { useAnimatedGestureHandler } from 'react-native-reanimated';\nexport const G = () => { const h = useAnimatedGestureHandler({}); return null; };",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('useAnimatedGestureHandler');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '14. Severed Member API: BackHandler.removeEventListener (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'BackNav.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { BackHandler } from 'react-native';\nexport const Nav = () => { BackHandler.removeEventListener('hardwareBackPress', () => true); return null; };",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && (res.stderr.includes('removeEventListener') || res.stderr.includes('BackHandler'));
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '15. Native Anti-Slop: Raw fetch in useEffect (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'UnsafeFetch.tsx');
      fs.writeFileSync(
        testFile,
        "import React, { useEffect } from 'react';\nimport { View } from 'react-native';\nexport const FetchComp = () => {\n  useEffect(() => {\n    fetch('https://api.example.com/data');\n  }, []);\n  return <View />;\n};",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('ANTI-SLOP');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '16. Native Anti-Slop: Unvirtualized .map() inside ScrollView (Expected: Exit 2 Blocked)',
    run: () => {
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'UnvirtualizedList.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { ScrollView, Text, View } from 'react-native';\nexport const BadList = ({ items }: { items: string[] }) => (\n  <ScrollView style={{ flex: 1 }}>\n    {items.map((it, idx) => <Text key={idx}>{it}</Text>)}\n  </ScrollView>\n);",
        'utf8'
      );
      const res = runGate(testFile);
      const isBlocked = res.status === 2 && res.stderr.includes('ANTI-SLOP');
      return { pass: isBlocked, exitCode: res.status, stderr: res.stderr };
    },
  },
  {
    name: '17. Valid Modern Component: Gesture.Pan, useSharedValue, safe layout (Expected: Exit 0 Allowed)',
    run: () => {
      cutReceipt('react-native-reanimated', 0);
      cutReceipt('react-native-gesture-handler', 0);
      cutReceipt('react-native', 0);
      const testFile = path.join(tempDir, 'CleanCard.tsx');
      fs.writeFileSync(
        testFile,
        "import React from 'react';\nimport { View } from 'react-native';\nimport { useSharedValue } from 'react-native-reanimated';\nimport { Gesture, GestureDetector } from 'react-native-gesture-handler';\nexport const Clean = () => {\n  const x = useSharedValue(0);\n  const pan = Gesture.Pan();\n  return <GestureDetector gesture={pan}><View style={{ flex: 1 }} /></GestureDetector>;\n};",
        'utf8'
      );
      const res = runGate(testFile);
      return { pass: res.status === 0, exitCode: res.status, stderr: res.stderr };
    },
  },
];

let allPassed = true;

for (const t of tests) {
  process.stdout.write(`▶ ${t.name}... `);
  try {
    const outcome = t.run();
    if (outcome.pass) {
      console.log(`✓ PASS (Exit ${outcome.exitCode})`);
    } else {
      console.log(`✗ FAIL (Exit ${outcome.exitCode})`);
      if (outcome.stderr) console.log(`  Stderr: ${outcome.stderr.trim()}`);
      allPassed = false;
    }
  } catch (err) {
    console.log(`✗ ERROR: ${err.message}`);
    allPassed = false;
  }
}

// Cleanup sandbox
try {
  fs.rmSync(tempDir, { recursive: true, force: true });
} catch {}

console.log('\n═════════════════════════════════════════════════════════════════');
if (allPassed) {
  console.log('🎉 ALL 17 GATE INVARIANT TESTS PASSED WITH 100% SUCCESS!');
  process.exit(0);
} else {
  console.log('❌ SOME GATE INVARIANT TESTS FAILED');
  process.exit(1);
}
