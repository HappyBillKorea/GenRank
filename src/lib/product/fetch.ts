import "server-only";
import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import zlib from "node:zlib";

// 사용자가 붙여 넣은 주소를 서버가 연다. 서버 안쪽 주소(내부망·메타데이터 등)로는 연결하지 않는다:
// 이름을 풀 때 나온 IP 를 확인하고 바로 그 IP 로만 연결하며, 주소 이동(redirect)마다 다시 확인한다.

const V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
];
const deny4 = new BlockList();
for (const [a, p] of V4) deny4.addSubnet(a, p, "ipv4");
// IPv6 는 공개 대역(2000::/3)만 허용하고, 그 안에서 IPv4 를 감싸는 대역은 뺀다.
const allow6 = new BlockList();
allow6.addSubnet("2000::", 3, "ipv6");
const deny6 = new BlockList();
for (const [a, p] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as [string, number][]) deny6.addSubnet(a, p, "ipv6");

export function publicIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !deny4.check(ip, "ipv4");
  return v === 6 && allow6.check(ip, "ipv6") && !deny6.check(ip, "ipv6");
}

const safeLookup: LookupFunction = (host, opts, cb) => {
  lookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err, "", 0);
    if (!addrs.length || addrs.some((a) => !publicIp(a.address))) return cb(new Error("blocked address"), "", 0);
    if (opts.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
};

/** 로컬 검증용 모의 쇼핑몰(host:port). 운영에서는 설정하지 않는다. */
const devHost = () => process.env.PRODUCT_LINK_DEV_HOST || null;

export function allowedUrl(raw: string, base?: URL): URL | null {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (devHost() && u.host === devHost()) return u;
  if (u.port) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return publicIp(host) ? u : null;
  return host.includes(".") ? u : null;
}

const MAX_BYTES = 1_500_000;
type Res = { status: number; location: string | null; type: string; body: Buffer };

function once(u: URL, signal: AbortSignal): Promise<Res> {
  return new Promise((resolve, reject) => {
    const req = (u.protocol === "https:" ? https : http).get(
      u,
      {
        signal,
        agent: false,
        ...(u.host === devHost() ? {} : { lookup: safeLookup }),
        headers: { "user-agent": "Mozilla/5.0 (compatible; PurchaseRegretCheck/1.0)", accept: "text/html,application/xhtml+xml", "accept-language": "ko-KR,ko;q=0.9", "accept-encoding": "gzip, br" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "");
        const done = (body: Buffer) => {
          resolve({ status, location: res.headers.location ?? null, type, body });
          req.destroy();
        };
        if (status >= 300 || !/html/i.test(type)) return done(Buffer.alloc(0));
        const enc = res.headers["content-encoding"];
        const stream = enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks: Buffer[] = [];
        let n = 0;
        stream.on("data", (c: Buffer) => {
          if (n >= MAX_BYTES) return;
          chunks.push(c);
          n += c.length;
          if (n >= MAX_BYTES) done(Buffer.concat(chunks).subarray(0, MAX_BYTES));
        });
        stream.on("end", () => done(Buffer.concat(chunks)));
        stream.on("error", reject);
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

function decode(body: Buffer, type: string): string {
  const cs = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? body.subarray(0, 3000).toString("latin1").match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(cs).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

/** 상품 페이지 HTML. 열지 못했거나 HTML 이 아니면 null (막힌 페이지를 우회하지 않는다). */
export async function fetchPage(raw: string): Promise<string | null> {
  const signal = AbortSignal.timeout(8_000);
  let u = allowedUrl(raw);
  try {
    for (let hop = 0; u && hop < 6; hop++) {
      const r = await once(u, signal);
      if (r.status >= 300 && r.status < 400 && r.location) {
        u = allowedUrl(r.location, u);
        continue;
      }
      return r.status === 200 && r.body.length ? decode(r.body, r.type) : null;
    }
  } catch {
    /* 시간 초과·연결 실패·막힌 주소 */
  }
  return null;
}
