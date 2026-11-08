/**
 * @file CapabilityTypes.ts
 * Core domain types and contracts for the Dependency Capability Differential Engine.
 * Zero-runtime-bloat, pure contract definitions.
 */

export type CapabilityKind =
  | 'FUNCTION'
  | 'HOOK'
  | 'COMPONENT'
  | 'TYPE'
  | 'NAMESPACE'
  | 'CONFIG_PLUGIN'
  | 'BABEL_PLUGIN'
  | 'SUBPATH_EXPORT';

export interface PackageCapabilityNode {
  id: string; // e.g. "react:useActionState" or "expo:expo-observe"
  packageName: string;
  subpath: string; // '.' or './audio'
  name: string;
  kind: CapabilityKind;
  isDeprecated: boolean;
  deprecationNotice?: string;
  sinceVersion?: string;
}

export interface UpstreamCapabilityGraph {
  packageName: string;
  version: string;
  totalCapabilities: number;
  nodes: Map<string, PackageCapabilityNode>;
  subpaths: string[];
  /** Sub-paths whose names could not be read (pattern keys, missing declarations), so counts are partial. */
  unreadSubpaths?: string[];
}

export interface ConsumerUsageNode {
  capabilityId: string;
  packageName: string;
  symbolName: string;
  fileOccurrences: number;
  sourceLocations: Array<{ filePath: string; line: number }>;
  importType: 'named' | 'default' | 'namespace' | 'member_expression' | 'config_manifest';
}

export interface ConsumerUsageInventory {
  consumerName: string;
  usedCapabilities: Map<string, ConsumerUsageNode>;
  monorepoReExports: Map<string, string[]>;
}

export interface RedundantUsage {
  capabilityId: string;
  reason: 'COMPILER_MANAGED' | 'REACT19_PROP_REPLACED' | 'FABRIC_DEPRECATED';
  description: string;
  occurrences: number;
  files: string[];
}

export interface CapabilityGuidanceContract {
  capabilityId: string; // e.g. "react:useActionState"
  packageName: string; // "react"
  symbolName: string; // "useActionState"
  intent: string; // Purpose & context
  canonicalSnippet: string; // Verified 2-3 line TypeScript snippet
  displaces: string[]; // Legacy patterns displaced
  antiPatterns: string[]; // Banned/dangerous practices
  reactCompilerStatus: 'MANAGED' | 'MANUAL_REQUIRED' | 'NEUTRAL';
  displacementStatus?: {
    isDisplaced: boolean;
    displacedBy?: string;
    rationale?: string;
  };
}

export interface DependencyDifferential {
  packageName: string;
  installedVersion: string;
  totalCapabilitiesCount: number;
  utilizedCapabilitiesCount: number;
  utilizationRatio: number; // 0.0 to 1.0
  activeCapabilities: PackageCapabilityNode[];
  unusedCapabilities: PackageCapabilityNode[];
  redundantUsages: RedundantUsage[];
  isManifestProtected: boolean;
  manifestReason?: string;
  guidanceDossier?: CapabilityGuidanceContract[];
  unreadSubpaths?: string[];
}

export interface DifferentialEngineOptions {
  platform?: 'native' | 'web' | 'ios' | 'android';
  reactCompilerEnabled?: boolean;
  maxTraversalDepth?: number;
}
