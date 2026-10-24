# Capability Spec 04: Feature Expansion, Capability Resolution & API Compass

> **Developer Lifecycle Moment:** *"Which modern API should I use to build this feature?"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

A developer needs to implement a critical capability in their React Native app (e.g. 120Hz gesture dragging, smooth shared element transitions, high-throughput encrypted key-value storage, or virtualized list rendering).
They face several roadblocks:
- Online search results and LLMs recommend 2021-era deprecated libraries (e.g. `react-native-shared-element` or `AsyncStorage` with slow async bridges) that don't support New Architecture.
- Tutorials suggest symbols that were removed or renamed in modern releases.
- Developers need to know the *exact physical export signatures* (hooks vs components) present in their installed `node_modules`.

---

## 2. Granular Capabilities Breakdown

### Capability 4.1: Abstract Feature Intent Resolver (`compass.intent_resolver`)
- **Primary Use Case**: Resolves high-level architectural requirements (e.g. `gesture.pan_recognition`, `animation.worklet_runtime`, `storage.high_throughput_kv`) to canonical, production-vetted packages (`react-native-gesture-handler`, `react-native-reanimated`, `react-native-mmkv`).
- **Anti-Use Case**: Not an automatic package installer; provides architectural recommendations and quality tiers.
- **Engine**: [`CapabilityResolver`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/capability-resolver.ts) & [`CANONICAL_CAPABILITIES`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/capability-model.ts)
- **CLI Trigger**: `$ rn-terrain capability:resolve <id>`
- **MCP Equivalent**: `tcdi_resolve_capability`
- **Persona UX**:
  - *Soul*: `🧭 Recommended Package: react-native-gesture-handler (Quality Tier: CANONICAL)`
  - *Robot*: `[RESOLVE_CAPABILITY] CANONICAL: RNGH v2+ // PERFORMANCE: UI_THREAD_NATIVE`

