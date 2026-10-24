import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TriageOrchestrator } from '../src/stepping-stone/triage-orchestrator.js';
import type { ITerminalPort, IProjectScannerPort } from '../src/stepping-stone/types.js';

describe('Hostile Operationalization: Dev Stepping Stone & Triage Gateway', () => {
  let mockTerminal: ITerminalPort;
  let mockScanner: IProjectScannerPort;
  let loggedOutput: string[] = [];

  beforeEach(() => {
    loggedOutput = [];
    mockTerminal = {
      isInteractive: true,
      mode: 'humane',
      setMode: vi.fn((m) => {
        mockTerminal.mode = m;
      }),
      promptSelect: vi.fn(),
      renderDashboard: vi.fn((sig, pres) => {
        loggedOutput.push(`DASHBOARD: ${sig.framework} | Mode: ${mockTerminal.mode} | Prescriptions: ${pres.length}`);
      }),
      renderError: vi.fn((err) => {
        loggedOutput.push(`ERROR: ${err}`);
      }),
    };

    mockScanner = {
      detectSignature: vi.fn(),
      resolveMonorepoAppDirs: vi.fn(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ─── HOSTILE TEST 1: Non-TTY & CI Deadlock Prevention ──────────────────────
  it('Hostile Test 1: Deflects non-TTY deadlock in CI environments', async () => {
    // 1. Arrange: Non-interactive CI environment
    mockTerminal = { ...mockTerminal, isInteractive: false };

    vi.mocked(mockScanner.detectSignature).mockResolvedValueOnce({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated'],
      agentShieldStatus: 'missing',
      activePath: '.',
    });

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    // 2. Act: Run zero-arg triage
    const exitCode = await orchestrator.executeZeroArgTriage('.');

    // 3. Assert: Must NOT trigger any interactive prompt, must render dashboard and return 0
    expect(mockTerminal.promptSelect).not.toHaveBeenCalled();
    expect(mockTerminal.renderDashboard).toHaveBeenCalledOnce();
    expect(exitCode).toBe(0);
  });

  // ─── HOSTILE TEST 2: Monorepo Root Substrate Discovery ─────────────────────
  it('Hostile Test 2: Recursively discovers nested apps when run from monorepo root', async () => {
    // 1. Arrange: User runs command at workspace root with no direct react-native dep
    vi.mocked(mockScanner.detectSignature).mockResolvedValueOnce({
      isReactNative: false,
      framework: 'unknown',
      isNewArchitecture: false,
      isMonorepoRoot: true,
      workspaceApps: ['apps/gurudevi-mobile'],
      installedNativePackages: [],
      agentShieldStatus: 'missing',
      activePath: '.',
    });

    // User selects the discovered mobile app, then selects exit at main menu
    vi.mocked(mockTerminal.promptSelect)
      .mockResolvedValueOnce('apps/gurudevi-mobile')
      .mockResolvedValueOnce('exit');

    // Second scan inspects the targeted mobile app
    vi.mocked(mockScanner.detectSignature).mockResolvedValueOnce({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated', 'react-native-gesture-handler'],
      agentShieldStatus: 'missing',
      activePath: 'apps/gurudevi-mobile',
    });

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    // 2. Act
    const exitCode = await orchestrator.executeZeroArgTriage('.');

    // 3. Assert: Prompted user to choose discovered mobile app, then rendered dashboard
    expect(mockTerminal.promptSelect).toHaveBeenCalledWith(
      expect.stringMatching(/monorepo/i),
      expect.arrayContaining([expect.objectContaining({ value: 'apps/gurudevi-mobile' })])
    );
    expect(mockTerminal.renderDashboard).toHaveBeenCalledOnce();
    expect(exitCode).toBe(0);
  });

  // ─── HOSTILE TEST 3: Resilient Parsing of "catalog:" & Trailing Commas ────
  it('Hostile Test 3: Normalizes pnpm catalog: dependencies without semver crash', () => {
    // 1. Arrange: package.json containing comments, catalog:, and trailing commas
    const hostileManifest = `
    {
      // Developer comment
      "name": "hostile-app",
      "dependencies": {
        "react-native": "0.86.0",
        "react-native-reanimated": "catalog:",
      },
    }
    `;

    // 2. Act: Parser must sanitize and extract clean dependencies
    const sanitized = TriageOrchestrator.sanitizeManifest(hostileManifest);

    // 3. Assert
    expect(sanitized.dependencies['react-native']).toBe('0.86.0');
    expect(sanitized.dependencies['react-native-reanimated']).toBe('catalog:');
    expect(() => JSON.parse(JSON.stringify(sanitized))).not.toThrow();
  });

  // ─── HOSTILE TEST 4: Windows Safe ASCII Fallback ───────────────────────────
  it('Hostile Test 4: Enforces ASCII-safe badge fallbacks on non-UTF8 Windows terminals', () => {
    const isWindows = true;
    const hasUtf8 = false;

    const glyphs = TriageOrchestrator.resolveGlyphs(isWindows, hasUtf8);

    expect(glyphs.check).toBe('[OK]');
    expect(glyphs.cross).toBe('[X]');
    expect(glyphs.arrow).toBe('>');
    expect(glyphs.doctor).toBe('[DOCTOR]');
  });

  it('Hostile Test 5: Uses UTF-8 / Emoji glyphs when terminal supports UTF-8', () => {
    const isWindows = false;
    const hasUtf8 = true;

    const glyphs = TriageOrchestrator.resolveGlyphs(isWindows, hasUtf8);

    expect(glyphs.check).toBe('✔');
    expect(glyphs.cross).toBe('✖');
    expect(glyphs.arrow).toBe('❯');
    expect(glyphs.doctor).toBe('🌱');
  });

  // ─── HOSTILE TEST 6: CAC Zero-Arg Invariant ────────────────────────────────
  it('Hostile Test 6: Zero-argument invocation does not throw CACError', async () => {
    const { cac } = await import('cac');
    const { registerAllCommands } = await import('../src/commands/index.js');
    const testCli = cac('test-cli');
    registerAllCommands(testCli);

    expect(() => {
      // Must not throw CACError: missing required args for command '<package-name>'
      testCli.parse(['node', 'test-cli'], { run: false });
    }).not.toThrow();

    // Verify command is registered as optional [package-name]
    const rootCmd = testCli.commands.find((c) => c.rawName === '[package-name]');
    expect(rootCmd).toBeDefined();
  });

  // ─── HOSTILE TEST 7: Dynamic Persona Mode Toggling ─────────────────────────
  it('Hostile Test 7: Toggles seamlessly between Humane and Robotic modes in interactive session', async () => {
    vi.mocked(mockScanner.detectSignature).mockResolvedValueOnce({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated'],
      agentShieldStatus: 'installed',
      activePath: '.',
    });

    // First prompt: User chooses to toggle mode to robotic
    vi.mocked(mockTerminal.promptSelect)
      .mockResolvedValueOnce('toggle-mode')
      // Second prompt: User selects exit
      .mockResolvedValueOnce('exit');

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    const exitCode = await orchestrator.executeZeroArgTriage('.');

    expect(exitCode).toBe(0);
    expect(mockTerminal.setMode).toHaveBeenCalledWith('robotic');
    expect(mockTerminal.renderDashboard).toHaveBeenCalledTimes(2);
  });

  // ─── HOSTILE TEST 8: In-Process Action Execution & Continuous Session Loop ─
  it('Hostile Test 8: Executes doctor in-process and remains in continuous interactive loop', async () => {
    vi.mocked(mockScanner.detectSignature).mockResolvedValue({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated'],
      agentShieldStatus: 'missing',
      activePath: '.',
    });

    // 1. User selects doctor
    // 2. User selects exit
    vi.mocked(mockTerminal.promptSelect)
      .mockResolvedValueOnce('doctor')
      .mockResolvedValueOnce('exit');

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    const exitCode = await orchestrator.executeZeroArgTriage('.');

    expect(exitCode).toBe(0);
    // Rendered dashboard initially, then re-rendered after doctor completed
    expect(mockTerminal.renderDashboard).toHaveBeenCalledTimes(2);
  });

  // ─── HOSTILE TEST 9: In-Process Compass & Upgrade Execution ────────────────
  it('Hostile Test 9: Executes compass and upgrade in-process', async () => {
    vi.mocked(mockScanner.detectSignature).mockResolvedValue({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated'],
      agentShieldStatus: 'installed',
      activePath: '.',
    });

    // 1. User selects compass -> selects react-native-reanimated
    // 2. User selects upgrade
    // 3. User selects exit
    vi.mocked(mockTerminal.promptSelect)
      .mockResolvedValueOnce('compass')
      .mockResolvedValueOnce('react-native-reanimated')
      .mockResolvedValueOnce('upgrade')
      .mockResolvedValueOnce('exit');

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    const exitCode = await orchestrator.executeZeroArgTriage('.');

    expect(exitCode).toBe(0);
    expect(mockTerminal.renderDashboard).toHaveBeenCalledTimes(3);
  });

  // ─── HOSTILE TEST 10: Zero-Emoji Enforcement in Robotic In-Process Execution
  it('Hostile Test 10: In-process execution in Robotic Mode strictly emits ZERO emojis', async () => {
    mockTerminal.mode = 'robotic';

    vi.mocked(mockScanner.detectSignature).mockResolvedValue({
      isReactNative: true,
      framework: 'expo',
      frameworkVersion: '57.0.0',
      reactNativeVersion: '0.86.0',
      isNewArchitecture: true,
      isMonorepoRoot: false,
      workspaceApps: [],
      installedNativePackages: ['react-native-reanimated'],
      agentShieldStatus: 'installed',
      activePath: '.',
    });

    const consoleLogs: string[] = [];
    const logSpy = vi.spyOn(console, 'log').mockImplementation((...args) => {
      consoleLogs.push(args.join(' '));
    });

    vi.mocked(mockTerminal.promptSelect)
      .mockResolvedValueOnce('doctor')
      .mockResolvedValueOnce('exit');

    const orchestrator = new TriageOrchestrator(mockScanner, mockTerminal);

    const exitCode = await orchestrator.executeZeroArgTriage('.');

    expect(exitCode).toBe(0);

    // Regex matching all standard emoji ranges
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
    const emojiViolations = consoleLogs.filter((line) => emojiRegex.test(line));

    expect(emojiViolations).toEqual([]);
    logSpy.mockRestore();
  });
});
