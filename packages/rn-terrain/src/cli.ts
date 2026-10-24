#!/usr/bin/env node
/**
 * @file cli.ts
 * Flagship CLI for RN-Terrain — Bitemporal Dependency Intelligence,
 * Sovereign Static Analysis, Pre-Flight Agent Compass, and Git Pre-Commit Gates.
 */

import { cac } from 'cac';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerAllCommands } from './commands/index.js';

export const cli = cac('rn-terrain');

// Global flags across all commands & gateways
cli
  .option('--mode <mode>', 'Interaction persona mode (humane | robotic)', { default: 'humane' })
  .option('--robotic', 'Launch directly in robotic telemetry HUD mode')
  .option('--humane', 'Launch directly in humane story mode')
  .option('--json', 'Output raw JSON for machine consumption');

// Register all modular domain command registries
registerAllCommands(cli);

// Structured 4-Tier Progressive Disclosure Help
cli.help((sections) => {
  const commandsSection = sections.find((s) => s.title === 'Commands');
  if (!commandsSection) return sections;

  const rawLines = commandsSection.body.split('\n');

  const tier1Commands = ['[package-name]', 'doctor', 'compass', 'upgrade', 'scan'];
  const tier2Commands = ['init', 'gate', 'hooks:install', 'hooks:pre-commit', 'doctor:agents'];
  const tier3Commands = ['capability:resolve', 'capability:list', 'affordance', 'ground', 'jump', 'v1-check', 'alternatives'];

  const t1: string[] = [];
  const t2: string[] = [];
  const t3: string[] = [];
  const t4: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cmdName = trimmed.split(/\s+/)[0] || '';

    if (tier1Commands.some((c) => cmdName === c || cmdName.startsWith(`${c} `))) {
      t1.push(line);
    } else if (tier2Commands.some((c) => cmdName === c || cmdName.startsWith(`${c} `))) {
      t2.push(line);
    } else if (tier3Commands.some((c) => cmdName === c || cmdName.startsWith(`${c} `))) {
      t3.push(line);
    } else {
      t4.push(line);
    }
  }

  const newSections = [
    sections[0]!,
    sections[1] || { title: 'Usage', body: '  $ rn-terrain [package-name]\n  $ rn-terrain doctor\n  $ rn-terrain compass <package>' },
    {
      title: 'Tier 1: Daily Essentials (Developer Gateway)',
      body: t1.join('\n') || commandsSection.body,
    },
    {
      title: 'Tier 2: AI Agent Shield & CI Gates',
      body: t2.join('\n'),
    },
    {
      title: 'Tier 3: Discovery & Capability Resolution',
      body: t3.join('\n'),
    },
    {
      title: 'Tier 4: Deep Forensics, Substrates & Radar (Run <cmd> --help for details)',
      body: t4.slice(0, 10).join('\n') + `\n  ... and ${Math.max(0, t4.length - 10)} more forensic/internal commands`,
    },
    ...sections.filter((s) => s.title !== 'Commands' && s !== sections[0] && s !== sections[1]),
  ];

  return newSections;
});

export function runCli(argv = process.argv) {
  cli.parse(argv);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}
