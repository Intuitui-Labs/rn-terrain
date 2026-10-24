# Master Living Capabilities Matrix

> **Target Platform:** `@intuitui-labs/rn-terrain`  
> **Status:** ACTIVE & CANONICAL (41 Grounded Capabilities)  
> **Backlinks:** [Stepping Stone Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Vault Index](../INDEX.md)  
> **Author:** Architecture & Hostile Reviewer (Antigravity)  

---

## 1. The Two-Tier Capabilities Architecture

Tooling that lumps capabilities into abstract component names leaves developers paralyzed. RN-Terrain employs a **Two-Tier Capabilities Model**:
- **Tier 1 (Coarse - The 8 Developer Lifecycle Moments)**: Identifies the high-stakes situation the developer is navigating.
- **Tier 2 (Granular - The 41 Specific Grounded Engines)**: Delivers surgical, deterministic execution of individual invariants, detectors, and solvers.

```mermaid
flowchart TD
    M1["<b>Moment 1: Day-0 Discovery</b><br/>5 Capabilities"]
    M2["<b>Moment 2: Agent Shielding</b><br/>5 Capabilities"]
    M3["<b>Moment 3: Mystery Crash & ABI</b><br/>6 Capabilities"]
    M4["<b>Moment 4: Feature Compass</b><br/>8 Capabilities"]
    M5["<b>Moment 5: Upgrades & Evolution</b><br/>4 Capabilities"]
    M6["<b>Moment 6: Seam Collisions</b><br/>3 Capabilities"]
    M7["<b>Moment 7: Pre-Commit & CI</b><br/>5 Capabilities"]
    M8["<b>Moment 8: Ecosystem Radar</b><br/>5 Capabilities"]

    M1 --> M2 --> M4 --> M6 --> M7
    M3 --> M5 --> M7
    M7 --> M8

    style M1 fill:#1d3557,stroke:#457b9d,color:#fff
    style M2 fill:#2a9d8f,stroke:#264653,color:#fff
    style M3 fill:#e76f51,stroke:#f4a261,color:#fff
    style M4 fill:#457b9d,stroke:#1d3557,color:#fff
    style M5 fill:#e9c46a,stroke:#e76f51,color:#000
    style M6 fill:#8338ec,stroke:#3a86ff,color:#fff
    style M7 fill:#06d6a0,stroke:#073b4c,color:#000
    style M8 fill:#3a86ff,stroke:#8338ec,color:#fff
```

---

## 2. Granular Capabilities Index by Lifecycle Moment

