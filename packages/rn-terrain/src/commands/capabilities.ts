/**
 * @file capabilities.ts
 * Physical node_modules package capability inspection and codebase reverse-AST import audit commands.
 */

import type { CAC } from 'cac';
import { consola } from 'consola';
import chalk from 'chalk';
import path from 'node:path';
import fs from 'node:fs';
import {
  PhysicalCapabilityEngine,
  AstImportAuditor,
  SupabaseGrantAdapter,
  type CodebaseImportViolation
} from '@intuitui-labs/rn-terrain-core';

export function registerCapabilitiesCommands(cli: CAC): void {
  // ─── 1. Package Capabilities Inspection ────────────────────────────────────
  cli
    .command('caps <package>', 'Inspect physical node_modules capabilities, exports, and native architecture of a package')
    .alias('capabilities')
    .option('--json', 'Output capability profile as JSON')
    .action((packageName: string, options: { json?: boolean }) => {
      try {
        const engine = new PhysicalCapabilityEngine(process.cwd());
        const profile = engine.inspectPackage(packageName);

        if (options.json) {
          console.log(JSON.stringify(profile, null, 2));
          return;
        }

        console.log(`\n${chalk.bold.underline(`📦 PHYSICAL NODE_MODULES CAPABILITY PROFILE: ${chalk.cyan(profile.packageName)}@${chalk.green(profile.installedVersion)}`)}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));
        console.log(`  ${chalk.dim('Filesystem Root:')} ${chalk.italic(profile.packageRoot)}`);
        console.log(`  ${chalk.dim('Entrypoint:')}      ${profile.entrypointFile ? chalk.yellow(profile.entrypointFile) : chalk.dim('None')}`);
        console.log(`  ${chalk.dim('Types File:')}      ${profile.typesFile ? chalk.yellow(profile.typesFile) : chalk.dim('None')}`);
        console.log('');

        // Native Architecture
        console.log(chalk.bold('⚙️  Native Mobile Architecture Footprint:'));
        const fBadge = profile.native.isFabric ? chalk.green('✅ READY') : chalk.red('❌ NO');
        const tBadge = profile.native.isTurboModule ? chalk.green('✅ READY') : chalk.red('❌ NO');
        const bBadge = profile.native.hasBridgelessSupport ? chalk.green('✅ YES') : chalk.yellow('⚠️ UNVERIFIED');
        const cBadge = profile.native.hasCxxBridge ? chalk.green('✅ C++ JSI') : chalk.dim('JS/ObjC/Java');

        console.log(`  • Fabric (New Renderer):    ${fBadge}`);
        console.log(`  • TurboModules:             ${tBadge}`);
        console.log(`  • Bridgeless Execution:     ${bBadge}`);
        console.log(`  • Native C++ Layer:         ${cBadge}`);

        if (profile.native.codegenSpecName) {
          console.log(`  • Codegen Spec Name:        ${chalk.magenta(profile.native.codegenSpecName)}`);
        }

        if (profile.native.nativePermissions.length > 0) {
          console.log(`\n  ${chalk.bold('🔒 Android Manifest Permissions Injected:')}`);
          for (const perm of profile.native.nativePermissions) {
            console.log(`    ${chalk.red('•')} ${chalk.yellow(perm)}`);
          }
        }

        // Export Topology
        console.log(`\n${chalk.bold('🔍 Verified Physical Exports Topology:')}`);
        console.log(`  • Total Named Symbols:      ${chalk.bold(profile.exports.namedExports.length)}`);
        console.log(`  • Type / Interface Symbols: ${chalk.bold(profile.exports.typeExports.length)}`);

        if (profile.exports.hooks.length > 0) {
          console.log(`\n  ${chalk.cyan.bold(`🪝 Verified Hooks (${profile.exports.hooks.length}):`)}`);
          console.log(`    ${profile.exports.hooks.slice(0, 15).join(', ')}${profile.exports.hooks.length > 15 ? chalk.dim(' ...') : ''}`);
        }

        if (profile.exports.components.length > 0) {
          console.log(`\n  ${chalk.green.bold(`🧩 Verified Components (${profile.exports.components.length}):`)}`);
          console.log(`    ${profile.exports.components.slice(0, 15).join(', ')}${profile.exports.components.length > 15 ? chalk.dim(' ...') : ''}`);
        }

        if (profile.exports.functions.length > 0) {
          console.log(`\n  ${chalk.magenta.bold(`⚡ Verified Functions (${profile.exports.functions.length}):`)}`);
          console.log(`    ${profile.exports.functions.slice(0, 15).join(', ')}${profile.exports.functions.length > 15 ? chalk.dim(' ...') : ''}`);
        }

        console.log('\n');
      } catch (err: any) {
        consola.error(`Failed to inspect package '${packageName}': ${err.message}`);
        process.exitCode = 1;
      }
    });

  // ─── 2. Reverse AST Import Audit ───────────────────────────────────────────
  cli
    .command('audit-imports', 'Audit codebase import statements against physical node_modules capabilities to detect phantom imports')
    .option('--dir <path>', 'Directory to audit (default: src or current directory)')
    .option('--strict', 'Exit with code 1 if any phantom imports or unexported subpaths are found')
    .option('--json', 'Output violations as JSON')
    .action((options: { dir?: string; strict?: boolean; json?: boolean }) => {
      try {
        const targetDir = options.dir
          ? path.resolve(process.cwd(), options.dir)
          : fs.existsSync(path.resolve(process.cwd(), 'src'))
          ? path.resolve(process.cwd(), 'src')
          : process.cwd();

        let resolvedProjectRoot = targetDir;
        let cur = targetDir;
        while (cur && cur !== path.dirname(cur)) {
          if (fs.existsSync(path.join(cur, 'package.json'))) {
            resolvedProjectRoot = cur;
            break;
          }
          cur = path.dirname(cur);
        }

        consola.info(`Auditing codebase imports in: ${chalk.cyan(targetDir)} (projectRoot: ${chalk.dim(resolvedProjectRoot)})`);
        const engine = new PhysicalCapabilityEngine(resolvedProjectRoot);
        const auditor = new AstImportAuditor(engine, resolvedProjectRoot);

        const violations = auditor.auditDirectory(targetDir);

        if (options.json) {
          console.log(JSON.stringify(violations, null, 2));
          if (options.strict && violations.length > 0) {
            process.exitCode = 1;
          }
          return;
        }

        console.log(`\n${chalk.bold.underline('🚨 CODEBASE IMPORT INTEGRITY & CAPABILITY AUDIT')}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));

        if (violations.length === 0) {
          consola.success(chalk.green.bold('All imports in codebase verified against physical node_modules! Zero phantom imports detected.'));
          console.log('');
          return;
        }

        console.log(`  Found ${chalk.red.bold(violations.length)} import violation(s):\n`);

        for (const v of violations) {
          const relPath = path.relative(process.cwd(), v.filePath);
          const loc = `${chalk.cyan(relPath)}:${chalk.yellow(v.line)}:${chalk.yellow(v.column)}`;

          if (v.kind === 'PHANTOM_IMPORT') {
            console.log(`  ${chalk.red.bold('✖ PHANTOM IMPORT')} at ${loc}`);
            console.log(`    Symbol:  ${chalk.bold.red(v.importedSymbol)} not found in ${chalk.bold(v.packageName)}`);
            if (v.suggestion) console.log(`    ${chalk.dim('Advice:')}  ${chalk.italic(v.suggestion)}`);
          } else if (v.kind === 'UNEXPORTED_SUBPATH') {
            console.log(`  ${chalk.yellow.bold('⚠ UNEXPORTED SUBPATH')} at ${loc}`);
            console.log(`    Subpath: ${chalk.bold.yellow(v.subpath)} does not exist in ${chalk.bold(v.packageName)}`);
            if (v.suggestion) console.log(`    ${chalk.dim('Advice:')}  ${chalk.italic(v.suggestion)}`);
          } else if (v.kind === 'UNINSTALLED_PACKAGE') {
            console.log(`  ${chalk.red.bold('✖ MISSING DEPENDENCY')} at ${loc}`);
            console.log(`    Package: ${chalk.bold.red(v.packageName)} is not installed in node_modules`);
            if (v.suggestion) console.log(`    ${chalk.dim('Advice:')}  ${chalk.italic(v.suggestion)}`);
          }
          console.log('');
        }

        if (options.strict && violations.length > 0) {
          consola.error(chalk.red.bold(`Strict mode enabled: ${violations.length} violations detected.`));
          process.exitCode = 1;
        }
      } catch (err: any) {
        consola.error(`Import audit failed: ${err.message}`);
        process.exitCode = 1;
      }
    });

  // ─── 3. Database Schema Exposure & Grant Audit ─────────────────────────────
  cli
    .command('audit-grants', 'Audit SQL migrations for explicit client grants (Supabase Oct 30 Data API guard)')
    .option('--dir <path>', 'Directory containing SQL migrations (default: supabase/migrations or current directory)')
    .option('--provider <name>', 'Backend provider adapter (default: supabase)', { default: 'supabase' })
    .option('--strict', 'Exit with code 1 if ungranted public tables are found')
    .option('--json', 'Output report as JSON')
    .action((options: { dir?: string; provider?: string; strict?: boolean; json?: boolean }) => {
      try {
        const targetDir = options.dir
          ? path.resolve(process.cwd(), options.dir)
          : fs.existsSync(path.resolve(process.cwd(), 'supabase', 'migrations'))
          ? path.resolve(process.cwd(), 'supabase', 'migrations')
          : fs.existsSync(path.resolve(process.cwd(), 'migrations'))
          ? path.resolve(process.cwd(), 'migrations')
          : process.cwd();

        consola.info(`Auditing SQL migrations in: ${chalk.cyan(targetDir)}`);

        // Adapter selection via Hexagonal ISchemaGrantAuditPort
        const adapter = new SupabaseGrantAdapter();
        const reports = adapter.auditDirectory(targetDir);

        if (options.json) {
          console.log(JSON.stringify(reports, null, 2));
          const totalViolations = reports.reduce((acc, r) => acc + r.violationsCount, 0);
          if (options.strict && totalViolations > 0) process.exitCode = 1;
          return;
        }

        console.log(`\n${chalk.bold.underline(`🛡️  DATABASE SCHEMA EXPOSURE & DATA API GRANT AUDIT (${adapter.providerName})`)}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));

        const totalFiles = reports.length;
        const totalTablesCreated = reports.reduce((acc, r) => acc + r.tablesCreated.length, 0);
        const violatingReports = reports.filter((r) => r.hasBlockingViolations);
        const totalViolations = reports.reduce((acc, r) => acc + r.violationsCount, 0);

        console.log(`  Migrations Audited:  ${chalk.bold(totalFiles)}`);
        console.log(`  Public Tables Found: ${chalk.bold(totalTablesCreated)}`);
        console.log(`  Grant Violations:    ${totalViolations > 0 ? chalk.red.bold(totalViolations) : chalk.green.bold(0)}`);
        console.log('');

        if (totalViolations === 0) {
          consola.success(chalk.green.bold('All public schema tables have verified Data API grants! October 30 compliance verified.'));
          console.log('');
          return;
        }

        console.log(chalk.red.bold('🚨 UNGRANTED TABLES DETECTED (Will return "permission denied" post-October 30):'));
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────\n'));

        for (const rep of violatingReports) {
          const relPath = path.relative(process.cwd(), rep.sourceFile);
          console.log(`  📁 ${chalk.bold.yellow(relPath)}`);

          for (const tbl of rep.tablesAudited.filter((t) => t.missingRequiredRoles.length > 0)) {
            console.log(`     ${chalk.red('✖')} Table: ${chalk.bold.red(tbl.tableName)}`);
            console.log(`       Missing Client Roles: ${chalk.yellow(tbl.missingRequiredRoles.join(', '))}`);
            if (tbl.remediationSql) {
              console.log(`       ${chalk.cyan('🔧 Remediation SQL:')} ${chalk.green.bold(tbl.remediationSql)}`);
            }
          }
          console.log('');
        }

        if (options.strict && totalViolations > 0) {
          consola.error(chalk.red.bold(`Strict mode enabled: ${totalViolations} ungranted table(s) detected.`));
          process.exitCode = 1;
        }
      } catch (err: any) {
        consola.error(`Grant audit failed: ${err.message}`);
        process.exitCode = 1;
      }
    });
}
