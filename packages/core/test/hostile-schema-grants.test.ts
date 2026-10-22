/**
 * @file hostile-schema-grants.test.ts
 * Hostile Red-Team test suite for Hexagonal Schema Grant & Exposure Auditing.
 * Enforces detection of ungranted public tables under the October 30 Supabase breaking change.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SupabaseGrantAdapter } from '../src/capabilities/supabase-grant-adapter.js';

describe('Hostile Operationalization: Hexagonal Schema Grant & Exposure Port', () => {
  const tempDir = path.resolve(__dirname, 'temp-migrations-test');

  beforeEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
    fs.mkdirSync(tempDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('Hostile Invariant 1: Detects Ungranted Table in New Migration (Post-Oct 30 Breaking Change)', () => {
    const adapter = new SupabaseGrantAdapter();
    const sql = `
      -- Migration: Add new guest telemetry
      CREATE TABLE IF NOT EXISTS public.guest_telemetry_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        event_name TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    const result = adapter.auditMigration(sql, '20261025_guest_telemetry.sql');

    expect(result.tablesCreated).toContain('guest_telemetry_events');
    expect(result.violationsCount).toBe(1);
    expect(result.hasBlockingViolations).toBe(true);
    const tableAudit = result.tablesAudited[0];
    expect(tableAudit?.missingRequiredRoles).toContain('anon');
    expect(tableAudit?.missingRequiredRoles).toContain('authenticated');
    expect(tableAudit?.remediationSql).toContain('GRANT ALL ON TABLE public.guest_telemetry_events TO anon, authenticated, service_role;');
  });

  it('Hostile Invariant 2: Passes When Explicit Grants Are Provided for Client Roles', () => {
    const adapter = new SupabaseGrantAdapter();
    const sql = `
      CREATE TABLE public.authorized_devices (
        device_id TEXT PRIMARY KEY,
        registered_at TIMESTAMPTZ DEFAULT now()
      );

      GRANT SELECT, INSERT ON TABLE public.authorized_devices TO authenticated;
      GRANT SELECT ON TABLE public.authorized_devices TO anon;
    `;

    const result = adapter.auditMigration(sql, '20261026_authorized_devices.sql');

    expect(result.tablesCreated).toContain('authorized_devices');
    expect(result.violationsCount).toBe(0);
    expect(result.hasBlockingViolations).toBe(false);
  });

  it('Hostile Invariant 3: Recognizes Global Default Privileges in Schema', () => {
    const adapter = new SupabaseGrantAdapter();
    const sql = `
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

      CREATE TABLE public.dynamic_sub_entity (
        id INT PRIMARY KEY
      );
    `;

    const result = adapter.auditMigration(sql, '20261020_alter_default_privileges.sql');

    expect(result.globalDefaultPrivilegesDetected).toBe(true);
    expect(result.hasBlockingViolations).toBe(false);
  });

  it('Hostile Invariant 4: Robust Handling of Quoted vs Unquoted Case-Insensitive Identifiers', () => {
    const adapter = new SupabaseGrantAdapter();
    const sql = `
      CREATE TABLE public."CampusRoster" (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid()
      );

      GRANT ALL ON TABLE public."CampusRoster" TO anon, authenticated;
    `;

    const result = adapter.auditMigration(sql, '20261027_campus.sql');

    expect(result.tablesCreated).toContain('CampusRoster');
    expect(result.violationsCount).toBe(0);
    expect(result.hasBlockingViolations).toBe(false);
  });

  it('Hostile Invariant 5: Directory-Level Batch Audit Identifies Offending Migrations', () => {
    const adapter = new SupabaseGrantAdapter();

    fs.writeFileSync(
      path.join(tempDir, '20261001_good.sql'),
      `
      CREATE TABLE public.good_table (id int);
      GRANT ALL ON TABLE public.good_table TO anon, authenticated;
      `
    );

    fs.writeFileSync(
      path.join(tempDir, '20261002_bad.sql'),
      `
      CREATE TABLE public.bad_table (id int);
      `
    );

    const reports = adapter.auditDirectory(tempDir);
    expect(reports.length).toBe(2);

    const goodReport = reports.find((r) => r.sourceFile.includes('good'));
    const badReport = reports.find((r) => r.sourceFile.includes('bad'));

    expect(goodReport?.hasBlockingViolations).toBe(false);
    expect(badReport?.hasBlockingViolations).toBe(true);
    expect(badReport?.tablesAudited[0]?.tableName).toBe('bad_table');
  });

  it('Hostile Invariant 6: Universal Schema Remediation Migration Clears All Past and Future Table Violations', () => {
    const adapter = new SupabaseGrantAdapter();

    // 1. Past migration with ungranted table
    fs.writeFileSync(
      path.join(tempDir, '20261001_old_table.sql'),
      `CREATE TABLE public.legacy_records (id int);`
    );

    // 2. Remediation migration
    fs.writeFileSync(
      path.join(tempDir, '20261022_remediation.sql'),
      `
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
      GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
      `
    );

    // 3. Future migration after remediation
    fs.writeFileSync(
      path.join(tempDir, '20261025_new_table.sql'),
      `CREATE TABLE public.future_records (id int);`
    );

    const reports = adapter.auditDirectory(tempDir);
    const totalViolations = reports.reduce((acc, r) => acc + r.violationsCount, 0);
    expect(totalViolations).toBe(0);
    expect(reports.every((r) => !r.hasBlockingViolations)).toBe(true);
  });
});
