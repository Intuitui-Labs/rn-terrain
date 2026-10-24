/**
 * @file terminal-adapter.ts
 * Driven Terminal Port Adapter for RN-Terrain Pristine Stepping Stone.
 * Strictly separates:
 *   1. Humane Mode: Simple, intuitive, emoji-rich conversational flow.
 *   2. Robotic Mode: Flat ASCII, older retro BIOS/DOS/UNIX terminal vibe.
 */

import readline from 'node:readline';
import chalk from 'chalk';
import type { ITerminalPort, ProjectSignature, Prescription, GlyphSet, UiMode } from './types.js';
import { UiTheme } from './ui-theme.js';

export class TerminalAdapter implements ITerminalPort {
  readonly isInteractive: boolean;
  mode: UiMode;
  private readonly isUtf8: boolean;
  private rl?: readline.Interface;

  constructor(forceInteractive?: boolean, initialMode?: UiMode) {
    this.isInteractive =
      forceInteractive ??
      Boolean(process.stdin.isTTY && !process.env.CI && process.env.NODE_ENV !== 'test');

    const envMode = (process.env.TERRAIN_MODE || '').toLowerCase();
    this.mode = initialMode ?? (envMode === 'robotic' ? 'robotic' : 'humane');
    this.isUtf8 = process.env.FORCE_ASCII !== '1';
  }

  private getReadline(): readline.Interface {
    if (!this.rl || (this.rl as any).closed) {
      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
    }
    return this.rl;
  }

  dispose(): void {
    if (this.rl && !(this.rl as any).closed) {
      this.rl.close();
      this.rl = undefined;
    }
  }

  setMode(mode: UiMode): void {
    this.mode = mode;
  }

  getGlyphs(): GlyphSet {
    return this.mode === 'humane'
      ? UiTheme.getHumaneGlyphs(this.isUtf8)
      : UiTheme.getRoboticGlyphs(this.isUtf8);
  }

  renderDashboard(signature: ProjectSignature, prescriptions: Prescription[]): void {
    console.log('');
    if (this.mode === 'humane') {
      this.renderHumaneDashboard(signature, prescriptions);
    } else {
      this.renderRoboticDashboard(signature, prescriptions);
    }
    console.log('');
  }

  /**
   * HUMANE MODE:
   * Simple, intuitive, emoji-rich, warm, conversational flow.
   */
  private renderHumaneDashboard(
    signature: ProjectSignature,
    prescriptions: Prescription[]
  ): void {
    console.log(chalk.bold.hex('#FEE440')('👋 Welcome to RN-Terrain!'));
    console.log(chalk.dim('Your React Native architectural companion & AI safety shield.'));
    console.log('');

    const runtimeName =
      signature.framework === 'expo'
        ? `Expo SDK ${signature.frameworkVersion ?? 'Active'} (React Native ${signature.reactNativeVersion ?? '0.86+'})`
        : signature.framework === 'bare'
        ? `Bare React Native ${signature.reactNativeVersion ?? 'Active'}`
        : 'Tooling Workspace / Monorepo Root';

    const archBadge = signature.isNewArchitecture
      ? chalk.hex('#57CC99')('New Architecture (Fabric) is active! ✨')
      : chalk.hex('#FFB703')('Paper Architecture (Bridge) — migration recommended.');

    const shieldBadge =
      signature.agentShieldStatus === 'installed'
        ? chalk.hex('#57CC99')('Protected (pre-write gate active) ✔')
        : chalk.hex('#FF6B6B')('Missing! (AI agents may write outdated code) 🚨');

    console.log(chalk.bold.hex('#48CAE4')('✨ Quick look at your project:'));
    console.log(`   📱 ${chalk.bold('Workspace:')}    ${chalk.white(signature.activePath)}`);
    console.log(`   🚀 ${chalk.bold('Runtime:')}      ${chalk.white(runtimeName)}`);
    console.log(`   ⚡ ${chalk.bold('Architecture:')} ${archBadge}`);
    console.log(`   🛡️ ${chalk.bold('AI Shield:')}    ${shieldBadge}`);
    console.log('');

    console.log(chalk.bold.hex('#FEE440')('💡 What we noticed:'));
    for (const p of prescriptions) {
      const bullet =
        p.level === 'ok'
          ? chalk.hex('#57CC99')('  ●')
          : p.level === 'warn'
          ? chalk.hex('#FFB703')('  ▲')
          : chalk.hex('#FF6B6B')('  ■');

      console.log(`${bullet} ${chalk.bold.white(p.title)}: ${chalk.dim(p.detail)}`);
      if (p.commandHint) {
        console.log(`     ${chalk.hex('#48CAE4')('👉 Quick fix:')} ${chalk.hex('#FEE440').bold(p.commandHint)}`);
      }
    }
  }

