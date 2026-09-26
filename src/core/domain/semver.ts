/** Versions de méthode au format MAJEUR.MINEUR.CORRECTIF. */
export function parseSemver(v: string): [number, number, number] {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) throw new Error(`Version invalide : ${v}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i]! - pb[i]!;
  return 0;
}

export function bumpMinor(v: string): string {
  const [maj, min] = parseSemver(v);
  return `${maj}.${min + 1}.0`;
}

export function maxSemver(versions: string[]): string | null {
  return versions.reduce<string | null>((max, v) => (max === null || compareSemver(v, max) > 0 ? v : max), null);
}
