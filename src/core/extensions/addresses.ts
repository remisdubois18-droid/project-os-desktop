/**
 * Classification des adresses IP (permission `network.hosts`, mission 2 du chantier N) — **fichier unique** de cette
 * classification dans le produit (lisible par tous, ligne au registre tenue par la coordination). Logique pure : elle
 * s'applique à l'adresse **résolue** (après la résolution DNS, au moment de la connexion), jamais au seul nom d'hôte,
 * pour qu'un changement d'adresse DNS ne fasse pas atteindre le poste ou le réseau local.
 *
 * Catégories :
 * - `public` : adresse joignable sur Internet ;
 * - `loopback`, `private`, `link_local` (dont `169.254.169.254`, service de métadonnées des nuages), `shared`
 *   (100.64.0.0/10) : réservées au poste ou au réseau local ; refusées sauf déclaration explicite de l'hôte (`private`) ;
 * - `forbidden` : adresses jamais joignables (non spécifiée, diffusion, multidiffusion, réservées, documentation).
 */

export type AddressClass = 'public' | 'loopback' | 'private' | 'link_local' | 'shared' | 'forbidden';

/** Classes acceptées seulement pour un hôte déclaré `private` par l'extension et accordé. */
export const LOCAL_CLASSES: ReadonlySet<AddressClass> = new Set(['loopback', 'private', 'link_local', 'shared']);

export const CLASS_LABELS: Record<AddressClass, string> = {
  public: 'adresse publique',
  loopback: 'boucle locale (ce poste)',
  private: 'adresse privée (réseau local)',
  link_local: 'adresse de lien local (dont le service de métadonnées 169.254.169.254)',
  shared: 'adresse partagée d’opérateur (100.64.0.0/10)',
  forbidden: 'adresse non joignable (non spécifiée, diffusion, multidiffusion ou réservée)',
};

function parseIpv4(text: string): number[] | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out.push(n);
  }
  return out;
}

function classifyIpv4([a, b, c]: number[]): AddressClass {
  if (a === 127) return 'loopback';
  if (a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168)) return 'private';
  if (a === 169 && b === 254) return 'link_local';
  if (a === 100 && b! >= 64 && b! <= 127) return 'shared';
  if (a === 0 || a! >= 224) return 'forbidden'; // non spécifiée, multidiffusion, réservée, diffusion
  if ((a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) {
    return 'forbidden'; // réservées (IETF, bancs d'essai, documentation)
  }
  return 'public';
}

/** Groupes de 16 bits d'une adresse IPv6 (forme compressée et IPv4 finale acceptées), ou `null`. */
function parseIpv6(text: string): number[] | null {
  let t = text.toLowerCase();
  if (t.startsWith('[') && t.endsWith(']')) t = t.slice(1, -1);
  const zone = t.indexOf('%');
  if (zone >= 0) t = t.slice(0, zone);
  if (!/^[0-9a-f:.]+$/.test(t) || !t.includes(':')) return null;
  let tail: number[] = [];
  const lastColon = t.lastIndexOf(':');
  const last = t.slice(lastColon + 1);
  if (last.includes('.')) {
    const v4 = parseIpv4(last);
    if (!v4) return null;
    tail = [(v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!];
    t = `${t.slice(0, lastColon + 1)}0:0`;
  }
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const group = (s: string) => (s === '' ? [] : s.split(':'));
  const head = group(halves[0]!);
  const rest = halves.length === 2 ? group(halves[1]!) : [];
  const missing = 8 - head.length - rest.length;
  if ((halves.length === 1 && missing !== 0) || missing < 0) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const groups = all.map((g) => parseInt(g, 16));
  if (tail.length) groups.splice(6, 2, ...tail);
  return groups;
}

function classifyIpv6(g: number[]): AddressClass {
  const zeroPrefix = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (zeroPrefix(7) && g[7] === 1) return 'loopback';
  if (zeroPrefix(8)) return 'forbidden';
  const v4 = () => classifyIpv4([g[6]! >> 8, g[6]! & 0xff, g[7]! >> 8, g[7]! & 0xff]);
  // IPv4 incorporée (::ffff:a.b.c.d, ::a.b.c.d, IPv4 traduite ::ffff:0:a.b.c.d de la RFC 2765, préfixe NAT64 bien connu
  // 64:ff9b::/96 de la RFC 6052) : classée comme l'adresse IPv4 portée (M2-N-7).
  if (
    (zeroPrefix(5) && g[5] === 0xffff) ||
    zeroPrefix(6) ||
    (zeroPrefix(4) && g[4] === 0xffff && g[5] === 0) ||
    (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0))
  ) {
    return v4();
  }
  // Préfixe NAT64 à usage local 64:ff9b:1::/48 (RFC 8215) : propre au réseau, jamais public ; classé comme l'IPv4
  // portée (position /96) si elle est locale, sinon « privée ».
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) {
    const cls = v4();
    return cls === 'public' ? 'private' : cls;
  }
  // Teredo 2001::/32 (RFC 4380) : tunnel dont l'adresse IPv4 portée est masquée ; jamais joignable par une extension.
  if (g[0] === 0x2001 && g[1] === 0) return 'forbidden';
  if ((g[0]! & 0xfe00) === 0xfc00) return 'private'; // fc00::/7
  if ((g[0]! & 0xffc0) === 0xfec0) return 'private'; // fec0::/10, site local (obsolète, RFC 3879)
  if ((g[0]! & 0xffc0) === 0xfe80) return 'link_local'; // fe80::/10
  if ((g[0]! & 0xff00) === 0xff00) return 'forbidden'; // multidiffusion
  if (g[0] === 0x2001 && g[1] === 0x0db8) return 'forbidden'; // documentation
  if (g[0] === 0x2002) {
    // 6to4 : l'adresse IPv4 est dans les groupes 1 et 2.
    return classifyIpv4([g[1]! >> 8, g[1]! & 0xff, g[2]! >> 8, g[2]! & 0xff]);
  }
  return 'public';
}

/** Classe d'une adresse IP littérale ; `null` si ce n'est pas une adresse IP. */
export function classifyAddress(address: string): AddressClass | null {
  const v4 = parseIpv4(address);
  if (v4) return classifyIpv4(v4);
  const v6 = parseIpv6(address);
  return v6 ? classifyIpv6(v6) : null;
}

/**
 * Décision pour une adresse résolue : `null` si elle est permise, sinon le motif du refus. Une adresse illisible est
 * refusée ; une adresse locale n'est permise que pour un hôte déclaré `private` ; une adresse `forbidden`, jamais.
 */
export function addressRefusal(address: string, allowLocal: boolean): string | null {
  const cls = classifyAddress(address);
  if (cls === null) return `adresse résolue illisible (${address})`;
  if (cls === 'public') return null;
  if (cls === 'forbidden') return `${CLASS_LABELS[cls]} (${address})`;
  return allowLocal ? null : `${CLASS_LABELS[cls]} (${address}) : refusée, l’hôte n’est pas déclaré comme local`;
}
