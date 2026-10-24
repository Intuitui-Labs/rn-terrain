/**
 * @file ICapabilityGuidancePort.ts
 * Hexagonal Port for Semantic Capability Guidance and Affordance Contracts.
 */

import type { CapabilityGuidanceContract } from '../models/CapabilityTypes.js';

export interface ICapabilityGuidancePort {
  /**
   * Retrieves guidance contract for a specific capability identifier (e.g. "react:useActionState").
   */
  getGuidance(capabilityId: string): CapabilityGuidanceContract | null;

  /**
   * Retrieves all guidance contracts for an entire package.
   */
  getGuidanceForPackage(packageName: string): CapabilityGuidanceContract[];

  /**
   * Extracts and synthesizes machine-usable guidance contracts from JSDoc comments in TypeScript declarations.
   */
  synthesizeGuidanceFromDts(packageName: string, dtsContent: string): CapabilityGuidanceContract[];
}
