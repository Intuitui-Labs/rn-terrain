/**
 * @file catalog-harmonizer.ts
 * Monorepo Dependency Harmonizer & Catalog Synchronizer.
 *
 * Scans all package.json files across apps and packages in a monorepo workspace.
 * Detects divergent versions of identical external dependencies and reconciles
 * them to the root catalog (pnpm-workspace.yaml) or highest canonical version.
 */

import fs from 'node:fs';
import path from 'node:path';
import semver from 'semver';

export interface DivergentDependency {
  packageName: string;
  divergentVersions: {
    manifestPath: string;
    section: 'dependencies' | 'devDependencies' | 'peerDependencies';
    version: string;
  }[];
  recommendedVersion: string;
}

export interface HarmonizationReport {
  workspaceRoot: string;
  manifestsScanned: number;
  totalDependencies: number;
  divergentCount: number;
  divergentDependencies: DivergentDependency[];
}

export class CatalogHarmonizer {
  constructor(private workspaceRoot: string = process.cwd()) {}

  /**
   * Finds all package.json files across workspace roots
   */
  public findManifests(): string[] {
    const manifests: string[] = [];
    const rootPkg = path.join(this.workspaceRoot, 'package.json');
    if (fs.existsSync(rootPkg)) manifests.push(rootPkg);

    const scanDirs = ['apps', 'packages', 'services', 'tooling'];
    for (const d of scanDirs) {
      const fullDir = path.join(this.workspaceRoot, d);
      if (!fs.existsSync(fullDir)) continue;
      const entries = fs.readdirSync(fullDir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory() && e.name !== 'node_modules') {
          const pkgJson = path.join(fullDir, e.name, 'package.json');
          if (fs.existsSync(pkgJson)) {
            manifests.push(pkgJson);
          }
        }
      }
    }

    return manifests;
  }

  /**
   * Scans workspace manifests and identifies divergent versions
   */
  public audit(): HarmonizationReport {
    const manifests = this.findManifests();
    const depMap = new Map<
      string,
      { manifestPath: string; section: 'dependencies' | 'devDependencies' | 'peerDependencies'; version: string }[]
    >();

    let totalDependencies = 0;

    for (const m of manifests) {
      try {
        const raw = fs.readFileSync(m, 'utf8');
        const json = JSON.parse(raw);
        const sections: ('dependencies' | 'devDependencies' | 'peerDependencies')[] = [
          'dependencies',
          'devDependencies',
          'peerDependencies',
        ];

        for (const sec of sections) {
          if (!json[sec]) continue;
          for (const [name, ver] of Object.entries<string>(json[sec])) {
            if (ver.startsWith('workspace:')) continue;
            totalDependencies++;
            if (!depMap.has(name)) {
              depMap.set(name, []);
            }
            depMap.get(name)!.push({ manifestPath: m, section: sec, version: ver });
          }
        }
      } catch {}
    }

    const divergentDependencies: DivergentDependency[] = [];

    for (const [name, occurrences] of depMap.entries()) {
      const uniqueVersions = new Set(occurrences.map((o) => o.version));
      if (uniqueVersions.size > 1) {
        // Find highest version or catalog pin
        const versionsList = Array.from(uniqueVersions);
        let recommended = versionsList[0] || 'unknown';

        // Check if catalog exists
        const catalogVer = versionsList.find((v) => v.startsWith('catalog:'));
        if (catalogVer) {
          recommended = catalogVer;
        } else {
          // Sort semver to find highest
          versionsList.sort((a, b) => {
            const cleanA = semver.coerce(a)?.version || '0.0.0';
            const cleanB = semver.coerce(b)?.version || '0.0.0';
            return semver.rcompare(cleanA, cleanB);
          });
          recommended = versionsList[0] || recommended;
        }

        divergentDependencies.push({
          packageName: name,
          divergentVersions: occurrences,
          recommendedVersion: recommended,
        });
      }
    }

    return {
      workspaceRoot: this.workspaceRoot,
      manifestsScanned: manifests.length,
      totalDependencies,
      divergentCount: divergentDependencies.length,
      divergentDependencies,
    };
  }

  /**
   * Synchronizes divergent versions to recommended across all manifests
   */
  public harmonize(): HarmonizationReport {
    const report = this.audit();
    if (report.divergentCount === 0) return report;

    for (const item of report.divergentDependencies) {
      for (const occurrence of item.divergentVersions) {
        if (occurrence.version !== item.recommendedVersion) {
          try {
            const raw = fs.readFileSync(occurrence.manifestPath, 'utf8');
            const json = JSON.parse(raw);
            if (json[occurrence.section] && json[occurrence.section][item.packageName]) {
              json[occurrence.section][item.packageName] = item.recommendedVersion;
              fs.writeFileSync(occurrence.manifestPath, JSON.stringify(json, null, 2) + '\n', 'utf8');
            }
          } catch {}
        }
      }
    }

    return this.audit();
  }
}
