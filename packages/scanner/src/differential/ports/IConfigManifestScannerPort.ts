/**
 * @file IConfigManifestScannerPort.ts
 * Port for inspecting build-time manifests (app.json, babel.config, metro.config)
 * to shield build-time plugins from being flagged as dead weight.
 */

export interface ManifestProtectionResult {
  isProtected: boolean;
  manifestFile?: string;
  reason?: string;
}

export interface IConfigManifestScannerPort {
  /**
   * Check if a given package is active in app.json plugins, babel presets, or metro plugins.
   */
  checkProtection(
    packageName: string,
    projectRoot: string,
    appJsonContent?: Record<string, any>,
  ): Promise<ManifestProtectionResult>;
}
