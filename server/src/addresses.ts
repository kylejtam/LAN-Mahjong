/** Find this computer's addresses on the local network (e.g. 192.168.1.20). */
import { networkInterfaces } from 'node:os';

export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return rankAddresses(out);
}

/**
 * Home networks first (192.168.x.x, then 10.x.x.x, then 172.16-31.x.x). Link-local
 * addresses (169.254.x.x, given when a network cable or Wi-Fi has no DHCP) never work
 * between devices, so they are left out.
 */
export function rankAddresses(ips: readonly string[]): string[] {
  const usable = ips.filter((ip) => !ip.startsWith('169.254.'));
  const rank = (ip: string): number => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  return [...usable].sort((a, b) => rank(a) - rank(b));
}

/**
 * The address the QR code points to: the first network address, or null when there is none.
 * Never localhost: a phone can't open that, so it must not be put in the code.
 */
export function qrTargetFor(urls: readonly string[]): string | null {
  return urls[0] ?? null;
}
