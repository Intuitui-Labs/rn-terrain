/**
 * @file index.ts
 * Public entrypoint for the Differential Engine module.
 */

export * from './models/CapabilityTypes.js';
export * from './ports/ICapabilityIntrospectorPort.js';
export * from './ports/IAstUsageScannerPort.js';
export * from './ports/IConfigManifestScannerPort.js';
export * from './ports/ICapabilityGuidancePort.js';
export * from './adapters/DtsAstIntrospectorAdapter.js';
export * from './adapters/BabelAstScannerAdapter.js';
export * from './adapters/ConfigManifestScannerAdapter.js';
export * from './adapters/SemanticGuidanceAdapter.js';
export * from './DifferentialEngine.js';
export * from './SubstrateHierarchyEngine.js';
