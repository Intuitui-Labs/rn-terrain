---
title: "Hermes compiler discovery and truthful evidence results"
status: active
created: 2026-10-27
updated: 2026-10-27
author: Codex
tags: [hermes, verification, cli, mcp]
---

# Hermes compiler evidence contribution

`verify:hermes` previously searched legacy React Native `sdks/hermesc` paths and PATH. A modern project could have its compiler installed through React Native's `hermes-compiler` dependency yet receive only Babel fallback diagnostics. The CLI nevertheless described a successful fallback as bytecode ready.

The verifier now resolves the compiler through the target project's React Native dependency using Node module resolution, including pnpm installations, and selects the host platform binary. Source-build and environment override paths, standalone hermes-compiler, legacy bundled paths, hermes-engine, and PATH remain available. An explicit missing compiler override stays unavailable instead of silently selecting a different installation. Compiler discovery caches are scoped to each project.

## Result contract

| Result | Meaning | CLI exit |
| --- | --- | --- |
| `status: compiled`, `bytecodeVerified: true` | Real compiler completed and produced nonempty bytecode | 0 |
| `status: rejected`, `bytecodeVerified: false` | Compiler or static diagnostics rejected verification | 1 |
| `status: unavailable`, `bytecodeVerified: false` | Static diagnostics found no issue, but no compiler ran | 2 |

Existing `valid`, `engineUsed`, `simulationTier`, error positions, and static diagnostics remain available. For compatibility, `valid: true` can still mean static diagnostics accepted the input. Consumers requiring compilation proof must inspect `bytecodeVerified`. MCP marks every result without bytecode proof with `isError: true`.

CLI accepts `--project-root`, `--hermesc`, and global `--json`; MCP accepts `project_root` and `hermesc_path`. The compiler runs without a shell, with a five-second timeout. Source filenames are reduced to a basename inside an owned temporary directory; cleanup runs on success and failure. A successful process exit without nonempty output is rejected.

## Preservation and limits

No existing static diagnostic or test was removed. Native compilation remains authoritative when a compiler is available; the legacy fallback continues when it is absent. Static policy heuristics are not equivalent to Hermes syntax or worklet execution and can reject code according to their existing policy. This contribution corrects evidence reporting rather than rewriting those policies.

Input must be JavaScript. TypeScript/JSX and worklet transforms must run through the target project's actual transform pipeline first. A compiled snippet does not prove app execution, runtime bytecode compatibility with a separately installed device binary, correct worklet serialization, or native thread safety. Explicit/PATH compilers are user-selected; their path is reported and target compatibility must be checked separately.

The local C:/x bridge also switches from shell invocation to `process.execPath` with argument arrays, preserving quoted snippets and verifier exit codes on Windows.

## Evidence recorded on 2026-10-27

- G0 static / TypeScript: scanner and flagship CLI package builds succeeded.
- G1 boundary / Vitest 5.0.3: 41/41 cases across seven files, covering compiler discovery/output/cleanup, CLI exit contracts, MCP in-memory protocol results, and existing Hermes, guardrail, and MCP cases. Child-process/compiler behavior is substituted in discovery fixtures and verifier results are substituted in CLI/MCP contract cases.
- G4 compiler / Windows native hermesc from `C:/x/node_modules/.pnpm/hermes-compiler@260318099.0.4/node_modules/hermes-compiler/hermesc/win64-bin/hermesc.exe`: a sum function emitted 454 bytes, `status: compiled`, exit 0. An async arrow with a destructured rest parameter was rejected as `invalid destructuring target`, exit 1. A compiler-free project returned `status: unavailable`, exit 2. Commands ran through the actual C:/x bridge.
- No G5 device or R1 production claim. No package publication or remote contribution was performed.

## Grounding

- Installed Expo Metro `build/serializer/exportHermes.js` and React Native's installed `hermes-compiler` package supplied the modern physical resolution pattern.
- [React Native bundled Hermes](https://reactnative.dev/architecture/bundled-hermes) describes version coordination between Hermes and React Native.
- [React Native 0.84 release](https://reactnative.dev/blog/2026/02/11/react-native-0.84) records the Hermes V1 default transition. Installed package declarations and source remain authoritative for the active workspace versions.
