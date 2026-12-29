export function sha256(text: string) {
  const b = [...new TextEncoder().encode(text)],
    len = b.length * 8;
  b.push(128);
  while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(Math.floor(len / 2 ** (8 * i)) & 255);
  const primes: number[] = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n);
  const frac = (x: number) => ((x % 1) * 2 ** 32) >>> 0,
    K = primes.map((p) => frac(Math.cbrt(p))),
    H = primes.slice(0, 8).map((p) => frac(Math.sqrt(p))),
    r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w: number[] = [];
    for (let i = 0; i < 64; i++)
      w[i] =
        i < 16
          ? (b[o + 4 * i] << 24) |
            (b[o + 4 * i + 1] << 16) |
            (b[o + 4 * i + 2] << 8) |
            b[o + 4 * i + 3]
          : (w[i - 16] +
              (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) +
              w[i - 7] +
              (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) |
            0;
    let [a, q, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i],
        t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & q) ^ (a & c) ^ (q & c));
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = q;
      q = a;
      a = (t1 + t2) | 0;
    }
    [a, q, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) >>> 0));
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}
