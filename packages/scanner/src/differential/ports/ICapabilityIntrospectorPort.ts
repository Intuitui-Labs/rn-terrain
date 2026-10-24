/**
 * @file ICapabilityIntrospectorPort.ts
 * Driven port for extracting total package capabilities from upstream packages.
 */

import type { UpstreamCapabilityGraph, DifferentialEngineOptions } from '../models/CapabilityTypes.js';

export interface ICapabilityIntrospectorPort {
  /**
   * Introspect an installed package on disk to discover all subpaths, exports,
   * functions, hooks, and types.
   */
  introspectPackage(
    packageDirOrName: string,
    options?: DifferentialEngineOptions,
  ): Promise<UpstreamCapabilityGraph>;

  /**
   * Introspect from direct code / type declarations (used for in-memory & testing).
   */
  introspectFromDtsSnippet(
    packageName: string,
    dtsSource: string,
    options?: DifferentialEngineOptions,
  ): UpstreamCapabilityGraph;
}
