/**
 * @file upgrade.ts
 * Smart Tiered Dependency Upgrader CLI command for rn-terrain.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import path from 'node:path';
import fs from 'node:fs';
import {
  SmartUpgraderEngine,
  type UpgradeGranularity,
} from '@intuitui-labs/rn-terrain-core';

export function registerUpgradeCommands(cli: CAC): void {
  cli
    .command('upgrade', 'Smart tiered dependency upgrader with Sacred Native Pin protection')
    .option('--patch', 'Only upgrade patch versions (bugfixes)')
    .option('--minor', 'Upgrade minor and patch versions (default)')
    .option('--major', 'Upgrade major versions (excluding locked sacred pins)')
    .option('--write, -w', 'Write proposed version bumps to package.json')
    .option('--force-sacred-break', 'Force major upgrades even for Tier 1 Sacred Native Pins')
    .option('--json', 'Output plan as JSON')
    .action(async (options: {
      patch?: boolean;
      minor?: boolean;
      major?: boolean;
      write?: boolean;
      w?: boolean;
      forceSacredBreak?: boolean;
      json?: boolean;
    } = {}) => {
      try {
        const pkgPath = path.resolve(process.cwd(), 'package.json');
        if (!fs.existsSync(pkgPath)) {
          consola.error('No package.json found in current directory.');
          process.exitCode = 1;
          return;
        }

        let granularity: UpgradeGranularity = 'minor';
        if (options.patch) granularity = 'patch';
        else if (options.major) granularity = 'major';

        const shouldWrite = Boolean(options.write || options.w);
        const engine = new SmartUpgraderEngine();

        consola.info(`Planning ${chalk.cyan(granularity.toUpperCase())} upgrades for: ${chalk.dim(pkgPath)}`);
        const plan = shouldWrite
          ? await engine.apply(pkgPath, granularity, options.forceSacredBreak)
          : await engine.plan(pkgPath, granularity, options.forceSacredBreak);

        if (options.json) {
          console.log(JSON.stringify(plan, null, 2));
          return;
        }

        console.log(`\n${chalk.bold.underline(`📦 SMART TIERED UPGRADE PLAN (${granularity.toUpperCase()})`)}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));
        console.log(`  Total Dependencies Evaluated: ${chalk.bold(plan.totalDependencies)}`);
        console.log(`  Upgrades Available:           ${chalk.green.bold(plan.upgradesAvailable)}`);
        console.log(`  Mode:                         ${shouldWrite ? chalk.green.bold('APPLIED (WRITTEN TO DISK)') : chalk.yellow.bold('DRY RUN (READ ONLY)')}\n`);

        for (const item of plan.items) {
          if (item.status === 'UPGRADE') {
            console.log(`  ${chalk.green('⬆')} ${chalk.bold(item.packageName.padEnd(30))} ${chalk.dim(item.currentVersion)} -> ${chalk.green.bold(item.targetVersion)} (Tier ${item.tier})`);
          } else if (item.status === 'LOCKED_SACRED_PIN') {
            console.log(`  ${chalk.magenta('🔒')} ${chalk.bold(item.packageName.padEnd(30))} ${chalk.dim(item.currentVersion)} -> ${chalk.magenta('PIN LOCKED')} (Tier 1 Sacred Native)`);
            if (item.rationale) console.log(`     ${chalk.dim(item.rationale)}`);
          } else if (item.status === 'SKIPPED' && (options.minor || options.patch)) {
            console.log(`  ${chalk.dim('•')} ${chalk.dim(item.packageName.padEnd(30))} ${chalk.dim(item.currentVersion)} (skipped: ${item.rationale})`);
          }
        }

        console.log('');
        if (plan.upgradesAvailable > 0 && !shouldWrite) {
          consola.info(`Run ${chalk.green.bold('rn-terrain upgrade --write')} (or -w) to apply these updates to package.json.`);
        } else if (shouldWrite && plan.upgradesAvailable > 0) {
          consola.success(chalk.green.bold(`Successfully updated ${plan.upgradesAvailable} package(s) in package.json.`));
        } else {
          consola.success('All dependencies are up to date within requested granularity.');
        }
        console.log('');
      } catch (err: any) {
        consola.error(`Upgrade failed: ${err.message}`);
        process.exitCode = 1;
      }
    });
}
