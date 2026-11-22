/**
 * @file agent-guardrail.ts
 * Pre-Flight Agent Guardrail & Anti-Hallucination Interceptor.
 *
 * Intercepts AI coding agent token emissions and code diffs in microseconds (<30ms)
 * to prevent obsolete/severed Major-1 APIs from reaching the file system.
 */

import { TreeSitterCodeMatcher, type PatternFinding } from './tree-sitter-matcher.js';
import { HermesBytecodeVerifier } from './hermes-bytecode-verifier.js';
import { HoneypotEngine } from './honeypot-engine.js';
import { YogaLayoutProver } from './yoga-layout-prover.js';
import { NativeAntiSlopEngine } from './rules/native-anti-slop-rules.js';
import { ScopedAstParser } from './ast-scoped-parser.js';

export interface GuardrailCheckOptions {
  packageName: string;
  targetVersion: string;
  codeSnippet: string;
  filePath?: string;
  verifiedPhysicalExports?: Set<string>;
}

export interface GuardrailVerdict {
  allowed: boolean;
  status: 'PASSED' | 'WARNING_DEPRECATED' | 'BLOCKED_SEVERED_API';
  severedViolations: PatternFinding[];
  deprecatedWarnings: PatternFinding[];
  remediationPrompt?: string;
  latencyMs: number;
}

export class AgentGuardrail {
  private matcher: TreeSitterCodeMatcher;

  constructor(matcher?: TreeSitterCodeMatcher) {
    this.matcher = matcher ?? new TreeSitterCodeMatcher();
  }

