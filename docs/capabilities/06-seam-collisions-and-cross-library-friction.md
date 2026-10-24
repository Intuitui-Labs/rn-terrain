# Capability Spec 06: Seam Collisions & Cross-Library Interaction Friction

> **Developer Lifecycle Moment:** *"When multiple native libraries fight each other at interaction seams"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

In complex React Native applications, libraries rarely exist in isolation. Bugs emerge at the **interaction seams** between multiple distinct libraries:
- `react-native-gesture-handler` gestures fail silently inside a `gluestack-ui` modal or bottom sheet because the root container lacks `<GestureHandlerRootView>`.
- `react-native-reanimated` animations stutter or drop frames because legacy `PanResponder` calls fight against native worklet touch handlers on the main UI thread.
- Two dependencies bundle conflicting transitive versions of native C++ runtime components, causing race conditions in event dispatching.
- Excessive serialization occurs across the JS-native boundary (bridge traffic slop).

---

## 2. Granular Capabilities Breakdown

### Capability 6.1: Cross-Package Context Provider & Root View Auditor (`seams.cross_provider_checker`)
- **Primary Use Case**: Detects missing context providers, unlinked gesture roots (`GestureHandlerRootView`), and misconfigured layout wrappers that break cross-library functionality before code reaches staging.
- **Anti-Use Case**: Not for single-package invariant checks; inspects multi-package interaction boundaries.
- **Engine**: [`IntegrativeSeamsEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/integrative-seams-engine.ts)
- **CLI Trigger**: `$ rn-terrain seams:check`
- **MCP Equivalent**: `tcdi_doctor_stack`
- **Persona UX**:
  - *Soul*: `⚡ Seam Collision Alert: Missing GestureHandlerRootView in app/_layout.tsx!`
  - *Robot*: `[WARN] SEAM_HAZARD_DETECTED // VIOLATION: MISSING_GESTURE_HANDLER_ROOT_VIEW`

### Capability 6.2: Native Bridge & Worklet Anti-Slop Enforcer (`seams.native_anti_slop`)
- **Primary Use Case**: Identifies architectural slop: high-frequency state updates routed through React state instead of shared values, duplicate native event listeners, and un-workletized gesture callbacks.
- **Anti-Use Case**: Not for static CSS styling bugs; audits event loop bridge serialization.
- **Engine**: [`NATIVE_ANTI_SLOP_RULES`](file:///c:/projects/rn-terrain/packages/scanner/src/rules/native-anti-slop-rules.ts)
- **CLI Trigger**: `$ rn-terrain doctor:stack`
- **MCP Equivalent**: `tcdi_doctor_stack`
- **Persona UX**:
  - *Soul*: `💡 Anti-Slop: Scroll event converted to UI worklet. Zero frame drops.`
  - *Robot*: `[PASS] ANTI_SLOP_INVARIANT : ZERO_VIOLATIONS`

### Capability 6.3: Entrypoint Call-Graph Reachability Analyzer (`seams.reachability_tracer`)
- **Primary Use Case**: Traces static call graphs from active app entrypoints to determine whether deprecated or severed code paths are actually reachable at runtime or represent harmless dead code.
- **Anti-Use Case**: Not a compiler dead-code stripper; reports reachability status to prioritize refactoring.
- **Engine**: [`ReachabilityAnalyzer`](file:///c:/projects/rn-terrain/packages/scanner/src/reachability.ts)
- **CLI Trigger**: `$ rn-terrain scan:reachability`
- **Persona UX**:
  - *Soul*: `● Dead Code Notice: Severed symbol is never reached from any active screen.`
  - *Robot*: `REACHABILITY_STATUS: UNREACHABLE_DEAD_CODE`

---

## 3. Verification & Test Grounding

- **Integrative Seams Engine Test Suite**: [`packages/scanner/test/integrative-seams-engine.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/integrative-seams-engine.test.ts)
- **Native Anti-Slop Test Suite**: [`packages/scanner/test/native-anti-slop.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/native-anti-slop.test.ts)
