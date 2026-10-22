/**
 * @file toolchain-syncer.ts
 * Sovereign Toolchain Single Source of Truth (SSoT) Synchronizer & Drift Detector.
 *
 * Verifies and aligns:
 * 1. Node runtime (.nvmrc vs package.json engines.node)
 * 2. Package manager (package.json packageManager pnpm@x.y.z)
 * 3. TypeScript compiler pin (package.json devDependencies vs pnpm-workspace.yaml catalog)
 * 4. Rust toolchain (rust-toolchain.toml channel pin)
 * 5. Mise environment (mise.toml tools)
 */

import fs from 'node:fs';
import path from 'node:path';

export interface ToolchainDriftItem {
  substrate: string;
  sourceOfTruth: string;
  expectedValue: string;
  targetFile: string;
  currentValue?: string;
  hasDrift: boolean;
}

export interface ToolchainAuditReport {
  projectRoot: string;
  hasDrift: boolean;
  items: ToolchainDriftItem[];
}

export class ToolchainSyncer {
  constructor(private projectRoot: string = process.cwd()) {}

  /**
   * Reads toolchain SSoT and checks target files for drift
   */
  public audit(): ToolchainAuditReport {
    const items: ToolchainDriftItem[] = [];

    const pkgJsonPath = path.join(this.projectRoot, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) {
      return { projectRoot: this.projectRoot, hasDrift: false, items: [] };
    }

    const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

    // 1. Node runtime SSoT (.nvmrc)
    const nvmrcPath = path.join(this.projectRoot, '.nvmrc');
    let expectedNode = pkgJson.engines?.node;
    if (fs.existsSync(nvmrcPath)) {
      expectedNode = fs.readFileSync(nvmrcPath, 'utf8').trim();
    }

    if (expectedNode && pkgJson.engines?.node) {
      const current = pkgJson.engines.node;
      // Normalizes expressions like '>=22.0.0' or exact '22.x'
      const hasDrift = !current.includes(expectedNode.split('.')[0]);
      items.push({
        substrate: 'Node.js',
        sourceOfTruth: '.nvmrc',
        expectedValue: expectedNode,
        targetFile: 'package.json (engines.node)',
        currentValue: current,
        hasDrift,
      });
    }

    // 2. Package Manager SSoT (package.json packageManager)
    const packageManager = pkgJson.packageManager;
    if (packageManager && packageManager.startsWith('pnpm@')) {
      const pnpmVersion = packageManager.replace('pnpm@', '');
      
      // Check mise.toml if present
      const miseTomlPath = path.join(this.projectRoot, 'mise.toml');
      if (fs.existsSync(miseTomlPath)) {
        const rawMise = fs.readFileSync(miseTomlPath, 'utf8');
        const match = rawMise.match(/pnpm\s*=\s*["']([^"']+)["']/);
        const misePnpm = match ? match[1] : undefined;
        items.push({
          substrate: 'pnpm',
          sourceOfTruth: 'package.json (packageManager)',
          expectedValue: pnpmVersion,
          targetFile: 'mise.toml',
          currentValue: misePnpm,
          hasDrift: Boolean(misePnpm && misePnpm !== pnpmVersion),
        });
      }
    }

    // 3. TypeScript SSoT
    let expectedTs: string | undefined = undefined;
    const pnpmWorkspacePath = path.join(this.projectRoot, 'pnpm-workspace.yaml');
    if (fs.existsSync(pnpmWorkspacePath)) {
      const rawWs = fs.readFileSync(pnpmWorkspacePath, 'utf8');
      const catMatch = rawWs.match(/typescript:\s*['"]?([^'"\r\n]+)['"]?/);
      if (catMatch && catMatch[1]) expectedTs = catMatch[1].trim();
    }
    if (!expectedTs && pkgJson.devDependencies?.typescript) {
      expectedTs = pkgJson.devDependencies.typescript;
    }

    if (expectedTs) {
      const cleanTs = expectedTs.replace(/^[\^~]/, '');
      const miseTomlPath = path.join(this.projectRoot, 'mise.toml');
      if (fs.existsSync(miseTomlPath)) {
        const rawMise = fs.readFileSync(miseTomlPath, 'utf8');
        const match = rawMise.match(/typescript\s*=\s*["']([^"']+)["']/);
        if (match && match[1]) {
          items.push({
            substrate: 'TypeScript',
            sourceOfTruth: 'pnpm-workspace.yaml / package.json',
            expectedValue: cleanTs,
            targetFile: 'mise.toml',
            currentValue: match[1],
            hasDrift: match[1] !== cleanTs,
          });
        }
      }
    }

    // 4. Rust toolchain SSoT (rust-toolchain.toml)
    const rustPath = path.join(this.projectRoot, 'rust-toolchain.toml');
    if (fs.existsSync(rustPath)) {
      const rawRust = fs.readFileSync(rustPath, 'utf8');
      const match = rawRust.match(/channel\s*=\s*["']([^"']+)["']/);
      if (match && match[1]) {
        const expectedRust = match[1];
        const miseTomlPath = path.join(this.projectRoot, 'mise.toml');
        if (fs.existsSync(miseTomlPath)) {
          const rawMise = fs.readFileSync(miseTomlPath, 'utf8');
          const miseRustMatch = rawMise.match(/rust\s*=\s*["']([^"']+)["']/);
          if (miseRustMatch && miseRustMatch[1]) {
            items.push({
              substrate: 'Rust',
              sourceOfTruth: 'rust-toolchain.toml',
              expectedValue: expectedRust,
              targetFile: 'mise.toml',
              currentValue: miseRustMatch[1],
              hasDrift: miseRustMatch[1] !== expectedRust,
            });
          }
        }
      }
    }

    const hasDrift = items.some((i) => i.hasDrift);
    return {
      projectRoot: this.projectRoot,
      hasDrift,
      items,
    };
  }

  /**
   * Synchronize drifted targets with expected values
   */
  public fix(): ToolchainAuditReport {
    const report = this.audit();
    if (!report.hasDrift) return report;

    const miseTomlPath = path.join(this.projectRoot, 'mise.toml');
    if (fs.existsSync(miseTomlPath)) {
      let miseContent = fs.readFileSync(miseTomlPath, 'utf8');
      for (const item of report.items) {
        if (item.targetFile === 'mise.toml' && item.hasDrift && item.currentValue) {
          const regex = new RegExp(`(${item.substrate.toLowerCase()}\\s*=\\s*["'])([^"']+)(["'])`, 'i');
          miseContent = miseContent.replace(regex, `$1${item.expectedValue}$3`);
        }
      }
      fs.writeFileSync(miseTomlPath, miseContent, 'utf8');
    }

    return this.audit();
  }
}
