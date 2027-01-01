// SHA-512, written with BigInt so the round constants can be derived exactly.

const MASK = (1n << 64n) - 1n;

/** The whole-number part of the k-th root of n. */
function root(n: bigint, k: bigint) {
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / Number(k)));
  for (;;) {
    const next = ((k - 1n) * x + n / x ** (k - 1n)) / k;
    if (next >= x) return x;
    x = next;
  }
}

/** FIPS 180-4: the first 64 bits of the fractional parts of prime roots. */
function constants() {
  const primes: bigint[] = [];
  for (let n = 2n; primes.length < 80; n++) if (primes.every((p) => n % p)) primes.push(n);
  return {
    rounds: primes.map((p) => root(p << 192n, 3n) & MASK),
    start: primes.slice(0, 8).map((p) => root(p << 128n, 2n) & MASK),
  };
}
let cached: ReturnType<typeof constants> | undefined;

const rotate = (x: bigint, n: bigint) => ((x >> n) | (x << (64n - n))) & MASK;

export function sha512(text: string) {
  const { rounds, start } = (cached ??= constants());
  const bytes = [...new TextEncoder().encode(text)];
  const bits = BigInt(bytes.length) * 8n;
  bytes.push(128);
  while (bytes.length % 128 !== 112) bytes.push(0);
  for (let i = 15n; i >= 0n; i--) bytes.push(Number((bits >> (8n * i)) & 255n));

  const hash = [...start];
  for (let offset = 0; offset < bytes.length; offset += 128) {
    const w: bigint[] = [];
    for (let i = 0; i < 80; i++)
      if (i < 16)
        w[i] = bytes
          .slice(offset + 8 * i, offset + 8 * i + 8)
          .reduce((word, byte) => (word << 8n) | BigInt(byte), 0n);
      else {
        const s0 = rotate(w[i - 15], 1n) ^ rotate(w[i - 15], 8n) ^ (w[i - 15] >> 7n);
        const s1 = rotate(w[i - 2], 19n) ^ rotate(w[i - 2], 61n) ^ (w[i - 2] >> 6n);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & MASK;
      }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 80; i++) {
      const s1 = rotate(e, 14n) ^ rotate(e, 18n) ^ rotate(e, 41n);
      const t1 = h + s1 + ((e & f) ^ ((e ^ MASK) & g)) + rounds[i] + w[i];
      const s0 = rotate(a, 28n) ^ rotate(a, 34n) ^ rotate(a, 39n);
      const t2 = s0 + ((a & b) ^ (a & c) ^ (b & c));
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) & MASK, c, b, a, (t1 + t2) & MASK];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (hash[i] = (hash[i] + v) & MASK));
  }
  return hash.map((x) => x.toString(16).padStart(16, '0')).join('');
}
