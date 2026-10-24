/**
 * @file BabelAstScannerAdapter.ts
 * Consumer AST Scanner implementing IAstUsageScannerPort using Babel Parser & Traverse.
 * Tracks named, default, and namespace member expressions (e.g. React.useOptimistic, Gesture.Pan).
 */

import fs from 'node:fs';
import { parse } from '@babel/parser';
import traversePkg from '@babel/traverse';
import type { IAstUsageScannerPort, SnippetScanResult } from '../ports/IAstUsageScannerPort.js';
import type {
  ConsumerUsageInventory,
  ConsumerUsageNode,
  RedundantUsage,
  DifferentialEngineOptions,
} from '../models/CapabilityTypes.js';

// Support both ESM and CJS bundle imports of babel traverse
const traverse = (traversePkg as any).default || traversePkg;

export class BabelAstScannerAdapter implements IAstUsageScannerPort {
  public async scanFiles(
    files: string[],
    targetPackages: string[],
    options?: DifferentialEngineOptions,
  ): Promise<ConsumerUsageInventory> {
    const usedCapabilities = new Map<string, ConsumerUsageNode>();
    const monorepoReExports = new Map<string, string[]>();

    for (const filePath of files) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');

        // Fast-path heuristic filter: only run full AST parser if the file references target package
        if (targetPackages && targetPackages.length > 0) {
          const mentionsTarget = targetPackages.some((pkg) => content.includes(pkg));
          if (!mentionsTarget) continue;
        }

        const res = await this.scanSnippet(content, filePath, targetPackages, options);

        for (const [capId, meta] of res.usedCapabilities.entries()) {
          const parts = capId.split(':');
          const packageName = parts[0] || '';
          const symbolName = parts[1] || '';

          const existing = usedCapabilities.get(capId);
          if (existing) {
            existing.fileOccurrences += meta.occurrences;
            existing.sourceLocations.push({ filePath, line: 1 });
          } else {
            usedCapabilities.set(capId, {
              capabilityId: capId,
              packageName,
              symbolName,
              fileOccurrences: meta.occurrences,
              sourceLocations: [{ filePath, line: 1 }],
              importType: meta.importType as any,
            });
          }
        }
      } catch {
        // Skip unparseable files
      }
    }

    return {
      consumerName: 'consumer-app',
      usedCapabilities,
      monorepoReExports,
    };
  }

  public async scanSnippet(
    snippet: string,
    filePath: string,
    targetPackages?: string[],
    options?: DifferentialEngineOptions,
  ): Promise<SnippetScanResult> {
    const usedCapabilities = new Map<string, { occurrences: number; importType: string }>();
    const redundantUsages: RedundantUsage[] = [];

    // Track active package aliases in this file
    // e.g. "React" -> "react", "RNGesture" -> "react-native-gesture-handler"
    const namespaceAliases = new Map<string, string>();
    const defaultAliases = new Map<string, string>();
    const namedAliases = new Map<string, { pkg: string; importedName: string }>();

    let ast;
    try {
      ast = parse(snippet, {
        sourceType: 'module',
        plugins: ['typescript', 'jsx'],
      });
    } catch {
      return { usedCapabilities, redundantUsages };
    }

    const isTarget = (pkgName: string) => {
      if (!targetPackages || targetPackages.length === 0) return true;
      return targetPackages.includes(pkgName) || targetPackages.some((t) => pkgName.startsWith(t + '/'));
    };

    const recordUsage = (capId: string, importType: string) => {
      const existing = usedCapabilities.get(capId);
      if (existing) {
        existing.occurrences++;
      } else {
        usedCapabilities.set(capId, { occurrences: 1, importType });
      }
    };

    // First pass: map all imports
    traverse(ast, {
      ImportDeclaration(pathNode: any) {
        const source = pathNode.node.source.value;
        if (!isTarget(source)) return;

        // Base package name: e.g. "expo-router/entry" -> "expo-router"
        const basePkg = source.startsWith('@')
          ? source.split('/').slice(0, 2).join('/')
          : source.split('/')[0];

        // Also record subpath capability if subpath import
        if (source !== basePkg) {
          recordUsage(`${basePkg}:${source.replace(basePkg, '.')}`, 'subpath');
        }

        for (const specifier of pathNode.node.specifiers) {
          if (specifier.type === 'ImportNamespaceSpecifier') {
            namespaceAliases.set(specifier.local.name, basePkg);
          } else if (specifier.type === 'ImportDefaultSpecifier') {
            defaultAliases.set(specifier.local.name, basePkg);
            recordUsage(`${basePkg}:default`, 'default');
          } else if (specifier.type === 'ImportSpecifier') {
            const importedName =
              specifier.imported.type === 'Identifier'
                ? specifier.imported.name
                : specifier.imported.value;
            const localName = specifier.local.name;
            namedAliases.set(localName, { pkg: basePkg, importedName });
            recordUsage(`${basePkg}:${importedName}`, 'named');
          }
        }
      },
    });

    // Second pass: detect MemberExpressions (React.useOptimistic, Gesture.Pan, RNGesture.Pan), calls, JSX
    traverse(ast, {
      MemberExpression(pathNode: any) {
        const obj = pathNode.node.object;
        const prop = pathNode.node.property;

        if (obj.type === 'Identifier' && prop.type === 'Identifier') {
          // Check namespace or default import: e.g. React.useOptimistic
          const pkg = namespaceAliases.get(obj.name) || defaultAliases.get(obj.name);
          if (pkg) {
            recordUsage(`${pkg}:${prop.name}`, 'member_expression');

            // Handle nested calls like Gesture.Pan()
            if (pathNode.parent.type === 'CallExpression' && pathNode.parent.callee === pathNode.node) {
              recordUsage(`${pkg}:${obj.name}.${prop.name}`, 'member_expression');
            }
            return;
          }

          // Check named import: e.g. import { Gesture as RNGesture } -> RNGesture.Pan()
          const named = namedAliases.get(obj.name);
          if (named) {
            const canonicalId = `${named.pkg}:${named.importedName}.${prop.name}`;
            recordUsage(canonicalId, 'member_expression');
          }
        }
      },
      JSXOpeningElement(pathNode: any) {
        const nameNode = pathNode.node.name;
        if (nameNode.type === 'Identifier') {
          const alias = namedAliases.get(nameNode.name);
          if (alias) {
            recordUsage(`${alias.pkg}:${alias.importedName}`, 'jsx');
          }
        } else if (nameNode.type === 'JSXMemberExpression') {
          const obj = nameNode.object;
          const prop = nameNode.property;
          if (obj.type === 'JSXIdentifier' && prop.type === 'JSXIdentifier') {
            const pkg = namespaceAliases.get(obj.name) || defaultAliases.get(obj.name);
            if (pkg) {
              recordUsage(`${pkg}:${prop.name}`, 'jsx');
            }
          }
        }
      },
    });

    // Redundancy detection (React Compiler / React 19)
    if (options?.reactCompilerEnabled) {
      if (usedCapabilities.has('react:useMemo')) {
        redundantUsages.push({
          capabilityId: 'react:useMemo',
          reason: 'COMPILER_MANAGED',
          description: 'Automatic memoization active via React Compiler; manual useMemo is redundant.',
          occurrences: usedCapabilities.get('react:useMemo')!.occurrences,
          files: [filePath],
        });
      }
      if (usedCapabilities.has('react:useCallback')) {
        redundantUsages.push({
          capabilityId: 'react:useCallback',
          reason: 'COMPILER_MANAGED',
          description: 'Automatic memoization active via React Compiler; manual useCallback is redundant.',
          occurrences: usedCapabilities.get('react:useCallback')!.occurrences,
          files: [filePath],
        });
      }
    }

    if (usedCapabilities.has('react:forwardRef')) {
      redundantUsages.push({
        capabilityId: 'react:forwardRef',
        reason: 'REACT19_PROP_REPLACED',
        description: 'React 19 supports ref directly as a component prop; forwardRef is legacy boilerplate.',
        occurrences: usedCapabilities.get('react:forwardRef')!.occurrences,
        files: [filePath],
      });
    }

    return { usedCapabilities, redundantUsages };
  }

  public async scanSnippetWithCompilerCheck(
    snippet: string,
    options?: { reactCompilerEnabled?: boolean },
  ): Promise<SnippetScanResult> {
    return this.scanSnippet(snippet, 'test.tsx', ['react', 'react-native-gesture-handler'], {
      reactCompilerEnabled: options?.reactCompilerEnabled ?? true,
    });
  }
}
