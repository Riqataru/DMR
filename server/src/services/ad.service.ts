// ---------------------------------------------------------------------------
// Active Directory readiness layer, driven by runtime settings
// (admin Settings page → SystemSetting table, .env as fallback).
// The attribute map below is the single place to adjust when your AD schema
// differs; syncFromAd() populates User rows (Global ID, e-mail, department,
// branch) and stamps adLastSyncedAt on users & assets.
// ---------------------------------------------------------------------------

import ldap from 'ldapjs';
import { ApiError } from '../lib/errors.js';
import { getSettings } from './settings.service.js';

interface LdapAttribute {
  type: string;
  values?: string[] | string;
}
interface LdapEntry {
  objectName?: string;
  attributes?: LdapAttribute[];
  [key: string]: unknown;
}

/** Background refresh cadence: the server re-pulls the directory every 5 minutes. */
export const AD_SYNC_INTERVAL_MINUTES = 5;

export const AD_ATTRIBUTE_MAP = {
  sAMAccountName: 'globalId', // Global ID (GAY)
  cn: 'userName',
  mail: 'email',
  department: 'department',
  physicalDeliveryOfficeName: 'branch',
  distinguishedName: 'adDistinguishedName',
} as const;

export interface AdConfig {
  enabled: boolean;
  url: string;
  bindDn: string;
  bindPassword: string;
  baseDn: string;
  domain: string;
}

export async function adConfig(): Promise<AdConfig> {
  const s = await getSettings();
  return {
    enabled: s['ad.enabled'] === 'true',
    url: s['ad.url'],
    bindDn: s['ad.bindDn'],
    bindPassword: s['ad.bindPassword'],
    baseDn: s['ad.baseDn'],
    domain: s['ad.domain'],
  };
}

export async function adStatus() {
  const cfg = await adConfig();
  const configured = Boolean(cfg.enabled && cfg.url && cfg.baseDn);
  return {
    configured,
    enabled: cfg.enabled,
    url: cfg.url || null,
    baseDn: cfg.baseDn || null,
    domain: cfg.domain,
    attributeMap: AD_ATTRIBUTE_MAP,
    autoSyncMinutes: AD_SYNC_INTERVAL_MINUTES,
    message: configured
      ? 'AD sync is enabled and configured. Use “Test connection” on the Settings page, then trigger a sync.'
      : 'AD not configured yet. Set the connection on the Settings page (or AD_* env vars). Meanwhile use CSV import with an AD export.',
  };
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms / 1000}s`)), ms)),
  ]);
}

/** Live bind test against the configured directory (Settings page button). */
export async function testAdConnection(): Promise<{ ok: boolean; message: string }> {
  const cfg = await adConfig();
  if (!cfg.url || !cfg.bindDn) {
    throw new ApiError(400, 'AD URL and Bind DN must be configured before testing');
  }
  const client = ldap.createClient({ url: cfg.url, timeout: 8000, connectTimeout: 8000 });
  try {
    await withTimeout(
      new Promise<void>((resolve, reject) =>
        client.bind(cfg.bindDn, cfg.bindPassword, (err) => (err ? reject(err) : resolve())),
      ),
      10000,
      'LDAP bind',
    );
    return { ok: true, message: `Bind succeeded against ${cfg.url}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  } finally {
    client.unbind(() => {});
  }
}

/**
 * Directory sync: binds with the service account, pulls user objects from the
 * base DN and upserts User rows keyed by Global ID (sAMAccountName). Branch
 * names are auto-provisioned so AD offices appear without manual setup.
 */
export async function syncFromAd(): Promise<{ synced: number; message: string }> {
  const cfg = await adConfig();
  const status = await adStatus();
  if (!status.configured) throw new ApiError(501, status.message);

  const client = ldap.createClient({ url: cfg.url, timeout: 10000, connectTimeout: 10000 });
  const { prisma } = await import('../lib/prisma.js');
  let synced = 0;
  try {
    await withTimeout(
      new Promise<void>((resolve, reject) =>
        client.bind(cfg.bindDn, cfg.bindPassword, (err) => (err ? reject(err) : resolve())),
      ),
      12000,
      'LDAP bind',
    );

    const entries = await withTimeout(
      new Promise<LdapEntry[]>((resolve, reject) => {
        const found: LdapEntry[] = [];
        client.search(
          cfg.baseDn,
          { scope: 'sub', filter: '(objectClass=user)', attributes: Object.keys(AD_ATTRIBUTE_MAP) },
          (err, res) => {
            if (err) return reject(err);
            res.on('searchEntry', (entry) => found.push(entry as unknown as LdapEntry));
            res.on('error', reject);
            res.on('end', () => resolve(found));
          },
        );
      }),
      60000,
      'LDAP search',
    );

    const attr = (e: LdapEntry, name: string): string | undefined => {
      // ldapjs exposes either an attributes array or flat key/value pairs
      const fromList = e.attributes?.find((a) => a.type === name);
      const v = fromList ? (Array.isArray(fromList.values) ? fromList.values[0] : fromList.values) : (e as Record<string, unknown>)[name];
      const flat = Array.isArray(v) ? v[0] : v;
      return typeof flat === 'string' && flat.trim() ? flat.trim() : undefined;
    };

    for (const entry of entries) {
      const globalId = attr(entry, 'sAMAccountName');
      if (!globalId) continue;
      const branchName = attr(entry, 'physicalDeliveryOfficeName');
      let branchId: string | null = null;
      if (branchName) {
        const branch = await prisma.branch.upsert({
          where: { name: branchName },
          update: {},
          create: { name: branchName },
        });
        branchId = branch.id;
      }
      await prisma.user.upsert({
        where: { globalId },
        update: {
          userName: attr(entry, 'cn') ?? globalId,
          email: attr(entry, 'mail') ?? null,
          department: attr(entry, 'department') ?? null,
          branchId,
          adDistinguishedName: attr(entry, 'distinguishedName') ?? null,
          adLastSyncedAt: new Date(),
        },
        create: {
          globalId,
          userName: attr(entry, 'cn') ?? globalId,
          email: attr(entry, 'mail') ?? null,
          department: attr(entry, 'department') ?? null,
          branchId,
          adDistinguishedName: attr(entry, 'distinguishedName') ?? null,
          adLastSyncedAt: new Date(),
        },
      });
      synced++;
    }
    return { synced, message: `Synced ${synced} user(s) from ${cfg.baseDn}` };
  } finally {
    client.unbind(() => {});
  }
}
