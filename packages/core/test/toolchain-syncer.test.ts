import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ToolchainSyncer } from '../src/toolchain/toolchain-syncer.js';

describe('ToolchainSyncer (SSoT Toolchain Alignment)', () => {
  const tempDir = path.resolve(__dirname, 'temp-toolchain-test');

  beforeEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
    fs.mkdirSync(tempDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('detects zero drift when toolchain is in lockstep', () => {
    fs.writeFileSync(path.join(tempDir, '.nvmrc'), '22.23.2\n');
    fs.writeFileSync(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        packageManager: 'pnpm@12.11.2',
        engines: { node: '>=22.0.0' },
      })
    );
    fs.writeFileSync(
      path.join(tempDir, 'mise.toml'),
      '[tools]\npnpm = "12.11.2"\n'
    );

    const syncer = new ToolchainSyncer(tempDir);
    const report = syncer.audit();

    expect(report.hasDrift).toBe(false);
  });

  it('detects and fixes drift in mise.toml', () => {
    fs.writeFileSync(
      path.join(tempDir, 'package.json'),
      JSON.stringify({
        packageManager: 'pnpm@12.11.2',
      })
    );
    fs.writeFileSync(
      path.join(tempDir, 'mise.toml'),
      '[tools]\npnpm = "9.1.0"\n'
    );

    const syncer = new ToolchainSyncer(tempDir);
    const auditBefore = syncer.audit();
    expect(auditBefore.hasDrift).toBe(true);

    const pnpmItem = auditBefore.items.find((i) => i.substrate === 'pnpm');
    expect(pnpmItem?.hasDrift).toBe(true);
    expect(pnpmItem?.currentValue).toBe('9.1.0');
    expect(pnpmItem?.expectedValue).toBe('12.11.2');

    // Fix drift
    const auditAfter = syncer.fix();
    expect(auditAfter.hasDrift).toBe(false);

    const updatedMise = fs.readFileSync(path.join(tempDir, 'mise.toml'), 'utf8');
    expect(updatedMise).toContain('pnpm = "12.11.2"');
  });
});
