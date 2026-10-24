# Capability Spec 07: Pre-Commit Quality Gates, Sovereign Tooling & CI Verification

> **Developer Lifecycle Moment:** *"Before pushing code to main or during CI pull request checks"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

Developers and team leads need guaranteed protection against regressions entering their `main` branch:
- A developer or AI assistant commits code containing severed imports or floating caret ABI dependencies.
- CI pipelines take 15 minutes to run full builds just to fail on an incompatible native import.
- Developers lack fast, sovereign command-line tools (`ripgrep`, `fd`, `delta`) on their local machines, causing local checks to be sluggish.
- Automated CI runners must receive clean machine-readable reports (SARIF, JSON) without interactive prompts hanging the build runner.

---

## 2. Granular Capabilities Breakdown

### Capability 7.1: High-Throughput Sub-50ms Tree-Sitter Linter (`quality.sub_50ms_linter`)
- **Primary Use Case**: Executes high-throughput Tree-sitter AST queries against modified files in `<50ms`, catching severed React Native imports, missing worklet directives, and forbidden bridge APIs before `git commit` completes.
- **Anti-Use Case**: Not a replacement for TypeScript type checking; focuses strictly on React Native architecture invariants.
- **Engine**: [`RnTerrainLinter`](file:///c:/projects/rn-terrain/packages/scanner/src/rn-terrain-linter.ts)
- **CLI Trigger**: `$ rn-terrain linter [path]`
- **Persona UX**:
  - *Soul*: `✨ Clean code! Passed 12 React Native invariants in 42ms.`
  - *Robot*: `[PASS] 0 ERRORS, 0 WARNINGS (42ms)`

### Capability 7.2: Multi-Threaded Sovereign Pipeline (`quality.sovereign_pipeline`)
- **Primary Use Case**: Scans large multi-app monorepo codebases using multi-threaded worker pools, processing over 4,000 files/second without memory exhaustion.
- **Anti-Use Case**: Do not invoke without pre-filtering on massive un-indexed `node_modules` folders.
- **Engine**: [`SovereignScannerPipeline`](file:///c:/projects/rn-terrain/packages/core/src/compass/sovereign-scanner-pipeline.ts)
- **CLI Trigger**: `$ rn-terrain scan [dir]`
- **MCP Equivalent**: `tcdi_scan_project`
- **Persona UX**:
  - *Soul*: `🚀 Scanned 420 source files in 98ms across the monorepo.`
  - *Robot*: `THROUGHPUT: 4280 FILES/SEC // STATUS: OK`

### Capability 7.3: Rust Developer Toolchain Auditor & Recipes (`quality.rust_tooling_doctor`)
- **Primary Use Case**: Inspects the developer's operating system for installed high-performance Rust CLI utilities (`rg`, `fd`, `bat`, `delta`, `eza`), providing instant one-line installation recipes for Windows, macOS, and Linux.
- **Anti-Use Case**: Not for managing Node.js runtime versions (use mise/nvm for node).
- **Engine**: [`RustToolingDoctor`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/doctor.ts)
- **CLI Trigger**: `$ rn-terrain doctor`, `$ rn-terrain doctor:recipes`
- **MCP Equivalent**: `tcdi_doctor_rust_tools`
- **Persona UX**:
  - *Soul*: `🩺 Sovereign Rust Tools: 5 installed, 0 missing. High-speed scanning active!`
  - *Robot*: `[PASS] RUST_TOOLING_DIAGNOSTIC (5/5 ACTIVE)`

### Capability 7.4: Sovereign Toolchain Syncer (`quality.toolchain_syncer`)
- **Primary Use Case**: Ingests and synchronizes native executable paths across Windows, macOS, and Linux, ensuring child processes invoke sovereign binaries with minimum process spawn latency.
- **Anti-Use Case**: Not for compiling C++ native binaries; syncs CLI path discovery.
- **Engine**: [`ToolchainSyncer`](file:///c:/projects/rn-terrain/packages/core/src/toolchain/toolchain-syncer.ts)
- **CLI Trigger**: `$ rn-terrain toolchain:sync`
- **Persona UX**:
  - *Soul*: `⚡ Toolchain paths synced with system PATH.`
  - *Robot*: `[+] TOOLCHAIN_PATH_RESOLVED : OK`

### Capability 7.5: Staged-Files Git Pre-Commit Hook Runner (`quality.git_pre_commit`)
- **Primary Use Case**: Runs an ultra-fast pre-commit check scanning strictly git-staged `.ts`, `.tsx`, and `package.json` files, preventing severed code from being committed without slowing developer flow.
- **Anti-Use Case**: Never scan unstaged or gitignored files during pre-commit hooks.
- **Engine**: [`registerHookCommands`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/commands/hooks.ts)
- **CLI Trigger**: `$ rn-terrain hooks:pre-commit`, `$ rn-terrain hooks:install`
- **Persona UX**:
  - *Soul*: `🎉 All staged files clean! Ready to commit.`
  - *Robot*: `PRE_COMMIT_INVARIANTS: PASS [EXIT_CODE: 0]`

---

## 3. Verification & Test Grounding

- **Linter Test Suite**: [`packages/scanner/test/rn-terrain-linter.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/rn-terrain-linter.test.ts)
- **Rust Tooling Doctor Test Suite**: [`packages/core/test/capabilities.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/capabilities.test.ts)
- **Toolchain Syncer Test Suite**: [`packages/core/test/toolchain-syncer.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/toolchain-syncer.test.ts)
