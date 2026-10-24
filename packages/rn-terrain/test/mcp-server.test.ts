import { describe, it, expect } from 'vitest';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { createMcpServer, enforcePayloadBudget, MAX_PAYLOAD_BYTES } from '../src/mcp/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

describe('MCP Server Protocol Hardening & Hostile Verification', () => {
  it('initializes MCP server with required capabilities', () => {
    const server = createMcpServer();
    expect(server).toBeDefined();
  });

  describe('Payload Budget & DoS Shield', () => {
    it('allows payloads within the 500KB budget untouched', () => {
      const normalText = 'Hello World from RN-Terrain MCP!'.repeat(10);
      const output = enforcePayloadBudget(normalText, 500 * 1024);
      expect(output).toBe(normalText);
      expect(output).not.toContain('[TRUNCATED:');
    });

    it('gracefully truncates massive payloads exceeding budget with warning marker', () => {
      // Simulate 600KB payload
      const hugeText = 'A'.repeat(600 * 1024);
      const budget = 500 * 1024;
      const output = enforcePayloadBudget(hugeText, budget);

      expect(Buffer.byteLength(output, 'utf8')).toBeLessThanOrEqual(budget + 200);
      expect(output).toContain('[TRUNCATED: Response exceeded payload budget');
      expect(output).toContain('Narrow your query scope');
    });

    it('respects custom budgets down to 1KB', () => {
      const testText = 'Supercalifragilisticexpialidocious '.repeat(50);
      const budget = 500; // 500 bytes
      const output = enforcePayloadBudget(testText, budget);

      expect(output).toContain('[TRUNCATED: Response exceeded payload budget');
    });
  });

  describe('Safe Tool Dispatching & Fault Tolerance', () => {
    it('dispatches valid tcdi_compass tool call successfully', async () => {
      const server = createMcpServer();
      const handler = (server as any)._requestHandlers?.get(CallToolRequestSchema.shape.method.value);
      expect(handler).toBeDefined();

      const response = await handler({
        method: 'tools/call',
        params: {
          name: 'tcdi_compass',
          arguments: {
            package_name: 'react-native-reanimated',
            target_version: '4.7.1',
          },
        },
      });

      expect(response).toBeDefined();
      expect(response.isError).toBeFalsy();
      expect(response.content).toHaveLength(1);
      expect(response.content[0].type).toBe('text');
      expect(response.content[0].text).toContain('react-native-reanimated');
    });

    it('intercepts unknown tool calls with isError: true without throwing', async () => {
      const server = createMcpServer();
      const handler = (server as any)._requestHandlers?.get(CallToolRequestSchema.shape.method.value);

      const response = await handler({
        method: 'tools/call',
        params: {
          name: 'non_existent_tool_xyz',
          arguments: {},
        },
      });

      expect(response).toBeDefined();
      expect(response.isError).toBe(true);
      expect(response.content[0].text).toContain('Tool not found: non_existent_tool_xyz');
    });

    it('safely catches tool errors and returns JSON-RPC friendly error payload', async () => {
      const server = createMcpServer();
      const handler = (server as any)._requestHandlers?.get(CallToolRequestSchema.shape.method.value);

      // Call tcdi_resolve_capability without capability_id
      const response = await handler({
        method: 'tools/call',
        params: {
          name: 'tcdi_resolve_capability',
          arguments: { capability_id: null },
        },
      });

      expect(response).toBeDefined();
      expect(response.content).toBeDefined();
    });

    it('safely handles non-existent resource URI without unhandled rejection', async () => {
      const server = createMcpServer();
      const resourceHandler = (server as any)._requestHandlers?.get(ReadResourceRequestSchema.shape.method.value);
      expect(resourceHandler).toBeDefined();

      const response = await resourceHandler({
        method: 'resources/read',
        params: {
          uri: 'terrain://invalid/resource/uri',
        },
      });

      expect(response).toBeDefined();
      expect(response.contents).toHaveLength(1);
      expect(response.contents[0].text).toContain('Error reading resource');
    });
  });

  describe('Live JSON-RPC Handshake & Tool Invocation', () => {
    it('performs complete handshake, tool discovery, and compass invocation via InMemoryTransport', async () => {
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const server = createMcpServer();
      await server.connect(serverTransport);

      const client = new Client({ name: 'test-harness', version: '1.0.0' }, { capabilities: {} });
      await client.connect(clientTransport);

      // Verify tools list
      const toolList = await client.listTools();
      expect(toolList.tools.length).toBeGreaterThanOrEqual(30);

      const toolNames = toolList.tools.map((t) => t.name);
      expect(toolNames).toContain('tcdi_compass');
      expect(toolNames).toContain('tcdi_doctor_all');
      expect(toolNames).toContain('tcdi_doctor');
      expect(toolNames).toContain('tcdi_resolve_capability');

      // Invoke tcdi_compass
      const compassRes = await client.callTool({
        name: 'tcdi_compass',
        arguments: {
          package_name: 'react-native-reanimated',
          target_version: '4.7.1',
        },
      });

      expect(compassRes.isError).toBeFalsy();
      const compassText = (compassRes.content as any)[0].text;
      expect(compassText).toContain('react-native-reanimated');
      expect(Buffer.byteLength(compassText, 'utf8')).toBeLessThanOrEqual(MAX_PAYLOAD_BYTES);

      // Invoke tcdi_doctor
      const doctorRes = await client.callTool({
        name: 'tcdi_doctor',
        arguments: {
          project_dir: process.cwd(),
        },
      });

      expect(doctorRes.isError).toBeFalsy();
      const doctorText = (doctorRes.content as any)[0].text;
      expect(doctorText).toContain('rustTooling');
      expect(Buffer.byteLength(doctorText, 'utf8')).toBeLessThanOrEqual(MAX_PAYLOAD_BYTES);

      await client.close();
      await server.close();
    });
  });
});
