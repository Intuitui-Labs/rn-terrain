/**
 * @file hostile-capabilities-operationalization.test.ts
 * Adversarial test harness targeting physical node_modules capability extraction,
 * Metro conditional exports, native platform inspection, and phantom import detection.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  PhysicalCapabilityEngine,
  AstImportAuditor
} from '../src/capabilities/node-modules-inspector.js';

describe('Hostile Operationalization: Physical Capability & Import Auditor', () => {
  const tempProjectRoot = path.resolve(__dirname, 'temp-hostile-capability-project');
  const mockModulesDir = path.resolve(tempProjectRoot, 'node_modules');

  beforeEach(() => {
    if (fs.existsSync(tempProjectRoot)) {
      fs.rmSync(tempProjectRoot, { recursive: true, force: true });
    }
    fs.mkdirSync(mockModulesDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempProjectRoot)) {
      fs.rmSync(tempProjectRoot, { recursive: true, force: true });
    }
  });

  it('Hostile Invariant 1: Metro Condition Precedence (react-native condition over default/node)', () => {
    const pkgDir = path.join(mockModulesDir, 'dual-export-pkg');
    fs.mkdirSync(pkgDir, { recursive: true });

    // package.json with divergent exports
    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({
        name: 'dual-export-pkg',
        version: '2.5.0',
        exports: {
          '.': {
            'react-native': './src/native-entry.js',
            'import': './src/esm-entry.js',
            'default': './src/cjs-entry.js'
          }
        }
      })
    );

    const srcDir = path.join(pkgDir, 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(srcDir, 'native-entry.js'), 'export const isNative = true;');
    fs.writeFileSync(path.join(srcDir, 'esm-entry.js'), 'export const isNative = false;');
    fs.writeFileSync(path.join(srcDir, 'cjs-entry.js'), 'module.exports = { isNative: false };');

    const engine = new PhysicalCapabilityEngine(tempProjectRoot);
    const resolved = engine.resolvePackageEntrypoint('dual-export-pkg');

    expect(resolved).toBeDefined();
    expect(resolved?.entrypointRelative).toBe('./src/native-entry.js');
    expect(resolved?.matchedCondition).toBe('react-native');
  });

  it('Hostile Invariant 2: Bounded Transitive Star-Exports without infinite cycles', () => {
    const pkgDir = path.join(mockModulesDir, 'barrel-pkg');
    fs.mkdirSync(pkgDir, { recursive: true });

    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({
        name: 'barrel-pkg',
        version: '1.0.0',
        types: 'index.d.ts'
      })
    );

    // Root index.d.ts exports from a, which exports from b, which cycles back to a
    fs.writeFileSync(
      path.join(pkgDir, 'index.d.ts'),
      `
      export * from './barrel-a';
      export declare function rootFunction(): void;
      `
    );

    fs.writeFileSync(
      path.join(pkgDir, 'barrel-a.d.ts'),
      `
      export * from './barrel-b';
      export declare function functionA(): void;
      `
    );

    // Cycle back to barrel-a + new export
    fs.writeFileSync(
      path.join(pkgDir, 'barrel-b.d.ts'),
      `
      export * from './barrel-a';
      export declare function functionB(): void;
      export declare const ConstB: number;
      `
    );

    const engine = new PhysicalCapabilityEngine(tempProjectRoot);
    const profile = engine.inspectPackage('barrel-pkg');

    expect(profile.exports.namedExports).toContain('rootFunction');
    expect(profile.exports.namedExports).toContain('functionA');
    expect(profile.exports.namedExports).toContain('functionB');
    expect(profile.exports.namedExports).toContain('ConstB');
    // Cycle must be handled gracefully without callstack overflow
    expect(profile.exports.transitiveDepthReached).toBeLessThanOrEqual(5);
  });

  it('Hostile Invariant 3: Native Fabric / TurboModule & Android Permissions Extraction', () => {
    const pkgDir = path.join(mockModulesDir, 'native-hardware-pkg');
    const androidDir = path.join(pkgDir, 'android');
    const iosDir = path.join(pkgDir, 'ios');
    fs.mkdirSync(androidDir, { recursive: true });
    fs.mkdirSync(iosDir, { recursive: true });

    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({
        name: 'native-hardware-pkg',
        version: '3.1.0',
        codegenConfig: {
          name: 'NativeHardwareSpec',
          type: 'modules',
          jsSrcsDir: 'src'
        }
      })
    );

    // Mock Android CMake & Manifest
    fs.writeFileSync(
      path.join(androidDir, 'CMakeLists.txt'),
      'add_library(native_hardware_spec SHARED native-hardware.cpp)'
    );

    const manifestXml = `
      <manifest xmlns:android="http://schemas.android.com/apk/res/android">
        <uses-permission android:name="android.permission.CAMERA" />
        <uses-permission android:name="android.permission.RECORD_AUDIO" />
        <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
      </manifest>
    `;
    fs.writeFileSync(path.join(androidDir, 'AndroidManifest.xml'), manifestXml);

    // Mock iOS Podspec
    fs.writeFileSync(
      path.join(pkgDir, 'NativeHardwarePkg.podspec'),
      `
      Pod::Spec.new do |s|
        s.name = "NativeHardwarePkg"
        s.version = "3.1.0"
        s.dependency "React-Codegen"
      end
      `
    );

    const engine = new PhysicalCapabilityEngine(tempProjectRoot);
    const profile = engine.inspectPackage('native-hardware-pkg');

    expect(profile.native.isFabric).toBe(true);
    expect(profile.native.isTurboModule).toBe(true);
    expect(profile.native.hasCxxBridge).toBe(true);
    expect(profile.native.codegenSpecName).toBe('NativeHardwareSpec');
    expect(profile.native.nativePermissions).toContain('android.permission.CAMERA');
    expect(profile.native.nativePermissions).toContain('android.permission.RECORD_AUDIO');
    expect(profile.native.nativePermissions).toContain('android.permission.ACCESS_FINE_LOCATION');
  });

  it('Hostile Invariant 4: Reverse AST Import Audit Detects Phantom Imports & Unexported Subpaths', () => {
    const pkgDir = path.join(mockModulesDir, 'real-kit');
    fs.mkdirSync(pkgDir, { recursive: true });

    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({
        name: 'real-kit',
        version: '1.0.0',
        types: 'index.d.ts',
        exports: {
          '.': './index.js',
          './sub': './sub.js'
        }
      })
    );

    fs.writeFileSync(
      path.join(pkgDir, 'index.d.ts'),
      `
      export declare function validFunction(): void;
      export declare function useValidHook(): void;
      export declare const ValidComponent: any;
      `
    );

    const engine = new PhysicalCapabilityEngine(tempProjectRoot);
    const auditor = new AstImportAuditor(engine);

    const validCode = `
      import { validFunction, useValidHook, ValidComponent } from 'real-kit';
    `;
    const cleanViolations = auditor.auditSourceCode(validCode, 'App.tsx');
    expect(cleanViolations).toHaveLength(0);

    const hostileCode = `
      import { validFunction, phantomFunction_666 } from 'real-kit';
      import { something } from 'real-kit/unregistered-deep-subpath';
      import { anything } from 'uninstalled-ghost-library';
    `;

    const violations = auditor.auditSourceCode(hostileCode, 'HostileScreen.tsx');
    expect(violations.length).toBeGreaterThanOrEqual(3);

    const phantom = violations.find((v) => v.importedSymbol === 'phantomFunction_666');
    expect(phantom).toBeDefined();
    expect(phantom?.kind).toBe('PHANTOM_IMPORT');

    const subpath = violations.find((v) => v.subpath === 'unregistered-deep-subpath');
    expect(subpath).toBeDefined();
    expect(subpath?.kind).toBe('UNEXPORTED_SUBPATH');

    const uninstalled = violations.find((v) => v.packageName === 'uninstalled-ghost-library');
    expect(uninstalled).toBeDefined();
    expect(uninstalled?.kind).toBe('UNINSTALLED_PACKAGE');
  });
});
