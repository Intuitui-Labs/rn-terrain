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
    .option('--workspace', 'Plan/apply across all monorepo workspace manifests')
    .option('--filter <pattern>', 'Target workspace manifest(s) matching package name or path')
    .option('--tier <tier>', 'Filter upgrade plan to a specific architectural tier (1-4)')
    .option('--package <name>', 'Filter upgrade plan to a specific package name')
    .option('--write, -w', 'Write proposed version bumps to package.json')
    .option('--force-sacred-break', 'Force major upgrades even for Tier 1 Sacred Native Pins')
    .option('--json', 'Output plan as JSON')
    .action(async (options: {
      patch?: boolean;
      minor?: boolean;
      major?: boolean;
      workspace?: boolean;
      filter?: string;
      tier?: string;
      package?: string;
      write?: boolean;
      w?: boolean;
      forceSacredBreak?: boolean;
      json?: boolean;
    } = {}) => {
      try {
        const { UpstreamRadarEngine } = await import('@intuitui-labs/rn-terrain-core');
        const radar = new UpstreamRadarEngine();
        const engine = new SmartUpgraderEngine();

        let granularity: UpgradeGranularity = 'minor';
        if (options.patch) granularity = 'patch';
        else if (options.major) granularity = 'major';

        const shouldWrite = Boolean(options.write || options.w);
        const parsedTier = options.tier ? (Number(options.tier) as 1 | 2 | 3 | 4) : undefined;

        const targetManifests = (options.workspace || options.filter)
          ? radar.collectWorkspaceManifests(process.cwd(), options.filter)
          : [path.resolve(process.cwd(), 'package.json')];

        if (targetManifests.length === 0 || !fs.existsSync(targetManifests[0]!)) {
          consola.error('No matching package.json found.');
          process.exitCode = 1;
          return;
        }

        if (targetManifests.length > 1 || options.workspace || options.filter) {
          const plans = [];
          for (const manifest of targetManifests) {
            const rawPlan = shouldWrite
              ? await engine.apply(manifest, granularity, options.forceSacredBreak, process.cwd())
              : await engine.plan(manifest, granularity, options.forceSacredBreak, process.cwd());
            const items = rawPlan.items.filter((i) => {
              if (parsedTier && i.tier !== parsedTier) return false;
              if (options.package && i.packageName !== options.package) return false;
              return true;
            });
            plans.push({
              ...rawPlan,
              items,
              upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
              sacredSuggestions: items.filter((i) => i.status === 'LOCKED_SACRED_PIN' && Boolean(i.suggestedVersion)).length,
            });
          }

          if (options.workspace && fs.existsSync(path.join(process.cwd(), 'pnpm-workspace.yaml'))) {
            const rawOverridesPlan = shouldWrite
              ? await engine.applyOverrides(process.cwd(), granularity, options.forceSacredBreak)
              : await engine.planOverrides(process.cwd(), granularity, options.forceSacredBreak);
            const items = rawOverridesPlan.items.filter((i) => {
              if (parsedTier && i.tier !== parsedTier) return false;
              if (options.package && i.packageName !== options.package) return false;
              return true;
            });
            plans.push({
              ...rawOverridesPlan,
              items,
              upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
              sacredSuggestions: items.filter((i) => i.status === 'LOCKED_SACRED_PIN' && Boolean(i.suggestedVersion)).length,
            });
          }

          if (options.json) {
            console.log(JSON.stringify({ granularity, manifests: plans.length, plans }, null, 2));
            return;
          }

          console.log(`\n${chalk.bold.underline(`📦 SMART TIERED WORKSPACE UPGRADE PLAN (${granularity.toUpperCase()})`)}`);
          for (const p of plans) {
            if (p.upgradesAvailable === 0 && p.sacredSuggestions === 0) continue;
            console.log(`\n  ${chalk.cyan(path.relative(process.cwd(), p.packageJsonPath) || 'package.json')} (${p.upgradesAvailable} updates, ${p.sacredSuggestions} sacred suggestions):`);
            for (const item of p.items) {
              if (item.status === 'UPGRADE') {
                console.log(`    ${chalk.green('⬆')} ${chalk.bold(item.packageName.padEnd(30))} ${chalk.dim(item.currentVersion)} -> ${chalk.green.bold(item.targetVersion)} (Tier ${item.tier})`);
              } else if (item.status === 'LOCKED_SACRED_PIN') {
                const sug = item.suggestedVersion ? ` (suggested: ${chalk.yellow(item.suggestedVersion)})` : '';
                console.log(`    ${chalk.magenta('🔒')} ${chalk.bold(item.packageName.padEnd(30))} ${chalk.dim(item.currentVersion)} -> ${chalk.magenta('PIN LOCKED')}${sug}`);
              }
            }
          }
          console.log('');
          return;
        }

        const pkgPath = targetManifests[0]!;
        consola.info(`Planning ${chalk.cyan(granularity.toUpperCase())} upgrades for: ${chalk.dim(pkgPath)}`);
        const rawPlan = shouldWrite
          ? await engine.apply(pkgPath, granularity, options.forceSacredBreak, process.cwd())
          : await engine.plan(pkgPath, granularity, options.forceSacredBreak, process.cwd());
        const items = rawPlan.items.filter((i) => {
          if (parsedTier && i.tier !== parsedTier) return false;
          if (options.package && i.packageName !== options.package) return false;
          return true;
        });
        const plan = {
          ...rawPlan,
          items,
          upgradesAvailable: items.filter((i) => i.status === 'UPGRADE').length,
          sacredSuggestions: items.filter((i) => i.status === 'LOCKED_SACRED_PIN' && Boolean(i.suggestedVersion)).length,
        };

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
