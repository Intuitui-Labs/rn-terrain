/**
 * @file toolchain.ts
 * CLI command for Toolchain SSoT Alignment and Drift Verification.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import { ToolchainSyncer } from '@intuitui-labs/rn-terrain-core';

export function registerToolchainCommands(cli: CAC): void {
  cli
    .command('toolchain:sync', 'Synchronize toolchain SSoT (Node, pnpm, TS, Rust, mise) and resolve drift')
    .alias('toolchain')
    .option('--fix', 'Automatically write fixes to drifted configuration files')
    .option('--check', 'Strict verification mode (exits 1 on drift)')
    .option('--json', 'Output report as JSON')
    .action((options: { fix?: boolean; check?: boolean; json?: boolean } = {}) => {
      try {
        const syncer = new ToolchainSyncer(process.cwd());
        const report = options.fix ? syncer.fix() : syncer.audit();

        if (options.json) {
          console.log(JSON.stringify(report, null, 2));
          if (options.check && report.hasDrift) process.exitCode = 1;
          return;
        }

        console.log(`\n${chalk.bold.underline('🛠️  SOVEREIGN TOOLCHAIN SSoT INTEGRITY AUDIT')}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));

        if (report.items.length === 0) {
          consola.info('No toolchain configuration files detected in workspace root.');
          return;
        }

        for (const item of report.items) {
          const status = item.hasDrift ? chalk.red.bold('DRIFT') : chalk.green.bold('ALIGNED');
          console.log(`  • ${chalk.bold(item.substrate.padEnd(12))} [${status}]`);
          console.log(`    SSoT:     ${chalk.dim(item.sourceOfTruth)} -> ${chalk.green(item.expectedValue)}`);
          console.log(`    Target:   ${chalk.dim(item.targetFile)} -> ${item.currentValue ? chalk.yellow(item.currentValue) : chalk.dim('missing')}`);
        }

        console.log('');
        if (report.hasDrift) {
          if (options.fix) {
            consola.success(chalk.green.bold('Toolchain drift resolved and updated!'));
          } else {
            consola.warn(chalk.yellow('Toolchain drift detected. Run with --fix to automatically synchronize.'));
            if (options.check) process.exitCode = 1;
          }
        } else {
          consola.success(chalk.green.bold('All toolchain substrates are perfectly in lockstep!'));
        }
        console.log('');
      } catch (err: any) {
        consola.error(`Toolchain audit failed: ${err.message}`);
        process.exitCode = 1;
      }
    });
}
