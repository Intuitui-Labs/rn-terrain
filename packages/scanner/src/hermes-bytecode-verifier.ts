/**
 * @file hermes-bytecode-verifier.ts
 * Headless Hermes Bytecode Verification Engine.
 *
 * Compiles JavaScript with the target project's Hermes compiler. Static policy
 * diagnostics remain available without a compiler, but are not bytecode proof.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parse, type ParserPlugin } from '@babel/parser';
import _traverse from '@babel/traverse';

const traverse = typeof _traverse === 'function' ? _traverse : (_traverse as any).default;

export interface HermesVerificationResult {
  valid: boolean;
  status: 'compiled' | 'rejected' | 'unavailable';
  bytecodeVerified: boolean;
  compilerPath?: string;
  engineUsed: 'native_hermesc' | 'sovereign_fallback';
  simulationTier: 'NATIVE_HERMESC_BYTECODE' | 'EMULATED_BABEL_AST';
  bytecodeSizeBytes?: number;
  error?: string;
  line?: number;
  column?: number;
  warnings?: string[];
  tasteNudge?: string;
}

type HermesEngineResult = Omit<HermesVerificationResult, 'status' | 'bytecodeVerified'>;

export class HermesBytecodeVerifier {
  private readonly compilerPaths = new Map<string, string | null>();

  constructor(private readonly customHermescPath?: string) {}

  /**
   * Discovers the physical hermesc binary on the host system.
   */
  public getHermescPath(projectRoot: string = process.cwd()): string | null {
    if (this.customHermescPath) {
      return fs.existsSync(this.customHermescPath) ? this.customHermescPath : null;
    }
    const root = path.resolve(projectRoot);
    if (this.compilerPaths.has(root)) return this.compilerPaths.get(root) ?? null;
    const executable = process.platform === 'win32' ? 'win64-bin/hermesc.exe'
      : process.platform === 'darwin' ? 'osx-bin/hermesc' : 'linux64-bin/hermesc';
    const projectRequire = createRequire(path.join(root, 'package.json'));
    const candidatePaths: string[] = [];
    try {
      const rnManifest = projectRequire.resolve('react-native/package.json');
      const rnRoot = path.dirname(rnManifest);
      if (process.env.REACT_NATIVE_OVERRIDE_HERMES_DIR) {
        candidatePaths.push(path.join(process.env.REACT_NATIVE_OVERRIDE_HERMES_DIR, 'build/bin', process.platform === 'win32' ? 'hermesc.exe' : 'hermesc'));
      }
      candidatePaths.push(path.join(rnRoot, 'ReactAndroid/hermes-engine/build/hermes/bin', process.platform === 'win32' ? 'hermesc.exe' : 'hermesc'));
      try {
        const compilerRoot = path.dirname(createRequire(rnManifest).resolve('hermes-compiler/package.json'));
        candidatePaths.push(path.join(compilerRoot, 'hermesc', executable));
      } catch { /* Older React Native releases bundle the compiler under sdks. */ }
      candidatePaths.push(path.join(rnRoot, 'sdks/hermesc', executable));
    } catch { /* A standalone JavaScript project may install hermes-compiler directly. */ }
    try {
      const compilerRoot = path.dirname(projectRequire.resolve('hermes-compiler/package.json'));
      candidatePaths.push(path.join(compilerRoot, 'hermesc', executable));
    } catch { /* Continue to legacy installations and PATH without installing anything. */ }
    candidatePaths.push(path.join(root, 'node_modules/hermes-engine', executable));

    for (const cand of candidatePaths) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        this.compilerPaths.set(root, cand);
        return cand;
      }
    }

    // 2. Check system PATH
    try {
      execFileSync('hermesc', ['--version'], { stdio: 'ignore', shell: false, windowsHide: true, timeout: 5000 });
      this.compilerPaths.set(root, 'hermesc');
      return 'hermesc';
    } catch {}

    this.compilerPaths.set(root, null);
    return null;
  }

  /**
   * Verifies code buffer against Hermes bytecode invariants.
   */
  public verifyCode(
    code: string,
    fileName: string = 'VirtualComponent.js',
    projectRoot: string = process.cwd()
  ): HermesVerificationResult {
    const bin = this.getHermescPath(projectRoot);
    const result = bin
      ? this.verifyWithNativeHermesc(bin, code, fileName)
      : this.verifyWithSovereignFallback(code, fileName);
    const bytecodeVerified = result.valid && result.engineUsed === 'native_hermesc';
    return {
      ...result,
      status: bytecodeVerified ? 'compiled' : result.valid ? 'unavailable' : 'rejected',
      bytecodeVerified,
    };
  }

  private verifyWithNativeHermesc(
    bin: string,
    code: string,
    fileName: string
  ): HermesEngineResult {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-terrain-hermes-'));
    const sourceName = path.posix.basename(fileName.replaceAll('\\', '/'));
    const tempSrc = path.join(tempDir, sourceName.endsWith('.js') ? sourceName : `${sourceName}.js`);
    const tempOut = path.join(tempDir, 'output.hbc');

    try {
      // Compile the supplied JavaScript; TS/JSX must use the project's real transform first.
      fs.writeFileSync(tempSrc, code, 'utf8');

      execFileSync(bin, ['-emit-binary', '-strict', '-O', tempSrc, '-out', tempOut], {
        stdio: ['pipe', 'pipe', 'pipe'],
        maxBuffer: 4 * 1024 * 1024,
        shell: false,
        windowsHide: true,
        timeout: 5000,
      });

      const size = fs.existsSync(tempOut) ? fs.statSync(tempOut).size : 0;
      if (size === 0) throw new Error('Hermes exited without producing non-empty bytecode.');
      return {
        valid: true,
        engineUsed: 'native_hermesc',
        simulationTier: 'NATIVE_HERMESC_BYTECODE',
        compilerPath: bin,
        bytecodeSizeBytes: size,
      };
    } catch (e: any) {
      const stderr = (e.stderr ? e.stderr.toString() : e.message) || 'Unknown Hermes compiler error';
      const match = stderr.match(/:(\d+):(\d+):\s*error:\s*(.*)/);

      return {
        valid: false,
        engineUsed: 'native_hermesc',
        simulationTier: 'NATIVE_HERMESC_BYTECODE',
        compilerPath: bin,
        error: match ? match[3].trim() : stderr.trim(),
        line: match ? parseInt(match[1], 10) : undefined,
        column: match ? parseInt(match[2], 10) : undefined,
      };
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {}
    }
  }

  /**
   * Sovereign in-memory fallback when native hermesc is not yet compiled on host.
   */
  private verifyWithSovereignFallback(
    code: string,
    _fileName: string
  ): HermesEngineResult {
    const warnings: string[] = [];

    // 1. Direct eval in strict mode trap
    if (/\beval\s*\(/.test(code)) {
      return {
        valid: false,
        engineUsed: 'sovereign_fallback',
        simulationTier: 'EMULATED_BABEL_AST',
        error: "Hermes Strict Mode Veto: Direct 'eval()' is forbidden in Hermes engine.",
        tasteNudge: 'Supply the target project root or its Hermes compiler path for bytecode compilation.',
      };
    }

    // 2. Direct with statement in strict mode trap
    if (/\bwith\s*\(/.test(code)) {
      return {
        valid: false,
        engineUsed: 'sovereign_fallback',
        simulationTier: 'EMULATED_BABEL_AST',
        error: "Hermes Strict Mode Veto: 'with' statement is forbidden in Hermes strict mode.",
        tasteNudge: 'Refactor code to avoid with statements.',
      };
    }

    // 3. Illegal non-serializable window/document references in worklets
    const workletMatch = code.match(/function[^{]*\{[\s\S]*?'worklet'[\s\S]*?\}/g) ||
      code.match(/\([^)]*\)\s*=>\s*\{[\s\S]*?'worklet'[\s\S]*?\}/g);

    if (workletMatch) {
      for (const w of workletMatch) {
        if (/\b(window|document|localStorage|sessionStorage)\b/.test(w)) {
          return {
            valid: false,
            engineUsed: 'sovereign_fallback',
            simulationTier: 'EMULATED_BABEL_AST',
            error: "Hermes Worklet Closure Error: Captured unshareable host object (window/document) inside 'worklet' closure.",
            tasteNudge: 'Supply the target project root or its Hermes compiler path for bytecode compilation.',
          };
        }
      }
    }

    // 4. Strict AST parsing & Duplicate Key / Strict Violations Verification
    const plugins: ParserPlugin[] = ['asyncGenerators', 'classProperties', 'objectRestSpread', 'dynamicImport', 'typescript', 'jsx'];
    let ast: any = null;
    try {
      ast = parse(code, {
        sourceType: 'module',
        strictMode: true,
        plugins,
      });
    } catch (err: any) {
      return {
        valid: false,
        engineUsed: 'sovereign_fallback',
        simulationTier: 'EMULATED_BABEL_AST',
        error: `Hermes Strict Syntax Error: ${err.message}`,
        line: err.loc?.line,
        column: err.loc?.column,
        tasteNudge: 'Hermes compiler strictly requires valid ECMAScript syntax.',
      };
    }

    let astViolation: string | null = null;
    try {
      traverse(ast, {
        ObjectExpression(p: any) {
          const seen = new Set<string>();
          for (const prop of p.node.properties) {
            if (prop.type === 'ObjectProperty') {
              const name = prop.key?.type === 'Identifier' ? prop.key.name : prop.key?.value;
              if (name) {
                if (seen.has(name)) {
                  astViolation = `Hermes Strict Mode Veto: Duplicate key '${name}' in object literal.`;
                  p.stop();
                  return;
                }
                seen.add(name);
              }
            }
          }
        },
        WithStatement(p: any) {
          astViolation = "Hermes Strict Mode Veto: 'with' statement is forbidden in Hermes strict mode.";
          p.stop();
        },
      });
    } catch {}

    if (astViolation) {
      return {
        valid: false,
        engineUsed: 'sovereign_fallback',
        simulationTier: 'EMULATED_BABEL_AST',
        error: astViolation,
        tasteNudge: 'Hermes engine forbids duplicate properties and strict violations.',
      };
    }

    return {
      valid: true,
      engineUsed: 'sovereign_fallback',
      simulationTier: 'EMULATED_BABEL_AST',
      warnings: warnings.length > 0 ? warnings : undefined,
      tasteNudge: 'Static checks only: supply the target project root or its Hermes compiler path for bytecode compilation.',
    };
  }
}
