/**
 * The key used for lockouts and rate limits for one client address.
 * IPv4 stays as it is. IPv6 is grouped by its /64, because one home or phone connection
 * usually gets a whole /64 and can switch addresses inside it freely. An IPv4-mapped IPv6
 * address (::ffff:1.2.3.4) is the IPv4 address. Anything unparsable is returned as is.
 * No imports, so the e2e unit test can load it on its own.
 */
export function limitKey(ip: string): string {
  const s = ip.trim().toLowerCase();
  if (!s.includes(":")) return s;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (mapped) return mapped[1];
  const parts = s.split("::");
  if (parts.length > 2) return s;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  // An embedded IPv4 tail (a.b.c.d) counts as two hextets.
  const width = (xs: string[]) => xs.reduce((n, x) => n + (x.includes(".") ? 2 : 1), 0);
  const missing = 8 - width(head) - width(tail);
  if (parts.length === 1 ? missing !== 0 : missing < 1) return s;
  const all = parts.length === 2 ? [...head, ...Array<string>(missing).fill("0"), ...tail] : head;
  const first = all.slice(0, 4);
  if (first.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return s;
  return `${first.map((h) => parseInt(h, 16).toString(16)).join(":")}::/64`;
}
