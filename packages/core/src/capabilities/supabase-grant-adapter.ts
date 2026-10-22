/**
 * @file supabase-grant-adapter.ts
 * Supabase / PostgREST Schema Grant Adapter implementing ISchemaGrantAuditPort.
 *
 * Enforces the October 30 breaking change where Supabase stops auto-granting Data API
 * access to new tables in the "public" schema.
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  ISchemaGrantAuditPort,
  SchemaGrantAuditConfig,
  SchemaExposureAuditResult,
  TableGrantProfile,
  RoleGrantDetail
} from './schema-grant-port.js';

export class SupabaseGrantAdapter implements ISchemaGrantAuditPort {
  public readonly providerName = 'supabase-postgrest';

  private readonly defaultConfig: SchemaGrantAuditConfig = {
    requiredClientRoles: ['anon', 'authenticated'],
    targetSchema: 'public',
    enforceOctober30Rules: true
  };

  /**
   * Cleans SQL content by removing comments to prevent false matches.
   */
  private cleanSql(sqlContent: string): string {
    return sqlContent
      .replace(/--.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
  }

  /**
   * Normalizes an SQL identifier (handling quotes vs case-folding).
   */
  private normalizeIdentifier(raw: string): { name: string; isQuoted: boolean } {
    const trimmed = raw.trim();
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return {
        name: trimmed.slice(1, -1),
        isQuoted: true
      };
    }
    return {
      name: trimmed.toLowerCase(),
      isQuoted: false
    };
  }

  /**
   * Audits a single migration string.
   */
  public auditMigration(
    sqlContent: string,
    fileName: string,
    customConfig?: Partial<SchemaGrantAuditConfig>
  ): SchemaExposureAuditResult {
    const config = { ...this.defaultConfig, ...customConfig };
    const targetSchema = config.targetSchema ?? 'public';
    const cleaned = this.cleanSql(sqlContent);

    const tablesCreated: string[] = [];
    const tablesAudited: TableGrantProfile[] = [];
    let globalDefaultPrivileges = false;

    // 1. Check for ALTER DEFAULT PRIVILEGES IN SCHEMA <schema> GRANT ... TO ...
    const defaultPrivRegex = /ALTER\s+DEFAULT\s+PRIVILEGES(?:\s+FOR\s+[A-Za-z0-9_"]+)?\s+IN\s+SCHEMA\s+([A-Za-z0-9_"]+)\s+GRANT\s+([\s\S]+?)\s+ON\s+TABLES\s+TO\s+([^;]+)/gi;
    let defMatch: RegExpExecArray | null;
    while ((defMatch = defaultPrivRegex.exec(cleaned)) !== null) {
      const schema = this.normalizeIdentifier(defMatch[1] ?? '').name;
      const roles = (defMatch[3] ?? '')
        .split(',')
        .map((r) => r.trim().toLowerCase());

      if (schema === targetSchema) {
        const hasAllRequired = config.requiredClientRoles.every((req) => roles.includes(req.toLowerCase()));
        if (hasAllRequired) {
          globalDefaultPrivileges = true;
        }
      }
    }

    // 2. Parse CREATE TABLE statements
    const createTableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:([A-Za-z0-9_"]+)\.)?([A-Za-z0-9_"]+)/gi;
    const tableMetadata = new Map<string, { schema: string; rawName: string; isQuoted: boolean }>();

    let createMatch: RegExpExecArray | null;
    while ((createMatch = createTableRegex.exec(cleaned)) !== null) {
      const rawSchema = createMatch[1];
      const rawTable = createMatch[2];
      if (!rawTable) continue;

      const schemaNorm = rawSchema ? this.normalizeIdentifier(rawSchema).name : targetSchema;
      const tableNorm = this.normalizeIdentifier(rawTable);

      if (schemaNorm === targetSchema) {
        tablesCreated.push(tableNorm.name);
        tableMetadata.set(tableNorm.name, {
          schema: schemaNorm,
          rawName: rawTable,
          isQuoted: tableNorm.isQuoted
        });
      }
    }

    // 3. Parse GRANT statements
    const grantsMap = new Map<string, Map<string, string[]>>(); // tableName -> role -> privileges[]
    const grantRegex = /GRANT\s+([\s\S]+?)\s+ON\s+(?:TABLE\s+)?(?:([A-Za-z0-9_"]+)\.)?([A-Za-z0-9_"]+)\s+TO\s+([^;]+)/gi;

    let grantMatch: RegExpExecArray | null;
    while ((grantMatch = grantRegex.exec(cleaned)) !== null) {
      const rawPrivs = (grantMatch[1] ?? '').trim().toUpperCase();
      const rawSchema = grantMatch[2];
      const rawTable = grantMatch[3];
      const rawRoles = grantMatch[4] ?? '';

      if (!rawTable) continue;
      const schemaNorm = rawSchema ? this.normalizeIdentifier(rawSchema).name : targetSchema;
      const tableNorm = this.normalizeIdentifier(rawTable).name;

      if (schemaNorm === targetSchema) {
        if (!grantsMap.has(tableNorm)) {
          grantsMap.set(tableNorm, new Map());
        }
        const roleMap = grantsMap.get(tableNorm)!;

        const roles = rawRoles.split(',').map((r) => r.trim().toLowerCase());
        const privs = rawPrivs.split(',').map((p) => p.trim());

        for (const r of roles) {
          const existing = roleMap.get(r) ?? [];
          roleMap.set(r, Array.from(new Set([...existing, ...privs])));
        }
      }
    }

    // 3.1 Check for GRANT ALL ON ALL TABLES IN SCHEMA <schema> TO ...
    const grantAllTablesRegex = /GRANT\s+([\s\S]+?)\s+ON\s+ALL\s+TABLES\s+IN\s+SCHEMA\s+([A-Za-z0-9_"]+)\s+TO\s+([^;]+)/gi;
    let grantAllMatch: RegExpExecArray | null;
    let grantsAllExistingTables = false;
    while ((grantAllMatch = grantAllTablesRegex.exec(cleaned)) !== null) {
      const schema = this.normalizeIdentifier(grantAllMatch[2] ?? '').name;
      const roles = (grantAllMatch[3] ?? '')
        .split(',')
        .map((r) => r.trim().toLowerCase());
      if (schema === targetSchema) {
        const hasAllRequired = config.requiredClientRoles.every((req) => roles.includes(req.toLowerCase()));
        if (hasAllRequired) {
          grantsAllExistingTables = true;
        }
      }
    }

    // 4. Evaluate Table Exposures & Missing Roles
    let violationsCount = 0;

    for (const [tableKey, meta] of tableMetadata.entries()) {
      const roleMap = grantsMap.get(tableKey) ?? new Map<string, string[]>();
      const grantedRoles = Array.from(roleMap.keys());

      const grantDetails: RoleGrantDetail[] = [];
      for (const [role, privs] of roleMap.entries()) {
        grantDetails.push({
          role,
          privileges: privs,
          isPubliclyExposed: role === 'anon' || role === 'authenticated'
        });
      }

      let missingRequiredRoles: string[] = [];
      if (!globalDefaultPrivileges && !grantsAllExistingTables) {
        missingRequiredRoles = config.requiredClientRoles.filter(
          (reqRole) => !grantedRoles.includes(reqRole.toLowerCase())
        );
      }

      const isViolating = missingRequiredRoles.length > 0;
      if (isViolating) {
        violationsCount++;
      }

      const formattedIdentifier = meta.isQuoted ? `"${meta.rawName.replace(/"/g, '')}"` : meta.rawName;
      const remediationSql = `GRANT ALL ON TABLE ${meta.schema}.${formattedIdentifier} TO ${config.requiredClientRoles.join(', ')}, service_role;`;

      tablesAudited.push({
        tableName: meta.rawName.replace(/"/g, ''),
        schemaName: meta.schema,
        isQuoted: meta.isQuoted,
        grants: grantDetails,
        isExposedToClient: !isViolating,
        missingRequiredRoles,
        remediationSql: isViolating ? remediationSql : undefined
      });
    }

    return {
      sourceFile: fileName,
      tablesCreated,
      tablesAudited,
      violationsCount,
      hasBlockingViolations: violationsCount > 0,
      globalDefaultPrivilegesDetected: globalDefaultPrivileges,
      grantsAllExistingTablesDetected: grantsAllExistingTables
    };
  }

  /**
   * Audits all SQL migration files in a directory.
   */
  public auditDirectory(
    migrationsDir: string,
    customConfig?: Partial<SchemaGrantAuditConfig>
  ): SchemaExposureAuditResult[] {
    const results: SchemaExposureAuditResult[] = [];
    if (!fs.existsSync(migrationsDir)) return results;

    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort(); // Natural chronological migration order

    let globalDefaultPrivilegesEncountered = false;

    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      try {
        const sql = fs.readFileSync(fullPath, 'utf-8');
        const audit = this.auditMigration(sql, fullPath, customConfig);

        // If this migration grants ALL tables in schema to required roles, remediate all prior migration results
        if (audit.grantsAllExistingTablesDetected) {
          for (const priorResult of results) {
            priorResult.hasBlockingViolations = false;
            priorResult.violationsCount = 0;
            for (const t of priorResult.tablesAudited) {
              t.missingRequiredRoles = [];
              t.isExposedToClient = true;
              t.remediationSql = undefined;
            }
          }
        }

        // Track if earlier migrations established global default privileges
        if (audit.globalDefaultPrivilegesDetected) {
          globalDefaultPrivilegesEncountered = true;
        } else if (globalDefaultPrivilegesEncountered) {
          // If a prior migration established default privileges, suppress violations for subsequent tables
          audit.globalDefaultPrivilegesDetected = true;
          audit.hasBlockingViolations = false;
          audit.violationsCount = 0;
          for (const t of audit.tablesAudited) {
            t.missingRequiredRoles = [];
            t.isExposedToClient = true;
            t.remediationSql = undefined;
          }
        }

        results.push(audit);
      } catch {}
    }

    return results;
  }
}
