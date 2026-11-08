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
import {
  DifferentialEngine,
  DtsAstIntrospectorAdapter,
  BabelAstScannerAdapter,
  ConfigManifestScannerAdapter,
  SubstrateHierarchyEngine,
  SemanticGuidanceAdapter,
} from '@intuitui-labs/rn-terrain-scanner';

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

  // ─── 4. Dependency Capability & Utilization Differential ──────────────────
  cli
    .command('caps-diff <package>', 'Audit physical package capabilities vs active consumer codebase utilization differential')
    .alias('diff')
    .alias('audit:capabilities')
    .option('--dir <path>', 'Directory of the consumer app (default: current directory)')
    .option('--platform <platform>', 'Target platform (native | web)', { default: 'native' })
    .option('--compiler', 'Check for React Compiler redundancies (useMemo, useCallback)', { default: true })
    .option('--json', 'Output differential report as JSON')
    .action(async (packageName: string, options: { dir?: string; platform?: 'native' | 'web'; compiler?: boolean; json?: boolean }) => {
      try {
        const targetDir = options.dir
          ? path.resolve(process.cwd(), options.dir)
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

        // Locate installed package directory (traverse up to workspace root if needed)
        let packageDir: string | null = null;
        let pCur = targetDir;
        while (pCur && pCur !== path.dirname(pCur)) {
          const candidate = path.join(pCur, 'node_modules', packageName);
          if (fs.existsSync(candidate)) {
            packageDir = candidate;
            break;
          }
          pCur = path.dirname(pCur);
        }

        if (!packageDir) {
          consola.error(`Could not locate installed package '${packageName}' in node_modules from ${targetDir}`);
          process.exitCode = 1;
          return;
        }

        // Collect consumer source files
        const sourceFiles: string[] = [];
        const exts = ['.ts', '.tsx', '.js', '.jsx'];
        const scanSourceDir = (dir: string) => {
          try {
            for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
              if (ent.isDirectory()) {
                if (['node_modules', '.git', 'dist', '.turbo', 'build', '.expo', 'coverage', 'public', 'assets', 'archives', 'supabase'].includes(ent.name)) continue;
                scanSourceDir(path.join(dir, ent.name));
              } else if (ent.isFile() && exts.some((e) => ent.name.endsWith(e))) {
                sourceFiles.push(path.join(dir, ent.name));
              }
            }
          } catch {}
        };

        scanSourceDir(targetDir);

        const engine = new DifferentialEngine({
          introspector: new DtsAstIntrospectorAdapter(),
          scanner: new BabelAstScannerAdapter(),
          manifestScanner: new ConfigManifestScannerAdapter(),
          guidance: new SemanticGuidanceAdapter(),
        });

        const diff = await engine.evaluatePackage(
          packageName,
          {
            packageDir,
            sourceFiles,
            projectRoot: resolvedProjectRoot,
          },
          {
            platform: options.platform,
            reactCompilerEnabled: options.compiler,
          },
        );

        if (options.json) {
          console.log(JSON.stringify(diff, null, 2));
          return;
        }

        console.log(`\n${chalk.bold.underline(`📦 DEPENDENCY CAPABILITY & UTILIZATION DIFFERENTIAL: ${chalk.cyan(diff.packageName)}@${chalk.green(diff.installedVersion)}`)}`);
        console.log(chalk.dim('─────────────────────────────────────────────────────────────────'));
        console.log(`  ${chalk.dim('Package Location:')}   ${chalk.italic(packageDir)}`);
        console.log(`  ${chalk.dim('Consumer Location:')}  ${chalk.italic(targetDir)} (${sourceFiles.length} source files scanned)`);
        console.log(`  ${chalk.dim('Declared Capabilities:')} ${chalk.bold(diff.totalCapabilitiesCount)}`);
        console.log(`  ${chalk.dim('Actively Utilized:')}     ${chalk.bold.green(diff.utilizedCapabilitiesCount)}`);

        const ratioColor = diff.utilizationRatio > 0.4 ? chalk.green.bold : diff.utilizationRatio > 0.15 ? chalk.yellow.bold : chalk.red.bold;
        console.log(`  ${chalk.dim('Utilization Ratio:')}     ${ratioColor(`${(diff.utilizationRatio * 100).toFixed(1)}%`)}`);

        if (diff.isManifestProtected) {
          console.log(`  ${chalk.dim('Manifest Protection:')}   ${chalk.green('🛡️ SHIELDED')} (${diff.manifestReason})`);
        }

        // Counts are partial when a sub-path could not be read; say which, never as if complete.
        // Keys come from the package's own manifest, so only key-shaped ones are printed.
        const unread = diff.unreadSubpaths ?? [];
        if (unread.length > 0) {
          const shown = unread.filter((k) => /^[@A-Za-z0-9._/*-]{1,100}$/.test(k));
          console.log(
            `  ${chalk.dim('Coverage:')}              ${chalk.yellow(`partial, ${unread.length} sub-path${unread.length === 1 ? '' : 's'} unread`)}${shown.length > 0 ? chalk.dim(` (${shown.join(', ')})`) : ''}`,
          );
        }

        if (diff.redundantUsages.length > 0) {
          console.log(`\n  ${chalk.yellow.bold('⚠️  Redundant & Modernization Flags:')}`);
          for (const red of diff.redundantUsages) {
            console.log(`    • ${chalk.bold(red.capabilityId)} (${chalk.yellow(red.occurrences)} occurrences): ${chalk.dim(red.description)}`);
          }
        }

        if (diff.activeCapabilities.length > 0) {
          console.log(`\n  ${chalk.green.bold(`✅ Active Capabilities (${diff.activeCapabilities.length}):`)}`);
          const names = diff.activeCapabilities.slice(0, 20).map((c) => `${chalk.bold(c.name)} ${chalk.dim(`[${c.kind}]`)}`);
          console.log(`    ${names.join(', ')}${diff.activeCapabilities.length > 20 ? chalk.dim(` ... +${diff.activeCapabilities.length - 20} more`) : ''}`);
        }

        if (diff.unusedCapabilities.length > 0) {
          console.log(`\n  ${chalk.red.bold(`❌ Unused / Dead Weight Capabilities (${diff.unusedCapabilities.length}):`)}`);
          const unNames = diff.unusedCapabilities.slice(0, 15).map((c) => `${c.name} ${chalk.dim(`[${c.kind}]`)}`);
          console.log(`    ${unNames.join(', ')}${diff.unusedCapabilities.length > 15 ? chalk.dim(` ... +${diff.unusedCapabilities.length - 15} more`) : ''}`);
        }

        if (diff.guidanceDossier && diff.guidanceDossier.length > 0) {
          console.log(`\n  ${chalk.cyan.bold('🧠 Agent Guidance Dossier (Intent, Modern Snippets & Displacements):')}`);
          for (const g of diff.guidanceDossier.slice(0, 5)) {
            console.log(`\n    • ${chalk.bold.yellow(g.capabilityId)}: ${chalk.italic(g.intent)}`);
            if (g.canonicalSnippet) {
              const snippetLines = g.canonicalSnippet.split('\n').map((l) => `        ${chalk.dim(l)}`).join('\n');
              console.log(`      ${chalk.dim('Canonical Snippet:')}\n${snippetLines}`);
            }
            if (g.displacementStatus?.isDisplaced) {
              console.log(`      ⚡ ${chalk.magenta('Displacement:')} Displaced by ${chalk.bold(g.displacementStatus.displacedBy)} (${chalk.dim(g.displacementStatus.rationale)})`);
            }
            if (g.antiPatterns.length > 0) {
              console.log(`      ⚠️  ${chalk.red('Anti-Pattern:')} ${chalk.dim(g.antiPatterns[0])}`);
            }
          }
        }

        console.log('\n');
      } catch (err: any) {
        consola.error(`Capability differential failed: ${err.message}`);
        process.exitCode = 1;
      }
    });

  // ─── 4. Hierarchical Bedrock-to-Leaf Substrate Topology ─────────────────────
  cli
    .command('hierarchy [dir]', 'Display hierarchical Bedrock-to-Leaf substrate topology and capability utilization across 7 architectural layers')
    .alias('substrate')
    .alias('topology')
    .alias('stack-tree')
    .option('--json', 'Output substrate topology report as JSON')
    .action(async (targetDirArg: string | undefined, options: { json?: boolean }) => {
      try {
        const targetDir = path.resolve(targetArgOrCwd(targetDirArg));
        if (!options.json) {
          consola.info(`Analyzing hierarchical substrate topology for ${chalk.cyan(targetDir)}...`);
        }

        const hierarchyEngine = new SubstrateHierarchyEngine(targetDir);
        const topology = await hierarchyEngine.analyzeProject(targetDir);

        if (options.json) {
          console.log(JSON.stringify(topology, null, 2));
          return;
        }

        const formattedTree = hierarchyEngine.formatHierarchyTree(topology);
        console.log(formattedTree);
      } catch (err: any) {
        consola.error(`Hierarchy analysis failed: ${err.message}`);
        process.exitCode = 1;
      }
    });

  function targetArgOrCwd(arg?: string): string {
    return arg && arg.trim().length > 0 ? arg : process.cwd();
  }
}
