/**
 * @file schema-grant-port.ts
 * Hexagonal Driven Port for Database Schema Exposure & Access Grant Auditing.
 *
 * Decouples core capability verification from specific cloud backend providers
 * (Supabase, Firebase, Cloudflare D1, Neon, custom PostgREST, etc.).
 */

export interface RoleGrantDetail {
  role: string;
  privileges: string[]; // e.g. ['ALL'], ['SELECT', 'INSERT', 'UPDATE', 'DELETE']
  isPubliclyExposed: boolean;
}

export interface TableGrantProfile {
  tableName: string;
  schemaName: string;
  isQuoted: boolean;
  grants: RoleGrantDetail[];
  isExposedToClient: boolean;
  missingRequiredRoles: string[];
  remediationSql?: string;
}

export interface SchemaExposureAuditResult {
  sourceFile: string;
  tablesCreated: string[];
  tablesAudited: TableGrantProfile[];
  violationsCount: number;
  hasBlockingViolations: boolean;
  globalDefaultPrivilegesDetected: boolean;
  grantsAllExistingTablesDetected?: boolean;
}

export interface SchemaGrantAuditConfig {
  requiredClientRoles: string[]; // e.g. ['anon', 'authenticated']
  targetSchema?: string; // default: 'public'
  enforceOctober30Rules?: boolean;
}

export interface ISchemaGrantAuditPort {
  readonly providerName: string;
  auditMigration(sqlContent: string, fileName: string, config?: Partial<SchemaGrantAuditConfig>): SchemaExposureAuditResult;
  auditDirectory(migrationsDir: string, config?: Partial<SchemaGrantAuditConfig>): SchemaExposureAuditResult[];
}
