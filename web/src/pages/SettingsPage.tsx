import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, Button, Check, Field, PageHero, SectionCard, TextInput } from '../components/ui';
import type { SettingsMap } from '../types';

/** Runtime system configuration (admin only): AD sync + e-mail delivery. */
export default function SettingsPage() {
  const { account } = useAuth();
  const [settings, setSettings] = useState<SettingsMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api.settings().then(setSettings).catch((e) => setError(e.message));
  }, []);

  if (!settings) return <p className="text-sm text-slate-400">Loading settings…</p>;

  const patch = (key: string, value: string) => setSettings((s) => ({ ...s!, [key]: value }));

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      setNotice(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const saveAd = () =>
    run('save-ad', async () => {
      const next = await api.saveSettings('ad', {
        'ad.enabled': settings['ad.enabled'],
        'ad.url': settings['ad.url'],
        'ad.bindDn': settings['ad.bindDn'],
        'ad.bindPassword': settings['ad.bindPassword'],
        'ad.baseDn': settings['ad.baseDn'],
        'ad.domain': settings['ad.domain'],
      });
      setSettings(next);
      return 'Active Directory settings saved.';
    });

  const saveMail = () =>
    run('save-mail', async () => {
      const next = await api.saveSettings('mail', {
        'mail.host': settings['mail.host'],
        'mail.port': settings['mail.port'],
        'mail.user': settings['mail.user'],
        'mail.pass': settings['mail.pass'],
        'mail.from': settings['mail.from'],
        'mail.helpdesk': settings['mail.helpdesk'],
      });
      setSettings(next);
      return 'Mail settings saved.';
    });

  const saveOsticket = () =>
    run('save-osticket', async () => {
      const next = await api.saveSettings('osticket', {
        'osticket.url': settings['osticket.url'],
        'osticket.apiKey': settings['osticket.apiKey'],
      });
      setSettings(next);
      return 'osTicket settings saved — new submissions will push job tickets.';
    });
  const testOsticket = () => run('test-osticket', async () => (await api.testOsticket()).message);

  const testAd = () => run('test-ad', async () => (await api.testAd()).message);
  const syncAd = () => run('sync-ad', async () => (await api.syncAd()).message);
  const testMail = () =>
    run('test-mail', async () => {
      const to = account?.email || settings['mail.user'];
      if (!to) throw new Error('Your account has no e-mail — set one in User Management first');
      return (await api.testMail(to)).message;
    });

  const adOn = settings['ad.enabled'] === 'true';

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHero
        eyebrow="Administration"
        title="System"
        highlight="Settings."
        subtitle="Active Directory sync and e-mail delivery — stored in the database and applied immediately."
      />

      {error && <div className="mt-4 rounded-xl bg-[#ffeceb] px-4 py-3 text-sm font-medium text-[#c62828]">{error}</div>}
      {notice && <div className="mt-4 rounded-xl bg-[#e8f7ec] px-4 py-3 text-sm font-medium text-[#1b7e3b]">{notice}</div>}

      <div className="mt-6 space-y-5">

      <SectionCard
        title="Active Directory sync"
        subtitle="Pull users (Global ID, name, e-mail, department, branch) from your directory"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Check label="Enable AD sync" checked={adOn} onChange={(c) => patch('ad.enabled', c ? 'true' : 'false')} />
            <Badge tone={adOn && settings['ad.url'] ? 'green' : 'slate'}>
              {adOn && settings['ad.url'] ? 'configured' : 'not configured'}
            </Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="LDAP URL">
              <TextInput value={settings['ad.url']} onChange={(e) => patch('ad.url', e.target.value)} placeholder="ldaps://dc01.asiasharp.com:636" />
            </Field>
            <Field label="Domain">
              <TextInput value={settings['ad.domain']} onChange={(e) => patch('ad.domain', e.target.value)} />
            </Field>
            <Field label="Bind DN (service account)">
              <TextInput value={settings['ad.bindDn']} onChange={(e) => patch('ad.bindDn', e.target.value)} placeholder="CN=svc-dmr,OU=Service,DC=asiasharp,DC=com" />
            </Field>
            <Field label="Bind password">
              <TextInput type="password" value={settings['ad.bindPassword']} onChange={(e) => patch('ad.bindPassword', e.target.value)} placeholder="unchanged if left masked" />
            </Field>
            <Field label="Base DN (users OU)" className="sm:col-span-2">
              <TextInput value={settings['ad.baseDn']} onChange={(e) => patch('ad.baseDn', e.target.value)} placeholder="OU=Users,DC=asiasharp,DC=com" />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={saveAd} disabled={!!busy}>{busy === 'save-ad' ? 'Saving…' : 'Save AD settings'}</Button>
            <Button variant="secondary" onClick={testAd} disabled={!!busy}>{busy === 'test-ad' ? 'Testing…' : 'Test connection'}</Button>
            <Button variant="secondary" onClick={syncAd} disabled={!!busy || !adOn}>{busy === 'sync-ad' ? 'Syncing…' : 'Sync users now'}</Button>
          </div>
          <p className="text-[12px] leading-relaxed text-[#86868b]">
            Attribute map: sAMAccountName→Global ID · cn→User name · mail→Email · department→Department · physicalDeliveryOfficeName→Branch.
          </p>
        </div>
      </SectionCard>

      <SectionCard title="E-mail notifications" subtitle="Relay confirmations to the form filler + auto job tickets to the MIS Helpdesk">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="SMTP host (blank = dev outbox)">
            <TextInput value={settings['mail.host']} onChange={(e) => patch('mail.host', e.target.value)} placeholder="smtp.seid.sharp-world.com" />
          </Field>
          <Field label="SMTP port">
            <TextInput value={settings['mail.port']} onChange={(e) => patch('mail.port', e.target.value)} />
          </Field>
          <Field label="SMTP user">
            <TextInput value={settings['mail.user']} onChange={(e) => patch('mail.user', e.target.value)} />
          </Field>
          <Field label="SMTP password">
            <TextInput type="password" value={settings['mail.pass']} onChange={(e) => patch('mail.pass', e.target.value)} placeholder="unchanged if left masked" />
          </Field>
          <Field label="From address" className="sm:col-span-2">
            <TextInput value={settings['mail.from']} onChange={(e) => patch('mail.from', e.target.value)} />
          </Field>
          <Field label="Helpdesk ticket inbox (job tickets auto-created there)" className="sm:col-span-2">
            <TextInput value={settings['mail.helpdesk']} onChange={(e) => patch('mail.helpdesk', e.target.value)} placeholder="helpdesk@sharp.co.id" />
          </Field>
        </div>
        <div className="mt-4 flex gap-2">
          <Button onClick={saveMail} disabled={!!busy}>{busy === 'save-mail' ? 'Saving…' : 'Save mail settings'}</Button>
          <Button variant="secondary" onClick={testMail} disabled={!!busy}>{busy === 'test-mail' ? 'Sending…' : 'Send test mail'}</Button>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
          Without an SMTP host, mails are captured in the development outbox (server log) so flows stay testable.
        </p>
      </SectionCard>

      <SectionCard
        title="osTicket helpdesk"
        subtitle="Job tickets pushed to the company osTicket (1.17.x) on every form submission"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="osTicket base URL" className="sm:col-span-2">
            <TextInput
              value={settings['osticket.url']}
              onChange={(e) => patch('osticket.url', e.target.value)}
              placeholder="https://helpdesk.seid.sharp-world.com  (no /api suffix)"
              className="font-mono"
            />
          </Field>
          <Field label="API key (osTicket Admin → Manage → API)" className="sm:col-span-2">
            <TextInput
              type="password"
              value={settings['osticket.apiKey']}
              onChange={(e) => patch('osticket.apiKey', e.target.value)}
              placeholder="unchanged if left masked"
              className="font-mono"
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={saveOsticket} disabled={!!busy}>{busy === 'save-osticket' ? 'Saving…' : 'Save osTicket settings'}</Button>
          <Button variant="secondary" onClick={testOsticket} disabled={!!busy}>{busy === 'test-osticket' ? 'Testing…' : 'Send test ticket'}</Button>
          <Badge tone={settings['osticket.url'] && settings['osticket.apiKey'] ? 'green' : 'slate'}>
            {settings['osticket.url'] && settings['osticket.apiKey'] ? 'configured' : 'not configured'}
          </Badge>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-[#86868b]">
          Each submission POSTs to <span className="font-mono">{"{URL}"}/api/tickets.json</span> with the X-API-Key header;
          the returned ticket number is stored on the request and shown in the queues. Without a URL + key the push is
          skipped and the helpdesk e-mail path still opens the job ticket. “Send test ticket” creates one real
          <em> [test]</em> ticket so you can confirm the key works — close it in osTicket afterwards.
        </p>
      </SectionCard>

      <SectionCard title="Label printing" subtitle="Barcode profiles for the Intermec PD43 and other label printers">
        <p className="text-[13px] leading-relaxed text-[#48484a]">
          Label & QR profiles describe the physical stock (e.g. 60 × 35 mm die-cut), print-head dpi, QR geometry
          and the text lines printed on every asset label. Profiles are stored on the server, so
          every workstation prints identically.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="/labels/settings"
            className="rounded-full bg-[#0071e3] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[#0077ed]"
          >
            Open label & barcode settings
          </a>
          <a
            href="/labels"
            className="rounded-full border border-[#d2d2d7] px-4 py-2 text-[13px] font-medium text-[#1d1d1f] transition hover:border-[#0071e3]/60 hover:text-[#0071e3]"
          >
            Print label sheet
          </a>
        </div>
      </SectionCard>
      </div>
    </div>
  );
}
