# Capability Spec 08: Ecosystem Radar, OpenEval Intelligence & Swarm Antibodies

> **Developer Lifecycle Moment:** *"Tracking upstream React Native changes, evaluating library vitality, and sharing caught traps"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

Engineering architects and senior developers need forward-looking intelligence across the React Native ecosystem:
- React Native core is actively cutting release candidates (e.g. 0.88-rc) that sever APIs, and the team needs advance warning before upgrading.
- When an AI coding assistant generates a dangerous severed import on Developer A's laptop, Developer B's machine should immediately be immunized against that exact pattern.
- Deciding whether to adopt a third-party library requires knowing its actual maintenance velocity, New Architecture Fabric support, and community vitality rather than vanity GitHub stars.

---

## 2. Granular Capabilities Breakdown

### Capability 8.1: Upstream React Native Core Commit Radar (`radar.upstream_commit_tracker`)
- **Primary Use Case**: Polls upstream `facebook/react-native` and community repositories, detecting breaking commits and API lifecycle transitions weeks before official stable release cuts.
- **Anti-Use Case**: Never block local compilation on remote network radar calls; runs asynchronously.
- **Engine**: [`UpstreamRadar`](file:///c:/projects/rn-terrain/packages/core/src/radar/upstream-radar.ts)
- **CLI Trigger**: `$ rn-terrain radar:sync`
- **MCP Equivalent**: `radar`
- **Persona UX**:
  - *Soul*: `🌐 Upstream Radar Alert: React Native 0.88 is preparing to sever bridge.`
  - *Robot*: `[RADAR_SIGNAL] COMMIT_SHA: a1b2c3d // IMPACT: BRIDGE_SEVERED`

### Capability 8.2: P2P Swarm Antibody Gossip Bus (`radar.swarm_antibody_bus`)
- **Primary Use Case**: Shares caught hallucination signatures and severed API patterns between developer machines and CI nodes in the workspace via local SQLite gossip protocols, providing immediate herd immunity.
- **Anti-Use Case**: Not for public internet distribution; synchronizes within workspace/org peers.
- **Engine**: [`AntibodyGossipBus`](file:///c:/projects/rn-terrain/packages/core/src/swarm/antibody-gossip-bus.ts)
- **CLI Trigger**: `$ rn-terrain swarm:status`
- **MCP Equivalent**: `tcdi_swarm_status`, `tcdi_swarm_antibodies`
- **Persona UX**:
  - *Soul*: `🛡️ Swarm Antibodies: 14 traps active across team machines.`
  - *Robot*: `SWARM_ANTIBODY_BUS: 14 ACTIVE_SIGNALS // PROPAGATED: OK`

### Capability 8.3: OpenEval Multi-Factor Package Vitality Scorer (`radar.openeval_scorer`)
- **Primary Use Case**: Calculates an objective package vitality scorecard combining New Architecture Fabric support, TypeScript definition accuracy, release rhythm, and community maintenance health.
- **Anti-Use Case**: Not for ranking packages by vanity metrics like GitHub stars.
- **Engine**: [`PackageEvaluator`](file:///c:/projects/rn-terrain/packages/openeval-core/src/package-eval.ts) & [`evaluateOffers`](file:///c:/projects/rn-terrain/packages/openeval-core/src/index.ts)
- **CLI Trigger**: `$ rn-terrain openeval <pkg>`
- **MCP Equivalent**: `tcdi_openeval_score`
- **Persona UX**:
  - *Soul*: `📊 react-native-reanimated: 98/100 (Canonical Fabric, Weekly releases)`
  - *Robot*: `OPENEVAL_SCORECARD: 98.4 / 100 [TIER: 1]`

### Capability 8.4: Coding Incident Collector & DPO Exporter (`radar.dpo_incident_exporter`)
- **Primary Use Case**: Converts caught coding incidents and severed AST transformations into paired Direct Preference Optimization (DPO) datasets (`chosen` vs `rejected`), enabling fine-tuning of internal coding models.
- **Anti-Use Case**: Do not export sensitive proprietary business logic in training datasets.
- **Engine**: [`IncidentCollector`](file:///c:/projects/rn-terrain/packages/core/src/learning/incident-collector.ts) & [`DpoExporter`](file:///c:/projects/rn-terrain/packages/core/src/learning/dpo-exporter.ts)
- **CLI Trigger**: `$ rn-terrain learning:export`
- **Persona UX**:
  - *Soul*: `💡 Exported 24 paired incidents for model training.`
  - *Robot*: `DPO_EXPORT_COMPLETE: 24 SAMPLES GENERATED`

### Capability 8.5: Daily Chronology Ingestion Pipeline (`radar.daily_sync_pipeline`)
- **Primary Use Case**: Ingests daily git chronologies and release notes into the offline SQLite database (`CanonicalDatabase`), keeping the local engine grounded with the latest ecosystem releases.
- **Anti-Use Case**: Do not run continuously in loop; run as a scheduled daily sync.
- **Engine**: [`CuratedKnowledgeBridge`](file:///c:/projects/rn-terrain/packages/core/src/ingestion/curated-bridge.ts) & [`RepoDirectorySyncer`](file:///c:/projects/rn-terrain/packages/core/src/ingestion/repo-directory-syncer.ts)
- **CLI Trigger**: `$ rn-terrain sync:daily`
- **MCP Equivalent**: `tcdi_sync_directory`
- **Persona UX**:
  - *Soul*: `⚡ Offline knowledge database updated with latest releases.`
  - *Robot*: `DAILY_CHRONOLOGY_SYNC: COMPLETED`

---

## 3. Verification & Test Grounding

- **Upstream Radar Test Suite**: [`packages/core/test/upstream-radar.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/upstream-radar.test.ts)
- **Antibody Gossip Bus Test Suite**: [`packages/core/test/antibody-gossip-bus.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/antibody-gossip-bus.test.ts)
- **OpenEval Test Suite**: [`packages/openeval-core/test/package-eval.test.ts`](file:///c:/projects/rn-terrain/packages/openeval-core/test/package-eval.test.ts)
- **Learning & DPO Test Suite**: [`packages/core/test/learning.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/learning.test.ts)
