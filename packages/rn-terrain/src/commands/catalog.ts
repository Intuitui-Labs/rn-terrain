/**
 * @file catalog.ts
 * Monorepo Catalog Harmonization CLI command.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import { CatalogHarmonizer } from '@intuitui-labs/rn-terrain-core';

export function registerCatalogCommands(cli: CAC): void {
  cli
    .command('catalog:harmonize', 'Audit and align divergent dependency versions across monorepo workspace packages')
    .alias('harmonize')
    .option('--write, -w', 'Write unified recommended version to all package.json files')
    .option('--check', 'Strict check mode (exits with code 1 if divergence exists)')
    .option('--json', 'Output report as JSON')
    .action((options: { write?: boolean; w?: boolean; check?: boolean; json?: boolean } = {}) => {
      try {
        const harmonizer = new CatalogHarmonizer(process.cwd());
        const shouldWrite = Boolean(options.write || options.w);
        const report = shouldWrite ? harmonizer.harmonize() : harmonizer.audit();

        if (options.json) {
          console.log(JSON.stringify(report, null, 2));
          if (options.check && report.divergentCount > 0) process.exitCode = 1;
          return;
        }

        console.log(`\n${chalk.bold.underline('🎼 MONOREPO CATALOG & DEPENDENCY HARMONIZER')}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));
        console.log(`  Workspace Root:     ${chalk.cyan(report.workspaceRoot)}`);
        console.log(`  Manifests Audited:  ${chalk.bold(report.manifestsScanned)}`);
        console.log(`  Total Dependencies: ${chalk.bold(report.totalDependencies)}`);
        console.log(`  Divergent Packages: ${report.divergentCount > 0 ? chalk.yellow.bold(report.divergentCount) : chalk.green.bold(0)}`);
        console.log(`  Mode:               ${shouldWrite ? chalk.green.bold('HARMONIZED (WRITTEN TO DISK)') : chalk.dim('AUDIT (READ-ONLY)')}\n`);

        if (report.divergentCount === 0) {
          consola.success(chalk.green.bold('Zero dependency divergence detected! All workspace packages are perfectly in lockstep.'));
          console.log('');
          return;
        }

        for (const div of report.divergentDependencies) {
          console.log(`  • ${chalk.bold(div.packageName)} -> Target: ${chalk.green.bold(div.recommendedVersion)}`);
          for (const occ of div.divergentVersions) {
            const isMatch = occ.version === div.recommendedVersion;
            const badge = isMatch ? chalk.green('✓') : chalk.red('✖');
            console.log(`    ${badge} ${chalk.dim(occ.manifestPath)}: ${chalk.yellow(occ.version)}`);
          }
          console.log('');
        }

        if (report.divergentCount > 0) {
          if (shouldWrite) {
            consola.success(chalk.green.bold(`Successfully harmonized ${report.divergentCount} divergent dependency/dependencies!`));
          } else {
            consola.warn(chalk.yellow(`Divergent dependencies found across workspaces. Run ${chalk.green.bold('rn-terrain catalog:harmonize --write')} to synchronize.`));
            if (options.check) process.exitCode = 1;
          }
        }
        console.log('');
      } catch (err: any) {
        consola.error(`Harmonization failed: ${err.message}`);
        process.exitCode = 1;
      }
    });
}
