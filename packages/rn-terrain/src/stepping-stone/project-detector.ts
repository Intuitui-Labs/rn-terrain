/**
 * @file project-detector.ts
 * Driven Project Scanner Port Adapter for RN-Terrain Pristine Stepping Stone.
 * Detects project signatures, monorepo workspaces, and resiliently normalizes manifests.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { IProjectScannerPort, ProjectSignature } from './types.js';

export class ProjectDetector implements IProjectScannerPort {
  /**
   * Resiliently parse a JSON manifest, safely handling valid JSON, JSONC comments, and URLs.
   */
  static sanitizeManifest(rawContent: string): any {
    try {
      return JSON.parse(rawContent);
    } catch {
      const stripped = rawContent
        // Match string literals or comments, preserving string literals (such as "http://...")
        .replace(/"(?:\\.|[^"\\])*"|\/\/.*$|\/\*[\s\S]*?\*\//gm, (m) => {
          if (m.startsWith('"')) return m;
          return '';
        })
        // Remove trailing commas before closing braces/brackets
        .replace(/,(\s*[}\]])/g, '$1');

      return JSON.parse(stripped);
    }
  }

  async resolveMonorepoAppDirs(cwd: string): Promise<string[]> {
    const discovered: string[] = [];
    const candidateDirs = ['apps', 'packages'];

    for (const sub of candidateDirs) {
      const fullSub = path.join(cwd, sub);
      if (fs.existsSync(fullSub) && fs.statSync(fullSub).isDirectory()) {
        try {
          const entries = fs.readdirSync(fullSub);
          for (const entry of entries) {
            const entryPath = path.join(fullSub, entry);
            const pkgPath = path.join(entryPath, 'package.json');
            if (fs.existsSync(pkgPath)) {
              discovered.push(path.relative(cwd, entryPath).replace(/\\/g, '/'));
            }
          }
        } catch {}
      }
    }

    return discovered;
  }

  async detectSignature(targetCwd: string): Promise<ProjectSignature> {
    const resolvedPath = path.resolve(targetCwd);
    const pkgPath = path.join(resolvedPath, 'package.json');

    let isMonorepoRoot = false;
    const workspaceApps = await this.resolveMonorepoAppDirs(resolvedPath);

    if (
      fs.existsSync(path.join(resolvedPath, 'pnpm-workspace.yaml')) ||
      fs.existsSync(path.join(resolvedPath, 'turbo.json')) ||
      workspaceApps.length > 0
    ) {
      isMonorepoRoot = true;
    }

    if (!fs.existsSync(pkgPath)) {
      return {
        isReactNative: false,
        framework: 'unknown',
        isNewArchitecture: false,
        isMonorepoRoot,
        workspaceApps,
        installedNativePackages: [],
        agentShieldStatus: 'missing',
        activePath: resolvedPath,
      };
    }

    let manifest: any = {};
    try {
      const raw = fs.readFileSync(pkgPath, 'utf8');
      manifest = ProjectDetector.sanitizeManifest(raw);
    } catch {
      return {
        isReactNative: false,
        framework: 'unknown',
        isNewArchitecture: false,
        isMonorepoRoot,
        workspaceApps,
        installedNativePackages: [],
        agentShieldStatus: 'missing',
        activePath: resolvedPath,
      };
    }

    const allDeps = {
      ...(manifest.dependencies || {}),
      ...(manifest.devDependencies || {}),
    };

    const hasRn = Boolean(allDeps['react-native']);
    const hasExpo = Boolean(allDeps['expo']);

    const framework: 'expo' | 'bare' | 'unknown' = hasExpo
      ? 'expo'
      : hasRn
      ? 'bare'
      : 'unknown';

    const frameworkVersion = hasExpo ? String(allDeps['expo']).replace(/^[~^]/, '') : undefined;
    const reactNativeVersion = hasRn ? String(allDeps['react-native']).replace(/^[~^]/, '') : undefined;

    // Detect New Architecture (Default true for RN >= 0.76 or explicit in app.json)
    let isNewArchitecture = false;
    if (reactNativeVersion && parseFloat(reactNativeVersion) >= 0.76) {
      isNewArchitecture = true;
    }
    const appJsonPath = path.join(resolvedPath, 'app.json');
    if (fs.existsSync(appJsonPath)) {
      try {
        const appRaw = fs.readFileSync(appJsonPath, 'utf8');
        const appJson = ProjectDetector.sanitizeManifest(appRaw);
        if (appJson?.expo?.newArchEnabled === true) {
          isNewArchitecture = true;
        }
      } catch {}
    }

    // Identify installed native packages
    const KNOWN_NATIVE = [
      'react-native-reanimated',
      'react-native-gesture-handler',
      'react-native-screens',
      'react-native-safe-area-context',
      '@shopify/flash-list',
      'react-native-mmkv',
      'react-native-worklets',
      'react-native-nitro-modules',
      '@shopify/react-native-skia',
    ];

    const installedNativePackages = Object.keys(allDeps).filter(
      (dep) => KNOWN_NATIVE.includes(dep) || dep.startsWith('expo-')
    );

    // Detect Agent Shield Status
    let agentShieldStatus: 'installed' | 'partial' | 'missing' = 'missing';
    const hasGate = fs.existsSync(path.join(resolvedPath, '.agents', 'gate.mjs'));
    const hasClaude = fs.existsSync(path.join(resolvedPath, '.claude', 'settings.json'));
    const hasReceipt = fs.existsSync(path.join(resolvedPath, '.agents', 'state', 'receipt.json'));

    if (hasGate && hasReceipt) {
      agentShieldStatus = 'installed';
    } else if (hasGate || hasClaude) {
      agentShieldStatus = 'partial';
    }

    return {
      isReactNative: hasRn || hasExpo,
      framework,
      frameworkVersion,
      reactNativeVersion,
      isNewArchitecture,
      isMonorepoRoot,
      workspaceApps,
      installedNativePackages,
      agentShieldStatus,
      activePath: resolvedPath,
    };
  }
}
