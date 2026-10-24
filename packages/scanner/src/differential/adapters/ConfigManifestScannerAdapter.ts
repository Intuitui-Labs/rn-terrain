/**
 * @file ConfigManifestScannerAdapter.ts
 * Inspects build-time manifests (app.json, babel.config.js, metro.config.js)
 * to prevent build-time tools from being incorrectly flagged as dead weight.
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  IConfigManifestScannerPort,
  ManifestProtectionResult,
} from '../ports/IConfigManifestScannerPort.js';

export class ConfigManifestScannerAdapter implements IConfigManifestScannerPort {
  public async checkProtection(
    packageName: string,
    projectRoot: string,
    appJsonContent?: Record<string, any>,
  ): Promise<ManifestProtectionResult> {
    // 1. Check in-memory app.json if supplied
    if (appJsonContent) {
      const plugins = appJsonContent.expo?.plugins || [];
      if (this.isPluginPresent(packageName, plugins)) {
        return {
          isProtected: true,
          manifestFile: 'app.json',
          reason: `Configured as an active Expo Config Plugin in app.json`,
        };
      }
    }

    // 2. Check disk app.json
    const appJsonPath = path.join(projectRoot, 'app.json');
    if (fs.existsSync(appJsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
        const plugins = parsed.expo?.plugins || [];
        if (this.isPluginPresent(packageName, plugins)) {
          return {
            isProtected: true,
            manifestFile: 'app.json',
            reason: `Configured as an active Expo Config Plugin in app.json`,
          };
        }
      } catch {
        // Ignore json parse error
      }
    }

    // 3. Check babel.config.js
    const babelPath = path.join(projectRoot, 'babel.config.js');
    if (fs.existsSync(babelPath)) {
      try {
        const babelContent = fs.readFileSync(babelPath, 'utf8');
        if (
          babelContent.includes(`'${packageName}'`) ||
          babelContent.includes(`"${packageName}"`) ||
          babelContent.includes(`require('${packageName}`) ||
          babelContent.includes(`require("${packageName}`)
        ) {
          return {
            isProtected: true,
            manifestFile: 'babel.config.js',
            reason: `Active as a Babel preset or plugin in babel.config.js`,
          };
        }
      } catch {}
    }

    // 4. Check metro.config.js
    const metroPath = path.join(projectRoot, 'metro.config.js');
    if (fs.existsSync(metroPath)) {
      try {
        const metroContent = fs.readFileSync(metroPath, 'utf8');
        if (
          metroContent.includes(`'${packageName}'`) ||
          metroContent.includes(`"${packageName}"`) ||
          metroContent.includes(`require('${packageName}`) ||
          metroContent.includes(`require("${packageName}`)
        ) {
          return {
            isProtected: true,
            manifestFile: 'metro.config.js',
            reason: `Integrated into Metro bundler runtime in metro.config.js`,
          };
        }
      } catch {}
    }

    return { isProtected: false };
  }

  private isPluginPresent(packageName: string, plugins: any[]): boolean {
    return plugins.some((p) => {
      if (typeof p === 'string') {
        return p === packageName || p.startsWith(`${packageName}/`);
      }
      if (Array.isArray(p) && typeof p[0] === 'string') {
        return p[0] === packageName || p[0].startsWith(`${packageName}/`);
      }
      return false;
    });
  }
}
