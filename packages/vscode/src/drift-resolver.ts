import crypto from 'node:crypto';

export const DEBOUNCE_DELAY_MS = 250; // 250ms trailing debounce budget to protect Extension Host

export function createTokenHash(token: string): string {
  return crypto.createHash('sha256').update((token || '').trim()).digest('hex').substring(0, 8);
}

export interface ShiftResolution {
  line: number;
  startCol: number;
  endCol: number;
}

export function resolveTargetRange(
  lines: string[],
  originalRange: { line: number; startCol: number; endCol: number },
  expectedToken: string,
  searchWindow = 3,
): ShiftResolution | null {
  const lineNum = originalRange.line;
  const token = (expectedToken || '').trim();
  if (!token) return null;

  // 1. Check exact original line and column first
  if (lineNum >= 0 && lineNum < lines.length) {
    const origLine = lines[lineNum];
    if (origLine !== undefined) {
      if (origLine.substring(originalRange.startCol, originalRange.endCol).trim() === token) {
        return originalRange;
      }
      // Check anywhere on the original line
      const idx = origLine.indexOf(token);
      if (idx !== -1) {
        return { line: lineNum, startCol: idx, endCol: idx + token.length };
      }
    }
  }

  // 2. Scan surrounding lines (+/- searchWindow) for line drift
  for (let offset = 1; offset <= searchWindow; offset++) {
    // Check down (+offset)
    const downLine = lineNum + offset;
    if (downLine < lines.length) {
      const downLineText = lines[downLine];
      if (downLineText !== undefined) {
        const idx = downLineText.indexOf(token);
        if (idx !== -1) {
          return { line: downLine, startCol: idx, endCol: idx + token.length };
        }
      }
    }
    // Check up (-offset)
    const upLine = lineNum - offset;
    if (upLine >= 0 && upLine < lines.length) {
      const upLineText = lines[upLine];
      if (upLineText !== undefined) {
        const idx = upLineText.indexOf(token);
        if (idx !== -1) {
          return { line: upLine, startCol: idx, endCol: idx + token.length };
        }
      }
    }
  }

  return null;
}
