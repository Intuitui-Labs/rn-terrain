/**
 * @file types.ts
 * Hexagonal Port and Contract Definitions for RN-Terrain Pristine Stepping Stone.
 */

export interface ProjectSignature {
  readonly isReactNative: boolean;
  readonly framework: 'expo' | 'bare' | 'unknown';
  readonly frameworkVersion?: string;
  readonly reactNativeVersion?: string;
  readonly isNewArchitecture: boolean;
  readonly isMonorepoRoot: boolean;
  readonly workspaceApps: readonly string[];
  readonly installedNativePackages: readonly string[];
  readonly agentShieldStatus: 'installed' | 'partial' | 'missing';
  readonly activePath: string;
}

export interface Prescription {
  readonly level: 'ok' | 'warn' | 'crit';
  readonly title: string;
  readonly detail: string;
  readonly commandHint?: string;
}

export type UiMode = 'humane' | 'robotic';

export type TriageAction = 'doctor' | 'shield' | 'compass' | 'upgrade' | 'toggle-mode' | 'exit';

export interface ITerminalPort {
  readonly isInteractive: boolean;
  mode: UiMode;
  setMode(mode: UiMode): void;
  promptSelect<T extends string>(
    message: string,
    choices: { label: string; value: T; hint?: string }[]
  ): Promise<T>;
  promptInput?(message: string, defaultValue?: string): Promise<string>;
  promptContinue?(): Promise<void>;
  dispose?(): void;
  renderDashboard(signature: ProjectSignature, prescriptions: Prescription[]): void;
  renderError(title: string, hint: string): void;
}

export interface IProjectScannerPort {
  detectSignature(cwd: string): Promise<ProjectSignature>;
  resolveMonorepoAppDirs(cwd: string): Promise<string[]>;
}

export interface GlyphSet {
  readonly check: string;
  readonly cross: string;
  readonly warn: string;
  readonly arrow: string;
  readonly doctor: string;
  readonly shield: string;
  readonly compass: string;
  readonly rocket: string;
}
