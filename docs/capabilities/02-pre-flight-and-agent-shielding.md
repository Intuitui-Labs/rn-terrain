# Capability Spec 02: Pre-Flight Grounding, Invariant Gates & Agent Shielding

> **Developer Lifecycle Moment:** *"Before my AI assistant writes code"*  
> **Backlinks:** [Master Living Capabilities Matrix](./README.md) · [Stepping Stone Implementation Spec](../plans/2026-10-23-pristine-dev-stepping-stone-spec.md) · [Documentation Index](../INDEX.md)  
> **Maturity Level:** L3 Hostile Operationalized  

---

## 1. When Developers Encounter This Moment

A developer is pairing with an autonomous AI coding assistant (Claude Code, Cursor Composer, Codex, Gemini, Antigravity, or Devin).
Because LLMs are trained on heterogeneous public corpora spanning 2018–2026, they frequently generate "Franken-code":
- Importing severed v1/v2 APIs like `import { PanGestureHandler } from 'react-native-gesture-handler'` in a 2026 project.
- Generating deprecated Reanimated v2 syntax (`useAnimatedStyle` with legacy nodes, `withSpring` without worklet directives).
- Calling legacy React Native bridge APIs (`NativeModules.SomeBridgeMethod`) when running on Bridgeless New Architecture.

---

## 2. Granular Capabilities Breakdown

### Capability 2.1: Sub-5ms Pre-Write AST Gate (`shield.pre_write_ast_gate`)
- **Primary Use Case**: Intercepts AI write tool calls (e.g. Claude Code tool execution, Cursor file writes) before bytes hit the disk. Parses AST in `<5ms` and halts writes containing severed or forbidden symbols.
- **Anti-Use Case**: Not a runtime production error reporter; not for checking full workspace node_modules dependency graphs during editor save.
- **Engine**: [`AgentGuardrail`](file:///c:/projects/rn-terrain/packages/scanner/src/agent-guardrail.ts)
- **CLI Trigger**: `$ rn-terrain gate --file <path>`
- **MCP Equivalent**: `tcdi_pre_write`
- **Persona UX**:
  - *Soul*: `🛡️ Intercepted severed Reanimated import! Here is the modern Gesture.Pan() pattern instead.`
  - *Robot*: `[BLOCK] PREWRITE_GATE_TRIGGERED // SEVERED_SYMBOL: PanGestureHandler`

### Capability 2.2: Synthetic API Honeypot Engine (`shield.honeypot_trap`)
- **Primary Use Case**: Plants synthetic, plausible-looking API traps (e.g., phantom export symbols) that only an ungrounded hallucinating model would call. When triggered, the write is instantly quarantined.
- **Anti-Use Case**: Not for testing human developers; targets synthetic LLM hallucinations.
- **Engine**: [`HoneypotEngine`](file:///c:/projects/rn-terrain/packages/scanner/src/honeypot-engine.ts)
- **CLI Trigger**: `$ rn-terrain honeypot:audit`
- **MCP Equivalent**: `tcdi_honeypot_audit`
- **Persona UX**:
  - *Soul*: `🚨 Honeypot Trap Triggered: AI hallucination quarantined safely.`
  - *Robot*: `[TRAP_ENGAGED] PHANTOM_API_CALLED // QUARANTINE_ACTIVE`

### Capability 2.3: Merkle Grounding Receipt Generator (`shield.merkle_receipt`)
- **Primary Use Case**: Hashes active project dependencies, New Architecture state, and installed native modules into a SHA-256 Merkle receipt (`.agents/state/receipt.json`). Proves agent context was grounded.
- **Anti-Use Case**: Not a replacement for git commits; cryptographic state proof for agent tool harnesses.
- **Engine**: [`writeGroundingReceipt`](file:///c:/projects/rn-terrain/packages/core/src/state/receipt.ts)
- **CLI Trigger**: `$ rn-terrain receipt:generate`
- **MCP Equivalent**: `preflight_grounding`
- **Persona UX**:
  - *Soul*: `📜 Grounding receipt verified: AI agent is synchronized with current architecture.`
  - *Robot*: `MERKLE_ROOT_SHA256: 7d4a6f9b2c8e1a3d... [STATE_VALIDATED]`

### Capability 2.4: Bitemporal Deprecation Policy Gate (`shield.bitemporal_policy_gate`)
- **Primary Use Case**: Evaluates whether an API symbol is in state `FUNCTIONAL_STABLE`, `DEPRECATED`, or `UNSUPPORTED_REMOVED` relative to the project's historical reference frame.
- **Anti-Use Case**: Not for un-indexed third-party packages without historical release notes.
- **Engine**: [`PolicyGate`](file:///c:/projects/rn-terrain/packages/core/src/decision/policy-gate.ts) & [`BitemporalGate`](file:///c:/projects/rn-terrain/packages/core/src/decision/bitemporal-gate.ts)
- **CLI Trigger**: `$ rn-terrain gate:policy`
- **MCP Equivalent**: `tcdi_decision_gate`
- **Persona UX**:
  - *Soul*: `💡 Symbol deprecated in v3, severed in v4. Upgrade recommended.`
  - *Robot*: `[POLICY_REJECT] STATE: UNSUPPORTED_REMOVED // HORIZON: EXCEEDED`

### Capability 2.5: Multi-Agent Rule & Hook Provisioner (`shield.agent_provisioner`)
- **Primary Use Case**: Provisions `.agents/`, `.cursorrules`, and `CLAUDE.md` interceptor rules in one shot, wiring pre-write gates into Claude Code, Cursor, Codex, and Antigravity.
- **Anti-Use Case**: Do not overwrite existing custom project rules without passing `--force`.
- **Engine**: [`registerInitCommands`](file:///c:/projects/rn-terrain/packages/rn-terrain/src/commands/init.ts)
- **CLI Trigger**: `$ rn-terrain init [dir]`
- **Persona UX**:
  - *Soul*: `🎉 Your coding agents are now safely shielded with deterministic pre-write gates!`
  - *Robot*: `DISPATCH://AGENT_GUARDRAIL_INITIALIZATION [OK]`

---

## 3. Verification & Test Grounding

- **Agent Guardrail Test Suite**: [`packages/scanner/test/agent-guardrail.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/agent-guardrail.test.ts)
- **Honeypot Trap Test Suite**: [`packages/scanner/test/honeypot-engine.test.ts`](file:///c:/projects/rn-terrain/packages/scanner/test/honeypot-engine.test.ts)
- **Worktree Receipt Test Suite**: [`packages/core/test/worktree-receipt.test.ts`](file:///c:/projects/rn-terrain/packages/core/test/worktree-receipt.test.ts)
