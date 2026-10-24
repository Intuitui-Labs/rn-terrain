# Engineering Specification: Pristine Dev Stepping Stone for RN-Terrain

> **Status:** APPROVED & LOCKED FOR IMPLEMENTATION  
> **Target Package:** `@intuitui-labs/rn-terrain` (`c:/projects/rn-terrain/packages/rn-terrain`)  
> **Engineers:** Coder & Hostile Architectural Reviewer (Antigravity)  
> **Date:** October 2026  

---

## 1. Problem Statement & Operational Invariant

Currently, running `$ rn-terrain` with zero arguments crashes with:
`CACError: missing required args for command '<package-name>'`
due to `<package-name>` being registered as a required positional command in `packages/rn-terrain/src/commands/audit.ts`. Furthermore, running `--help` displays an unranked wall of 72+ subcommands, overwhelming developers and AI agents alike.

### Operational Invariant
1. Zero-arg invocation (`$ rn-terrain`) MUST NEVER crash or throw an unhandled exception.
2. In interactive terminals (TTY), it must greet the user, auto-detect the local project signature (Expo, Bare, monorepo context, agent shields), and render a clean 3-point health card with an interactive action menu.
3. In non-interactive environments (CI runners, sub-shells, agent tools), it must NEVER block or prompt on stdin; it must render a concise, non-blocking summary and exit with status `0`.
4. The 72+ subcommands in `--help` must be categorized into 4 progressive tiers.

---

## 2. Hexagonal Architecture & Port Contracts

```
┌────────────────────────────────────────────────────────────────────────┐
│                        HEXAGONAL ARCHITECTURE                          │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│   [Driving Adapters]                                                   │
│   • CLI Binary ($ rn-terrain)                                          │
│   • CI Headless Runner ($ npx rn-terrain)                              │
│   • Agent Harness Briefing ($ rn-terrain context)                      │
│                                                                        │
│                      ▼                                                 │
│   ┌──────────────────────────────────────────────────────────────┐     │
│   │                     CORE DOMAIN ENGINE                       │     │
│   │   • TriageOrchestrator                                       │     │
│   │   • SubstrateDetector                                        │     │
│   │   • ActionPrescriptionEngine                                 │     │
│   └──────────────────────────────────────────────────────────────┘     │
│                      │                                                 │
│                      ▼                                                 │
│   [Driven Ports]                                                       │
│   • ITerminalPort         ➔ Interactive Prompts vs Non-TTY Fallback   │
│   • IProjectScannerPort   ➔ Resilient Manifest & Monorepo Scanner     │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### Port Specifications (`packages/rn-terrain/src/stepping-stone/types.ts`)

```typescript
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

export interface ITerminalPort {
  readonly isInteractive: boolean;
  promptSelect<T extends string>(
    message: string,
    choices: { label: string; value: T; hint?: string }[]
  ): Promise<T>;
  renderDashboard(signature: ProjectSignature, prescriptions: Prescription[]): void;
  renderError(title: string, hint: string): void;
}

export interface IProjectScannerPort {
  detectSignature(cwd: string): Promise<ProjectSignature>;
  resolveMonorepoAppDirs(cwd: string): Promise<string[]>;
}
```

---

## 3. Hostile Red-Team Vectors & Defenses

1. **Non-TTY CI Deadlock**: Must inspect `process.stdin.isTTY` and `process.env.CI`. When false, never call interactive readline.
2. **Monorepo Root Blindness**: When executed at monorepo root (e.g. `pnpm-workspace.yaml`), recursively locate real mobile apps in `apps/*` and prompt/target them.
3. **`catalog:` Protocol & Malformed JSON**: Safely normalize pnpm `catalog:` and `workspace:*` dependencies without semver exceptions. Strip trailing commas before JSON parsing.
4. **Windows Encoding Garbling**: Detect non-UTF-8 Windows consoles and fall back to clean ASCII badges (`[OK]`, `[WARN]`, `>`).

---

## 4. Implementation Deliverables (DAG)

- [ ] **Milestone 1**: Spec & Hostile Test Harness (`test/stepping-stone-hostile.test.ts`)
- [ ] **Milestone 2**: Hexagonal Substrate (`src/stepping-stone/`)
  - `types.ts`
  - `terminal-adapter.ts`
  - `project-detector.ts`
  - `triage-orchestrator.ts`
  - `index.ts`
- [ ] **Milestone 3**: Command Rewiring & Help Taxonomy
  - Update `commands/audit.ts` to make `<package-name>` optional (`[package-name]`)
  - Update `commands/index.ts` and `cli.ts`
- [ ] **Milestone 4**: Verification
  - 100% test pass rate in Vitest
  - Compile with `tsc` without errors
  - Real-world run in `rn-terrain` and `EdLove-expo-57-gluestack-v5-rngh-v3`