### 📱 Moment 1: Day-0 Discovery & Triage (*"What on earth is this codebase?"*)
[Detailed Spec 01: Day-0 Discovery](./01-day-zero-discovery-and-triage.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`1.1 triage.stepping_stone`**<br/>Zero-Arg Developer Stepping Stone | First-time repository onboarding; interactive project diagnosis with zero arguments | Never block automated non-TTY CI runs; not for deep file AST parsing | [`TriageOrchestrator`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/triage-orchestrator.ts)<br/>[`TerminalAdapter`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/terminal-adapter.ts) | **L3 Hostile** | `$ rn-terrain`<br/>`$ rn-terrain --humane`<br/>`$ rn-terrain --robotic` | **Soul:** Warm emoji greeting (`👋`, `📱`, `⚡`, `🛡️`)<br/>**Robot:** Flat retro ASCII, zero emojis (`===`, `[+]`, `[-]`) |
| **`1.2 triage.manifest_sanitizer`**<br/>Fault-Tolerant Manifest Sanitizer | Parsing dirty `package.json` with comments, trailing commas, or PNPM `catalog:` | Not a full schema validator; does not write changes to disk | [`ProjectDetector`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/project-detector.ts) | **L3 Hostile** | Internal parser in all triage commands | **Soul:** Clean status without JSON parse crashes<br/>**Robot:** `[PASS] MANIFEST_SANITIZED` |
| **`1.3 triage.monorepo_discovery`**<br/>Monorepo Mobile Tree Discovery | Discovering nested mobile apps inside `apps/*` or `packages/*` from root | Not needed when running directly inside a standalone app folder | [`ProjectDetector.resolveMonorepoAppDirs`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/stepping-stone/project-detector.ts) | **L3 Hostile** | `$ rn-terrain` (at root)<br/>`tcdi_context` | **Soul:** Interactive picker for mobile apps<br/>**Robot:** `SELECT_ACTIVE_WORKSPACE_TARGET:` |
| **`1.4 triage.substrate_profiler`**<br/>Topological Substrate Profiler | Auditing autolinking systems, config drift between app.json and native files | Not for single-file syntax linting; inspects project substrate topology | [`TopologicalSubstrateProfiler`](file:///c:/projects/rn-terrain/packages/scanner/src/topological-substrate-profiler.ts) | **L3 Hostile** | `$ rn-terrain doctor:stack`<br/>`tcdi_doctor_stack` | **Soul:** Conversational explanation of config drift<br/>**Robot:** `[FAIL] CONFIG_DRIFT_DETECTED` |
| **`1.5 triage.stack_classifier`**<br/>Ecosystem Stack Classifier | Deterministic classification of Expo SDK, React Native version, and React 19/18 | Not for checking transitive C++ binary ABI hazards | [`EcosystemStackClassifier`](file:///c:/projects/rn-terrain/packages/scanner/src/ecosystem-stack-classifier.ts) | **L3 Hostile** | `$ rn-terrain doctor:all`<br/>`tcdi_doctor_all` | **Soul:** `🚀 Runtime: Expo SDK 57 (RN 0.86)`<br/>**Robot:** `[+] RUNTIME_DETECTED : EXPO 57.0.4` |

---

### 🛡️ Moment 2: Pre-Flight Agent Shielding (*"Before my AI assistant writes code"*)
[Detailed Spec 02: Pre-Flight Agent Shielding](./02-pre-flight-and-agent-shielding.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`2.1 shield.pre_write_ast_gate`**<br/>Sub-5ms Pre-Write AST Gate | Intercepting AI file write tool calls (Claude, Cursor, Codex) before disk write | Not a runtime crash handler; not for checking full workspace dependencies | [`AgentGuardrail`](file:///c:/projects/rn-terrain/packages/scanner/src/agent-guardrail.ts) | **L3 Hostile** | `$ rn-terrain gate --file <f>`<br/>`tcdi_pre_write` | **Soul:** `🛡️ Intercepted severed Reanimated import!`<br/>**Robot:** `[BLOCK] PREWRITE_GATE_TRIGGERED` |
| **`2.2 shield.honeypot_trap`**<br/>Synthetic API Honeypot Engine | Planting synthetic API traps that expose ungrounded hallucinating LLM models | Not for human developer testing; targets synthetic AI hallucinations | [`HoneypotEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/honeypot-engine.ts) | **L3 Hostile** | `$ rn-terrain honeypot:audit`<br/>`tcdi_honeypot_audit` | **Soul:** `🚨 Honeypot Trap Triggered: AI hallucination quarantined`<br/>**Robot:** `[TRAP_ENGAGED] PHANTOM_API_CALLED` |
| **`2.3 shield.merkle_receipt`**<br/>Merkle Grounding Receipt Generator | Generating cryptographic SHA-256 state receipts of active workspace invariants | Not a git commit replace; cryptographic state stamp for agent tools | [`writeGroundingReceipt`](file:///c:/projects/rn-terrain/packages/core/src/state/receipt.ts) | **L3 Hostile** | `$ rn-terrain receipt:generate`<br/>`preflight_grounding` | **Soul:** `📜 Grounding receipt verified ✔`<br/>**Robot:** `RECEIPT_SHA256: 7d4a6f9b... [VALID]` |
| **`2.4 shield.bitemporal_policy_gate`**<br/>Bitemporal Deprecation Policy Gate | Evaluating whether a symbol is allowed based on project version & target horizon | Not for arbitrary npm packages without historical chronology data | [`PolicyGate`](file:///c:/projects/rn-terrain/packages/core/src/decision/policy-gate.ts)<br/>[`BitemporalGate`](file:///c:/projects/rn-terrain/packages/core/src/decision/bitemporal-gate.ts) | **L3 Hostile** | `$ rn-terrain gate:policy`<br/>`tcdi_decision_gate` | **Soul:** `💡 Symbol deprecated in v3, severed in v4`<br/>**Robot:** `[POLICY_REJECT] STATE: UNSUPPORTED_REMOVED` |
| **`2.5 shield.agent_provisioner`**<br/>Multi-Agent Rule & Hook Provisioner | One-shot setup of `.agents/`, `.cursorrules`, and `CLAUDE.md` interceptor rules | Do not run with `--force` if team has custom uncommitted agent hooks | [`registerInitCommands`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/commands/init.ts) | **L3 Hostile** | `$ rn-terrain init [dir]` | **Soul:** `🎉 Your coding agents are now safely shielded!`<br/>**Robot:** `DISPATCH://AGENT_GUARDRAIL_INIT [OK]` |

---

### 🩺 Moment 3: Mystery Crash & ABI Traps (*"App builds, but crashes on launch"*)
[Detailed Spec 03: Mystery Crash Forensics](./03-mystery-crash-and-abi-traps.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`3.1 crash.floating_c_abi_detector`**<br/>Floating Caret (`^`) C++ ABI Auditor | Detecting floating caret ranges on C++ JSI packages causing SIGSEGV on bump | Not for pure JavaScript dependencies without native C++ compilation | [`TcdiDependencyDoctor`](file:///c:/projects/rn-terrain/packages/scanner/src/dependency-doctor.ts) | **L3 Hostile** | `$ rn-terrain doctor:deps`<br/>`tcdi_doctor_deps` | **Soul:** `🩺 Floating C++ ABI Risk Detected!` with pin fix<br/>**Robot:** `[FAIL] CRITICAL_C_ABI_HAZARD (VTABLE MISMATCH)` |
| **`3.2 crash.nitro_hybrid_auditor`**<br/>Nitro Modules C++ Hybrid Auditor | Auditing Nitro Modules C++ hybrid object registrations & Nitrogen spec headers | Not for legacy bridge modules using ObjC/Java `RCTBridgeModule` | [`NitroAuditor`](file:///c:/projects/rn-terrain/packages/scanner/src/nitro-auditor.ts) | **L3 Hostile** | `$ rn-terrain doctor:abi`<br/>`tcdi_nitro_audit` | **Soul:** `⚡ Nitro hybrid object verified: C++ bindings intact`<br/>**Robot:** `[PASS] NITRO_HYBRID_OBJECT_VERIFIED` |
| **`3.3 crash.native_inspector`**<br/>Physical Android / iOS Inspector | Auditing `compileSdk 35+`, Android edge-to-edge, Podfile, and permissions | Not for inspecting JS-only source files; inspects native mobile project files | [`PhysicalNativeInspector`](file:///c:/projects/rn-terrain/packages/scanner/src/physical-native-inspector.ts) | **L3 Hostile** | `$ rn-terrain doctor:all`<br/>`tcdi_doctor_all` | **Soul:** `📱 Native build settings match Android 15 standard`<br/>**Robot:** `[+] ANDROID_COMPILE_SDK : 35 [EDGE_TO_EDGE]` |
| **`3.4 crash.hermes_bytecode_verifier`**<br/>Hermes Bytecode Compatibility Verifier | Verifying JS bundle syntax against target Hermes bytecode specification | Not for V8 or JSC JavaScript runtimes; specific to Hermes engine | [`HermesBytecodeVerifier`](file:///c:/projects/rn-terrain/packages/scanner/src/hermes-bytecode-verifier.ts) | **L3 Hostile** | `$ rn-terrain doctor:hermes`<br/>`tcdi_hermes_verify` | **Soul:** `● Hermes Bytecode: Compatible with Hermes v0.86`<br/>**Robot:** `[PASS] HERMES_BYTECODE_SPEC_VERIFIED` |
| **`3.5 crash.hermes_runtime_sentry`**<br/>Hermes Runtime Global & Crash Sentry | Detecting missing Hermes globals or unhandled ES2024 primitives before run | Not a replacement for unit tests; catches engine-level missing symbols | [`HermesSentry`](file:///c:/projects/rn-terrain/packages/scanner/src/hermes-sentry.ts) | **L3 Hostile** | `$ rn-terrain doctor:hermes`<br/>`tcdi_hermes_verify` | **Soul:** `💡 All required Hermes polyfills are present`<br/>**Robot:** `[+] HERMES_GLOBALS : COMPLETE` |
| **`3.6 crash.yoga_layout_prover`**<br/>Yoga Layout NaN & Constraint Prover | Simulating Yoga Flexbox constraints to prevent NaN dimension crashes | Not for CSS color or typography styling; checks layout math | [`YogaLayoutProver`](file:///c:/projects/rn-terrain/packages/scanner/src/yoga-layout-prover.ts) | **L3 Hostile** | `$ rn-terrain doctor:yoga`<br/>`tcdi_yoga_layout_prover` | **Soul:** `📐 Layout constraints proven: Zero NaN risks`<br/>**Robot:** `[PASS] YOGA_FLEXBOX_PROVER: 0 HAZARDS` |

---

### 🧭 Moment 4: Feature Expansion & API Compass (*"Which modern API should I use?"*)
[Detailed Spec 04: Feature Expansion & Compass](./04-feature-expansion-and-api-compass.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`4.1 compass.intent_resolver`**<br/>Abstract Feature Intent Resolver | Resolving architectural requirements (e.g. `gesture.pan_recognition`) to packages | Not an automatic installer; provides architectural recommendations | [`CapabilityResolver`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/capability-resolver.ts) | **L3 Hostile** | `$ rn-terrain capability:resolve <id>`<br/>`tcdi_resolve_capability` | **Soul:** `🧭 Recommended Package: react-native-gesture-handler`<br/>**Robot:** `[RESOLVE_CAPABILITY] CANONICAL: RNGH v2+` |
| **`4.2 compass.api_compass`**<br/>Pre-Flight API Compass Engine | Querying verified stable exports, hooks, components, and forbidden severed symbols | Not for inspecting uninstalled arbitrary URLs; uses embedded database | [`AgentCompass`](file:///c:/projects/rn-terrain/packages/core/src/compass/agent-compass.ts) | **L3 Hostile** | `$ rn-terrain compass <pkg>`<br/>`tcdi_compass` | **Soul:** `🪝 Verified Hooks: useAnimatedStyle, useSharedValue`<br/>**Robot:** `[QUERY: COMPASS_EXPORTS] STABLE: 48, SEVERED: 3` |
| **`4.3 compass.physical_inspector`**<br/>Physical `node_modules` Inspector | Inspecting physical entrypoint, TypeScript types, and exported named symbols | Not for querying uninstalled packages; inspects disk `node_modules` | [`PhysicalCapabilityEngine`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/node-modules-inspector.ts) | **L3 Hostile** | `$ rn-terrain caps <pkg>`<br/>`tcdi_inspect_capabilities` | **Soul:** `📦 Physical Exports: 48 named symbols, 6 hooks`<br/>**Robot:** `PHYSICAL_NODE_MODULES_PROFILE: [OK]` |
| **`4.4 compass.affordance_differ`**<br/>In-Disk vs Declared Affordance Engine | Detecting phantom exports that exist in types (`.d.ts`) but are missing from JS bundle | Do not run on packages without TypeScript declaration files | [`NodeModulesAffordanceEngine`](file:///c:/projects/rn-terrain/packages/core/src/compass/node-modules-affordance.ts) | **L3 Hostile** | `$ rn-terrain affordance <pkg>`<br/>`tcdi_affordance` | **Soul:** `✨ All declared TypeScript types match compiled bundle`<br/>**Robot:** `[PASS] AFFORDANCE_PARITY : 100%` |
| **`4.5 compass.jsdoc_extractor`**<br/>Automated JSDoc Replacement Extractor | Parsing `@deprecated Use {@link foo}` from `.d.ts` to output exact migration links | Not needed if package has zero deprecation annotations | [`JsdocReplacementExtractor`](file:///c:/projects/rn-terrain/packages/core/src/compass/jsdoc-replacement-extractor.ts) | **L3 Hostile** | Internal extractor in compass & upgrader | **Soul:** `💡 Replacement: Use Gesture.Pan() instead`<br/>**Robot:** `JSDOC_REPLACEMENT: {@link Gesture.Pan}` |
| **`4.6 compass.version_differ`**<br/>Sovereign Version AST Differ | Generating structural AST diffs of exports between two installed package versions | Not a text diff; performs syntax-aware export AST diffing | [`SovereignVersionDiffer`](file:///c:/projects/rn-terrain/packages/core/src/compass/sovereign-version-differ.ts) | **L3 Hostile** | `$ rn-terrain diff <pkg> <v1> <v2>`<br/>`tcdi_verify_ast_diff` | **Soul:** `📊 Export Diff: +2 added, -1 severed`<br/>**Robot:** `[AST_DIFF] REMOVED_SYMBOLS: [PanResponder]` |
| **`4.7 compass.utilization_differential`**<br/>Capability Utilization Differential Engine | Evaluating Declared Capabilities (.d.ts AST exports) vs Actively Utilized codebase imports | Not for packages without TypeScript types; audits live AST import diff | [`DifferentialEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/DifferentialEngine.ts)<br/>[`SemanticGuidanceAdapter`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/adapters/SemanticGuidanceAdapter.ts) | **L3 Hostile** | `$ rn-terrain caps-diff <pkg>`<br/>`tcdi_caps_diff` | **Soul:** `📦 Utilization Differential: 17/781 used (2.2%), 🛡️ SHIELDED`<br/>**Robot:** `[CAPS_DIFF] DECLARED: 781, UTILIZED: 17, RATIO: 0.022` |
| **`4.8 compass.substrate_hierarchy`**<br/>7-Tier Bedrock-to-Leaf Substrate Topology | Categorizing 100+ dependencies across 7 layers to evaluate cross-tier tension & dead weight | Not for single-file linting; classifies entire project architectural substrate | [`SubstrateHierarchyEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/SubstrateHierarchyEngine.ts) | **L3 Hostile** | `$ rn-terrain hierarchy [dir]`<br/>`tcdi_hierarchy` | **Soul:** `🌳 Substrate Topology: 202 dependencies across 7 layers`<br/>**Robot:** `[SUBSTRATE_TOPOLOGY] TIERS: 7, PACKAGES: 202, DEAD_WEIGHT: 52` |

---

### 🚀 Moment 5: Dependency Evolution & Upgrades (*"Bumping RN/Expo without breaking packages"*)
[Detailed Spec 05: Dependency Evolution](./05-dependency-upgrades-and-evolution.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`5.1 upgrade.peer_constraint_solver`**<br/>32-Way Cross-Dependency Solver | Evaluating 32-way peer collisions across Reanimated, RNGH, Screens, Nitro before bump | Not for non-React Native packages; evaluates native mobile peer matrix | [`SmartUpgrader`](file:///c:/projects/rn-terrain/packages/core/src/upgrades/smart-upgrader.ts) | **L3 Hostile** | `$ rn-terrain upgrade`<br/>`tcdi_pathfinder_jump` | **Soul:** `🚀 Coordinated Upgrade Plan calculated with zero conflicts`<br/>**Robot:** `[CALC_UPGRADE_MATRIX] SATISFIABLE: 32 NODES` |
| **`5.2 upgrade.catalog_harmonizer`**<br/>PNPM Catalog & Monorepo Harmonizer | Harmonizing monorepo `catalog:` pins across multiple apps to eliminate duplicates | Not needed in single standalone app repositories | [`CatalogHarmonizer`](file:///c:/projects/rn-terrain/packages/core/src/upgrades/catalog-harmonizer.ts) | **L3 Hostile** | `$ rn-terrain catalog:sync` | **Soul:** `📦 Harmonized catalog: 3 apps aligned to same version`<br/>**Robot:** `[PASS] CATALOG_HARMONIZATION_COMPLETE` |
| **`5.3 upgrade.ast_codemod_engine`**<br/>Automated AST Codemod Engine | Rewriting severed imports and deprecated hooks across source files automatically | Never run on dirty uncommitted git trees; always review AST diffs | [`CodemodEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/codemod-engine.ts) | **L3 Hostile** | `$ rn-terrain codemod [path]` | **Soul:** `✨ 3 files safely upgraded to modern Reanimated syntax`<br/>**Robot:** `[CODEMOD_APPLIED] FILES_MUTATED: 3` |
| **`5.4 upgrade.v1_bridge_auditor`**<br/>React Native 1.0 Bridge Auditor | Auditing entire codebase for deprecated `NativeModules` and synchronous bridge calls | Not for checking JS state bugs; audits legacy bridge retirement readiness | MCP & CLI Bridge Checker in `rn-terrain` | **L3 Hostile** | `$ rn-terrain v1-check`<br/>`tcdi_v1_check` | **Soul:** `🎉 V1 Ready! Zero deprecated Paper Bridge calls`<br/>**Robot:** `[PASS] V1_READINESS_AUDIT : ZERO_BRIDGE_CALLS` |

---

### ⚡ Moment 6: Seam Collisions & Cross-Library Friction (*"When libraries fight each other"*)
[Detailed Spec 06: Seam Collisions](./06-seam-collisions-and-cross-library-friction.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`6.1 seams.cross_provider_checker`**<br/>Cross-Package Root View Auditor | Detecting missing `GestureHandlerRootView` or unlinked context wrappers in modals | Not for single-package invariant checks; inspects multi-package seams | [`IntegrativeSeamsEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/integrative-seams-engine.ts) | **L3 Hostile** | `$ rn-terrain seams:check`<br/>`tcdi_doctor_stack` | **Soul:** `⚡ Seam Collision Alert: Missing GestureHandlerRootView`<br/>**Robot:** `[WARN] SEAM_HAZARD: MISSING_ROOT_VIEW` |
| **`6.2 seams.native_anti_slop`**<br/>Native Bridge & Worklet Anti-Slop | Detecting high-frequency state updates routed through React state instead of worklets | Not for static CSS styling bugs; audits event loop bridge serialization | [`NATIVE_ANTI_SLOP_RULES`](file:///c:/projects/rn-terrain/packages/scanner/src/rules/native-anti-slop-rules.ts) | **L3 Hostile** | `$ rn-terrain doctor:stack`<br/>`tcdi_doctor_stack` | **Soul:** `💡 Anti-Slop: Scroll event converted to UI worklet`<br/>**Robot:** `[PASS] ANTI_SLOP_INVARIANT : ZERO_VIOLATIONS` |
| **`6.3 seams.reachability_tracer`**<br/>Entrypoint Call-Graph Reachability | Tracing whether deprecated or severed code paths are actually reachable at runtime | Not a compiler; traces static call graphs from active app entrypoints | [`ReachabilityAnalyzer`](file:///c:/projects/rn-terrain/packages/scanner/src/reachability.ts) | **L3 Hostile** | `$ rn-terrain scan:reachability` | **Soul:** `● Dead Code Notice: Severed symbol is never reached`<br/>**Robot:** `REACHABILITY_STATUS: UNREACHABLE_DEAD_CODE` |

---

### ✨ Moment 7: Pre-Commit & CI Quality Gates (*"Before pushing code to main"*)
[Detailed Spec 07: Pre-Commit & CI Gates](./07-pre-commit-and-ci-quality-gates.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`7.1 quality.sub_50ms_linter`**<br/>Sub-50ms Tree-Sitter AST Linter | Fast static linting of React Native invariants on staged files in `<50ms` | Not a replacement for TypeScript type checking; focuses on RN invariants | [`RnTerrainLinter`](file:///c:/projects/rn-terrain/packages/scanner/src/rn-terrain-linter.ts) | **L3 Hostile** | `$ rn-terrain linter [path]` | **Soul:** `✨ Clean code! Passed 12 invariants in 42ms`<br/>**Robot:** `[PASS] 0 ERRORS, 0 WARNINGS (42ms)` |
| **`7.2 quality.sovereign_pipeline`**<br/>Multi-Threaded Sovereign Pipeline | High-throughput multi-threaded codebase scanning exceeding 4,000 files/second | Do not invoke without pre-filtering on massive node_modules folders | [`SovereignScannerPipeline`](file:///c:/projects/rn-terrain/packages/core/src/compass/sovereign-scanner-pipeline.ts) | **L3 Hostile** | `$ rn-terrain scan [dir]`<br/>`tcdi_scan_project` | **Soul:** `🚀 Scanned 420 files in 98ms`<br/>**Robot:** `THROUGHPUT: 4280 FILES/SEC // STATUS: OK` |
| **`7.3 quality.rust_tooling_doctor`**<br/>Rust Tooling Doctor & Recipes | Auditing local installation of sovereign Rust tools (`rg`, `fd`, `bat`, `delta`, `eza`) | Not for managing node.js runtime versions (use mise/nvm for node) | [`RustToolingDoctor`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/doctor.ts) | **L3 Hostile** | `$ rn-terrain doctor`<br/>`$ rn-terrain doctor:recipes`<br/>`tcdi_doctor_rust_tools` | **Soul:** `🩺 Sovereign Rust Tools: 5 installed, 0 missing`<br/>**Robot:** `[PASS] RUST_TOOLING_DIAGNOSTIC (5/5 ACTIVE)` |
| **`7.4 quality.toolchain_syncer`**<br/>Sovereign Toolchain Syncer | Ingesting and syncing native executable paths across Windows, macOS, and Linux | Not for building C++ native binaries; syncs CLI path discovery | [`ToolchainSyncer`](file:///c:/projects/rn-terrain/packages/core/src/toolchain/toolchain-syncer.ts) | **L3 Hostile** | `$ rn-terrain toolchain:sync` | **Soul:** `⚡ Toolchain synced with system PATH`<br/>**Robot:** `[+] TOOLCHAIN_PATH_RESOLVED : OK` |
| **`7.5 quality.git_pre_commit`**<br/>Staged-Files Git Pre-Commit Runner | Zero-friction pre-commit hook scanning only staged files before commit | Never scan unstaged or ignored files during git commit hooks | [`registerHookCommands`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/commands/hooks.ts) | **L3 Hostile** | `$ rn-terrain hooks:pre-commit`<br/>`$ rn-terrain hooks:install` | **Soul:** `🎉 All staged files clean! Ready to commit.`<br/>**Robot:** `PRE_COMMIT_INVARIANTS: PASS [EXIT_CODE: 0]` |

---

### 🌐 Moment 8: Ecosystem Radar & Swarm Intelligence (*"Tracking upstream RN changes & vitality"*)
[Detailed Spec 08: Ecosystem Radar](./08-ecosystem-radar-and-swarm-intelligence.md)

| ID & Capability Name | Primary Use Case (When to Use) | Anti-Use Case (When NOT to Use) | Real Code Engine & File | Maturity | CLI Trigger & MCP Tool | Persona Contract |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`8.1 radar.upstream_commit_tracker`**<br/>Upstream RN Core Commit Radar | Tracking upcoming breaking commits and RFCs in `facebook/react-native` | Never block local compilation on remote network radar calls | [`UpstreamRadar`](file:///c:/projects/rn-terrain/packages/core/src/radar/upstream-radar.ts) | **L2 Production** | `$ rn-terrain radar:sync`<br/>`radar` | **Soul:** `🌐 Radar: React Native 0.88 is removing bridge`<br/>**Robot:** `[RADAR_SIGNAL] COMMIT_SHA: a1b2c3d` |
| **`8.2 radar.swarm_antibody_bus`**<br/>P2P Swarm Antibody Gossip Bus | Sharing caught hallucinations & severed symbols between developer machines | Not for public internet distribution; syncs within workspace/org peers | [`AntibodyGossipBus`](file:///c:/projects/rn-terrain/packages/core/src/swarm/antibody-gossip-bus.ts) | **L2 Production** | `$ rn-terrain swarm:status`<br/>`tcdi_swarm_status`<br/>`tcdi_swarm_antibodies` | **Soul:** `🛡️ Swarm Antibodies: 14 traps active across team`<br/>**Robot:** `SWARM_ANTIBODY_BUS: 14 ACTIVE_SIGNALS` |
| **`8.3 radar.openeval_scorer`**<br/>OpenEval Package Vitality Scorer | Objective multi-factor scoring (New Arch support, release rhythm, vitality) | Not for ranking packages by vanity metrics like GitHub stars | [`PackageEvaluator`](file:///c:/projects/rn-terrain/packages/openeval-core/src/package-eval.ts)<br/>[`evaluateOffers`](file:///c:/projects/rn-terrain/packages/openeval-core/src/index.ts) | **L2 Production** | `$ rn-terrain openeval <pkg>`<br/>`tcdi_openeval_score` | **Soul:** `📊 react-native-reanimated: 98/100 (Canonical Fabric)`<br/>**Robot:** `OPENEVAL_SCORECARD: 98.4 / 100 [TIER: 1]` |
| **`8.4 radar.dpo_incident_exporter`**<br/>Incident Collector & DPO Exporter | Collecting caught coding errors and exporting paired DPO datasets for LLM tuning | Do not export sensitive proprietary business logic in training data | [`IncidentCollector`](file:///c:/projects/rn-terrain/packages/core/src/learning/incident-collector.ts)<br/>[`DpoExporter`](file:///c:/projects/rn-terrain/packages/core/src/learning/dpo-exporter.ts) | **L2 Production** | `$ rn-terrain learning:export` | **Soul:** `💡 Exported 24 paired incidents for model training`<br/>**Robot:** `DPO_EXPORT_COMPLETE: 24 SAMPLES GENERATED` |
| **`8.5 radar.daily_sync_pipeline`**<br/>Daily Chronology Ingestion Pipeline | Ingesting daily git chronologies and release notes into offline SQLite database | Do not run continuously in loop; run as scheduled daily sync | [`CuratedKnowledgeBridge`](file:///c:/projects/rn-terrain/packages/core/src/ingestion/curated-bridge.ts)<br/>[`RepoDirectorySyncer`](file:///c:/projects/rn-terrain/packages/core/src/ingestion/repo-directory-syncer.ts) | **L2 Production** | `$ rn-terrain sync:daily`<br/>`tcdi_sync_directory` | **Soul:** `⚡ Offline knowledge database updated with latest releases`<br/>**Robot:** `DAILY_CHRONOLOGY_SYNC: COMPLETED` |
