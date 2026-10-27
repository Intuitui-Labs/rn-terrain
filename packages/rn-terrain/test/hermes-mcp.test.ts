import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { HermesBytecodeVerifier, type HermesVerificationResult } from '@intuitui-labs/rn-terrain-scanner';
import { createMcpServer } from '../src/mcp/index.js';

afterEach(() => vi.restoreAllMocks());

describe('MCP Hermes evidence contract', () => {
  it.each(['compiled', 'unavailable', 'rejected'] as const)('reports %s without overstating evidence', async (status) => {
    const bytecodeVerified = status === 'compiled';
    const report: HermesVerificationResult = {
      status,
      valid: status !== 'rejected',
      bytecodeVerified,
      engineUsed: bytecodeVerified ? 'native_hermesc' : 'sovereign_fallback',
      simulationTier: bytecodeVerified ? 'NATIVE_HERMESC_BYTECODE' : 'EMULATED_BABEL_AST',
    };
    const verify = vi.spyOn(HermesBytecodeVerifier.prototype, 'verifyCode').mockReturnValue(report);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createMcpServer();
    const client = new Client({ name: 'hermes-evidence-test', version: '1.0.0' }, { capabilities: {} });
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const response = await client.callTool({
        name: 'tcdi_hermes_verify',
        arguments: { code_snippet: 'const value = 1;', file_path: 'input.js', project_root: '/target-project' },
      });
      expect(response.isError).toBe(!bytecodeVerified);
      expect(response.content).toEqual([{ type: 'text', text: JSON.stringify(report, null, 2) }]);
      expect(verify).toHaveBeenCalledWith('const value = 1;', 'input.js', '/target-project');
    } finally {
      await client.close();
      await server.close();
    }
  });
});
