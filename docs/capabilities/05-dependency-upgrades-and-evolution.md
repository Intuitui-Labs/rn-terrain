# Capability Spec 05: Dependency Evolution, Smart Upgrades & Codemods

> **Developer Lifecycle Moment:** *"Upgrading React Native / Expo SDK without breaking 15 native packages"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

Upgrading a React Native application (e.g. from 0.74 to 0.86, or Expo SDK 51 to 57) is historically one of the most perilous operations in mobile development:
- Bumping React Native breaks 5 native dependencies whose C++ peer boundaries do not match.
- Developers run `pnpm install` or `npm install` and are flooded with 50 lines of peer dependency collision errors.
- Code contains hundreds of deprecated API usages (e.g. legacy `import { Animated } from 'react-native'` or Reanimated v2 syntax) that crash at runtime in the upgraded version.
- Upcoming React Native 1.0 will completely sever the legacy Paper Bridge and `NativeModules`.

---

## 2. Granular Capabilities Breakdown

### Capability 5.1: 32-Way Cross-Dependency Peer Matrix Solver (`upgrade.peer_constraint_solver`)
- **Primary Use Case**: Evaluates all 32 cross-dependency peer collisions (React Native, Reanimated, Gesture Handler, Screens, Nitro, Worklets, Skia) against known breaking boundaries before modifying `package.json`, calculating a mutually compatible target version set.
- **Anti-Use Case**: Not for non-React Native packages; evaluates native mobile peer matrix.
- **Engine**: [`SmartUpgrader`](file:///c:/projects/rn-terrain/packages/core/src/upgrades/smart-upgrader.ts)
- **CLI Trigger**: `$ rn-terrain upgrade`
- **MCP Equivalent**: `tcdi_pathfinder_jump`
- **Persona UX**:
  - *Soul*: `🚀 Coordinated Upgrade Plan calculated with zero peer conflicts!`
  - *Robot*: `[CALC_UPGRADE_MATRIX] SATISFIABLE: 32 NODES EVALUATED`

### Capability 5.2: PNPM Catalog & Monorepo Harmonizer (`upgrade.catalog_harmonizer`)
- **Primary Use Case**: Inspects monorepo `pnpm-workspace.yaml` and `catalog:` configurations, aligning package versions across all workspace apps to eliminate duplicate runtime bundles.
- **Anti-Use Case**: Not needed in single standalone app repositories.
- **Engine**: [`CatalogHarmonizer`](file:///c:/projects/rn-terrain/packages/core/src/upgrades/catalog-harmonizer.ts)
- **CLI Trigger**: `$ rn-terrain catalog:sync`
- **Persona UX**:
  - *Soul*: `📦 Harmonized catalog: 3 apps aligned to same version.`
  - *Robot*: `[PASS] CATALOG_HARMONIZATION_COMPLETE`

### Capability 5.3: Automated AST Codemod Engine (`upgrade.ast_codemod_engine`)
- **Primary Use Case**: Performs precision AST rewrites on codebase source files, upgrading severed imports, replacing deprecated hooks with modern counterparts, and cleaning up legacy bridge calls.
- **Anti-Use Case**: Never execute codemods on a dirty uncommitted git working tree; always inspect git diffs.
- **Engine**: [`CodemodEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/codemod-engine.ts)
- **CLI Trigger**: `$ rn-terrain codemod [path]`
- **Persona UX**:
  - *Soul*: `✨ 3 files safely upgraded to modern Reanimated syntax!`
  - *Robot*: `[CODEMOD_APPLIED] FILES_MUTATED: 3`

### Capability 5.4: React Native 1.0 Paper Bridge Severance Auditor (`upgrade.v1_bridge_auditor`)
- **Primary Use Case**: Audits the entire codebase for legacy synchronous `NativeModules` calls and bridge event listeners that will be permanently removed in React Native 1.0.
- **Anti-Use Case**: Not for checking general JS state bugs; audits legacy bridge retirement readiness.
- **Engine**: CLI & MCP Bridge Checker in `rn-terrain`
- **CLI Trigger**: `$ rn-terrain v1-check`
- **MCP Equivalent**: `tcdi_v1_check`
- **Persona UX**:
  - *Soul*: `🎉 V1 Ready! Zero deprecated Paper Bridge calls found.`
  - *Robot*: `[PASS] V1_READINESS_AUDIT : ZERO_BRIDGE_CALLS`

---

## 3. Verification & Test Grounding

- **Smart Upgrader Test Suite**: [`packages/core/test/smart-upgrader.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/smart-upgrader.test.ts)
- **Codemod Engine Test Suite**: [`packages/scanner/test/codemod-engine.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/codemod-engine.test.ts)
- **Bitemporal Gate Test Suite**: [`packages/core/test/dogfood-verification.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/dogfood-verification.test.ts)
