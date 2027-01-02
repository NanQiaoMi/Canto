/**
 * 代理软件的 fake-ip 模式下，本机看到的都是 198.18.x.x，看不出域名背后是不是内网。
 * 这里改用加密 DNS 直接问公共解析服务，拿到真实地址后再交给调用方判断。
 * 只会把域名本身发出去，不带路径和参数。
 */
const RESOLVERS = ["https://dns.alidns.com/resolve", "https://doh.pub/dns-query"];
const TIMEOUT_MS = 3_000;
const CACHE_TTL_MS = 10 * 60_000;
const MAX_CACHE = 500;
const ADDRESS_TYPES = [
  { name: "A", code: 1 },
  { name: "AAAA", code: 28 },
];

interface DnsAnswer {
  Answer?: { type?: number; data?: string }[];
}

const cache = new Map<string, { addresses: string[]; expires: number }>();

async function query(endpoint: string, hostname: string): Promise<string[]> {
  const lists = await Promise.all(
    ADDRESS_TYPES.map(async ({ name, code }) => {
      const url = `${endpoint}?name=${encodeURIComponent(hostname)}&type=${name}`;
      const response = await fetch(url, {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`DNS ${response.status}`);
      const data = (await response.json()) as DnsAnswer;
      return (data.Answer ?? [])
        .filter((answer) => answer.type === code && typeof answer.data === "string")
        .map((answer) => answer.data as string);
    })
  );
  return lists.flat();
}

/** 查不到或服务都不通时返回空数组，由调用方按「不放行」处理。 */
export async function resolvePublicAddresses(hostname: string): Promise<string[]> {
  const cached = cache.get(hostname);
  if (cached && cached.expires > Date.now()) return cached.addresses;
  for (const endpoint of RESOLVERS) {
    try {
      const addresses = await query(endpoint, hostname);
      if (addresses.length === 0) continue;
      if (cache.size >= MAX_CACHE) cache.clear();
      cache.set(hostname, { addresses, expires: Date.now() + CACHE_TTL_MS });
      return addresses;
    } catch {
      // 换下一个解析服务
    }
  }
  return [];
}
