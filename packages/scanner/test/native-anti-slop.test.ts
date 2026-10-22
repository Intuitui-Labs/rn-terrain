import { describe, it, expect } from 'vitest';
import { NativeAntiSlopEngine } from '../src/rules/native-anti-slop-rules.js';

describe('NativeAntiSlopEngine (Classic Agentic Mobile Footguns)', () => {
  const engine = new NativeAntiSlopEngine();

  it('detects raw data fetching in useEffect (RAW_EFFECT_FETCH)', () => {
    const code = `
      export function BadComponent() {
        useEffect(() => {
          fetch('https://api.example.com/users').then(res => res.json());
        }, []);
        return <View />;
      }
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'RAW_EFFECT_FETCH')).toBe(true);
  });

  it('detects secret leaks in client EXPO_PUBLIC environment variables', () => {
    const code = `
      const apiKey = process.env.EXPO_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'EXPO_PUBLIC_SECRET_LEAK')).toBe(true);
  });

  it('allows safe EXPO_PUBLIC environment variables', () => {
    const code = `
      const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'EXPO_PUBLIC_SECRET_LEAK')).toBe(false);
  });

  it('detects unvirtualized collection in ScrollView (UNVIRTUALIZED_COLLECTION)', () => {
    const code = `
      export function List({ items }) {
        return (
          <ScrollView>
            {items.map(item => <Text key={item.id}>{item.title}</Text>)}
          </ScrollView>
        );
      }
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'UNVIRTUALIZED_COLLECTION')).toBe(true);
  });

  it('detects severed Reanimated worklet import drift', () => {
    const code = `
      import { runOnJS, useSharedValue } from 'react-native-reanimated';
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'REANIMATED_WORKLET_IMPORT_DRIFT')).toBe(true);
  });

  it('flags React 19 forwardRef deprecation as warning', () => {
    const code = `
      const MyInput = forwardRef((props, ref) => <TextInput ref={ref} />);
    `;
    const findings = engine.diagnoseSource(code);
    expect(findings.some((f) => f.ruleId === 'REACT_19_FORWARD_REF_DEPRECATION')).toBe(true);
  });
});
