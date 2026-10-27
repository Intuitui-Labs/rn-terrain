import { afterEach, describe, expect, it, vi } from 'vitest';
import { cac } from 'cac';
import { HermesBytecodeVerifier, type HermesVerificationResult } from '@intuitui-labs/rn-terrain-scanner';
import { registerCodeCommands } from '../src/commands/code.js';

const originalExitCode = process.exitCode;

afterEach(() => {
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
});

describe('Hermes CLI evidence contract', () => {
  it.each([
    { status: 'compiled', valid: true, bytecodeVerified: true, exitCode: 0 },
    { status: 'unavailable', valid: true, bytecodeVerified: false, exitCode: 2 },
    { status: 'rejected', valid: false, bytecodeVerified: false, exitCode: 1 },
  ] as const)('returns $exitCode for $status in JSON mode', (scenario) => {
    const result: HermesVerificationResult = {
      valid: scenario.valid,
      status: scenario.status,
      bytecodeVerified: scenario.bytecodeVerified,
      engineUsed: scenario.bytecodeVerified ? 'native_hermesc' : 'sovereign_fallback',
      simulationTier: scenario.bytecodeVerified ? 'NATIVE_HERMESC_BYTECODE' : 'EMULATED_BABEL_AST',
    };
    const verify = vi.spyOn(HermesBytecodeVerifier.prototype, 'verifyCode').mockReturnValue(result);
    const output = vi.spyOn(console, 'log').mockImplementation(() => {});
    const cli = cac('test-hermes').option('--json', 'JSON result');
    registerCodeCommands(cli);

    cli.parse(['node', 'test-hermes', 'verify:hermes', '--snippet', 'const value = 1;', '--project-root', '/target-project', '--json']);

    expect(process.exitCode).toBe(scenario.exitCode);
    expect(verify).toHaveBeenCalledWith('const value = 1;', 'VirtualComponent.js', '/target-project');
    expect(JSON.parse(String(output.mock.calls[0]?.[0]))).toEqual(result);
  });
});
