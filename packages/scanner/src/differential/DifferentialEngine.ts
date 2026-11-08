/**
 * @file DifferentialEngine.ts
 * Core Orchestrator for the Upstream Dependency Capability & Utilization Differential.
 */

import type { ICapabilityIntrospectorPort } from './ports/ICapabilityIntrospectorPort.js';
import type { IAstUsageScannerPort } from './ports/IAstUsageScannerPort.js';
import type { IConfigManifestScannerPort } from './ports/IConfigManifestScannerPort.js';
import type { ICapabilityGuidancePort } from './ports/ICapabilityGuidancePort.js';
import type {
  DependencyDifferential,
  PackageCapabilityNode,
  RedundantUsage,
  CapabilityGuidanceContract,
  DifferentialEngineOptions,
} from './models/CapabilityTypes.js';

export interface DifferentialEngineDeps {
  introspector: ICapabilityIntrospectorPort;
  scanner: IAstUsageScannerPort;
  manifestScanner?: IConfigManifestScannerPort;
  guidance?: ICapabilityGuidancePort;
}

export interface EvaluationContext {
  packageDir?: string;
  sourceFiles?: string[];
  projectRoot?: string;
  appJson?: Record<string, any>;
  dtsSnippet?: string;
  sourceSnippet?: string;
}

export class DifferentialEngine {
  private introspector: ICapabilityIntrospectorPort;
  private scanner: IAstUsageScannerPort;
  private manifestScanner?: IConfigManifestScannerPort;
  private guidance?: ICapabilityGuidancePort;

  constructor(deps: DifferentialEngineDeps) {
    this.introspector = deps.introspector;
    this.scanner = deps.scanner;
    this.manifestScanner = deps.manifestScanner;
    this.guidance = deps.guidance;
  }

  public async evaluatePackage(
    packageName: string,
    context: EvaluationContext,
    options?: DifferentialEngineOptions,
  ): Promise<DependencyDifferential> {
    // 1. Upstream Introspection
    let upstreamGraph;
    if (context.dtsSnippet) {
      upstreamGraph = this.introspector.introspectFromDtsSnippet(
        packageName,
        context.dtsSnippet,
        options,
      );
    } else if (context.packageDir) {
      upstreamGraph = await this.introspector.introspectPackage(context.packageDir, options);
    } else {
      // Fallback empty graph
      upstreamGraph = {
        packageName,
        version: '0.0.0',
        totalCapabilities: 0,
        nodes: new Map<string, PackageCapabilityNode>(),
        subpaths: [],
      };
    }

    // 2. Downstream Consumer Scan
    const usedCapabilities = new Map<string, any>();
    const redundantUsages: RedundantUsage[] = [];

    if (context.sourceSnippet) {
      const res = await this.scanner.scanSnippet(
        context.sourceSnippet,
        'snippet.tsx',
        [packageName],
        options,
      );
      for (const [k, v] of res.usedCapabilities.entries()) {
        usedCapabilities.set(k, v);
      }
      redundantUsages.push(...res.redundantUsages);
    } else if (context.sourceFiles && context.sourceFiles.length > 0) {
      const inventory = await this.scanner.scanFiles(
        context.sourceFiles,
        [packageName],
        options,
      );
      for (const [k, v] of inventory.usedCapabilities.entries()) {
        usedCapabilities.set(k, v);
      }
    }

    // 3. Check Manifest Protection (Build-time plugins)
    let isManifestProtected = false;
    let manifestReason: string | undefined;

    if (this.manifestScanner && context.projectRoot) {
      const protection = await this.manifestScanner.checkProtection(
        packageName,
        context.projectRoot,
        context.appJson,
      );
      isManifestProtected = protection.isProtected;
      manifestReason = protection.reason;
    } else if (context.appJson && context.appJson.expo?.plugins) {
      // Inline check for testing
      const plugins = context.appJson.expo.plugins;
      const found = plugins.some((p: any) =>
        typeof p === 'string'
          ? p === packageName || p.startsWith(`${packageName}/`)
          : Array.isArray(p) && (p[0] === packageName || p[0].startsWith(`${packageName}/`)),
      );
      if (found) {
        isManifestProtected = true;
        manifestReason = 'Configured as an active Expo Config Plugin in app.json';
      }
    }

    // 4. Calculate Differential
    const activeCapabilities: PackageCapabilityNode[] = [];
    const unusedCapabilities: PackageCapabilityNode[] = [];

    for (const [nodeId, node] of upstreamGraph.nodes.entries()) {
      if (usedCapabilities.has(nodeId) || usedCapabilities.has(`${packageName}:${node.name}`)) {
        activeCapabilities.push(node);
      } else {
        unusedCapabilities.push(node);
      }
    }

    const totalCapabilitiesCount = Math.max(upstreamGraph.totalCapabilities, activeCapabilities.length);
    let utilizedCapabilitiesCount = activeCapabilities.length;

    // If protected by manifest but has 0 code imports, grant 1 virtual active capability
    if (isManifestProtected && utilizedCapabilitiesCount === 0) {
      utilizedCapabilitiesCount = 1;
    }

    const utilizationRatio =
      totalCapabilitiesCount > 0
        ? Math.min(1.0, Number((utilizedCapabilitiesCount / totalCapabilitiesCount).toFixed(3)))
        : isManifestProtected
          ? 1.0
          : 0.0;

    // 5. Synthesize Guidance Dossier for Unused & High-Impact Capabilities
    const guidanceDossier: CapabilityGuidanceContract[] = [];
    if (this.guidance) {
      // Collect guidance for unused capabilities
      for (const un of unusedCapabilities) {
        const guide = this.guidance.getGuidance(un.id) || this.guidance.getGuidance(`${packageName}:${un.name}`);
        if (guide) {
          guidanceDossier.push(guide);
        }
      }
      // Also collect guidance for package in general if dossier is small
      if (guidanceDossier.length === 0) {
        guidanceDossier.push(...this.guidance.getGuidanceForPackage(packageName));
      }
    }

    return {
      packageName,
      installedVersion: upstreamGraph.version,
      totalCapabilitiesCount,
      utilizedCapabilitiesCount,
      utilizationRatio,
      activeCapabilities,
      unusedCapabilities,
      redundantUsages,
      isManifestProtected,
      manifestReason,
      guidanceDossier: guidanceDossier.length > 0 ? guidanceDossier : undefined,
      unreadSubpaths: upstreamGraph.unreadSubpaths,
    };
  }