  /**
   * ROBOTIC MODE:
   * Flat ASCII, classic retro BIOS/DOS/UNIX terminal vibe.
   */
  private renderRoboticDashboard(
    signature: ProjectSignature,
    prescriptions: Prescription[]
  ): void {
    const divider = '='.repeat(70);
    const thinDivider = '-'.repeat(70);

    console.log(chalk.cyan(divider));
    console.log(chalk.cyan.bold('RN-TERRAIN BITEMPORAL SYSTEM UTILITY v0.4.0 (C) 2026 INTUITUI LABS'));
    console.log(chalk.cyan(divider));

    console.log(chalk.bold('SYSTEM STATUS:'));
    console.log(`[+] TARGET DIRECTORY : ${signature.activePath}`);
    console.log(`[+] RUNTIME DETECTED : ${signature.framework.toUpperCase()} (VERSION: ${signature.frameworkVersion ?? 'UNKNOWN'})`);
    console.log(`[+] REACT NATIVE VER : ${signature.reactNativeVersion ?? 'N/A'}`);
    console.log(`[+] ARCHITECTURE     : ${signature.isNewArchitecture ? 'FABRIC / NEW ARCHITECTURE [ENABLED]' : 'PAPER BRIDGE [DEPRECATED]'}`);
    console.log(`[${signature.agentShieldStatus === 'installed' ? '+' : '-'}] AGENT GUARDRAIL  : ${signature.agentShieldStatus === 'installed' ? 'ARMED [MERKLE RECEIPT ACTIVE]' : 'NOT INSTALLED [VULNERABILITY DETECTED]'}`);
    console.log(`[+] NATIVE MODULES   : ${signature.installedNativePackages.length} COMPILED MODULES MONITORED`);
    console.log('');

    console.log(chalk.bold('INVARIANT GATE AUDIT:'));
    for (const p of prescriptions) {
      const tag =
        p.level === 'ok'
          ? chalk.green('[PASS]')
          : p.level === 'warn'
          ? chalk.yellow('[WARN]')
          : chalk.red('[FAIL]');

      console.log(`  ${tag} ${p.title.toUpperCase()} // ${p.detail}`);
      if (p.commandHint) {
        console.log(`         EXEC_COMMAND: $ ${p.commandHint}`);
      }
    }
    console.log(chalk.cyan(thinDivider));
  }

  renderError(title: string, hint: string): void {
    console.log('');
    if (this.mode === 'humane') {
      console.log(chalk.red.bold(`  ❌ ${title}`));
      console.log(chalk.dim(`     💡 Hint: ${hint}`));
    } else {
      console.log(chalk.red(`[ERROR] ${title.toUpperCase()}`));
      console.log(chalk.dim(`        HINT: ${hint}`));
    }
    console.log('');
  }

  async promptSelect<T extends string>(
    message: string,
    choices: { label: string; value: T; hint?: string }[]
  ): Promise<T> {
    if (!this.isInteractive) {
      return choices[0]?.value as T;
    }

    const isHumane = this.mode === 'humane';

    if (isHumane) {
      console.log(chalk.bold.hex('#FEE440')(`\n${message}`));
      choices.forEach((choice, index) => {
        const num = chalk.hex('#48CAE4')(`   ${index + 1}.`);
        const hint = choice.hint ? chalk.dim(` — ${choice.hint}`) : '';
        console.log(`${num} ${chalk.white.bold(choice.label)}${hint}`);
      });
    } else {
      console.log(chalk.cyan.bold(`\n${message}`));
      choices.forEach((choice, index) => {
        const num = chalk.white(`  [${index + 1}]`);
        const hint = choice.hint ? chalk.dim(` (${choice.hint})`) : '';
        console.log(`${num} ${choice.label.toUpperCase()}${hint}`);
      });
      console.log(chalk.cyan('-'.repeat(70)));
    }

    const rl = this.getReadline();
    const questionPrompt = isHumane
      ? chalk.hex('#00F5D4')(`\n👉 Select an option [1-${choices.length}] (default 1): `)
      : chalk.cyan(`SELECT OPTION [1-${choices.length}] > `);

    return new Promise<T>((resolve) => {
      rl.question(questionPrompt, (answer) => {
        const trimmed = answer.trim();
        const selectedIndex = parseInt(trimmed, 10) - 1;
        if (!isNaN(selectedIndex) && selectedIndex >= 0 && selectedIndex < choices.length) {
          resolve(choices[selectedIndex]!.value);
        } else {
          resolve(choices[0]!.value);
        }
      });
    });
  }

  async promptInput(message: string, defaultValue = ''): Promise<string> {
    if (!this.isInteractive) {
      return defaultValue;
    }

    const rl = this.getReadline();
    const isHumane = this.mode === 'humane';
    const formattedPrompt = isHumane
      ? chalk.hex('#00F5D4')(`\n👉 ${message}${defaultValue ? ` (default: ${defaultValue})` : ''}: `)
      : chalk.cyan(`\n${message.toUpperCase()}${defaultValue ? ` [DEFAULT: ${defaultValue}]` : ''} > `);

    return new Promise<string>((resolve) => {
      rl.question(formattedPrompt, (answer) => {
        const trimmed = answer.trim();
        resolve(trimmed || defaultValue);
      });
    });
  }

  async promptContinue(): Promise<void> {
    if (!this.isInteractive) return;

    const rl = this.getReadline();
    const promptText =
      this.mode === 'humane'
        ? chalk.dim('\n👉 Press Enter to return to menu...')
        : chalk.cyan('\nPRESS_ENTER_TO_CONTINUE > ');

    return new Promise<void>((resolve) => {
      rl.question(promptText, () => resolve());
    });
  }
}
