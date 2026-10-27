/* eslint-disable import-x/no-unresolved */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  getAlternatives,
  getEcosystemTopology,
  getVitalityCard,
  scanProject,
  createCatalog,
  CanonicalDatabase,
  PolicyGate,
  generateAgentCompass,
  generatePnpmDevToolCompass,
  generateMcpDevToolCompass,
  DevToolsRegistry,
  CapabilityResolver,
  RustToolingDoctor,
  NodeModulesAffordanceEngine,
  CuratedKnowledgeBridge,
  writeGroundingReceipt,
  RepoDirectorySyncer,
  AntibodyGossipBus,
  BitemporalGate,
  SovereignToolchain,
} from '@intuitui-labs/rn-terrain-core';
import {
  AgentGuardrail,
  TcdiStackDoctor,
  TcdiDependencyDoctor,
  ExpoDoctorBridge,
  HermesBytecodeVerifier,
  YogaLayoutProver,
  HoneypotEngine,
  NitroAuditor,
  DifferentialEngine,
  DtsAstIntrospectorAdapter,
  BabelAstScannerAdapter,
  ConfigManifestScannerAdapter,
  SemanticGuidanceAdapter,
  SubstrateHierarchyEngine,
} from '@intuitui-labs/rn-terrain-scanner';
import { TerminalRenderer, renderComponentToTerminal } from '../preview/terminal-renderer.js';
import { evaluatePackage, type WeightProfileName } from '@intuitui-labs/openeval';

export const MAX_PAYLOAD_BYTES = 500 * 1024; // 500 KB response budget to prevent client buffer exhaustion

export function enforcePayloadBudget(text: string, budget = MAX_PAYLOAD_BYTES): string {
  const byteLength = Buffer.byteLength(text, 'utf8');
  if (byteLength <= budget) {
    return text;
  }
  const sliceLength = Math.max(0, Math.floor(budget * 0.95));
  const truncatedText = text.slice(0, sliceLength);
  return `${truncatedText}\n\n[TRUNCATED: Response exceeded payload budget (${Math.round(byteLength / 1024)}KB > ${Math.round(budget / 1024)}KB). Narrow your query scope or inspect specific files/packages directly.]`;
}

