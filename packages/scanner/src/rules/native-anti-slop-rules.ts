/**
 * @file native-anti-slop-rules.ts
 * AST & Pattern Rules targeting the 5 Classic Mobile Anti-Slop Footguns:
 * 1. RAW_EFFECT_FETCH: Raw data-fetching inside useEffect without TanStack/PowerSync
 * 2. EXPO_PUBLIC_SECRET_LEAK: Leaked private secrets in client-exposed EXPO_PUBLIC_* env vars
 * 3. UNVIRTUALIZED_COLLECTION: Non-virtualized .map() collections rendered directly inside ScrollView
 * 4. REANIMATED_WORKLET_IMPORT_DRIFT: Worklet primitives imported from react-native-reanimated instead of react-native-worklets
 * 5. REACT_19_FORWARD_REF_DEPRECATION: Unnecessary forwardRef wrappers deprecated in React 19
 */

export interface AntiSlopFinding {
  ruleId:
    | 'RAW_EFFECT_FETCH'
    | 'EXPO_PUBLIC_SECRET_LEAK'
    | 'UNVIRTUALIZED_COLLECTION'
    | 'REANIMATED_WORKLET_IMPORT_DRIFT'
    | 'REACT_19_FORWARD_REF_DEPRECATION';
  severity: 'error' | 'warning';
  title: string;
  message: string;
  filePath?: string;
  line: number;
  column: number;
  snippet: string;
  remediationAdvice: string;
}

export class NativeAntiSlopEngine {
  private allowedPublicKeys = new Set([
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_POSTHOG_KEY',
    'EXPO_PUBLIC_POSTHOG_HOST',
    'EXPO_PUBLIC_APP_ENV',
    'EXPO_PUBLIC_APP_VARIANT',
    'EXPO_PUBLIC_SENTRY_DSN',
    'EXPO_PUBLIC_GROWTHBOOK_CLIENT_KEY',
  ]);

