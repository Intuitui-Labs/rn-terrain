# Capability Spec 01: Day-0 Discovery, Workspace Profiling & Stepping Stone

> **Developer Lifecycle Moment:** *"What on earth is this codebase?"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

A developer has just cloned a React Native repository, switched to an unfamiliar branch, or executed `$ rn-terrain` with zero arguments. They have no prior knowledge of:
- Whether the repository is Expo Managed, Bare React Native, or an empty substrate.
- Which React Native version or Expo SDK is installed.
- Whether New Architecture (Fabric / Bridgeless runtime) is active.
- Whether AI agent protection gates (`.agents/`) are installed or missing.
- Where individual mobile apps reside within a nested monorepo structure.

---

## 2. Granular Capabilities Breakdown

### Capability 1.1: Zero-Arg Developer Stepping Stone (`triage.stepping_stone`)
- **Primary Use Case**: Provides an instant, empathetic entrypoint into the tooling suite when invoked with zero arguments (`$ rn-terrain`), automatically displaying project vitals and an interactive action menu.
- **Anti-Use Case**: Never run interactive readline loops in non-TTY or CI environments (`process.stdin.isTTY === false` or `CI=true`). It automatically falls back to clean, non-blocking summary logs.
- **Engine**: [`TriageOrchestrator`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/triage-orchestrator.ts) & [`TerminalAdapter`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/terminal-adapter.ts)
- **CLI Trigger**: `$ rn-terrain`, `$ rn-terrain --humane`, `$ rn-terrain --robotic`
- **MCP Equivalent**: `tcdi_context`
- **Persona UX**:
  - *Soul*: `👋 Welcome to RN-Terrain!` with warm emoji bullets (`📱`, `🚀`, `⚡`, `🛡️`).
  - *Robot*: Flat vintage ASCII `=== RN-TERRAIN BITEMPORAL SYSTEM UTILITY ===` with `[+]` status lines.

### Capability 1.2: Fault-Tolerant Manifest Sanitizer (`triage.manifest_sanitizer`)
- **Primary Use Case**: Sanitizes and parses corrupted, malformed, or comment-laden `package.json` files, stripping trailing commas, unquoted keys, and normalizing PNPM `catalog:` / `workspace:*` dependency prefixes.
- **Anti-Use Case**: Not a full schema validator; do not use to write formatting mutations back to disk.
- **Engine**: [`ProjectDetector.sanitizeManifest`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/project-detector.ts)
- **CLI Trigger**: Internal sanitizer invoked by all triage commands.
- **Persona UX**:
  - *Soul*: Seamless parsing without crashing.
  - *Robot*: `[PASS] MANIFEST_SANITIZED (TRAILING_COMMAS_NORMALIZED)`

### Capability 1.3: Monorepo Mobile Application Discovery (`triage.monorepo_discovery`)
- **Primary Use Case**: Recursively inspects `apps/*`, `packages/*`, and nested directories from the root of a monorepo, discovering valid React Native applications and letting developers choose an active target.
- **Anti-Use Case**: Not needed when running directly inside a standalone application directory.
- **Engine**: [`ProjectDetector.resolveMonorepoAppDirs`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/project-detector.ts)
- **CLI Trigger**: `$ rn-terrain` (when run at monorepo root)
- **MCP Equivalent**: `tcdi_context`
- **Persona UX**:
  - *Soul*: `📦 We noticed this is a monorepo root. Which mobile application would you like to explore?`
  - *Robot*: `MONOREPO_ROOT_DETECTED // SELECT_ACTIVE_WORKSPACE_TARGET:`

### Capability 1.4: Topological Substrate Profiler (`triage.substrate_profiler`)
- **Primary Use Case**: Audits the platform substrate: autolinking systems, Android 15 edge-to-edge compileSdk 35+ enforcement, and configuration drift between `app.json` and committed native files.
- **Anti-Use Case**: Not for single-file syntax linting; inspects project-wide substrate governance.
- **Engine**: [`TopologicalSubstrateProfiler`](file:///c:/projects/rn-terrain/packages/scanner/src/topological-substrate-profiler.ts)
- **CLI Trigger**: `$ rn-terrain doctor:stack`
- **MCP Equivalent**: `tcdi_doctor_stack`
- **Persona UX**:
  - *Soul*: `✨ Quick look at your project: Autolinking active, no config drift.`
  - *Robot*: `[+] AUTOLINKING : ACTIVE // DRIFT: 0 DISCREPANCIES`

### Capability 1.5: Ecosystem Stack Classifier (`triage.stack_classifier`)
- **Primary Use Case**: Deterministically classifies the runtime stack: Expo SDK version, React Native core version, React 19 vs 18 compatibility tier, and Fabric vs Paper architecture.
- **Anti-Use Case**: Not for checking C++ binary vtable linkages; inspects declared runtime stack boundaries.
- **Engine**: [`EcosystemStackClassifier`](file:///c:/projects/rn-terrain/packages/scanner/src/ecosystem-stack-classifier.ts)
- **CLI Trigger**: `$ rn-terrain doctor:all`
- **MCP Equivalent**: `tcdi_doctor_all`
- **Persona UX**:
  - *Soul*: `🚀 Runtime: Expo SDK 57.0.4 (React Native 0.86.0)`
  - *Robot*: `[+] RUNTIME_DETECTED : EXPO 57.0.4 (RN 0.86.0)`

---

## 3. Verification & Test Grounding

- **Hostile Chaos Suite**: [`packages/rn-terrain/test/stepping-stone-hostile.test.ts`](file:///c:/projects/rn-terrain/test/stepping-stone-hostile.test.ts)
  - Non-TTY CI deadlock verification (Test 1).
  - Monorepo recursive discovery (Test 2).
  - PNPM `catalog:` normalization (Test 3).
  - Dynamic persona toggling between Humane and Robotic modes (Test 7).