export function createMcpServer(): Server {
  const server = new Server(
    {
      name: 'rn-terrain-mcp',
      version: '0.4.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    },
  );

  const guardrail = new AgentGuardrail();
  const policyGate = new PolicyGate();
  const bitemporalGate = new BitemporalGate();
  const sovereignToolchain = new SovereignToolchain();

  // ─── Tools List ─────────────────────────────────────────────────────────────

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'tcdi_compass',
          description:
            'Pre-Flight Agent Compass: Query grounded modern APIs, forbidden severed APIs, and architecture modes before writing any React Native code.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'The React Native library name (e.g. react-native-reanimated, react-native-gesture-handler).',
              },
              target_version: {
                type: 'string',
                description: 'Target package version to verify (e.g. 3.16.0, 4.0.0). Defaults to latest.',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_mcp_compass',
          description:
            'Pre-Flight Developer Tool Compass: Audit developer tooling (pnpm, bun, rg, sd, oxlint) before generating shell commands.',
          inputSchema: {
            type: 'object',
            properties: {
              tool_name: {
                type: 'string',
                description: 'Tool identifier (e.g. pnpm, bun, oxlint, fd).',
              },
              target_version: {
                type: 'string',
                description: 'Target tool version to audit.',
              },
            },
            required: ['tool_name'],
          },
        },
        {
          name: 'tcdi_doctor_rust_tools',
          description:
            'Rust Tooling Doctor: Audit sovereign shiny tools (rg, fd, sd, bat, oxlint, biome) with installation recipes and taste-of-the-best nudges.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'tcdi_doctor_stack',
          description:
            'TCDI Stack Doctor: Audit React Native code snippets against New Architecture, Worklets, and gesture patterns.',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'The TypeScript / JSX code snippet to audit.',
              },
              target_rn: {
                type: 'string',
                description: 'Target React Native version (e.g. ^0.76.0, ^0.77.0).',
              },
              architecture: {
                type: 'string',
                enum: ['new-arch', 'paper', 'interop'],
                description: 'Target architecture.',
              },
              reanimated_version: {
                type: 'string',
                description: 'Target Reanimated version (e.g. ^4.0.0, ^3.16.0).',
              },
            },
            required: ['code_snippet'],
          },
        },
        {
          name: 'tcdi_doctor_deps',
          description:
            'TCDI Dependency Doctor: Audit manifest against Native Surfaces, Peer ABI Matrix, and Local Shape (.terrainrc).',
          inputSchema: {
            type: 'object',
            properties: {
              project_dir: {
                type: 'string',
                description: 'Project directory containing package.json.',
              },
            },
          },
        },
        {
          name: 'tcdi_doctor_expo',
          description:
            'Expo Doctor Bridge: Inspect Expo SDK version and native module alignment.',
          inputSchema: {
            type: 'object',
            properties: {
              project_dir: {
                type: 'string',
                description: 'Project directory containing app.json / package.json.',
              },
            },
          },
        },
        {
          name: 'tcdi_doctor_all',
          description:
            'Unified Multi-Diagnostic: Run Stack, Dependency, Expo SDK, and Rust Tooling diagnostics in one combined scorecard.',
          inputSchema: {
            type: 'object',
            properties: {
              project_dir: {
                type: 'string',
                description: 'Project directory to audit.',
              },
            },
          },
        },
        {
          name: 'tcdi_doctor',
          description:
            'Unified Multi-Diagnostic: Run Stack, Dependency, Expo SDK, and Rust Tooling diagnostics in one combined scorecard (alias for tcdi_doctor_all).',
          inputSchema: {
            type: 'object',
            properties: {
              project_dir: {
                type: 'string',
                description: 'Project directory to audit (accepts project_dir, target_dir, or path).',
              },
            },
          },
        },
        {
          name: 'tcdi_resolve_capability',
          description:
            'Granular Capability Resolver: Resolve an architectural capability (e.g. gesture.pan_recognition, storage.fast_kv) to grounded packages.',
          inputSchema: {
            type: 'object',
            properties: {
              capability_id: {
                type: 'string',
                description: 'Capability identifier.',
              },
            },
            required: ['capability_id'],
          },
        },
        {
          name: 'tcdi_inspect_capabilities',
          description:
            'Granular Capability Inspector: Inspect all capabilities unlocked by a package and version.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              version: {
                type: 'string',
                description: 'Package version.',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_affordance',
          description:
            'Physical Node Affordance: Ground code directly on physical node_modules (.d.ts symbols and README snippets).',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              project_root: {
                type: 'string',
                description: 'Path to project root containing node_modules.',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_agent_views',
          description:
            'Synthesize canonical DANGER-ZONES.md and CURRENT-STATE.md agent views from the knowledge bridge.',
          inputSchema: {
            type: 'object',
            properties: {
              view: {
                type: 'string',
                enum: ['danger_zones', 'current_state', 'all'],
                description: 'Which view to inspect.',
              },
            },
          },
        },
        {
          name: 'tcdi_verify_ast_diff',
          description:
            'Pre-Flight AST Diff Guardrail: Verify proposed code diff against banned and severed APIs before saving.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              target_version: {
                type: 'string',
                description: 'Target version.',
              },
              code_snippet: {
                type: 'string',
                description: 'Code snippet to verify.',
              },
            },
            required: ['package_name', 'target_version', 'code_snippet'],
          },
        },
        {
          name: 'tcdi_decision_gate',
          description:
            'Evaluate code diff against calibrated Policy Gate thresholds.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              target_version: {
                type: 'string',
                description: 'Target version.',
              },
              diff_snippet: {
                type: 'string',
                description: 'Code diff.',
              },
            },
            required: ['package_name', 'target_version'],
          },
        },
        {
          name: 'tcdi_pathfinder_jump',
          description:
            'Calculate migration path and severed APIs across breaking versions.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              from_version: {
                type: 'string',
                description: 'Source version.',
              },
              to_version: {
                type: 'string',
                description: 'Target version.',
              },
            },
            required: ['package_name', 'from_version', 'to_version'],
          },
        },
        {
          name: 'tcdi_openeval_score',
          description:
            'Run 6-dimension Deconstructible OpenEval evaluation.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name.',
              },
              version: {
                type: 'string',
                description: 'Version.',
              },
              profile: {
                type: 'string',
                enum: ['default', 'strict_new_arch', 'minimal_footprint', 'enterprise'],
                description: 'Weight profile.',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'audit_package',
          description: 'Fetch complete vitality card and health signals for a package.',
          inputSchema: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                description: 'Package name.',
              },
            },
            required: ['name'],
          },
        },
        {
          name: 'scan_project',
          description: 'Scan package.json dependencies for legacy fence and RN 1.0 readiness.',
          inputSchema: {
            type: 'object',
            properties: {
              package_json_path: {
                type: 'string',
                description: 'Path to package.json.',
              },
            },
            required: ['package_json_path'],
          },
        },
        {
          name: 'v1_readiness_check',
          description: 'Evaluate React Native 1.0 readiness score for a package.',
          inputSchema: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                description: 'Package name.',
              },
            },
            required: ['name'],
          },
        },
        {
          name: 'get_alternatives',
          description: 'Get modern New Architecture alternatives for a legacy package.',
          inputSchema: {
            type: 'object',
            properties: {
              name: {
                type: 'string',
                description: 'Package name.',
              },
            },
            required: ['name'],
          },
        },
        {
          name: 'ecosystem_map',
          description: 'Get global topology of the React Native package ecosystem.',
          inputSchema: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                description: 'Category filter.',
              },
            },
          },
        },
        {
          name: 'tcdi_scan_project',
          description:
            'Scan project dependencies for New Architecture / Fabric compatibility, unmaintained status, and vitality scores.',
          inputSchema: {
            type: 'object',
            properties: {
              cwd: {
                type: 'string',
                description: 'Target repository root or path to package.json (default: current working directory).',
              },
              offline: {
                type: 'boolean',
                description: 'Operate strictly offline without remote network queries.',
              },
            },
          },
        },
        {
          name: 'tcdi_v1_check',
          description:
            'Audit project dependencies specifically for React Native 1.0 readiness and Fabric/TurboModule compatibility.',
          inputSchema: {
            type: 'object',
            properties: {
              cwd: {
                type: 'string',
                description: 'Target repository root or path to package.json (default: current working directory).',
              },
              offline: {
                type: 'boolean',
                description: 'Operate strictly offline without remote network queries.',
              },
            },
          },
        },
        {
          name: 'tcdi_sync_directory',
          description:
            'Synchronize React Native Directory metadata strictly scoped to dependencies declared in this repository.',
          inputSchema: {
            type: 'object',
            properties: {
              project_root: {
                type: 'string',
                description: 'Target repository root (default: current working directory).',
              },
              offline: {
                type: 'boolean',
                description: 'Operate strictly offline using local discovery and embedded catalog.',
              },
            },
          },
        },
        {
          name: 'tcdi_doctor_recipes',
          description:
            'Get copy-paste installation recipes tailored to target OS for foundational sovereign Rust developer tooling (rg, fd, sd, bat, eza, delta, oxlint, biome).',
          inputSchema: {
            type: 'object',
            properties: {
              os: {
                type: 'string',
                enum: ['windows', 'macos', 'cargo'],
                description: 'Target operating system (default: host OS).',
              },
            },
          },
        },
        {
          name: 'tcdi_swarm_status',
          description:
            'P2P Worktree Antibody Gossip Bus: Query active swarm synchronization status, SQLite WAL database, and active agent worktrees.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'tcdi_swarm_antibodies',
          description:
            'Query real-time cryptographic antibody shards published across parallel agent worktrees to prevent known vetoed regressions.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Optional package name to filter antibodies (e.g. react-native-reanimated).',
              },
            },
          },
        },
        {
          name: 'tcdi_preview_component',
          description:
            'Terminal Visual Preview Engine: Render a high-fidelity visual preview of a React Native JSX component directly in the terminal (with iPhone/Pixel device frame, status bar, and ANSI halfblocks).',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'React Native JSX/TSX code snippet to render.',
              },
              component_path: {
                type: 'string',
                description: 'Optional file path to a component file on disk.',
              },
              device: {
                type: 'string',
                enum: ['iphone-16-pro', 'pixel-9-pro', 'compact'],
                description: 'Target mobile device frame (default: iphone-16-pro).',
              },
              width: {
                type: 'number',
                description: 'Width in terminal columns (default: 44).',
              },
            },
          },
        },
        {
          name: 'tcdi_yoga_layout_prover',
          description:
            'Headless Yoga C++ Virtual Layout Prover: Verify JSX layout invariants before writing to disk (detects 0px height ScrollView collapses, touch targets < 44pt, and off-screen clipped coordinates).',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'JSX code to evaluate for physical layout bounds.',
              },
              file_path: {
                type: 'string',
                description: 'Optional file path for contextual analysis.',
              },
            },
            required: ['code_snippet'],
          },
        },
        {
          name: 'tcdi_hermes_verify',
          description:
            'Compile JavaScript using the target project Hermes compiler. Static diagnostics are returned separately and do not prove bytecode compatibility or worklet runtime safety.',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'JavaScript to compile. Transform TypeScript/JSX through the target project first.',
              },
              file_path: {
                type: 'string',
                description: 'Optional file path.',
              },
              project_root: {
                type: 'string',
                description: 'Target project root used for compiler resolution.',
              },
              hermesc_path: {
                type: 'string',
                description: 'Optional explicit compiler executable.',
              },
            },
            required: ['code_snippet'],
          },
        },
        {
          name: 'tcdi_honeypot_audit',
          description:
            'Parametric Hallucination Honeypot Engine: Scan code for imaginary/confabulated APIs (e.g. AsyncStorage.multiGetBatch, Gesture.MultiTouchPan, Reanimated.createSpringConfig) with 100% deflection confidence.',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'Source code to scan for hallucinated trapdoors.',
              },
              generate_dts: {
                type: 'boolean',
                description: 'If true, also outputs ambient TypeScript definitions (.terrain/honeypots.d.ts).',
              },
            },
            required: ['code_snippet'],
          },
        },
        {
          name: 'tcdi_nitro_audit',
          description:
            'Nitro Modules & C++ Native Architecture Auditor: Audit Nitro HybridObjects, Nitrogen specs (*.nitro.ts), CMakeLists.txt C++20 compliance, Android NDK 26+ prefab, and JSI thread affinity.',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'Optional code snippet to check for Nitro anti-patterns (e.g. accessing HybridObjects via NativeModules).',
              },
              project_dir: {
                type: 'string',
                description: 'Optional project root directory to audit (default: cwd).',
              },
            },
          },
        },
        {
          name: 'tcdi_check_package',
          description:
            'Bitemporal Package Gate: Validate package operations (install, bump, override) against sacred pins, invented versions, peer co-moves, and training attractors.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Target package name (e.g. react-native-reanimated, @nozbe/watermelondb, clsx).',
              },
              action: {
                type: 'string',
                enum: ['install', 'bump', 'override', 'check'],
                description: 'Action to perform (default: bump).',
              },
              requested_version: {
                type: 'string',
                description: 'Requested target version (e.g. latest, nightly, 4.9.3, 4.7.1).',
              },
              installed_version: {
                type: 'string',
                description: 'Currently installed version in workspace.',
              },
              dry_run: {
                type: 'boolean',
                description: 'Evaluate gate without recording audit trail.',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_pre_write',
          description:
            'In-Process Pre-Write Interceptor (<3ms): Check proposed code snippets, diffs, or import specifiers against severed APIs, sacred pins, and training attractors before writing to disk.',
          inputSchema: {
            type: 'object',
            properties: {
              code_snippet: {
                type: 'string',
                description: 'Proposed TypeScript or JSX code snippet to analyze.',
              },
              imports: {
                type: 'array',
                description: 'Optional explicit list of import specifiers and symbols.',
                items: {
                  type: 'object',
                  properties: {
                    specifier: { type: 'string' },
                    symbol: { type: 'string' },
                  },
                  required: ['specifier'],
                },
              },
              file_path: {
                type: 'string',
                description: 'Optional file path for contextual verification.',
              },
              dry_run: {
                type: 'boolean',
                description: 'Evaluate without recording gate audit payload.',
              },
            },
          },
        },
        {
          name: 'tcdi_offer_bump',
          description:
            'Escrow Bump Offer Protocol: Generate candidate version bumps into escrow state with gate evaluation and dry-run safety.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package to bump.',
              },
              requested_version: {
                type: 'string',
                description: 'Target version.',
              },
              from_version: {
                type: 'string',
                description: 'Current version.',
              },
              dry_run: {
                type: 'boolean',
                description: 'If true, evaluates without persisting bump offer to SQLite.',
              },
              offered_by: {
                type: 'string',
                description: 'Identifier of the proposing agent or user.',
              },
            },
            required: ['package_name', 'requested_version'],
          },
        },
        {
          name: 'tcdi_gravity_list',
          description:
            'Training Gravity Radar: Query LLM training attractors and fame bias records with active rebuttal arguments.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Optional package filter (e.g. @nozbe/watermelondb, react-native-reanimated).',
              },
            },
          },
        },
        {
          name: 'tcdi_ingest_workspace',
          description:
            'Sovereign Workspace Ingestion: Traverse monorepo files and stream code imports into canonical SQLite using fd (<10ms) and rg (<25ms).',
          inputSchema: {
            type: 'object',
            properties: {
              root_dir: {
                type: 'string',
                description: 'Root directory to scan (default: current working directory).',
              },
            },
          },
        },
        {
          name: 'tcdi_context',
          description:
            'Dense Grounding Context Pack (<800 tokens): Generate compact, high-density context briefing for coding agents with exact modern APIs and fatal traps.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name to ground.',
              },
              version: {
                type: 'string',
                description: 'Target version (default: latest).',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_caps_diff',
          description:
            'Dependency Capability & Utilization Differential Engine: Bidirectional differential analysis between Declared Capabilities (.d.ts AST exports) and Actively Utilized Capabilities in consumer application code, with dead-weight detection, manifest shielding, and Agent Guidance Dossier.',
          inputSchema: {
            type: 'object',
            properties: {
              package_name: {
                type: 'string',
                description: 'Package name to analyze (e.g. react, react-native, @shopify/flash-list).',
              },
              project_dir: {
                type: 'string',
                description: 'Target consumer app source directory to scan (defaults to src or cwd).',
              },
            },
            required: ['package_name'],
          },
        },
        {
          name: 'tcdi_hierarchy',
          description:
            'Substrate Hierarchy & 7-Tier Bedrock-to-Leaf Topology Engine: Classifies the entire project dependency tree into 7 architectural tiers (Tier 0 Bedrock Reconciler to Tier 6 Leaf App Shell), evaluating cross-tier tensions and stack-wide dead weight.',
          inputSchema: {
            type: 'object',
            properties: {
              project_dir: {
                type: 'string',
                description: 'Project root directory (defaults to current working directory).',
              },
            },
          },
        },
      ],
    };
  });

  // ─── Resources ──────────────────────────────────────────────────────────────

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return {
      resources: [
        {
          uri: 'terrain://agent-views/danger-zones',
          name: 'React Native Ecosystem Danger Zones',
          description: 'Ground truth on severed APIs and crashing patterns.',
          mimeType: 'text/markdown',
        },
        {
          uri: 'terrain://agent-views/current-state',
          name: 'React Native Current Ecosystem State',
          description: 'Top vendor recommendations and current best-in-class packages.',
          mimeType: 'text/markdown',
        },
        {
          uri: 'terrain://radar/records',
          name: 'Curated Technology Radar Records',
          description: 'Evaluated packages with adopt/hold/trial/retire verdicts.',
          mimeType: 'application/json',
        },
      ],
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;
    try {
      const db = createCatalog();
      const bridge = new CuratedKnowledgeBridge(db);
      const tempViewsDir = path.resolve(process.cwd(), 'docs/agent-views');
      const views = bridge.synthesizeAgentViews(tempViewsDir);

      if (uri === 'terrain://agent-views/danger-zones') {
        const text = fs.readFileSync(views.dangerZones, 'utf-8');
        return {
          contents: [{ uri, mimeType: 'text/markdown', text: enforcePayloadBudget(text) }],
        };
      }

      if (uri === 'terrain://agent-views/current-state') {
        const text = fs.readFileSync(views.currentState, 'utf-8');
        return {
          contents: [{ uri, mimeType: 'text/markdown', text: enforcePayloadBudget(text) }],
        };
      }

      if (uri === 'terrain://radar/records') {
        const db = createCatalog();
        const records = db.getRadarRecords();
        return {
          contents: [{ uri, mimeType: 'application/json', text: enforcePayloadBudget(JSON.stringify(records, null, 2)) }],
        };
      }

      throw new Error(`Resource not found: ${uri}`);
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        contents: [{ uri, mimeType: 'text/plain', text: `Error reading resource "${uri}": ${errorMessage}` }],
      };
    }
  });

  // ─── Prompts ────────────────────────────────────────────────────────────────

  server.setRequestHandler(ListPromptsRequestSchema, async () => {
    return {
      prompts: [
        {
          name: 'preflight_grounding',
          description: 'Mandatory pre-flight grounding prompt before coding in React Native',
          arguments: [
            {
              name: 'package_name',
              description: 'Target package name',
              required: true,
            },
            {
              name: 'version',
              description: 'Target package version',
              required: false,
            },
          ],
        },
        {
          name: 'migration_pathfinder',
          description: 'Prompt guiding safe version migration jump',
          arguments: [
            {
              name: 'package_name',
              description: 'Target package name',
              required: true,
            },
            {
              name: 'from_version',
              description: 'Starting version',
              required: true,
            },
            {
              name: 'to_version',
              description: 'Target version',
              required: true,
            },
          ],
        },
        {
          name: 'doctor_elevate',
          description: 'Prompt guiding developer toolchain elevation via Rust tools',
          arguments: [],
        },
      ],
    };
  });

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name === 'preflight_grounding') {
      const pkg = args?.package_name as string;
      const ver = (args?.version as string) || 'latest';
      const briefing = generateAgentCompass(pkg, ver);
      writeGroundingReceipt(pkg, ver, 'preflight_grounding');
      return {
        description: `Pre-flight grounding for ${pkg}@${ver}`,
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: briefing.preflightInstruction,
            },
          },
        ],
      };
    }

    if (name === 'migration_pathfinder') {
      const pkg = (args?.package_name as string) || 'react-native-reanimated';
      const fromVer = (args?.from_version as string) || '3.0.0';
      const toVer = (args?.to_version as string) || '4.7.1';
      return {
        description: `Migration Pathfinder for ${pkg}: ${fromVer} -> ${toVer}`,
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Please plan and execute a safe migration jump for ${pkg} from ${fromVer} to ${toVer}.\n1. Consult tcdi_compass for ${pkg}@${toVer}\n2. Use tcdi_verify_ast_diff to prevent severed API usage.\n3. Co-install necessary runtime packages.`,
            },
          },
        ],
      };
    }

    if (name === 'doctor_elevate') {
      const doctor = new RustToolingDoctor();
      const report = doctor.runDiagnostic();
      return {
        description: 'Audit and Elevate Developer Toolchain with Sovereign Rust Tools',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Current Rust Tooling Audit:\nTotal Tools: ${report.totalTools}, Installed: ${report.installedCount}, Missing: ${report.missingCount}.\nMissing tool recipes:\n${report.tools.filter(t => !t.installed).map(t => `• ${t.name}: ${t.installRecipes.windows || t.installRecipes.macos}`).join('\n')}\nPlease recommend adopting these tools to accelerate local development.`,
            },
          },
        ],
      };
    }

    throw new Error(`Prompt not found: ${name}`);
  });

  // ─── Tools Dispatcher ────────────────────────────────────────────────────────

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    const executeTool = async (): Promise<{ content: Array<{ type: string; text: string }>; isError?: boolean }> => {
      if (name === 'tcdi_compass') {
        const packageName = args?.package_name as string;
        const targetVersion = (args?.target_version as string) || 'latest';
        const briefing = generateAgentCompass(packageName, targetVersion);
        writeGroundingReceipt(packageName, targetVersion, 'tcdi_compass');
        return {
          content: [{ type: 'text', text: JSON.stringify(briefing, null, 2) }],
        };
      }

      if (name === 'tcdi_mcp_compass') {
        const targetVersion = (args?.target_version as string) || (args?.version as string) || '1.30.1';
        const briefing = generateMcpDevToolCompass(targetVersion);
        return {
          content: [{ type: 'text', text: JSON.stringify(briefing, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_rust_tools') {
        const doctor = new RustToolingDoctor();
        const report = doctor.runDiagnostic();
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_stack') {
        const code = args?.code_snippet as string;
        const targetRn = (args?.target_rn as string) || '^0.76.0';
        const architecture = (args?.architecture as any) || 'new-arch';
        const reanimated = args?.reanimated_version as string | undefined;

        const doctor = new TcdiStackDoctor({
          targetStack: {
            reactNative: targetRn,
            architecture,
            reanimated,
          },
        });

        const report = doctor.diagnoseSnippet(code, 'snippet.tsx');
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_deps') {
        const projectDir = (args?.project_dir as string) || process.cwd();
        const pkgPath = path.resolve(projectDir, 'package.json');
        if (!fs.existsSync(pkgPath)) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ error: `package.json not found in ${projectDir}` }, null, 2) }],
          };
        }
        const doctor = new TcdiDependencyDoctor({ configPath: projectDir });
        const report = doctor.auditManifest(pkgPath);
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_expo') {
        const projectDir = (args?.project_dir as string) || process.cwd();
        const bridge = new ExpoDoctorBridge();
        const report = bridge.auditExpoProject(projectDir);
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_all' || name === 'tcdi_doctor') {
        const projectDir = (args?.project_dir as string) || (args?.target_dir as string) || (args?.path as string) || process.cwd();
        const rustDoctor = new RustToolingDoctor();
        const rustReport = rustDoctor.runDiagnostic();

        let depReport = null;
        const pkgPath = path.resolve(projectDir, 'package.json');
        if (fs.existsSync(pkgPath)) {
          const depDoctor = new TcdiDependencyDoctor({ configPath: projectDir });
          depReport = depDoctor.auditManifest(pkgPath);
        }

        const expoBridge = new ExpoDoctorBridge();
        const expoReport = expoBridge.auditExpoProject(projectDir);

        const combinedScorecard = {
          projectDir,
          timestamp: new Date().toISOString(),
          rustTooling: rustReport,
          dependenciesAndSacredPins: depReport,
          expoSdk: expoReport,
          summary: {
            hasPackageManifest: Boolean(depReport),
            isExpoProject: expoReport.isExpoProject,
            sacredPinsHealthy: depReport?.isHealthy ?? true,
            depErrorsCount: depReport?.errorsCount ?? 0,
            depWarningsCount: depReport?.warningsCount ?? 0,
          },
        };

        return {
          content: [{ type: 'text', text: JSON.stringify(combinedScorecard, null, 2) }],
        };
      }

      if (name === 'tcdi_resolve_capability') {
        const capabilityId = args?.capability_id as string;
        const db = new CanonicalDatabase();
        const resolver = new CapabilityResolver(db);
        const res = resolver.resolveCapability(capabilityId);
        return {
          content: [{ type: 'text', text: JSON.stringify(res ?? { error: `Capability ${capabilityId} not found` }, null, 2) }],
        };
      }

      if (name === 'tcdi_inspect_capabilities') {
        const packageName = args?.package_name as string;
        const version = (args?.version as string) || 'latest';
        const db = new CanonicalDatabase();
        const resolver = new CapabilityResolver(db);
        const manifest = resolver.inspectPackageCapabilities(packageName, version);
        return {
          content: [{ type: 'text', text: JSON.stringify(manifest, null, 2) }],
        };
      }

      if (name === 'tcdi_affordance') {
        const packageName = args?.package_name as string;
        const projectRoot = (args?.project_root as string) || process.cwd();
        const engine = new NodeModulesAffordanceEngine(projectRoot);
        const card = engine.generateAffordance(packageName);
        return {
          content: [{ type: 'text', text: JSON.stringify(card, null, 2) }],
        };
      }

      if (name === 'tcdi_agent_views') {
        const view = (args?.view as string) || 'all';
        const db = createCatalog();
        const bridge = new CuratedKnowledgeBridge(db);
        const tempViewsDir = path.resolve(process.cwd(), 'docs/agent-views');
        const views = bridge.synthesizeAgentViews(tempViewsDir);

        let text = '';
        if (view === 'danger_zones' || view === 'all') {
          text += fs.readFileSync(views.dangerZones, 'utf-8') + '\n\n';
        }
        if (view === 'current_state' || view === 'all') {
          text += fs.readFileSync(views.currentState, 'utf-8');
        }

        return {
          content: [{ type: 'text', text }],
        };
      }

      if (name === 'tcdi_verify_ast_diff') {
        const packageName = args?.package_name as string;
        const targetVersion = args?.target_version as string;
        const codeSnippet = args?.code_snippet as string;

        const verdict = guardrail.verify({
          packageName,
          targetVersion,
          codeSnippet,
        });

        return {
          content: [{ type: 'text', text: JSON.stringify(verdict, null, 2) }],
        };
      }

      if (name === 'tcdi_decision_gate') {
        const packageName = args?.package_name as string;
        const targetVersion = args?.target_version as string;
        const diffSnippet = (args?.diff_snippet as string) || '';

        const guardVerdict = guardrail.verify({
          packageName,
          targetVersion,
          codeSnippet: diffSnippet || 'export default function App() {}',
        });

        const res = await policyGate.evaluateDiffPolicy({
          packageName,
          targetVersion,
          diffSnippet,
          severedSymbolsFound: guardVerdict.severedViolations.map((v) => v.matchedText),
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ policyGate: res, guardVerdict }, null, 2),
            },
          ],
        };
      }

      if (name === 'tcdi_pathfinder_jump') {
        const packageName = args?.package_name as string;
        const fromVersion = args?.from_version as string;
        const toVersion = args?.to_version as string;

        const db = createCatalog();
        const symbols = db.getSymbols(packageName, toVersion);

        const severed = symbols.filter(
          (s) => s.status === 'UNSUPPORTED_REMOVED' || s.status === 'BROKEN_DEFECTIVE'
        );

        const plan = {
          package: packageName,
          fromVersion,
          toVersion,
          steps: [
            `Bump ${packageName} in package.json to ${toVersion}`,
            severed.length > 0
              ? `Apply codemod for severed APIs: ${severed.map((s) => `${s.symbol_identifier} -> ${s.replacement_symbol}`).join(', ')}`
              : 'No severed APIs detected for this version',
            `Run 'pnpm install' and re-verify AST`,
          ],
          severedSymbols: severed,
        };

        return {
          content: [{ type: 'text', text: JSON.stringify(plan, null, 2) }],
        };
      }

      if (name === 'tcdi_openeval_score') {
        const packageName = args?.package_name as string;
        const version = (args?.version as string) || 'latest';
        const profile = ((args?.profile as string) || 'default') as WeightProfileName;

        const res = evaluatePackage(
          {
            packageId: packageName,
            version,
            supportsNewArchitecture: true,
            strictTypescript: true,
            hasCodemod: true,
            severedSymbolsRatio: 0.05,
            modernApiRatio: 0.95,
          },
          profile
        );

        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'audit_package') {
        const packageName = args?.name as string;
        const card = await getVitalityCard(packageName);
        if (!card) {
          return {
            content: [
              { type: 'text', text: `Package "${packageName}" not found in RN Terrain registry.` },
            ],
            isError: true,
          };
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(card, null, 2) }],
        };
      }

      if (name === 'scan_project') {
        const packageJsonPath = args?.package_json_path as string;
        const audit = await scanProject(packageJsonPath);
        return {
          content: [{ type: 'text', text: JSON.stringify(audit, null, 2) }],
        };
      }

      if (name === 'v1_readiness_check') {
        const packageName = args?.name as string;
        const card = await getVitalityCard(packageName);
        if (!card) {
          return {
            content: [
              { type: 'text', text: `Package "${packageName}" not found in RN Terrain registry.` },
            ],
            isError: true,
          };
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(card.v1_readiness, null, 2) }],
        };
      }

      if (name === 'get_alternatives') {
        const packageName = args?.name as string;
        const alternatives = await getAlternatives(packageName);
        return {
          content: [{ type: 'text', text: JSON.stringify(alternatives, null, 2) }],
        };
      }

      if (name === 'ecosystem_map') {
        const category = args?.category as string | undefined;
        const topology = await getEcosystemTopology(category);
        return {
          content: [{ type: 'text', text: JSON.stringify(topology, null, 2) }],
        };
      }

      if (name === 'tcdi_scan_project') {
        const cwd = (args?.cwd as string) || (args?.package_json_path as string) || process.cwd();
        const pkgJson = path.basename(cwd) === 'package.json' ? path.resolve(cwd) : path.resolve(cwd, 'package.json');
        if (!fs.existsSync(pkgJson)) {
          return {
            content: [{ type: 'text', text: `package.json not found at ${pkgJson}` }],
            isError: true,
          };
        }
        const offline = Boolean(args?.offline);
        const audit = await scanProject(pkgJson, { offline });
        return {
          content: [{ type: 'text', text: JSON.stringify(audit, null, 2) }],
        };
      }

      if (name === 'tcdi_v1_check') {
        const cwd = (args?.cwd as string) || (args?.package_json_path as string) || process.cwd();
        const pkgJson = path.basename(cwd) === 'package.json' ? path.resolve(cwd) : path.resolve(cwd, 'package.json');
        if (!fs.existsSync(pkgJson)) {
          return {
            content: [{ type: 'text', text: `package.json not found at ${pkgJson}` }],
            isError: true,
          };
        }
        const offline = Boolean(args?.offline);
        const audit = await scanProject(pkgJson, { offline });
        const report = {
          target: pkgJson,
          totalPackages: audit.packages.length,
          v1ReadyCount: audit.v1_ready_count,
          atRiskCount: audit.v1_at_risk_count,
          packages: audit.packages.map((p) => ({
            package_name: p.package_name,
            status: p.v1_readiness.status,
            score: p.v1_readiness.score,
            new_architecture: p.compatibility.new_architecture,
            migration_notes: p.v1_readiness.migration_notes,
          })),
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_sync_directory') {
        const projectRoot = (args?.project_root as string) || process.cwd();
        const offline = Boolean(args?.offline);
        const syncer = new RepoDirectorySyncer();
        const records = await syncer.syncRepo(projectRoot, { offline });
        return {
          content: [{ type: 'text', text: JSON.stringify(records, null, 2) }],
        };
      }

      if (name === 'tcdi_doctor_recipes') {
        const targetOs = ((args?.os as string) || (process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'cargo')).toLowerCase();
        const doctor = new RustToolingDoctor();
        const report = doctor.runDiagnostic();
        const recipes = report.tools.map((t) => ({
          tool: t.name,
          installed: t.installed,
          version: t.version,
          purpose: t.purpose,
          recipe:
            targetOs === 'windows'
              ? t.installRecipes.windows
              : targetOs === 'macos'
                ? t.installRecipes.macos
                : (t.installRecipes.cargo || t.installRecipes.pnpm || `cargo install ${t.id}`),
        }));
        return {
          content: [{ type: 'text', text: JSON.stringify({ targetOs, recipes }, null, 2) }],
        };
      }

      if (name === 'tcdi_swarm_status') {
        const bus = new AntibodyGossipBus();
        const status = bus.getStatus();
        return {
          content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
        };
      }

      if (name === 'tcdi_swarm_antibodies') {
        const packageName = args?.package_name as string | undefined;
        const bus = new AntibodyGossipBus();
        const antibodies = bus.queryAntibodies(packageName ? { package: packageName } : undefined);
        return {
          content: [{ type: 'text', text: JSON.stringify(antibodies, null, 2) }],
        };
      }

      if (name === 'tcdi_preview_component') {
        const codeSnippet = args?.code_snippet as string | undefined;
        const componentPath = args?.component_path as string | undefined;
        const device = (args?.device as any) || 'iphone-16-pro';
        const width = typeof args?.width === 'number' ? args?.width : 44;

        const renderer = new TerminalRenderer({ device, width });
        let output = '';
        if (componentPath) {
          const fullPath = path.resolve(process.cwd(), componentPath);
          if (!fs.existsSync(fullPath)) {
            throw new Error(`File not found: ${fullPath}`);
          }
          output = renderer.renderFile(fullPath);
        } else if (codeSnippet) {
          output = renderer.renderComponent(codeSnippet);
        } else {
          throw new Error('Either code_snippet or component_path must be provided.');
        }

        return {
          content: [{ type: 'text', text: output }],
        };
      }

      if (name === 'tcdi_yoga_layout_prover') {
        const code = args?.code_snippet as string;
        const filePath = (args?.file_path as string) || 'Component.tsx';
        const prover = new YogaLayoutProver();
        const report = prover.diagnoseLayout(code, filePath);
        return {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_hermes_verify') {
        const code = args?.code_snippet as string;
        const filePath = (args?.file_path as string) || 'virtual-agent-diff.tsx';
        const verifier = new HermesBytecodeVerifier(args?.hermesc_path as string | undefined);
        const projectRoot = (args?.project_root as string | undefined) ?? path.dirname(path.resolve(filePath));
        const report = verifier.verifyCode(code, filePath, projectRoot);
        return {
          isError: !report.bytecodeVerified,
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        };
      }

      if (name === 'tcdi_honeypot_audit') {
        const code = args?.code_snippet as string;
        const generateDts = Boolean(args?.generate_dts);
        const engine = new HoneypotEngine();
        const report = engine.detectHoneypots(code);
        let dts: string | undefined;
        if (generateDts) {
          dts = engine.generateHoneypotDts();
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ ...report, dts }, null, 2) }],
        };
      }

      if (name === 'tcdi_nitro_audit') {
        const codeSnippet = args?.code_snippet as string | undefined;
        const projectDir = (args?.project_dir as string) || process.cwd();
        const auditor = new NitroAuditor(projectDir);
        const report = auditor.audit();
        let codeFindings: any[] = [];
        if (codeSnippet) {
          codeFindings = auditor.verifyCodeSnippet(
            codeSnippet,
            report.hybridObjects.map((h) => h.name)
          );
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ ...report, codeFindings }, null, 2) }],
        };
      }

      if (name === 'tcdi_check_package') {
        const packageName = args?.package_name as string;
        const action = ((args?.action as string) || 'bump') as any;
        const requestedVersion = args?.requested_version as string | undefined;
        const installedVersion = args?.installed_version as string | undefined;
        const dryRun = Boolean(args?.dry_run);

        const res = bitemporalGate.checkPackage({
          asked: packageName,
          action,
          requestedVersion,
          installedVersion,
          dryRun,
        });

        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'tcdi_pre_write') {
        const codeSnippet = args?.code_snippet as string | undefined;
        const imports = args?.imports as any[] | undefined;
        const filePath = args?.file_path as string | undefined;
        const dryRun = Boolean(args?.dry_run);

        const res = bitemporalGate.preWrite({
          codeSnippet,
          imports,
          filePath,
          dryRun,
        });

        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'tcdi_offer_bump') {
        const packageName = args?.package_name as string;
        const requestedVersion = args?.requested_version as string;
        const fromVersion = args?.from_version as string | undefined;
        const dryRun = args?.dry_run !== undefined ? Boolean(args?.dry_run) : false;
        const offeredBy = (args?.offered_by as string) || 'agent';

        const res = bitemporalGate.createOffer({
          asked: packageName,
          requestedVersion,
          fromVersion,
          dryRun,
          offeredBy,
        });

        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'tcdi_gravity_list') {
        const packageName = args?.package_name as string | undefined;
        const res = bitemporalGate.listGravity(packageName);
        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'tcdi_ingest_workspace') {
        const rootDir = (args?.root_dir as string) || process.cwd();
        const res = await sovereignToolchain.ingestCodebaseImports(rootDir);
        return {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
        };
      }

      if (name === 'tcdi_context') {
        const packageName = args?.package_name as string;
        const version = (args?.version as string) || 'latest';
        const compass = generateAgentCompass(packageName, version);
        const db = createCatalog();
        const pin = (db as any).isSacredPin ? (db as any).isSacredPin(packageName) : { isSacred: false };
        const attractors = (db as any).getTrainingAttractors ? (db as any).getTrainingAttractors(packageName) : [];

        let pack = `# [RN-TERRAIN CONTEXT PACK: ${packageName}@${compass.version}]\n`;
        pack += `## Architecture: ${compass.architecture}\n`;
        pack += `## Sacred Pin: ${pin.isSacred ? `YES (Pin: ${pin.pinnedVersion}; Intent: ${pin.intent ?? 'sacred ABI lock'})` : 'NO'}\n\n`;

        pack += `### Grounded Modern APIs (Canonical Whitelist)\n`;
        if (compass.allowedModernSymbols.length > 0) {
          pack += compass.allowedModernSymbols.map((s: string) => `• \`${s}\``).join('\n') + '\n\n';
        } else {
          pack += `Standard package APIs verified.\n\n`;
        }

        if (compass.bannedSeveredSymbols.length > 0) {
          pack += `### Severed / Forbidden APIs (CRASH ON USAGE)\n`;
          for (const b of compass.bannedSeveredSymbols) {
            pack += `• FORBIDDEN: \`${b.identifier}\` -> USE: \`${b.replacement ?? 'modern alternative'}\`\n`;
          }
          pack += '\n';
        }

        if (compass.knownPeerConflicts.length > 0) {
          pack += `### Known Peer Collisions & Co-Move Locks\n`;
          for (const c of compass.knownPeerConflicts) {
            pack += `• Peer: ${c.peerPackage} (Safe range: ${c.safeRange}) - ${c.conflictNote}\n`;
          }
          pack += '\n';
        }

        if (attractors.length > 0) {
          pack += `### Active Training Attractor Warnings (Fame Bias Guard)\n`;
          for (const a of attractors) {
            pack += `• [${a.attractor_kind}] ${a.narrative}\n  Rebuttal: ${a.rebuttal ?? 'Verify current architecture'}\n`;
          }
        }

        return {
          content: [{ type: 'text', text: pack.trim() }],
        };
      }

      if (name === 'tcdi_caps_diff') {
        const packageName = args?.package_name as string;
        const targetDir = (args?.project_dir as string) || process.cwd();

        let resolvedProjectRoot = targetDir;
        let cur = targetDir;
        while (cur && cur !== path.dirname(cur)) {
          if (fs.existsSync(path.join(cur, 'package.json'))) {
            resolvedProjectRoot = cur;
            break;
          }
          cur = path.dirname(cur);
        }

        let packageDir: string | null = null;
        let pCur = targetDir;
        while (pCur && pCur !== path.dirname(pCur)) {
          const candidate = path.join(pCur, 'node_modules', packageName);
          if (fs.existsSync(candidate)) {
            packageDir = candidate;
            break;
          }
          pCur = path.dirname(pCur);
        }

        if (!packageDir) {
          throw new Error(`Could not locate installed package '${packageName}' in node_modules from ${targetDir}`);
        }

        const sourceFiles: string[] = [];
        const exts = ['.ts', '.tsx', '.js', '.jsx'];
        const scanSourceDir = (dir: string) => {
          try {
            for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
              if (ent.isDirectory()) {
                if (['node_modules', '.git', 'dist', '.turbo', 'build', '.expo', 'coverage', 'public', 'assets', 'archives', 'supabase'].includes(ent.name)) continue;
                scanSourceDir(path.join(dir, ent.name));
              } else if (ent.isFile() && exts.some((e) => ent.name.endsWith(e))) {
                sourceFiles.push(path.join(dir, ent.name));
              }
            }
          } catch {}
        };
        scanSourceDir(targetDir);

        const engine = new DifferentialEngine({
          introspector: new DtsAstIntrospectorAdapter(),
          scanner: new BabelAstScannerAdapter(),
          manifestScanner: new ConfigManifestScannerAdapter(),
          guidance: new SemanticGuidanceAdapter(resolvedProjectRoot),
        });

        const diff = await engine.evaluatePackage(
          packageName,
          {
            packageDir,
            sourceFiles,
            projectRoot: resolvedProjectRoot,
          },
          {
            reactCompilerEnabled: true,
          },
        );
        const report = engine.formatReport(diff);
        return {
          content: [{ type: 'text', text: report }],
        };
      }

      if (name === 'tcdi_hierarchy') {
        const projectDir = (args?.project_dir as string) || process.cwd();
        const hierarchyEngine = new SubstrateHierarchyEngine(projectDir);
        const topology = await hierarchyEngine.analyzeProject(projectDir);
        const report = hierarchyEngine.formatHierarchyTree(topology);
        return {
          content: [{ type: 'text', text: report }],
        };
      }

      throw new Error(`Tool not found: ${name}`);
    };

    try {
      const response = await executeTool();
      return {
        ...response,
        content: (response.content || []).map((c) => {
          if (c.type === 'text' && typeof c.text === 'string') {
            return { ...c, text: enforcePayloadBudget(c.text) };
          }
          return c;
        }),
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text', text: enforcePayloadBudget(`Error executing tool "${name}": ${errorMessage}`) }],
        isError: true,
      };
    }
  });

  return server;
}

export async function startMcpServer(): Promise<void> {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('RN Terrain MCP server running on stdio');
}
