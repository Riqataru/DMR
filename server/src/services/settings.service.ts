import { prisma } from '../lib/prisma.js';

// ---------------------------------------------------------------------------
// Runtime-editable system settings (admin Settings page). Each key falls back
// to its .env value until it is overridden in the SystemSetting table, so the
// app works out of the box and stays configurable without a redeploy.
// ---------------------------------------------------------------------------

export const SETTING_GROUPS = ['ad', 'mail', 'osticket'] as const;
export type SettingGroup = (typeof SETTING_GROUPS)[number];

export const SETTING_KEYS: Record<SettingGroup, string[]> = {
  ad: ['ad.enabled', 'ad.url', 'ad.bindDn', 'ad.bindPassword', 'ad.baseDn', 'ad.domain'],
  mail: ['mail.host', 'mail.port', 'mail.user', 'mail.pass', 'mail.from', 'mail.helpdesk'],
  osticket: ['osticket.url', 'osticket.apiKey'],
};

const ALL_KEYS = Object.values(SETTING_KEYS).flat();

function envFallback(key: string): string {
  switch (key) {
    case 'ad.enabled':
      return process.env.AD_ENABLED === 'true' ? 'true' : 'false';
    case 'ad.url':
      return process.env.AD_URL || '';
    case 'ad.bindDn':
      return process.env.AD_BIND_DN || '';
    case 'ad.bindPassword':
      return process.env.AD_BIND_PASSWORD || '';
    case 'ad.baseDn':
      return process.env.AD_BASE_DN || '';
    case 'ad.domain':
      return process.env.AD_DOMAIN || 'ASIASHARP.COM';
    case 'mail.host':
      return process.env.SMTP_HOST || '';
    case 'mail.port':
      return process.env.SMTP_PORT || '587';
    case 'mail.user':
      return process.env.SMTP_USER || '';
    case 'mail.pass':
      return process.env.SMTP_PASS || '';
    case 'mail.from':
      return process.env.MAIL_FROM || 'MIS Notification <mis-noreply@seid.sharp-world.com>';
    case 'mail.helpdesk':
      return process.env.HELPDESK_MAIL || 'helpdesk@sharp.co.id';
    case 'osticket.url':
      return process.env.OSTICKET_URL || '';
    case 'osticket.apiKey':
      return process.env.OSTICKET_API_KEY || '';
    default:
      return '';
  }
}

export type SettingsMap = Record<string, string>;

/** Effective settings: DB overrides layered over .env defaults. */
export async function getSettings(): Promise<SettingsMap> {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: ALL_KEYS } } });
  const map: SettingsMap = {};
  for (const key of ALL_KEYS) map[key] = envFallback(key);
  for (const row of rows) map[row.key] = row.value;
  return map;
}

export async function setSettings(entries: SettingsMap): Promise<SettingsMap> {
  for (const [key, value] of Object.entries(entries)) {
    if (!ALL_KEYS.includes(key)) continue;
    await prisma.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }
  return getSettings();
}

/** Never send secrets to the browser: mask password-like values. */
export function publicView(map: SettingsMap): SettingsMap {
  const view = { ...map };
  if (view['ad.bindPassword']) view['ad.bindPassword'] = '••••••••';
  if (view['mail.pass']) view['mail.pass'] = '••••••••';
  if (view['osticket.apiKey']) view['osticket.apiKey'] = '••••••••';
  return view;
}

/** Apply a submitted form: masked/empty secrets keep the stored value. */
export async function applySettingsPatch(group: SettingGroup, submitted: SettingsMap, current: SettingsMap): Promise<SettingsMap> {
  const patch: SettingsMap = {};
  for (const key of SETTING_KEYS[group]) {
    if (!(key in submitted)) continue;
    let value = submitted[key] ?? '';
    // The masked placeholder means "unchanged"; an empty submit clears the secret.
    if ((key === 'ad.bindPassword' || key === 'mail.pass' || key === 'osticket.apiKey') && value === '••••••••') {
      value = current[key];
    }
    patch[key] = value;
  }
  return setSettings(patch);
}