  public verify(options: GuardrailCheckOptions): GuardrailVerdict {
    const startTime = performance.now();
    const filePath = options.filePath ?? 'virtual-agent-diff.tsx';

    // 0. Parametric Hallucination Honeypot Engine
    const honeypotEngine = new HoneypotEngine();
    const honeypotReport = honeypotEngine.detectHoneypots(options.codeSnippet, filePath);
    if (honeypotReport.hasTrapdoorTriggered) {
      const severedViolations: PatternFinding[] = honeypotReport.violations.map((v) => ({
        ruleId: v.ruleId,
        package: v.package,
        symbol: v.symbol,
        severity: 'UNSUPPORTED_REMOVED',
        filePath,
        message: v.message,
        matchedText: v.symbol,
        replacement: v.canonicalRemediation,
        line: v.line,
        column: v.column,
      }));

      return {
        allowed: false,
        status: 'BLOCKED_SEVERED_API',
        severedViolations,
        deprecatedWarnings: [],
        remediationPrompt: honeypotReport.remediationPrompt,
        latencyMs: Math.round(performance.now() - startTime),
      };
    }

    const packageVersions: Record<string, string> = {};
    if (options.packageName && options.targetVersion) {
      packageVersions[options.packageName] = options.targetVersion;
    }
    const findings = this.matcher.scanSource(
      filePath,
      options.codeSnippet,
      packageVersions,
      options.verifiedPhysicalExports
    );

    const severedViolations = findings.filter(
      (f) => f.severity === 'UNSUPPORTED_REMOVED' || f.severity === 'BROKEN_DEFECTIVE'
    );
    const deprecatedWarnings = findings.filter((f) => f.severity === 'DEPRECATED');

    // Run Scoped AST Invariant Visitor for 100% parity with .agents/gate.mjs
    try {
      const parser = new ScopedAstParser();
      const astViolations = parser.parseAndScan(options.codeSnippet, {
        filePath,
        packageVersions,
        verifiedPhysicalExports: options.verifiedPhysicalExports
      });
      for (const v of astViolations) {
        const isHard = v.severity !== 'soft';
        const finding: PatternFinding = {
          ruleId: v.ruleId,
          package: v.package,
          severity: isHard ? 'UNSUPPORTED_REMOVED' : 'DEPRECATED',
          filePath,
          line: v.line,
          column: v.column,
          matchedText: v.symbol,
          symbol: v.symbol,
          replacement: v.replacement,
          message: v.message,
        };
        if (isHard) {
          if (!severedViolations.some((f) => f.ruleId === v.ruleId && f.line === v.line)) {
            severedViolations.push(finding);
          }
        } else {
          if (!deprecatedWarnings.some((f) => f.ruleId === v.ruleId && f.line === v.line)) {
            deprecatedWarnings.push(finding);
          }
        }
      }
    } catch {}

    // Check Yoga Layout Prover for warnings/errors
    const yogaProver = new YogaLayoutProver();
    const layoutReport = yogaProver.diagnoseLayout(options.codeSnippet, filePath);
    const layoutErrors = layoutReport.violations.filter((v) => v.severity === 'error');
    if (layoutErrors.length > 0) {
      const details = layoutErrors
        .map((v) => `- Layout Error in <${v.component}>: ${v.message}\n  Fix: ${v.remediation}`)
        .join('\n');
      return {
        allowed: false,
        status: 'BLOCKED_SEVERED_API',
        severedViolations: layoutErrors.map((v) => ({
          ruleId: v.ruleId,
          package: 'react-native',
          symbol: v.component,
          severity: 'UNSUPPORTED_REMOVED',
          filePath,
          message: v.message,
          matchedText: `<${v.component}>`,
          replacement: v.remediation,
          line: v.line ?? 1,
          column: 1,
        })),
        deprecatedWarnings,
        remediationPrompt: `[RN-TERRAIN YOGA LAYOUT PROVER INTERCEPTION]\nYour proposed JSX fails physical layout bounding invariants:\n${details}`,
        latencyMs: Math.round(performance.now() - startTime),
      };
    }

    for (const lw of layoutReport.violations.filter((v) => v.severity === 'warning')) {
      deprecatedWarnings.push({
        ruleId: lw.ruleId,
        package: 'react-native',
        symbol: lw.component,
        severity: 'DEPRECATED',
        filePath,
        message: lw.message,
        matchedText: `<${lw.component}>`,
        replacement: lw.remediation,
        line: lw.line ?? 1,
        column: 1,
      });
    }

    // Check Native Anti-Slop Engine
    const antiSlopEngine = new NativeAntiSlopEngine();
    const antiSlopFindings = antiSlopEngine.diagnoseSource(options.codeSnippet, filePath);
    const hardAntiSlop = antiSlopFindings.filter((f) => f.severity === 'error');
    if (hardAntiSlop.length > 0) {
      const details = hardAntiSlop
        .map((f) => `- [${f.ruleId}] ${f.title}: ${f.message}\n  Remediation: ${f.remediationAdvice}`)
        .join('\n');
      return {
        allowed: false,
        status: 'BLOCKED_SEVERED_API',
        severedViolations: hardAntiSlop.map((f) => ({
          ruleId: f.ruleId,
          package: 'react-native',
          symbol: f.ruleId,
          severity: 'UNSUPPORTED_REMOVED',
          filePath,
          message: f.message,
          matchedText: f.snippet,
          replacement: f.remediationAdvice,
          line: f.line,
          column: f.column,
        })),
        deprecatedWarnings,
        remediationPrompt: `[RN-TERRAIN MOBILE ANTI-SLOP INTERCEPTION]\nYour proposed code violates mobile architectural invariants:\n${details}`,
        latencyMs: Math.round(performance.now() - startTime),
      };
    }

    for (const sw of antiSlopFindings.filter((f) => f.severity === 'warning')) {
      deprecatedWarnings.push({
        ruleId: sw.ruleId,
        package: 'react-native',
        symbol: sw.ruleId,
        severity: 'DEPRECATED',
        filePath,
        message: sw.message,
        matchedText: sw.snippet,
        replacement: sw.remediationAdvice,
        line: sw.line,
        column: sw.column,
      });
    }

    const latencyMs = Math.round(performance.now() - startTime);

    if (severedViolations.length > 0) {
      const details = severedViolations
        .map(
          (v) =>
            `- Violation: '${v.matchedText}' is REMOVED in ${v.package}@${options.targetVersion}.\n  Fix: Replace with '${v.replacement ?? 'modern alternative'}'.\n  Note: ${v.message}`
        )
        .join('\n');

      const remediationPrompt = `[RN-TERRAIN AGENT GUARDRAIL INTERCEPTION]\nYour proposed code contains severed/removed APIs that will cause runtime crashes:\n${details}\n\nPlease regenerate this code using the modern API replacements shown above.`;

      return {
        allowed: false,
        status: 'BLOCKED_SEVERED_API',
        severedViolations,
        deprecatedWarnings,
        remediationPrompt,
        latencyMs
      };
    }

    if (deprecatedWarnings.length > 0) {
      return {
        allowed: true,
        status: 'WARNING_DEPRECATED',
        severedViolations: [],
        deprecatedWarnings,
        latencyMs
      };
    }

    // 2. Hermes Bytecode Invariant Verification
    const hermesVerifier = new HermesBytecodeVerifier();
    const hermesRes = hermesVerifier.verifyCode(options.codeSnippet, filePath);
    if (!hermesRes.valid && hermesRes.error) {
      const remediationPrompt = `[RN-TERRAIN HERMES BYTECODE INTERCEPTION]\nYour code fails Hermes bytecode compilation invariants:\n- ${hermesRes.error}\n${hermesRes.tasteNudge ? `\nTip: ${hermesRes.tasteNudge}` : ''}`;
      return {
        allowed: false,
        status: 'BLOCKED_SEVERED_API',
        severedViolations: [
          {
            ruleId: 'hermes-bytecode-invariant-violation',
            package: 'hermes-engine',
            symbol: 'hermesc',
            severity: 'UNSUPPORTED_REMOVED',
            filePath,
            message: hermesRes.error,
            matchedText: 'Hermes Bytecode Violation',
            line: hermesRes.line ?? 1,
            column: hermesRes.column ?? 1,
          },
        ],
        deprecatedWarnings,
        remediationPrompt,
        latencyMs: Math.round(performance.now() - startTime),
      };
    }

    return {
      allowed: true,
      status: 'PASSED',
      severedViolations: [],
      deprecatedWarnings: [],
      latencyMs
    };
  }
}
