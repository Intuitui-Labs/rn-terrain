# Capability Spec 03: Mystery Crash Forensics, C++ ABI Hazards & Runtime Traps

> **Developer Lifecycle Moment:** *"App builds successfully, but crashes on launch or screen transition"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

A developer successfully compiles their native application (`BUILD SUCCESSFUL`), but upon opening the app:
- The app immediately crashes with a native segmentation fault (`SIGSEGV`), `UnsatisfiedLinkError`, or JNI missing symbol exception.
- A minor dependency bump silently altered the compiled C++ vtable of shared runtime headers (e.g. `react-native-worklets-core` vs `react-native-reanimated`).
- Hermes engine throws a fatal bytecode syntax exception because an un-polyfilled modern JS syntax was fed to Hermes.
- Flexbox layout crashes with `Yoga Layout Exception: NaN width/height`.
- Android 15 enforcement breaks layout with unhandled edge-to-edge system insets.

---

## 2. Granular Capabilities Breakdown

### Capability 3.1: Floating Caret (`^`) C++ ABI Hazard Auditor (`crash.floating_c_abi_detector`)
- **Primary Use Case**: Identifies floating caret (`^`) dependencies on native C++ packages (Reanimated, Nitro, Worklets, Skia). Warns before a minor bump introduces mismatched C++ vtables causing runtime SIGSEGV.
- **Anti-Use Case**: Not for pure JavaScript dependencies without native C++ compilation layers.
- **Engine**: [`TcdiDependencyDoctor`](file:///c:/projects/rn-terrain/packages/scanner/src/dependency-doctor.ts)
- **CLI Trigger**: `$ rn-terrain doctor:deps`
- **MCP Equivalent**: `tcdi_doctor_deps`
- **Persona UX**:
  - *Soul*: `🩺 Floating C++ ABI Risk Detected! Package react-native-reanimated@^3.16.0 should be pinned to ~3.16.0.`
  - *Robot*: `[FAIL] CRITICAL_C_ABI_HAZARD // VTABLE_MISMATCH_RISK [PIN: ~3.16.0]`

### Capability 3.2: Nitro Modules C++ Hybrid Auditor (`crash.nitro_hybrid_auditor`)
- **Primary Use Case**: Audits Nitro Modules C++ hybrid object registrations, JSI spec bindings, and Nitrogen-generated bindings to prevent runtime linkage failures.
- **Anti-Use Case**: Not for legacy bridge modules using ObjC/Java `RCTBridgeModule`.
- **Engine**: [`NitroAuditor`](file:///c:/projects/rn-terrain/packages/scanner/src/nitro-auditor.ts)
- **CLI Trigger**: `$ rn-terrain doctor:abi`
- **MCP Equivalent**: `tcdi_nitro_audit`
- **Persona UX**:
  - *Soul*: `⚡ Nitro hybrid object verified: C++ bindings intact.`
  - *Robot*: `[PASS] NITRO_HYBRID_OBJECT_VERIFIED : 0 LINKAGE_ERRORS`

### Capability 3.3: Physical Android Gradle / iOS Podfile Inspector (`crash.native_inspector`)
- **Primary Use Case**: Scans physical `android/` and `ios/` directory structures, checking `compileSdk 35+` edge-to-edge requirements, Android Manifest permission injection, and CocoaPods build configurations.
- **Anti-Use Case**: Not for inspecting JS-only source files; inspects native mobile project files.
- **Engine**: [`PhysicalNativeInspector`](file:///c:/projects/rn-terrain/packages/scanner/src/physical-native-inspector.ts)
- **CLI Trigger**: `$ rn-terrain doctor:all`
- **MCP Equivalent**: `tcdi_doctor_all`
- **Persona UX**:
  - *Soul*: `📱 Native build settings match Android 15 standard.`
  - *Robot*: `[+] ANDROID_COMPILE_SDK : 35 [EDGE_TO_EDGE]`

### Capability 3.4: Hermes Bytecode Compatibility Verifier (`crash.hermes_bytecode_verifier`)
- **Primary Use Case**: Checks whether generated JavaScript bundles conform to the installed Hermes bytecode specification version and catches unsupported syntax.
- **Anti-Use Case**: Not for V8 or JSC JavaScript runtimes; specific to Hermes engine.
- **Engine**: [`HermesBytecodeVerifier`](file:///c:/projects/rn-terrain/packages/scanner/src/hermes-bytecode-verifier.ts)
- **CLI Trigger**: `$ rn-terrain doctor:hermes`
- **MCP Equivalent**: `tcdi_hermes_verify`
- **Persona UX**:
  - *Soul*: `● Hermes Bytecode: Compatible with Hermes v0.86.`
  - *Robot*: `[PASS] HERMES_BYTECODE_SPEC_VERIFIED`

### Capability 3.5: Hermes Runtime Global & Crash Sentry (`crash.hermes_runtime_sentry`)
- **Primary Use Case**: Detects missing Hermes globals or unhandled ES2024 primitives before running on devices.
- **Anti-Use Case**: Not a replacement for unit tests; catches engine-level missing globals.
- **Engine**: [`HermesSentry`](file:///c:/projects/rn-terrain/packages/scanner/src/hermes-sentry.ts)
- **CLI Trigger**: `$ rn-terrain doctor:hermes`
- **MCP Equivalent**: `tcdi_hermes_verify`
- **Persona UX**:
  - *Soul*: `💡 All required Hermes polyfills are present.`
  - *Robot*: `[+] HERMES_GLOBALS : COMPLETE`

### Capability 3.6: Yoga Layout NaN & Constraint Prover (`crash.yoga_layout_prover`)
- **Primary Use Case**: Simulates Yoga flexbox constraints, detecting division-by-zero, negative margins, and breaking layout engine changes between React Native releases.
- **Anti-Use Case**: Not for CSS color or typography styling; checks layout math.
- **Engine**: [`YogaLayoutProver`](file:///c:/projects/rn-terrain/packages/scanner/src/yoga-layout-prover.ts)
- **CLI Trigger**: `$ rn-terrain doctor:yoga`
- **MCP Equivalent**: `tcdi_yoga_layout_prover`
- **Persona UX**:
  - *Soul*: `📐 Layout constraints proven: Zero NaN risks.`
  - *Robot*: `[PASS] YOGA_FLEXBOX_PROVER: 0 HAZARDS`

---

## 3. Verification & Test Grounding

- **Dependency Doctor Test Suite**: [`packages/scanner/test/dependency-doctor.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/dependency-doctor.test.ts)
- **Nitro Auditor Test Suite**: [`packages/scanner/test/nitro-auditor.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/nitro-auditor.test.ts)
- **Hermes Bytecode Verifier Test Suite**: [`packages/scanner/test/hermes-bytecode-verifier.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/hermes-bytecode-verifier.test.ts)
- **Yoga Layout Prover Test Suite**: [`packages/scanner/test/yoga-layout-prover.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/yoga-layout-prover.test.ts)