  /**
   * Diagnoses source code string against mobile anti-slop rules
   */
  public diagnoseSource(sourceCode: string, filePath: string = 'Component.tsx'): AntiSlopFinding[] {
    const findings: AntiSlopFinding[] = [];
    const lines = sourceCode.split(/\r?\n/);

    // 1. RAW_EFFECT_FETCH (error)
    // Precise block matching: match useEffect block specifically containing data fetch
    const effectBlockRegex = /useEffect\s*\(\s*(?:async\s*)?\(\)\s*=>\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
    let effectMatch: RegExpExecArray | null;
    while ((effectMatch = effectBlockRegex.exec(sourceCode)) !== null) {
      const blockBody = effectMatch[1] ?? '';
      if (/(?:fetch\(|axios\.|supabase\.from|client\.query\()/.test(blockBody)) {
        const lineIdx = sourceCode.slice(0, effectMatch.index).split(/\r?\n/).length;
        findings.push({
          ruleId: 'RAW_EFFECT_FETCH',
          severity: 'error',
          title: 'Raw Data-Fetching in useEffect',
          message: 'Raw data-fetching inside useEffect detected. Use TanStack Query (useQuery) or PowerSync useLiveQuery.',
          filePath,
          line: lineIdx,
          column: 1,
          snippet: lines[lineIdx - 1] || 'useEffect(...)',
          remediationAdvice: 'Migrate to useQuery() from @tanstack/react-query or useLiveQuery() from @powersync/react.',
        });
      }
    }

    // 2. EXPO_PUBLIC_SECRET_LEAK (error)
    const secretRegex = /EXPO_PUBLIC_[A-Z0-9_]*(?:SECRET|PRIVATE|SERVICE_ROLE|ADMIN_KEY|TOKEN)[A-Z0-9_]*/g;
    let match: RegExpExecArray | null;
    while ((match = secretRegex.exec(sourceCode)) !== null) {
      const keyName = match[0];
      if (!this.allowedPublicKeys.has(keyName)) {
        // Find line number
        const charIdx = match.index;
        const lineIdx = sourceCode.slice(0, charIdx).split('\n').length;
        findings.push({
          ruleId: 'EXPO_PUBLIC_SECRET_LEAK',
          severity: 'error',
          title: 'Potential Secret Leaked in Client Environment Variable',
          message: `Variable ${keyName} appears to contain a secret token/key. Client bundles expose all EXPO_PUBLIC_* variables.`,
          filePath,
          line: lineIdx,
          column: 1,
          snippet: keyName,
          remediationAdvice: 'Store secrets on the server or inject them via secure server routes.',
        });
      }
    }

    // 3. UNVIRTUALIZED_COLLECTION (error)
    // Match unvirtualized collection rendering (dynamic domain arrays mapped inside vertical ScrollView)
    // Ignore horizontal toolbars (<ScrollView horizontal), static tuples, option sets, or component wrappers
    const unvirtualizedRegex = /<ScrollView(?![^>]*\bhorizontal\b)[^>]*>[\s\S]*?\{(?:data|items|surveys|historyItems|users|entities|results|records|submissions|rows|columns|products|cards|list)\.map\(/m;
    if (unvirtualizedRegex.test(sourceCode)) {
      const mapLineIdx = lines.findIndex((l) => /\{(?:data|items|surveys|historyItems|users|entities|results|records|submissions|rows|columns|products|cards|list)\.map\(/.test(l));
      findings.push({
        ruleId: 'UNVIRTUALIZED_COLLECTION',
        severity: 'error',
        title: 'Non-Virtualized Collection in ScrollView',
        message: 'Non-virtualized collection (.map) inside ScrollView detected. Degrades memory and frame rate on mobile.',
        filePath,
        line: mapLineIdx >= 0 ? mapLineIdx + 1 : 1,
        column: 1,
        snippet: lines[mapLineIdx >= 0 ? mapLineIdx : 0] || '<ScrollView>',
        remediationAdvice: 'Replace ScrollView + .map with FlashList (@shopify/flash-list) or LegendList.',
      });
    }

    // 4. REANIMATED_WORKLET_IMPORT_DRIFT (error)
    const workletImportRegex = /import\s*\{[^}]*\b(runOnJS|runOnUI|createWorkletRuntime|makeShareableCloneRecursive)\b[^}]*\}\s*from\s*['"]react-native-reanimated['"]/;
    const workletMatch = sourceCode.match(workletImportRegex);
    if (workletMatch) {
      const lineIdx = lines.findIndex((l) => workletImportRegex.test(l));
      findings.push({
        ruleId: 'REANIMATED_WORKLET_IMPORT_DRIFT',
        severity: 'error',
        title: 'Severed Reanimated Worklet Import',
        message: 'Worklet primitives must be imported from `react-native-worklets`, NEVER from `react-native-reanimated`.',
        filePath,
        line: lineIdx >= 0 ? lineIdx + 1 : 1,
        column: 1,
        snippet: workletMatch[0],
        remediationAdvice: "Import directly from 'react-native-worklets'.",
      });
    }

    // 5. REACT_19_FORWARD_REF_DEPRECATION (warning)
    const forwardRefRegex = /React\.forwardRef\s*\(|forwardRef\s*\(/;
    if (forwardRefRegex.test(sourceCode)) {
      const lineIdx = lines.findIndex((l) => forwardRefRegex.test(l));
      findings.push({
        ruleId: 'REACT_19_FORWARD_REF_DEPRECATION',
        severity: 'warning',
        title: 'Deprecated forwardRef in React 19',
        message: 'React 19 passes `ref` directly as a standard component prop. forwardRef is deprecated.',
        filePath,
        line: lineIdx >= 0 ? lineIdx + 1 : 1,
        column: 1,
        snippet: lines[lineIdx >= 0 ? lineIdx : 0] || 'forwardRef(...)',
        remediationAdvice: 'Accept `ref` directly as a component prop instead of wrapping with forwardRef.',
      });
    }

    return findings;
  }
}
