/**
 * @file IAstUsageScannerPort.ts
 * Port for scanning consumer source code AST to locate active capability usages.
 */

import type { ConsumerUsageInventory, RedundantUsage, DifferentialEngineOptions } from '../models/CapabilityTypes.js';

export interface SnippetScanResult {
  usedCapabilities: Map<string, { occurrences: number; importType: string }>;
  redundantUsages: RedundantUsage[];
}

export interface IAstUsageScannerPort {
  /**
   * Scan consumer source files across an application / monorepo workspace.
   */
  scanFiles(
    files: string[],
    targetPackages: string[],
    options?: DifferentialEngineOptions,
  ): Promise<ConsumerUsageInventory>;

  /**
   * Scan an in-memory snippet (for unit tests and scoped verification).
   */
  scanSnippet(
    snippet: string,
    filePath: string,
    targetPackages?: string[],
    options?: DifferentialEngineOptions,
  ): Promise<SnippetScanResult>;
}
