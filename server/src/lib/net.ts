import os from 'node:os';

// ---------------------------------------------------------------------------
// Current network addresses of this host. The machine roams between networks
// (office LAN, home, hotspots), so anything shown to users or encoded into
// QR labels is resolved on request instead of stored as a fixed IP.
// ---------------------------------------------------------------------------

export interface LanInfo {
  /** Every non-internal IPv4 address, in interface order. */
  ips: string[];
  /** Best address for a client: same-subnet match first, else the first IP. */
  preferred: string | null;
}

export function lanAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

const subnetOf = (ip: string) => ip.split('.').slice(0, 3).join('.');

/** Resolve the address a given client should use to reach this host. */
export function lanInfo(remoteIp?: string | null): LanInfo {
  const ips = lanAddresses();
  let preferred = ips[0] ?? null;
  const remote = (remoteIp ?? '').replace(/^::ffff:/, '');
  if (remote && !remote.startsWith('127.')) {
    const match = ips.find((ip) => subnetOf(ip) === subnetOf(remote));
    if (match) preferred = match;
  }
  return { ips, preferred };
}