  public formatReport(diff: DependencyDifferential): string {
    const lines: string[] = [];
    lines.push(`### Dependency Capability Differential: ${diff.packageName} (v${diff.installedVersion})`);
    lines.push(`- **Total Capabilities Declared**: ${diff.totalCapabilitiesCount}`);
    lines.push(`- **Capabilities Actively Utilized**: ${diff.utilizedCapabilitiesCount}`);
    lines.push(`- **Utilization Ratio**: ${(diff.utilizationRatio * 100).toFixed(1)}%`);

    if (diff.isManifestProtected) {
      lines.push(`- **Manifest Protection**: 🛡️ Shielded (${diff.manifestReason})`);
    }

    if (diff.redundantUsages.length > 0) {
      lines.push(`\n#### ⚠️ Redundancy & Modernization Flags:`);
      for (const red of diff.redundantUsages) {
        lines.push(`- \`${red.capabilityId}\` (${red.occurrences}x): ${red.description}`);
      }
    }

    if (diff.activeCapabilities.length > 0) {
      lines.push(`\n#### Active Capabilities (${diff.activeCapabilities.length}):`);
      for (const act of diff.activeCapabilities.slice(0, 20)) {
        lines.push(`  - [${act.kind}] \`${act.name}\``);
      }
      if (diff.activeCapabilities.length > 20) {
        lines.push(`  - ... and ${diff.activeCapabilities.length - 20} more`);
      }
    }

    if (diff.unusedCapabilities.length > 0) {
      lines.push(`\n#### Unused Capabilities (${diff.unusedCapabilities.length}):`);
      for (const un of diff.unusedCapabilities.slice(0, 15)) {
        lines.push(`  - [${un.kind}] \`${un.name}\``);
      }
      if (diff.unusedCapabilities.length > 15) {
        lines.push(`  - ... and ${diff.unusedCapabilities.length - 15} more`);
      }
    }

    if (diff.guidanceDossier && diff.guidanceDossier.length > 0) {
      lines.push(`\n#### 🧠 Agent Guidance Dossier (Intent, Modern Snippets & Displacements):`);
      for (const g of diff.guidanceDossier.slice(0, 6)) {
        lines.push(`\n  • **\`${g.capabilityId}\`**`);
        lines.push(`    - *Intent*: ${g.intent}`);
        if (g.canonicalSnippet) {
          lines.push(`    - *Canonical Snippet*:`);
          lines.push(`      \`\`\`tsx\n      ${g.canonicalSnippet.split('\n').join('\n      ')}\n      \`\`\``);
        }
        if (g.displacementStatus?.isDisplaced) {
          lines.push(`    - ⚡ *Displacement Status*: Displaced by **${g.displacementStatus.displacedBy}** (${g.displacementStatus.rationale})`);
        }
        if (g.antiPatterns.length > 0) {
          lines.push(`    - ⚠️ *Anti-Pattern*: ${g.antiPatterns[0]}`);
        }
      }
    }

    return lines.join('\n');
  }
}