### Capability 4.2: Pre-Flight API Compass Engine (`compass.api_compass`)
- **Primary Use Case**: Queries the offline canonical database to output verified stable exports, breaking traps, required configuration wrappers (e.g. `GestureHandlerRootView`), and forbidden severed APIs for a specific version.
- **Anti-Use Case**: Not for inspecting uninstalled arbitrary URLs; uses embedded offline database.
- **Engine**: [`AgentCompass`](file:///c:/projects/rn-terrain/packages/core/src/compass/agent-compass.ts)
- **CLI Trigger**: `$ rn-terrain compass <pkg>`
- **MCP Equivalent**: `tcdi_compass`
- **Persona UX**:
  - *Soul*: `🪝 Verified Hooks: useAnimatedStyle, useSharedValue`
  - *Robot*: `[QUERY: COMPASS_EXPORTS] STABLE: 48, SEVERED: 3`

### Capability 4.3: Physical `node_modules` Entrypoint & Export Inspector (`compass.physical_inspector`)
- **Primary Use Case**: Reads physical `.d.ts` and bundle entrypoints directly on disk to report the exact topology of exported named symbols, hooks (`usePanGesture`), components, and injected Android permissions.
- **Anti-Use Case**: Not for querying uninstalled packages; inspects physical disk `node_modules`.
- **Engine**: [`PhysicalCapabilityEngine`](file:///c:/projects/rn-terrain/packages/core/src/capabilities/node-modules-inspector.ts)
- **CLI Trigger**: `$ rn-terrain caps <pkg>`
- **MCP Equivalent**: `tcdi_inspect_capabilities`
- **Persona UX**:
  - *Soul*: `📦 Physical Exports: 48 named symbols, 6 hooks, 2 components`
  - *Robot*: `PHYSICAL_NODE_MODULES_PROFILE: [OK] // NAMED_EXPORTS: 48`

### Capability 4.4: In-Disk vs Declared Affordance Differ (`compass.affordance_differ`)
- **Primary Use Case**: Detects phantom exports that exist in types (`.d.ts`) but are missing from the compiled JavaScript bundle, preventing runtime `undefined is not a function` crashes.
- **Anti-Use Case**: Do not run on packages without TypeScript declaration files.
- **Engine**: [`NodeModulesAffordanceEngine`](file:///c:/projects/rn-terrain/packages/core/src/compass/node-modules-affordance.ts)
- **CLI Trigger**: `$ rn-terrain affordance <pkg>`
- **MCP Equivalent**: `tcdi_affordance`
- **Persona UX**:
  - *Soul*: `✨ All declared TypeScript types match compiled bundle perfectly.`
  - *Robot*: `[PASS] AFFORDANCE_PARITY : 100% // PHANTOM_EXPORTS: 0`

### Capability 4.5: Automated JSDoc Replacement Extractor (`compass.jsdoc_extractor`)
- **Primary Use Case**: Parses `@deprecated Use {@link NewSymbol}` annotations from installed TypeScript definitions, extracting exact replacement instructions without manual web searching.
- **Anti-Use Case**: Not needed if the package has zero deprecation annotations.
- **Engine**: [`JsdocReplacementExtractor`](file:///c:/projects/rn-terrain/packages/core/src/compass/jsdoc-replacement-extractor.ts)
- **CLI Trigger**: Internal extractor in compass & upgrader.
- **Persona UX**:
  - *Soul*: `💡 Replacement: Use Gesture.Pan() instead of PanGestureHandler.`
  - *Robot*: `JSDOC_REPLACEMENT: {@link Gesture.Pan}`

### Capability 4.6: Sovereign Version AST Structural Differ (`compass.version_differ`)
- **Primary Use Case**: Generates structural AST diffs of exports between two installed package versions, displaying exact additions, renames, and severances.
- **Anti-Use Case**: Not a plain line-by-line text diff; performs syntax-aware export AST diffing.
- **Engine**: [`SovereignVersionDiffer`](file:///c:/projects/rn-terrain/packages/core/src/compass/sovereign-version-differ.ts)
- **CLI Trigger**: `$ rn-terrain diff <pkg> <v1> <v2>`
- **MCP Equivalent**: `tcdi_verify_ast_diff`
- **Persona UX**:
  - *Soul*: `📊 Export Diff: +2 added, -1 severed between v3.10 and v3.16.`
  - *Robot*: `[AST_DIFF] REMOVED_SYMBOLS: [PanResponder]`

### Capability 4.7: Dependency Capability & Utilization Differential Engine (`compass.utilization_differential`)
- **Primary Use Case**: Bidirectional differential analysis between declared physical capabilities (`.d.ts` exports, hooks, components) and actively utilized imports in the consumer codebase. Computes precise utilization ratios, detects unshielded dead weight, protects build-time plugins (`babel.config.js`, `metro.config.js`), and synthesizes an Agent Guidance Dossier with intent, canonical snippets, architectural displacements, and React Compiler status.
- **Anti-Use Case**: Not for packages without TypeScript declarations or uninstalled arbitrary packages.
- **Engine**: [`DifferentialEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/DifferentialEngine.ts), [`DtsAstIntrospectorAdapter`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/adapters/DtsAstIntrospectorAdapter.ts), [`BabelAstScannerAdapter`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/adapters/BabelAstScannerAdapter.ts), [`SemanticGuidanceAdapter`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/adapters/SemanticGuidanceAdapter.ts)
- **CLI Trigger**: `$ rn-terrain caps-diff <package> [--dir <path>] [--json]`
- **MCP Equivalent**: `tcdi_caps_diff`
- **Persona UX**:
  - *Soul*: `📦 Capability Differential: react-native@0.88.0 (17 utilized / 781 declared = 2.2% ratio, 🛡️ SHIELDED)`
  - *Robot*: `[CAPS_DIFF] TOTAL_DECLARED: 781, UTILIZED: 17, RATIO: 0.022, SHIELDED: TRUE`

### Capability 4.8: 7-Tier Bedrock-to-Leaf Substrate Topology Engine (`compass.substrate_hierarchy`)
- **Primary Use Case**: Analyzes an entire project's dependency graph (monorepos or standalone apps) and categorizes dependencies across the 7-Tier Bedrock-to-Leaf Substrate Topology (Tier 0 Bedrock Reconciler, Tier 1 Native Platform, Tier 2 Universal Framework, Tier 3 Hardware Accelerators, Tier 4 Data Synapses, Tier 5 Domain Spine, Tier 6 Leaf App Shell). Flags cross-tier architectural tensions (e.g. FlashList displacing FlatList on Fabric, React Compiler rendering manual memoization redundant) and stacks dead-weight across layers.
- **Anti-Use Case**: Not for single-file syntax linting; analyzes project-wide architectural substrate.
- **Engine**: [`SubstrateHierarchyEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/differential/SubstrateHierarchyEngine.ts)
- **CLI Trigger**: `$ rn-terrain hierarchy [dir]` (aliases: `substrate`, `topology`, `stack-tree`)
- **MCP Equivalent**: `tcdi_hierarchy`
- **Persona UX**:
  - *Soul*: `🌳 Substrate Topology: 202 dependencies categorized across 7 architectural layers with 0 dead weight in core.`
  - *Robot*: `[SUBSTRATE_TOPOLOGY] TIERS: 7, PACKAGES: 202, CROSS_TIER_TENSIONS: 3`

---

## 3. Verification & Test Grounding

- **Capabilities Engine Test Suite**: [`packages/core/test/capabilities.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/capabilities.test.ts)
- **Compass & Ingestion Test Suite**: [`packages/core/test/compass-and-ingestion.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/compass-and-ingestion.test.ts)
- **Node Modules Affordance Test Suite**: [`packages/core/test/affordance.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/affordance.test.ts)
- **JSDoc Replacement Extractor Test Suite**: [`packages/core/test/jsdoc-replacement-extractor.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/jsdoc-replacement-extractor.test.ts)
- **Capability Differential Hostile Test Suite**: [`packages/scanner/test/differential-engine.hostile.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/differential-engine.hostile.test.ts)
- **Semantic Guidance & Affordances Hostile Test Suite**: [`packages/scanner/test/capability-guidance.hostile.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/capability-guidance.hostile.test.ts)
