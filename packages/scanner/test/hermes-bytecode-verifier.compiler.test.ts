import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HermesBytecodeVerifier } from '../src/hermes-bytecode-verifier.js';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const roots: string[] = [];
const executable = process.platform === 'win32' ? 'win64-bin/hermesc.exe'
  : process.platform === 'darwin' ? 'osx-bin/hermesc' : 'linux64-bin/hermesc';

function project(withCompiler = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-terrain-hermes-test '));
  roots.push(root);
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"fixture"}');
  const rn = path.join(root, 'node_modules/react-native');
  fs.mkdirSync(rn, { recursive: true });
  fs.writeFileSync(path.join(rn, 'package.json'), '{"name":"react-native","version":"0.88.0"}');
  const compiler = path.join(rn, 'node_modules/hermes-compiler');
  if (withCompiler) {
    const bin = path.join(compiler, 'hermesc', executable);
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.writeFileSync(path.join(compiler, 'package.json'), '{"name":"hermes-compiler","version":"260318099.0.4"}');
    fs.writeFileSync(bin, 'compiler fixture');
    return { root, bin };
  }
  return { root, bin: '' };
}

beforeEach(() => {
  vi.mocked(execFileSync).mockReset();
  vi.mocked(execFileSync).mockImplementation(() => { throw new Error('No compiler on PATH'); });
});
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('project Hermes compiler and evidence', () => {
  it('resolves hermes-compiler from React Native and keeps caches separate per project', () => {
    const first = project();
    const second = project();
    const verifier = new HermesBytecodeVerifier();
    expect(verifier.getHermescPath(first.root)).toBe(first.bin);
    expect(verifier.getHermescPath(second.root)).toBe(second.bin);
  });

  it('retains legacy bundled compiler discovery', () => {
    const { root } = project(false);
    const bin = path.join(root, 'node_modules/react-native/sdks/hermesc', executable);
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    fs.writeFileSync(bin, 'legacy compiler');
    expect(new HermesBytecodeVerifier().getHermescPath(root)).toBe(bin);
  });

  it('never calls static-only success bytecode verification', () => {
    const { root } = project(false);
    const result = new HermesBytecodeVerifier().verifyCode('const value = 1;', 'input.js', root);
    expect(result).toMatchObject({ valid: true, status: 'unavailable', bytecodeVerified: false, engineUsed: 'sovereign_fallback' });
    expect(result.bytecodeSizeBytes).toBeUndefined();
  });

  it('requires actual output and cleans up nested source names without invoking a shell', () => {
    const { root, bin } = project();
    let source = '';
    vi.mocked(execFileSync).mockImplementation((_file, args) => {
      const argv = Array.isArray(args) ? args : [];
      source = String(argv[3]);
      expect(fs.readFileSync(source, 'utf8')).toBe('const value = 1;');
      fs.writeFileSync(String(argv[argv.indexOf('-out') + 1]), Buffer.from([1, 2, 3, 4]));
      return Buffer.from('');
    });
    const result = new HermesBytecodeVerifier().verifyCode('const value = 1;', 'app/nested/input.js', root);
    expect(result).toMatchObject({ valid: true, status: 'compiled', bytecodeVerified: true, compilerPath: bin, bytecodeSizeBytes: 4 });
    expect(execFileSync).toHaveBeenCalledWith(bin, expect.any(Array), expect.objectContaining({ shell: false, windowsHide: true, timeout: 5000 }));
    expect(fs.existsSync(source)).toBe(false);
  });

  it('rejects zero-exit compiler runs that produce no bytecode', () => {
    const { root } = project();
    vi.mocked(execFileSync).mockReturnValue(Buffer.from(''));
    const result = new HermesBytecodeVerifier().verifyCode('const value = 1;', 'input.js', root);
    expect(result).toMatchObject({ valid: false, bytecodeVerified: false, status: 'rejected' });
    expect(result.error).toContain('without producing');
  });

  it('preserves real compiler rejection and source position', () => {
    const { root } = project();
    vi.mocked(execFileSync).mockImplementation(() => {
      throw Object.assign(new Error('exit 2'), { stderr: Buffer.from('input.js:1:42: error: invalid destructuring target') });
    });
    const result = new HermesBytecodeVerifier().verifyCode('function make() { return async (...[input, options]) => input; }', 'input.js', root);
    expect(result).toMatchObject({ valid: false, bytecodeVerified: false, status: 'rejected', engineUsed: 'native_hermesc', line: 1, column: 42 });
    expect(result.error).toBe('invalid destructuring target');
  });

  it('does not replace an explicit missing compiler with an unrelated installation', () => {
    const { root } = project();
    const verifier = new HermesBytecodeVerifier(path.join(root, 'missing-hermesc'));
    expect(verifier.getHermescPath(root)).toBeNull();
    expect(execFileSync).not.toHaveBeenCalled();
  });
});
