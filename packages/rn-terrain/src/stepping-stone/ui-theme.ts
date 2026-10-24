/**
 * @file ui-theme.ts
 * Visual Artistry, Topographic ASCII Gauges, and Dual Persona (Humane Sanctuary vs Cyber Telemetry).
 * Cross-platform compatible across Windows (Windows Terminal & ConPTY), macOS, and Linux.
 */

import chalk from 'chalk';
import type { GlyphSet, UiMode } from './types.js';

export interface BoxChars {
  readonly topLeft: string;
  readonly topRight: string;
  readonly bottomLeft: string;
  readonly bottomRight: string;
  readonly horizontal: string;
  readonly vertical: string;
}

export class UiTheme {
  static getBoxChars(mode: UiMode, isUtf8: boolean): BoxChars {
    if (!isUtf8) {
      return {
        topLeft: '+',
        topRight: '+',
        bottomLeft: '+',
        bottomRight: '+',
        horizontal: '-',
        vertical: '|',
      };
    }

    if (mode === 'humane') {
      return {
        topLeft: '╭',
        topRight: '╮',
        bottomLeft: '╰',
        bottomRight: '╯',
        horizontal: '─',
        vertical: '│',
      };
    }

    return {
      topLeft: '┌',
      topRight: '┐',
      bottomLeft: '└',
      bottomRight: '┘',
      horizontal: '─',
      vertical: '│',
    };
  }

  static getTerminalWidth(): number {
    const cols = process.stdout.columns || 80;
    return Math.min(88, Math.max(64, cols - 4));
  }

  static renderMeter(percent: number, width: number, colorFn: (s: string) => string, mode: UiMode): string {
    const clamped = Math.max(0, Math.min(100, percent));
    const filledCount = Math.round((clamped / 100) * width);
    const emptyCount = width - filledCount;

    if (mode === 'humane') {
      const filled = colorFn('█'.repeat(filledCount));
      const empty = chalk.hex('#3A3A4A')('░'.repeat(emptyCount));
      return `${filled}${empty} ${chalk.bold(`${clamped}%`)}`;
    }

    // Robotic: high-contrast textured block
    const filled = colorFn('▓'.repeat(filledCount));
    const empty = chalk.hex('#1A2A3A')('░'.repeat(emptyCount));
    return `[${filled}${empty}] ${chalk.bold(`${clamped}%`)}`;
  }

  static renderBox(
    title: string,
    mode: UiMode,
    isUtf8: boolean,
    renderContent: (innerWidth: number) => string[]
  ): string {
    const chars = this.getBoxChars(mode, isUtf8);
    const width = this.getTerminalWidth();
    const innerWidth = width - 4;

    const titleStr = title ? ` ${title} ` : '';
    const topBarLength = Math.max(0, width - 2 - titleStr.length);
    const leftBarLength = 3;
    const rightBarLength = Math.max(0, topBarLength - leftBarLength);

    const borderColor =
      mode === 'humane'
        ? chalk.hex('#B5A8D5') // Gentle dusk lavender
        : chalk.hex('#00E5FF'); // Cyber neon cyan

    const topBorder = borderColor(
      `${chars.topLeft}${chars.horizontal.repeat(leftBarLength)}` +
      chalk.bold(titleStr) +
      `${chars.horizontal.repeat(rightBarLength)}${chars.topRight}`
    );

    const bottomBorder = borderColor(
      `${chars.bottomLeft}${chars.horizontal.repeat(width - 2)}${chars.bottomRight}`
    );

    const lines = renderContent(innerWidth);
    const formattedLines = lines.map((line) => {
      const visibleLength = line.replace(/\u001b\[[0-9;]*m/g, '').length;
      const padding = Math.max(0, innerWidth - visibleLength);
      return `${borderColor(chars.vertical)}  ${line}${' '.repeat(padding)}${borderColor(chars.vertical)}`;
    });

    return [topBorder, ...formattedLines, bottomBorder].join('\n');
  }

  static getHumaneGlyphs(isUtf8: boolean): GlyphSet {
    if (!isUtf8) {
      return {
        check: '[OK]',
        cross: '[X]',
        warn: '[!]',
        arrow: '>',
        doctor: '[HEAL]',
        shield: '[SHIELD]',
        compass: '[GUIDE]',
        rocket: '[GROWTH]',
      };
    }

    return {
      check: chalk.hex('#57CC99').bold('✔'), // Sage green
      cross: chalk.hex('#FF6B6B').bold('✖'), // Rose coral
      warn: chalk.hex('#FEE440').bold('▲'),  // Morning sunlight
      arrow: chalk.hex('#48CAE4')('❯'),      // Sky blue
      doctor: '🌱',
      shield: '🛡️',
      compass: '🧭',
      rocket: '✨',
    };
  }

  static getRoboticGlyphs(isUtf8: boolean): GlyphSet {
    if (!isUtf8) {
      return {
        check: '[SYS:PASS]',
        cross: '[SYS:FAIL]',
        warn: '[SYS:WARN]',
        arrow: '>>',
        doctor: '[DIAG]',
        shield: '[GATE]',
        compass: '[SENSE]',
        rocket: '[JUMP]',
      };
    }

    return {
      check: chalk.hex('#00FF66').bold('▲'), // Matrix neon
      cross: chalk.hex('#FF007F').bold('■'), // Glitch magenta
      warn: chalk.hex('#FFD600').bold('◆'),  // Electric gold
      arrow: chalk.hex('#00E5FF')('►'),      // Cyber cyan
      doctor: '⚡',
      shield: '🔒',
      compass: '📡',
      rocket: '🚀',
    };
  }
}
