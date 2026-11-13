// ---------------------------------------------------------------------------
// Computer Name convention (MIS-FORM-006 / branch reference):
//   SEID-<lc><DEPT><suffix>
//     lc     = 2-digit location code (Karawang 81, MoI 82, Swadaya 83, …)
//     DEPT   = department code in caps (MIS, FIN, SAL, SVC, WHS, …)
//     suffix = last 2 digits of the 3rd IP octet (VLAN) + 4th octet zero
//              padded to 3 digits.  192.168.186.254 → "86" + "254" = 86254
//   Example: SEID-81MIS86254  ←  Karawang(81) · MIS · 192.168.186.254
// ---------------------------------------------------------------------------

export function ipSuffix(ip: string): string | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const [, , , third, fourth] = m;
  if (Number(third) > 255 || Number(fourth) > 255) return null;
  return third.padStart(3, '0').slice(-2) + fourth.padStart(3, '0');
}

export function buildComputerName(lc: string, dept: string, ip: string): string | null {
  const suffix = ipSuffix(ip);
  const loc = lc.trim();
  const dep = dept.trim().toUpperCase();
  if (!loc || !dep || !suffix) return null;
  return `SEID-${loc}${dep}${suffix}`;
}
