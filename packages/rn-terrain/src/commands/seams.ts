/**
 * @file seams.ts
 * Dedicated CLI command for Integrative Native Seams Audit.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import path from 'node:path';
import fs from 'node:fs';
import { IntegrativeSeamsEngine, type IntegrativeSeamFinding } from '@intuitui-labs/rn-terrain-scanner';

export function registerSeamsCommands(cli: CAC): void {
  cli
    .command('audit-seams [dir]', 'Audit React Native code for the 5 physical runtime seams (worklet leaks, touch deadlocks, etc.)')
    .option('--strict', 'Exit with code 1 if any seam errors are detected')
    .option('--json', 'Output report as JSON')
    .action((targetDirInput?: string, options: { strict?: boolean; json?: boolean } = {}) => {
      try {
        const targetDir = targetDirInput
          ? path.resolve(process.cwd(), targetDirInput)
          : fs.existsSync(path.resolve(process.cwd(), 'src'))
          ? path.resolve(process.cwd(), 'src')
          : process.cwd();

        consola.info(`Auditing integrative runtime seams in: ${chalk.cyan(targetDir)}`);

        const engine = new IntegrativeSeamsEngine();
        const findings: Array<IntegrativeSeamFinding & { file: string }> = [];

        function walk(dir: string) {
          if (!fs.existsSync(dir)) return;
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            if (
              entry.name === 'node_modules' ||
              entry.name === 'dist' ||
              entry.name === '.expo' ||
              entry.name === '__tests__' ||
              entry.name === 'build'
            ) {
              continue;
            }
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              walk(fullPath);
            } else if (/\.(tsx|jsx|ts|js)$/.test(entry.name)) {
              const content = fs.readFileSync(fullPath, 'utf8');
              const report = engine.diagnoseSource(content, fullPath);
              for (const f of report.findings) {
                findings.push({ ...f, file: fullPath });
              }
            }
          }
        }

        walk(targetDir);

        if (options.json) {
          console.log(JSON.stringify(findings, null, 2));
          if (options.strict && findings.some((f) => f.severity === 'error')) {
            process.exitCode = 1;
          }
          return;
        }

        console.log(`\n${chalk.bold.underline('🧵 INTEGRATIVE RUNTIME SEAMS AUDIT REPORT')}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));

        if (findings.length === 0) {
          consola.success(chalk.green.bold('Zero runtime seam collisions detected! All worklets, touch gestures, and lifecycle unmounts verified.'));
          console.log('');
          return;
        }

        const errors = findings.filter((f) => f.severity === 'error');
        const warnings = findings.filter((f) => f.severity === 'warning');

        console.log(`  Total Seam Findings: ${chalk.bold(findings.length)} (${chalk.red.bold(`${errors.length} errors`)}, ${chalk.yellow.bold(`${warnings.length} warnings`)})\n`);

        for (const f of findings) {
          const relPath = path.relative(process.cwd(), f.file);
          const badge = f.severity === 'error' ? chalk.red.bold('✖ ERROR') : chalk.yellow.bold('⚠ WARN');
          console.log(`  ${badge} [${chalk.cyan(f.seamType)}] at ${chalk.cyan(relPath)}:${chalk.yellow(f.line)}:${chalk.yellow(f.column)}`);
          console.log(`    ${chalk.bold(f.title)}: ${f.message}`);
          console.log(`    ${chalk.dim('Advice:')} ${chalk.italic(f.remediationAdvice)}`);
          if (f.autoFixSnippet) {
            console.log(`    ${chalk.dim('Fix Snippet:')} ${chalk.green(f.autoFixSnippet)}`);
          }
          console.log('');
        }

        if (options.strict && errors.length > 0) {
          consola.error(chalk.red.bold(`Strict mode: ${errors.length} blocking seam error(s) detected.`));
          process.exitCode = 1;
        }
      } catch (err: any) {
        consola.error(`Seams audit failed: ${err.message}`);
        process.exitCode = 1;
      }
    });
}
