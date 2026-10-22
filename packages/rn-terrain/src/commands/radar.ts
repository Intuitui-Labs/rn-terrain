/**
 * @file radar.ts
 * Technology Radar CLI commands for RN-Terrain.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import path from 'node:path';
import fs from 'node:fs';
import {
  createRadarRecord,
  listRadarRecords,
  loadRadarRecord,
  saveRadarRecord,
  updateRadarRecord,
} from '../radar.js';

export function registerRadarCommands(cli: CAC): void {
  cli
    .command(
      'radar:add <subject>',
      'Capture a package, screenshot, or tool for technology-radar review',
    )
    .option('--kind <kind>', 'package, screenshot, article, issue, benchmark, or other')
    .option('--category <category>', 'Radar category')
    .option('--use-case <useCase>', 'Use case this candidate might serve')
    .option('--problem <problem>', 'Concrete problem being investigated')
    .option('--current-stack <currentStack>', 'Comma-separated current tools')
    .option('--evidence <evidence>', 'URL or local screenshot path')
    .option('--verdict <verdict>', 'ADOPT, TRIAL, ASSESS, or HOLD', { default: 'ASSESS' })
    .option('--decision <decision>', 'Human-readable decision')
    .option('--revisit-when <revisitWhen>', 'Condition for revisiting')
    .action((subject, options) => {
      const record = createRadarRecord(subject, options);
      saveRadarRecord(record);
      consola.success(`Captured ${subject} in the RN Terrain technology radar.`);
      console.log(`Verdict: ${record.verdict} (confidence: ${record.confidence})`);
      console.log(`Saved: docs/RN Terrain/radar/records/${record.id}.json`);
    });

  cli
    .command('radar:list', 'List captured technology-radar candidates')
    .option('--verdict <verdict>', 'Filter by verdict')
    .action((options) => {
      const records = listRadarRecords().filter(
        (record) => !options.verdict || record.verdict === options.verdict,
      );
      if (records.length === 0) {
        consola.info('No radar candidates captured yet.');
        return;
      }
      for (const record of records) {
        console.log(`${record.verdict.padEnd(6)}  ${record.subject}  — ${record.use_case}`);
      }
    });

  cli
    .command('radar:show <subject>', 'Show a captured technology-radar record')
    .action((subject) => {
      const record = loadRadarRecord(subject);
      if (!record) {
        consola.warn(`No radar record found for ${subject}.`);
        return;
      }
      console.log(JSON.stringify(record, null, 2));
    });

  cli
    .command('radar:decide <subject>', 'Update the verdict and decision for a radar candidate')
    .option('--verdict <verdict>', 'ADOPT, TRIAL, ASSESS, or HOLD')
    .option('--decision <decision>', 'Why this verdict was chosen')
    .option('--revisit-when <revisitWhen>', 'Condition for revisiting')
    .action((subject, options) => {
      const updated = updateRadarRecord(subject, {
        ...(options.verdict ? { verdict: options.verdict } : {}),
        ...(options.decision ? { decision: options.decision } : {}),
        ...(options.revisitWhen ? { revisit_when: options.revisitWhen } : {}),
      });
      if (!updated) {
        consola.warn(`No radar record found for ${subject}. Capture it first with radar:add.`);
        return;
      }
      consola.success(`${updated.subject}: ${updated.verdict}`);
    });

  cli
    .command('radar:upstream [package]', 'Query upstream package registries for multi-channel releases (latest, preview, nightly)')
    .option('--json', 'Output findings as JSON')
    .action(async (packageName?: string, options: { json?: boolean } = {}) => {
      try {
        const { UpstreamRadarEngine } = await import('@intuitui-labs/rn-terrain-core');
        const radar = new UpstreamRadarEngine();

        if (packageName) {
          const evalRes = await radar.evaluatePackage(packageName, '0.0.0');
          if (options.json) {
            console.log(JSON.stringify(evalRes, null, 2));
            return;
          }
          console.log(`\n${chalk.bold.underline(`🛰️  UPSTREAM RADAR: ${chalk.cyan(evalRes.packageName)} (Tier ${evalRes.tier})`)}`);
          console.log(`  • Latest:  ${evalRes.channels.latest ? chalk.green(evalRes.channels.latest) : chalk.dim('none')}`);
          console.log(`  • Preview: ${evalRes.channels.preview ? chalk.yellow(evalRes.channels.preview) : chalk.dim('none')}`);
          console.log(`  • Nightly: ${evalRes.channels.nightly ? chalk.magenta(evalRes.channels.nightly) : chalk.dim('none')}\n`);
          return;
        }

        const pkgPath = path.resolve(process.cwd(), 'package.json');
        if (!fs.existsSync(pkgPath)) {
          consola.error('No package.json found in current directory.');
          return;
        }

        consola.info('Scanning workspace package.json against upstream registries...');
        const report = await radar.scanPackageJson(pkgPath);

        if (options.json) {
          console.log(JSON.stringify(report, null, 2));
          return;
        }

        console.log(`\n${chalk.bold.underline('🛰️  UPSTREAM RADAR: MULTI-CHANNEL DEPENDENCY INTELLIGENCE')}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));
        console.log(`  Scanned: ${chalk.bold(report.packagesScanned)} packages | Updates: ${chalk.green.bold(report.totalWithUpdates)} | Previews: ${chalk.yellow.bold(report.totalWithPreviews)}\n`);

        for (const r of report.results) {
          if (!r.drift.hasUpdate && !r.drift.hasPreview) continue;
          const tierBadge = chalk.magenta(`[T${r.tier}]`);
          console.log(`  ${tierBadge} ${chalk.bold(r.packageName)} (installed: ${chalk.dim(r.installedVersion)})`);
          if (r.channels.latest) console.log(`      Latest:  ${chalk.green(r.channels.latest)}${r.drift.majorDiff > 0 ? chalk.red(` (+${r.drift.majorDiff} majors)`) : ''}`);
          if (r.channels.preview) console.log(`      Preview: ${chalk.yellow(r.channels.preview)}`);
          if (r.channels.nightly) console.log(`      Nightly: ${chalk.dim(r.channels.nightly)}`);
        }
        console.log('');
      } catch (err: any) {
        consola.error(`Upstream radar failed: ${err.message}`);
      }
    });
}
