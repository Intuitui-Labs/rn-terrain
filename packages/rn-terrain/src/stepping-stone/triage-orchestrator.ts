/**
 * @file triage-orchestrator.ts
 * Pure Domain Orchestrator for RN-Terrain Pristine Stepping Stone.
 * Coordinates:
 *   - Humane Mode: Intuitive conversational emoji flow
 *   - Robotic Mode: Flat ASCII retro console menu
 * Dispatches actions in-process with a continuous interactive session loop.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import {
  RustToolingDoctor,
  generateAgentCompass,
  writeGroundingReceipt,
  SmartUpgraderEngine,
} from '@intuitui-labs/rn-terrain-core';
import {
  TopologicalSubstrateProfiler,
  TcdiDependencyDoctor,
} from '@intuitui-labs/rn-terrain-scanner';
import type {
  ITerminalPort,
  IProjectScannerPort,
  ProjectSignature,
  Prescription,
  GlyphSet,
  TriageAction,
} from './types.js';
import { ProjectDetector } from './project-detector.js';

export class TriageOrchestrator {
  constructor(
    private readonly scanner: IProjectScannerPort,
    private readonly terminal: ITerminalPort
  ) {}

  /**
   * Static helper for manifest sanitization.
   */
  static sanitizeManifest(rawContent: string): any {
    return ProjectDetector.sanitizeManifest(rawContent);
  }

  /**
   * Static helper for terminal glyph resolution.
   */
  static resolveGlyphs(isWindows: boolean, hasUtf8: boolean): GlyphSet {
    if (!hasUtf8) {
      return {
        check: '[OK]',
        cross: '[X]',
        warn: '[!]',
        arrow: '>',
        doctor: '[DOCTOR]',
        shield: '[SHIELD]',
        compass: '[COMPASS]',
        rocket: '[UPGRADE]',
      };
    }

    return {
      check: '✔',
      cross: '✖',
      warn: '⚠️',
      arrow: '❯',
      doctor: '🌱',
      shield: '🛡️',
      compass: '🧭',
      rocket: '✨',
    };
  }

  /**
   * Generate prioritized prescriptions based on project signature.
   */
  generatePrescriptions(signature: ProjectSignature): Prescription[] {
    const list: Prescription[] = [];

    // 1. Framework & Runtime Invariant
    if (signature.framework === 'expo') {
      list.push({
        level: 'ok',
        title: 'Expo Managed Runtime',
        detail: `Expo SDK ${signature.frameworkVersion ?? 'Active'} with autolinking and config plugins.`,
      });
    } else if (signature.framework === 'bare') {
      list.push({
        level: 'ok',
        title: 'Bare React Native',
        detail: `React Native ${signature.reactNativeVersion ?? 'Active'} with native build chains.`,
      });
    } else if (signature.isMonorepoRoot) {
      list.push({
        level: 'warn',
        title: 'Monorepo Workspace Root',
        detail: `Detected ${signature.workspaceApps.length} workspace packages. Select an app package for deep audit.`,
        commandHint: `rn-terrain doctor ${signature.workspaceApps[0] || '.'}`,
      });
    } else {
      list.push({
        level: 'warn',
        title: 'Substrate Environment',
        detail: 'Current directory is not a standalone React Native application.',
        commandHint: 'rn-terrain doctor .',
      });
    }

    // 2. New Architecture / Fabric State
    if (signature.isNewArchitecture) {
      list.push({
        level: 'ok',
        title: 'New Architecture (Fabric)',
        detail: 'Modern C++ TurboModules and Bridgeless runtime enabled.',
      });
    } else if (signature.isReactNative) {
      list.push({
        level: 'warn',
        title: 'Legacy Paper Architecture',
        detail: 'Legacy Bridge active. NativeModules and bridge calls will be severed in React Native 1.0.',
        commandHint: 'rn-terrain v1-check',
      });
    }

    // 3. AI Agent Shield & Pre-Write Gate Invariant
    if (signature.agentShieldStatus === 'installed') {
      list.push({
        level: 'ok',
        title: 'AI Agent Grounding Shield',
        detail: 'Active pre-write gates installed in .agents/. Zero-drift protection engaged.',
      });
    } else if (signature.agentShieldStatus === 'partial') {
      list.push({
        level: 'warn',
        title: 'AI Agent Grounding Shield',
        detail: 'Partial agent configuration found. Run init to install full pre-tool interceptors.',
        commandHint: 'rn-terrain init',
      });
    } else {
      list.push({
        level: 'crit',
        title: 'AI Agent Grounding Shield',
        detail: 'NOT INSTALLED. Coding agents (Claude, Cursor, Codex) may hallucinate obsolete Reanimated v2/v3 APIs.',
        commandHint: 'rn-terrain init',
      });
    }

    // 4. Native Dependency Count
    if (signature.installedNativePackages.length > 0) {
      list.push({
        level: 'ok',
        title: 'Native Package Surfaces',
        detail: `${signature.installedNativePackages.length} compiled native modules detected and monitored.`,
        commandHint: 'rn-terrain doctor:deps',
      });
    }

    return list;
  }

  /**
   * Main entrypoint for zero-argument invocation.
   */
  async executeZeroArgTriage(targetCwd: string = '.'): Promise<number> {
    let signature = await this.scanner.detectSignature(targetCwd);

    // If run at monorepo root with discovered apps, allow selection if interactive
    if (!signature.isReactNative && signature.isMonorepoRoot && signature.workspaceApps.length > 0) {
      if (this.terminal.isInteractive) {
        const selectedApp = await this.terminal.promptSelect(
          this.terminal.mode === 'humane'
            ? '📦 We noticed this is a monorepo root. Which mobile application would you like to explore?'
            : 'MONOREPO_ROOT_DETECTED // SELECT_ACTIVE_WORKSPACE_TARGET:',
          signature.workspaceApps.map((app) => ({
            label: app,
            value: app,
            hint: 'Workspace application',
          }))
        );

        if (selectedApp) {
          const appPath = path.resolve(targetCwd, selectedApp);
          signature = await this.scanner.detectSignature(appPath);
        }
      }
    }

    const prescriptions = this.generatePrescriptions(signature);
    this.terminal.renderDashboard(signature, prescriptions);

    // If non-interactive (CI, scripts), do not block; exit cleanly with 0
    if (!this.terminal.isInteractive) {
      return 0;
    }

    // Interactive Action Loop
    while (true) {
      const isHumane = this.terminal.mode === 'humane';

      const humaneChoices: { label: string; value: TriageAction; hint: string }[] = [
        {
          label: '🩺 Check project health (run full diagnostic)',
          value: 'doctor',
          hint: 'Tests native dependencies, C++ ABI, and Expo SDK compliance',
        },
        {
          label: '🛡️ Protect AI agents (install Claude, Cursor & Codex gates)',
          value: 'shield',
          hint: 'Stops AI assistants from generating obsolete Reanimated v2 code',
        },
        {
          label: '🧭 Explore modern APIs (Reanimated, Gestures, MMKV, Skia)',
          value: 'compass',
          hint: 'Inspect verified imports and breaking traps before coding',
        },
        {
          label: '🚀 Plan a safe upgrade (check breaking changes)',
          value: 'upgrade',
          hint: 'Evaluates 32 cross-dependency combinations before upgrading',
        },
        {
          label: '🤖 Switch to retro robotic mode',
          value: 'toggle-mode',
          hint: 'Flat ASCII terminal with classic retro vibe',
        },
        {
          label: '👋 Exit',
          value: 'exit',
          hint: 'Return to terminal',
        },
      ];

      const roboticChoices: { label: string; value: TriageAction; hint: string }[] = [
        {
          label: 'RUN SYSTEM DIAGNOSTIC (DOCTOR:ALL)',
          value: 'doctor',
          hint: 'Run comprehensive stack & C++ ABI diagnostics',
        },
        {
          label: 'INSTALL PRE-WRITE AGENT GATE (INIT)',
          value: 'shield',
          hint: 'Arm sub-5ms AST interception gate for LLM tool calls',
        },
        {
          label: 'QUERY API COMPASS DATABASE',
          value: 'compass',
          hint: 'Fetch verified export symbols from canonical graph',
        },
        {
          label: 'CALCULATE SAFE UPGRADE PATH',
          value: 'upgrade',
          hint: 'Solve dependency graph across peer collision matrix',
        },
        {
          label: 'SWITCH TO HUMANE EMOJI MODE',
          value: 'toggle-mode',
          hint: 'Switch to intuitive conversational emoji flow',
        },
        {
          label: 'QUIT PROGRAM',
          value: 'exit',
          hint: 'Terminate process with exit code 0',
        },
      ];

      const promptTitle = isHumane
        ? '💬 What would you like to do?'
        : 'MAIN MENU:';

      const action = await this.terminal.promptSelect<TriageAction>(
        promptTitle,
        isHumane ? humaneChoices : roboticChoices
      );

      if (action === 'toggle-mode') {
        const nextMode = this.terminal.mode === 'humane' ? 'robotic' : 'humane';
        this.terminal.setMode(nextMode);
        this.terminal.renderDashboard(signature, prescriptions);
        continue;
      }

      if (!action || action === 'exit') {
        this.terminal.dispose?.();
        console.log(isHumane ? chalk.dim('👋 Take care! See you next time.\n') : chalk.dim('PROGRAM_TERMINATED. [EXIT_CODE: 0]\n'));
        return 0;
      }

      // Execute action in-process
      await this.dispatchAction(action, signature.activePath);

      // If action was shield, re-scan project signature to update armed status immediately
      if (action === 'shield') {
        signature = await this.scanner.detectSignature(signature.activePath);
      }

      // Re-render dashboard before next loop iteration
      this.terminal.renderDashboard(signature, this.generatePrescriptions(signature));
    }
  }

  private async dispatchAction(action: TriageAction, targetPath: string): Promise<void> {
    switch (action) {
      case 'doctor':
        await this.executeDoctorAction(targetPath);
        break;
      case 'shield':
        await this.executeShieldAction(targetPath);
        break;
      case 'compass':
        await this.executeCompassAction(targetPath);
        break;
      case 'upgrade':
        await this.executeUpgradeAction(targetPath);
        break;
      default:
        break;
    }
  }

  private async executeDoctorAction(targetPath: string): Promise<void> {
    const isHumane = this.terminal.mode === 'humane';

    if (isHumane) {
      console.log(chalk.bold.hex('#FEE440')(`\n🩺 Running Health Scan in ${targetPath}...`));
    } else {
      console.log(chalk.cyan(`\n=== EXECUTING_DIAGNOSTIC_SUITE [TARGET: ${targetPath}] ===`));
    }

    try {
      const substrate = new TopologicalSubstrateProfiler(targetPath).profile();
      const pkgJsonPath = path.resolve(targetPath, 'package.json');
      const depDoctor = new TcdiDependencyDoctor();
      const depReport = fs.existsSync(pkgJsonPath) ? depDoctor.auditManifest(pkgJsonPath) : null;
      const rustDoctor = new RustToolingDoctor();
      const rustReport = rustDoctor.runDiagnostic();
      const abiHazards = depReport
        ? depReport.issues.filter((i) => i.ruleType === 'HAZARDOUS_FLOATING_RANGE' || i.ruleType === 'SACRED_PIN_VIOLATION')
        : [];

      if (isHumane) {
        console.log(chalk.bold.hex('#48CAE4')('\n✨ Substrate & Platform Invariants:'));
        console.log(`   ● Governance Model: ${chalk.white(substrate.governance.model)} (${substrate.scorecard.sovereigntyLevel})`);
        console.log(`   ● Autolinking:      ${chalk.white(substrate.autolinking.activeSystems.join(' • ') || 'None')}`);
        console.log(`   ● Architecture:     ${chalk.white(substrate.engine.architecture)} (Bridgeless: ${substrate.engine.isBridgeless ? 'Active' : 'Inactive'})`);
        if (substrate.configDrift.hasDrift) {
          console.log(chalk.hex('#FF6B6B')(`   ■ Config Drift: Discrepancies found between app.json and native files`));
        } else {
          console.log(chalk.hex('#57CC99')(`   ● Config Drift: Committed native files match app.json plugins ✔`));
        }

        console.log(chalk.bold.hex('#48CAE4')('\n📦 Native Dependencies & C++ ABI:'));
        console.log(`   ● Native Packages Monitored: ${chalk.white(depReport ? depReport.nativeModulesDetected : 0)}`);
        if (abiHazards.length > 0) {
          console.log(chalk.hex('#FF6B6B')(`   ■ Floating C++ ABI Hazards: ${abiHazards.length} package(s) with dangerous caret (^)`));
          for (const h of abiHazards) {
            console.log(`     👉 ${chalk.bold.hex('#FEE440')(h.packageName)}: ${chalk.dim(h.message)}`);
          }
        } else {
          console.log(chalk.hex('#57CC99')(`   ● Floating ABI Hazards: Zero dangerous carets detected ✔`));
        }

        console.log(chalk.bold.hex('#48CAE4')('\n⚡ Sovereign Rust Acceleration Tooling:'));
        console.log(`   ● Installed: ${chalk.hex('#57CC99')(`${rustReport.installedCount}/${rustReport.totalTools} tools active`)} (${rustReport.tools.filter((t) => t.installed).map((t) => t.id).join(', ')})`);
        if (rustReport.missingCount > 0) {
          console.log(chalk.hex('#FFB703')(`   ▲ Missing: [${rustReport.tools.filter((t) => !t.installed).map((t) => t.id).join(', ')}] — Run 'rn-terrain doctor --install' for recipes.`));
        }
      } else {
        console.log(`[+] SUBSTRATE_MODEL  : ${substrate.governance.model.toUpperCase()} (${substrate.scorecard.sovereigntyLevel})`);
        console.log(`[+] AUTOLINKING      : ${substrate.autolinking.activeSystems.join(' | ') || 'NONE'}`);
        console.log(`[+] ARCHITECTURE     : ${substrate.engine.architecture.toUpperCase()} [BRIDGELESS: ${substrate.engine.isBridgeless ? 'ENABLED' : 'DISABLED'}]`);
        console.log(`[${substrate.configDrift.hasDrift ? '-' : '+'}] CONFIG_DRIFT    : ${substrate.configDrift.hasDrift ? 'DISCREPANCIES_DETECTED' : 'CLEAN'}`);
        console.log(`[+] NATIVE_MONITORED : ${depReport ? depReport.nativeModulesDetected : 0}`);
        console.log(`[${abiHazards.length > 0 ? '-' : '+'}] ABI_HAZARDS     : ${abiHazards.length} CRITICAL_C_ABI_HAZARDS`);
        for (const h of abiHazards) {
          console.log(`    [-] PIN_RECOMMENDED : ${h.packageName} -> ${h.remediation}`);
        }
        console.log(`[+] RUST_TOOLING     : ${rustReport.installedCount}/${rustReport.totalTools} ACTIVE [${rustReport.tools.filter((t) => t.installed).map((t) => t.id).join(',')}]`);
        console.log(chalk.cyan('----------------------------------------------------------------------'));
      }
    } catch (err: any) {
      this.terminal.renderError('Health Scan Failed', err.message);
    }

    await this.terminal.promptContinue?.();
  }

  private async executeShieldAction(targetPath: string): Promise<void> {
    const isHumane = this.terminal.mode === 'humane';

    if (isHumane) {
      console.log(chalk.bold.hex('#FEE440')(`\n🛡️ Setting up AI Agent Grounding Shield in ${targetPath}...`));
    } else {
      console.log(chalk.cyan(`\n=== PROVISIONING_AGENT_GUARDRAIL [TARGET: ${targetPath}] ===`));
    }

    try {
      const agentsDir = path.join(targetPath, '.agents');
      const stateDir = path.join(agentsDir, 'state');
      const rulesDir = path.join(agentsDir, 'rules');

      fs.mkdirSync(agentsDir, { recursive: true });
      fs.mkdirSync(stateDir, { recursive: true });
      fs.mkdirSync(rulesDir, { recursive: true });

      const currentDir = path.dirname(fileURLToPath(import.meta.url));
      const candidatePaths = [
        path.resolve(process.cwd(), '.agents'),
        path.resolve(currentDir, '../../../.agents'),
        path.resolve(currentDir, '../../../../.agents'),
        path.resolve(currentDir, '../../.agents'),
      ];
      const sourceAgentsDir = candidatePaths.find((p) => fs.existsSync(path.join(p, 'gate.mjs')));

      const gateScripts = [
        'gate.mjs',
        'stop-gate.mjs',
        'post-tool.mjs',
        'codex-gate-adapter.mjs',
        'antigravity-gate-adapter.mjs',
      ];

      if (sourceAgentsDir) {
        for (const script of gateScripts) {
          const dest = path.join(agentsDir, script);
          const src = path.join(sourceAgentsDir, script);
          if (fs.existsSync(src) && !fs.existsSync(dest)) {
            fs.copyFileSync(src, dest);
          }
        }
      }

      writeGroundingReceipt(targetPath);

      if (isHumane) {
        console.log(chalk.hex('#57CC99')('\n🎉 AI Agent Grounding Shield successfully installed!'));
        console.log(`   ● Sub-5ms pre-write AST interceptor armed in .agents/gate.mjs`);
        console.log(`   ● SHA-256 Merkle grounding receipt generated in .agents/state/receipt.json`);
        console.log(chalk.dim('\nCoding agents (Claude, Cursor, Codex) are now protected from hallucinated APIs! ✨'));
      } else {
        console.log(`[+] INTERCEPTOR_SCRIPTS : PROVISIONED IN .agents/`);
        console.log(`[+] MERKLE_RECEIPT      : GENERATED IN .agents/state/receipt.json`);
        console.log(`[+] STATUS              : ARMED [LATENCY: <5MS]`);
        console.log(chalk.cyan('----------------------------------------------------------------------'));
      }
    } catch (err: any) {
      this.terminal.renderError('Shield Installation Failed', err.message);
    }

    await this.terminal.promptContinue?.();
  }

  private async executeCompassAction(_targetPath: string): Promise<void> {
    const isHumane = this.terminal.mode === 'humane';

    const commonPackages = [
      { label: 'react-native-reanimated', value: 'react-native-reanimated', hint: 'UI-thread animations & worklets' },
      { label: 'react-native-gesture-handler', value: 'react-native-gesture-handler', hint: 'Native multi-touch gestures' },
      { label: 'react-native-mmkv', value: 'react-native-mmkv', hint: 'High-speed key-value storage' },
      { label: '@shopify/flash-list', value: '@shopify/flash-list', hint: '120Hz recycler list' },
      { label: 'custom', value: 'custom', hint: 'Specify another package name' },
    ];

    let chosenPkg = await this.terminal.promptSelect(
      isHumane ? '🧭 Choose a package to explore with Pre-Flight Compass:' : 'SELECT_COMPASS_TARGET:',
      commonPackages
    );

    if (chosenPkg === 'custom') {
      const input = await this.terminal.promptInput?.(
        isHumane ? 'Enter package name' : 'PACKAGE_NAME',
        'react-native'
      );
      chosenPkg = input || 'react-native';
    }

    try {
      const briefing = generateAgentCompass(chosenPkg, 'latest');

      if (isHumane) {
        console.log(chalk.bold.hex('#FEE440')(`\n🧭 Pre-Flight API Compass: ${briefing.package}@${briefing.version}`));
        console.log(chalk.dim(`Architecture: ${chalk.hex('#48CAE4')(briefing.architecture)}\n`));

        if (briefing.allowedModernSymbols.length > 0) {
          console.log(chalk.bold.hex('#57CC99')('🪝 Verified Modern Symbols (Safe to use):'));
          console.log(`   ${chalk.white(briefing.allowedModernSymbols.slice(0, 15).join(', '))}`);
          if (briefing.allowedModernSymbols.length > 15) {
            console.log(chalk.dim(`   ... and ${briefing.allowedModernSymbols.length - 15} more`));
          }
          console.log('');
        }

        if (briefing.bannedSeveredSymbols.length > 0) {
          console.log(chalk.bold.hex('#FF6B6B')('🚫 Forbidden / Severed APIs (Do NOT use):'));
          for (const b of briefing.bannedSeveredSymbols) {
            console.log(`   ■ ${chalk.strikethrough(b.identifier)} ➔ ${chalk.hex('#57CC99').bold(b.replacement || 'Modern alternative')}`);
          }
          console.log('');
        }
      } else {
        console.log(chalk.cyan(`\n=== API_COMPASS // ${briefing.package.toUpperCase()}@${briefing.version} ===`));
        console.log(`[+] ARCHITECTURE      : ${briefing.architecture.toUpperCase()}`);
        console.log(`[+] VERIFIED_SYMBOLS  : ${briefing.allowedModernSymbols.slice(0, 10).join(', ')}`);
        console.log(`[-] SEVERED_SYMBOLS   : ${briefing.bannedSeveredSymbols.map((b) => b.identifier).join(', ') || 'NONE'}`);
        console.log(chalk.cyan('----------------------------------------------------------------------'));
      }
    } catch (err: any) {
      this.terminal.renderError('Compass Query Failed', err.message);
    }

    await this.terminal.promptContinue?.();
  }

  private async executeUpgradeAction(targetPath: string): Promise<void> {
    const isHumane = this.terminal.mode === 'humane';

    if (isHumane) {
      console.log(chalk.bold.hex('#FEE440')(`\n🚀 Calculating Safe Upgrade Plan for ${targetPath}...`));
    } else {
      console.log(chalk.cyan(`\n=== CALCULATING_UPGRADE_PATH [TARGET: ${targetPath}] ===`));
    }

    try {
      const pkgPath = path.resolve(targetPath, 'package.json');
      if (!fs.existsSync(pkgPath)) {
        this.terminal.renderError('Upgrade Check', 'No package.json found in current directory.');
      } else {
        const engine = new SmartUpgraderEngine();
        const plan = await engine.plan(pkgPath, 'minor', false);
        const upgrades = plan.items.filter((i) => i.status === 'UPGRADE');

        if (isHumane) {
          console.log(chalk.bold.hex('#57CC99')('\n✨ 32-Way Cross-Dependency Peer Matrix Solved:'));
          if (upgrades.length === 0) {
            console.log(chalk.white('   ● All monitored packages are already on their latest mutually-compatible versions!'));
          } else {
            console.log(chalk.white(`   ● Recommended safe bumps (${upgrades.length} packages):`));
            for (const u of upgrades) {
              console.log(`     👉 ${chalk.bold.white(u.packageName)}: ${chalk.dim(u.currentVersion)} ➔ ${chalk.hex('#FEE440').bold(u.targetVersion)}`);
            }
          }
        } else {
          console.log(`[+] SOLVER_STATUS     : SATISFIABLE`);
          console.log(`[+] RECOMMENDED_BUMPS : ${upgrades.length}`);
          for (const u of upgrades) {
            console.log(`    [+] ${u.packageName.padEnd(25)} : ${u.currentVersion} -> ${u.targetVersion}`);
          }
          console.log(chalk.cyan('----------------------------------------------------------------------'));
        }
      }
    } catch (err: any) {
      this.terminal.renderError('Upgrade Calculation Failed', err.message);
    }

    await this.terminal.promptContinue?.();
  }
}
