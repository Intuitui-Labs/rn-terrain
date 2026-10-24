/**
 * @file index.ts
 * Barrel export for RN-Terrain Pristine Stepping Stone Substrate.
 */

export * from './types.js';
export * from './terminal-adapter.js';
export * from './project-detector.js';
export * from './triage-orchestrator.js';

import type { UiMode } from './types.js';
import { TerminalAdapter } from './terminal-adapter.js';
import { ProjectDetector } from './project-detector.js';
import { TriageOrchestrator } from './triage-orchestrator.js';

export function createSteppingStone(forceInteractive?: boolean, initialMode?: UiMode): TriageOrchestrator {
  const terminal = new TerminalAdapter(forceInteractive, initialMode);
  const scanner = new ProjectDetector();
  return new TriageOrchestrator(scanner, terminal);
}
