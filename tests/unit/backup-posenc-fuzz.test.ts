/**
 * Fuzz borné et **déterministe** des surfaces de décodage POSENC / POSVAULT / stream-zip (CH-90, SEC-01).
 *
 * Génération pseudo-aléatoire à graine fixe (mulberry32) — aucune dépendance nouvelle ; `node:crypto`
 * suffit. Pour garder les centaines de cas sous la seconde, les fichiers sont produits par une
 * **implémentation indépendante** de la trame POSENC v1 (même spec : en-tête JSON ligne 1, blocs
 * `[uint32 LE][chiffré + tag GCM]`, nonce = préfixe‖index BE64, AAD = en-tête‖index‖dernier) avec un
 * `N` scrypt minimal mais valide — l'aller-retour de base vérifie que le lecteur réel l'accepte, ce qui
 * contre-vérifie aussi le format.
 *
 * Règle évaluée : jamais de crash non rattrapé (toute erreur est un `PosError`), jamais d'acceptation
 * silencieuse (tout fichier altéré qui s'ouvre échoue à la lecture intégrale), jamais de fuite de
 * contenu déchiffré non authentifié.
 */
import { createCipheriv, scryptSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { AppVaultSecretStore } from '../../src/backend/app/vault';
import { DAMAGED_FILE_MESSAGE, POSENC_LIMITS, PosencReader, decryptPayload, encryptPayload, peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { FileZipSource, StreamZipReader, StreamZipWriter } from '../../src/backend/modules/backup/stream-zip';

const PW = 'mot-de-passe-de-test';
let dir = '';
let seq = 0;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-fuzz-'));
  seq = 0;
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ PRNG déterministe */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(0x5ec901);
const rbyte = () => Math.floor(rand() * 256);
const rint = (n: number) => Math.floor(rand() * n);

/* ------------------------------------------------------------------ implémentation POSENC v1 indépendante (test) */

const u64be = (n: number): Buffer => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(n));
  return b;
};

interface CraftOptions {
  kind?: string;
  password: string;
  plaintext: Buffer;
  chunkBytes?: number;
  N?: number;
  r?: number;
  p?: number;
  saltLen?: number;
  keyId?: string;
  /** Champs supplémentaires de l'en-tête (tolérés par le format, liés par l'AAD). */
  extra?: Record<string, unknown>;
  /** Permet d'écrire une ligne d'en-tête brute (JSON déjà sérialisé, sans `\n` ajouté). */
  headerOverride?: Record<string, unknown>;
}

/**
 * Écrit un fichier conforme à la trame POSENC v1 — indépendamment de `PosencEncryptor` — en choisissant
 * les paramètres KDF (`N` petit pour la rapidité, bornes du format respectées).
 */
function craftPosenc(opts: CraftOptions): Buffer {
  const chunkBytes = opts.chunkBytes ?? 64;
  const N = opts.N ?? 2;
  const r = opts.r ?? 8;
  const p = opts.p ?? 1;
  const saltLen = opts.saltLen ?? 16;
  const salt = Buffer.alloc(saltLen);
  for (let i = 0; i < saltLen; i++) salt[i] = rbyte();
  const noncePrefix = Buffer.alloc(4);
  for (let i = 0; i < 4; i++) noncePrefix[i] = rbyte();
  const header: Record<string, unknown> = opts.headerOverride ?? {
    format: 'project-os/encrypted',
    v: 1,
    kind: opts.kind ?? 'export',
    kdf: { algo: 'scrypt', N, r, p, salt: salt.toString('base64') },
    cipher: { algo: 'aes-256-gcm', chunkBytes, noncePrefix: noncePrefix.toString('base64') },
    ...(opts.keyId !== undefined ? { keyId: opts.keyId } : {}),
    documentation: 'contrefacteur de test CH-90',
    ...(opts.extra ?? {}),
  };
  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  const key = scryptSync(opts.password, salt, 32, { N, r, p, maxmem: POSENC_LIMITS.kdfMaxMem });
  const data = opts.plaintext;
  const blocks = Math.max(1, Math.ceil(data.length / chunkBytes));
  const parts: Buffer[] = [line];
  for (let i = 0; i < blocks; i++) {
    const last = i === blocks - 1;
    const plain = data.subarray(i * chunkBytes, last ? data.length : (i + 1) * chunkBytes);
    const aad = Buffer.concat([line, u64be(i), Buffer.from([last ? 1 : 0])]);
    const cipher = createCipheriv('aes-256-gcm', key, Buffer.concat([noncePrefix, u64be(i)]), { authTagLength: 16 });
    cipher.setAAD(aad);
    const body = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
    const len = Buffer.alloc(4);
    len.writeUInt32LE(body.length, 0);
    parts.push(len, body);
  }
  return Buffer.concat(parts);
}

/* ------------------------------------------------------------------ aides */

function file(data: Buffer, ext = '.bin'): string {
  const p = join(dir, `f-${seq++}${ext}`);
  writeFileSync(p, data);
  return p;
}

/** Ouvre le fichier puis lit l'intégralité du contenu déchiffré (ouvre ET authentifie chaque bloc). */
function openAndReadAll(path: string, password = PW): Buffer {
  const reader = PosencReader.openSync(path, { password });
  try {
    return reader.readAt(0, reader.size);
  } finally {
    reader.close();
  }
}

/** Exige une erreur `PosError` — jamais de succès silencieux ni d'erreur brute non rattrapable. */
function expectPosError(fn: () => unknown, what: string, codes?: string[]): PosError {
  let thrown: unknown;
  try {
    fn();
  } catch (e) {
    thrown = e;
  }
  expect(thrown, `${what} : aucune erreur levée (acceptation silencieuse ?)`).not.toBeUndefined();
  expect(PosError.is(thrown), `${what} : erreur non normalisée : ${String(thrown)}`).toBe(true);
  if (codes) expect(codes, `${what} : code ${(thrown as PosError).code}`).toContain((thrown as PosError).code);
  return thrown as PosError;
}

/** Variante asynchrone de `expectPosError` (lectures stream-zip sur source déchiffrée). */
async function expectPosErrorAsync(fn: () => Promise<unknown>, what: string, codes?: string[]): Promise<PosError> {
  let thrown: unknown;
  try {
    await fn();
  } catch (e) {
    thrown = e;
  }
  expect(thrown, `${what} : aucune erreur levée (acceptation silencieuse ?)`).not.toBeUndefined();
  expect(PosError.is(thrown), `${what} : erreur non normalisée : ${String(thrown)}`).toBe(true);
  if (codes) expect(codes, `${what} : code ${(thrown as PosError).code}`).toContain((thrown as PosError).code);
  return thrown as PosError;
}

/** Découpe un fichier POSENC en ligne d'en-tête + blocs complets `[len][corps]`. */
function splitPosenc(buf: Buffer): { line: Buffer; blocks: Buffer[] } {
  const nl = buf.indexOf(0x0a);
  const line = buf.subarray(0, nl + 1);
  const blocks: Buffer[] = [];
  let pos = nl + 1;
  while (pos < buf.length) {
    const len = buf.readUInt32LE(pos);
    blocks.push(buf.subarray(pos, pos + 4 + len));
    pos += 4 + len;
  }
  return { line, blocks };
}
const joinPosenc = (line: Buffer, blocks: Buffer[]): Buffer => Buffer.concat([line, ...blocks]);

const filled = (n: number): Buffer => {
  const b = Buffer.alloc(n);
  for (let i = 0; i < n; i++) b[i] = rbyte();
  return b;
};

/* ================================================================== socle : la contrefaçon est conforme */

describe('fuzz CH-90 : socle (contrefacteur indépendant conforme)', () => {
  it('fichier contrefait → le lecteur réel déchiffre et authentifie', () => {
    for (const size of [0, 1, 63, 64, 200]) {
      const plain = filled(size);
      const p = file(craftPosenc({ password: PW, plaintext: plain, chunkBytes: 64 }));
      expect(openAndReadAll(p).equals(plain), `taille ${size}`).toBe(true);
      expect(peekPosencHeader(p)?.kind).toBe('export');
    }
  });

  it('fichier réel (encryptPayload) relu par le lecteur : cohérence des deux implémentations', async () => {
    const plain = filled(5000);
    const p = file(encryptPayload('export', PW, plain));
    const r = await decryptPayload(p, { password: PW });
    expect(r.plain.equals(plain)).toBe(true);
  });
});

/* ================================================================== (a) troncature à chaque offset */

describe('fuzz POSENC (a) : troncature à chaque offset borné', () => {
  it('chaque coupure < taille : erreur PosError à l’ouverture ou à la lecture intégrale', () => {
    const plain = filled(200);
    const buf = craftPosenc({ password: PW, plaintext: plain, chunkBytes: 64 });
    expect(openAndReadAll(file(buf)).equals(plain)).toBe(true);
    for (let cut = 0; cut < buf.length; cut++) {
      const p = file(buf.subarray(0, cut));
      expectPosError(() => openAndReadAll(p), `troncature à ${cut}/${buf.length}`, ['VALIDATION']);
    }
  });

  it('coupure exacte sur une frontière de bloc : le bloc devenu « dernier » échoue à l’authentification', () => {
    const buf = craftPosenc({ password: PW, plaintext: filled(3 * 64), chunkBytes: 64 });
    const { line, blocks } = splitPosenc(buf);
    const p = file(joinPosenc(line, blocks.slice(0, 2)));
    // Trame auto-cohérente (ouvre) mais le bloc 1 n'a pas été scellé « dernier » : la lecture échoue.
    const e = expectPosError(() => openAndReadAll(p), 'préfixe tronqué à frontière de bloc', ['VALIDATION']);
    // Le bloc 0 s'ouvre : la clé est juste, le fichier est abîmé (FSE-04).
    expect(e.message).toBe(DAMAGED_FILE_MESSAGE);
  });
});

/* ================================================================== (b) corruption d'un octet */

describe('fuzz POSENC (b) : corruption d’un octet à chaque position', () => {
  it('chaque octet altéré : erreur PosError à l’ouverture ou à la lecture intégrale', () => {
    const plain = filled(200);
    const buf = craftPosenc({ password: PW, plaintext: plain, chunkBytes: 64 });
    for (let at = 0; at < buf.length; at++) {
      const mut = Buffer.from(buf);
      mut[at] = mut[at]! ^ (1 + rint(255));
      const p = file(mut);
      expectPosError(() => openAndReadAll(p), `octet ${at} altéré`, ['VALIDATION']);
    }
  });
});

/* ================================================================== (c) en-têtes hostiles */

describe('fuzz POSENC (c) : en-têtes JSON hostiles', () => {
  const valid = () => craftPosenc({ password: PW, plaintext: filled(50), chunkBytes: 64 });

  /** Réécrit la ligne 1 avec `mutate(head)` puis garde le corps : l'écart doit être refusé ou détecté. */
  function withHeader(mutate: (h: Record<string, unknown>) => void): string {
    const buf = valid();
    const nl = buf.indexOf(0x0a);
    const head = JSON.parse(buf.subarray(0, nl).toString('utf8')) as Record<string, unknown>;
    mutate(head);
    return file(Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), buf.subarray(nl + 1)]));
  }

  /** Remplace la ligne 1 par un texte brut (JSON libre ou non-JSON). */
  function withRawHeader(text: string): string {
    const buf = valid();
    return file(Buffer.concat([Buffer.from(text), buf.subarray(buf.indexOf(0x0a) + 1)]));
  }

  it.each<[string, (h: Record<string, unknown>) => void]>([
    ['format absent', (h) => delete h.format],
    ['format autre', (h) => (h.format = 'autre/chose')],
    ['v absent', (h) => delete h.v],
    ['v chaîne', (h) => (h.v = '1')],
    ['v flottant', (h) => (h.v = 1.5)],
    ['v négatif', (h) => (h.v = -1)],
    ['kind absent', (h) => delete h.kind],
    ['kind casse', (h) => (h.kind = 'VAULT')],
    ['kind non chaîne', (h) => (h.kind = 3)],
    ['kdf absent', (h) => delete h.kdf],
    ['kdf tableau', (h) => (h.kdf = [1, 2])],
    ['N nul', (h) => ((h.kdf as { N: number }).N = 0)],
    ['N négatif', (h) => ((h.kdf as { N: number }).N = -2)],
    ['N non entier', (h) => ((h.kdf as { N: number }).N = 1.5)],
    ['N chaîne', (h) => ((h.kdf as unknown as { N: string }).N = '32768')],
    ['N au-dessus borne', (h) => ((h.kdf as { N: number }).N = 2 ** 21)],
    ['N non puissance de 2', (h) => ((h.kdf as { N: number }).N = 2 ** 20 + 2)],
    ['r nul', (h) => ((h.kdf as { r: number }).r = 0)],
    ['r au-dessus', (h) => ((h.kdf as { r: number }).r = 9)],
    ['p nul', (h) => ((h.kdf as { p: number }).p = 0)],
    ['p au-dessus', (h) => ((h.kdf as { p: number }).p = 16)],
    ['sel absent', (h) => delete (h.kdf as { salt?: string }).salt],
    ['sel non base64 canonique', (h) => ((h.kdf as { salt: string }).salt = '!!!!')],
    ['sel trop court', (h) => ((h.kdf as { salt: string }).salt = Buffer.alloc(4).toString('base64'))],
    ['sel trop long', (h) => ((h.kdf as { salt: string }).salt = Buffer.alloc(100).toString('base64'))],
    ['sel non chaîne', (h) => ((h.kdf as unknown as { salt: number }).salt = 42)],
    ['cipher absent', (h) => delete h.cipher],
    ['algo cipher inconnu', (h) => ((h.cipher as { algo: string }).algo = 'aes-256-cbc')],
    ['chunkBytes nul', (h) => ((h.cipher as { chunkBytes: number }).chunkBytes = 0)],
    ['chunkBytes négatif', (h) => ((h.cipher as { chunkBytes: number }).chunkBytes = -4096)],
    ['chunkBytes flottant', (h) => ((h.cipher as { chunkBytes: number }).chunkBytes = 3.5)],
    ['chunkBytes > 64 Mio', (h) => ((h.cipher as { chunkBytes: number }).chunkBytes = POSENC_LIMITS.chunkBytes + 1)],
    ['noncePrefix absent', (h) => delete (h.cipher as { noncePrefix?: string }).noncePrefix],
    ['noncePrefix mauvaise taille', (h) => ((h.cipher as { noncePrefix: string }).noncePrefix = Buffer.alloc(8).toString('base64'))],
    ['noncePrefix non base64', (h) => ((h.cipher as { noncePrefix: string }).noncePrefix = '####')],
    ['keyId non chaîne', (h) => (h.keyId = 17)],
    ['keyId vide', (h) => (h.keyId = '')],
    ['keyId traverse', (h) => (h.keyId = '../secret')],
    ['keyId avec /', (h) => (h.keyId = 'providers/openai')],
    ['keyId trop long', (h) => (h.keyId = 'a'.repeat(201))],
    ['keyId caractères hostiles', (h) => (h.keyId = 'a b\\c\0d')],
  ])('en-tête hostile : %s → PosError', (_label, mutate) => {
    expectPosError(() => openAndReadAll(withHeader(mutate)), `en-tête « ${_label} »`, ['VALIDATION']);
  });

  it('KDF aux bornes hautes mais mémoire > plafond : refus VALIDATION, pas de crash ni de boucle', () => {
    // N=2^20, r=8 → 128·N·r = 1 Gio > kdfMaxMem (512 Mio) : scrypt refuse, normalisé en-tête.
    const p = withHeader((h) => {
      (h.kdf as { N: number }).N = POSENC_LIMITS.kdfN;
      (h.kdf as { r: number }).r = 8;
    });
    expectPosError(() => openAndReadAll(p), 'KDF mémoire', ['VALIDATION']);
  });

  it.each<[string, string]>([
    ['JSON tableau', '[{"format":"project-os/encrypted"}]\n'],
    ['JSON scalaire', '42\n'],
    ['JSON chaîne', '"{"format":"project-os/encrypted"}"\n'],
    ['JSON null', 'null\n'],
    ['objet minimal format', '{"format":"project-os/encrypted"}\n'],
    ['en-tête dupliquée (format gagnant)', '{"format":"project-os/encrypted","format":"x","v":1}\n'],
    ['JSON imbriqué profond', `{"format":"project-os/encrypted","v":1,"x":${'['.repeat(2000)}${']'.repeat(2000)}}\n`],
    ['en-tête __proto__', '{"__proto__":{"polluted":1},"format":"project-os/encrypted","v":1}\n'],
    ['pas du tout JSON', 'PK\x03\x04 données binaires\n'],
    ['préfixe format puis tronqué', '{"format":"project-os/encrypted"'],
  ])('ligne 1 hostile : %s → PosError VALIDATION', (_label, text) => {
    const p = withRawHeader(text);
    const reader = expectPosError(() => PosencReader.openSync(p, { password: PW }), `ligne 1 « ${_label} »`, ['VALIDATION']);
    void reader;
  });

  it('en-tête de plus de 64 Kio : refus « trop grande », jamais d’analyse géante', () => {
    const buf = valid();
    const nl = buf.indexOf(0x0a);
    const head = JSON.parse(buf.subarray(0, nl).toString('utf8')) as Record<string, unknown>;
    head.documentation = 'x'.repeat(80 * 1024);
    const p = file(Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), buf.subarray(nl + 1)]));
    const e = expectPosError(() => PosencReader.openSync(p, { password: PW }), 'en-tête 80 Kio', ['VALIDATION']);
    expect(e.message).toContain('pas un fichier Project OS valide');
  });

  it('champs supplémentaires : tolérés et liés par l’AAD (tolérance puis détection)', () => {
    // Le contrefacteur émet un champ inconnu : le fichier complet déchiffre (tolérance documentée).
    const plain = filled(40);
    const p = file(craftPosenc({ password: PW, plaintext: plain, chunkBytes: 64, extra: { 'x-inconnu': { profond: [1, 2, 3] } } }));
    expect(openAndReadAll(p).equals(plain)).toBe(true);
    // Mais retoucher ce champ après scellement casse l'AAD → rejet à la lecture.
    const buf = readFileSync(p);
    const nl = buf.indexOf(0x0a);
    const head = JSON.parse(buf.subarray(0, nl).toString('utf8')) as Record<string, unknown>;
    (head['x-inconnu'] as { profond: number[] }).profond = [9];
    const p2 = file(Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), buf.subarray(nl + 1)]));
    expectPosError(() => openAndReadAll(p2), 'champ supplémentaire retouché', ['VALIDATION']);
  });
});

/* ================================================================== (d) réordonnancement / suppression / duplication de blocs */

describe('fuzz POSENC (d) : manipulation des blocs', () => {
  const make = () => craftPosenc({ password: PW, plaintext: filled(5 * 16), chunkBytes: 16 });

  it.each<[string, (blocks: Buffer[]) => Buffer[]]>([
    ['permutation 1↔2', (b) => [b[0]!, b[2]!, b[1]!, b[3]!, b[4]!]],
    ['inversion complète', (b) => [...b].reverse()],
    ['dernier en premier', (b) => [b[4]!, b[0]!, b[1]!, b[2]!, b[3]!]],
    ['suppression du bloc 0', (b) => b.slice(1)],
    ['suppression du bloc 2', (b) => b.filter((_, i) => i !== 2)],
    ['suppression du dernier', (b) => b.slice(0, -1)],
    ['duplication du bloc 1', (b) => [b[0]!, b[1]!, b[1]!, b[2]!, b[3]!, b[4]!]],
    ['duplication du dernier', (b) => [...b, b[4]!]],
    ['duplication en tête', (b) => [b[0]!, b[0]!, b[1]!, b[2]!, b[3]!, b[4]!]],
  ])('blocs %s → erreur PosError à la lecture intégrale', (_label, map) => {
    const { line, blocks } = splitPosenc(make());
    const p = file(joinPosenc(line, map(blocks)));
    expectPosError(() => openAndReadAll(p), `blocs « ${_label} »`, ['VALIDATION']);
  });

  it('bloc greffé d’un autre fichier (même mot de passe, sel/préfixe différents) : rejeté', () => {
    const a = splitPosenc(craftPosenc({ password: PW, plaintext: filled(5 * 16), chunkBytes: 16 }));
    const b = splitPosenc(craftPosenc({ password: PW, plaintext: filled(5 * 16), chunkBytes: 16 }));
    // Bloc de B inséré au milieu de A (index et préfixe incohérents pour la clé de A).
    const p = file(joinPosenc(a.line, [a.blocks[0]!, a.blocks[1]!, b.blocks[2]!, a.blocks[2]!, a.blocks[3]!, a.blocks[4]!]));
    expectPosError(() => openAndReadAll(p), 'greffe inter-fichiers', ['VALIDATION']);
  });

  it('bloc aléatoire aux longueurs plausibles : jamais accepté', () => {
    const { line, blocks } = splitPosenc(make());
    for (let trial = 0; trial < 40; trial++) {
      const len = 16 + rint(80);
      const fake = Buffer.alloc(4 + len);
      fake.writeUInt32LE(len, 0);
      for (let i = 4; i < fake.length; i++) fake[i] = rbyte();
      const at = rint(blocks.length + 1);
      const mixed = [...blocks.slice(0, at), fake, ...blocks.slice(at)];
      expectPosError(() => openAndReadAll(file(joinPosenc(line, mixed))), `bloc aléatoire #${trial}`, ['VALIDATION']);
    }
  });

  it('longueur de bloc réécrite : chaque valeur hostile refuse', () => {
    const { line, blocks } = splitPosenc(make());
    for (const fake of [0, 8, 15, 17, blocks[1]!.length - 4 - 1, blocks[1]!.length - 4 + 1, 0xfffffff0, 64 * 1024 * 1024 + 16]) {
      const b1 = Buffer.from(blocks[1]!);
      b1.writeUInt32LE(fake >>> 0, 0);
      expectPosError(() => openAndReadAll(file(joinPosenc(line, [blocks[0]!, b1, ...blocks.slice(2)]))), `len=${fake}`, ['VALIDATION']);
    }
  });
});

/* ================================================================== (e) même batterie sur POSVAULT */

describe('fuzz POSVAULT (e) : coffre applicatif', () => {
  const VAULT_JSON = JSON.stringify({ version: 1, secrets: { 'providers/openai': 'sk-valeur', 'connectors/x': 'jeton' } });
  const makeVault = () => craftPosenc({ kind: 'vault', password: PW, plaintext: Buffer.from(VAULT_JSON, 'utf8'), chunkBytes: 64 });

  it('socle : coffre contrefait conforme → déverrouille, lit les secrets', () => {
    const store = new AppVaultSecretStore(file(makeVault(), '.posvault'));
    store.unlock(PW);
    expect(store.get('providers/openai')).toBe('sk-valeur');
    expect(store.keys()).toEqual(['connectors/x', 'providers/openai']);
  });

  it('troncature à chaque offset : déverrouillage refusé, coffre toujours verrouillé, fichier intact', () => {
    const buf = makeVault();
    for (let cut = 0; cut < buf.length; cut++) {
      const p = file(buf.subarray(0, cut), '.posvault');
      const before = readFileSync(p);
      const store = new AppVaultSecretStore(p);
      expectPosError(() => store.unlock(PW), `coffre tronqué à ${cut}`, ['VALIDATION', 'NOT_FOUND']);
      // Jamais déverrouillé par accident : toute opération rend l'erreur « verrouillé » dédiée.
      expect(() => store.get('providers/openai')).toThrow(/verrouill/i);
      expect(readFileSync(p).equals(before), `fichier modifié après refus à ${cut}`).toBe(true);
    }
  });

  it('corruption d’un octet : même batterie, positions échantillonnées', () => {
    const buf = makeVault();
    for (let i = 0; i < 120; i++) {
      const at = rint(buf.length);
      const mut = Buffer.from(buf);
      mut[at] = mut[at]! ^ (1 + rint(255));
      const p = file(mut, '.posvault');
      const store = new AppVaultSecretStore(p);
      expectPosError(() => store.unlock(PW), `coffre octet ${at} altéré`, ['VALIDATION']);
      expect(() => store.get('providers/openai')).toThrow(/verrouill/i);
    }
  });

  it('blocs du coffre permutés/supprimés/dupliqués : déverrouillage refusé', () => {
    const { line, blocks } = splitPosenc(makeVault());
    const ops: [string, Buffer[]][] = [
      ['deux premiers permutés', [blocks[1]!, blocks[0]!, ...blocks.slice(2)]],
      ['premier supprimé', blocks.slice(1)],
      ['dernier supprimé', blocks.slice(0, -1)],
      ['premier dupliqué', [blocks[0]!, blocks[0]!, ...blocks.slice(1)]],
      ['bloc aléatoire ajouté', [...blocks, Buffer.concat([(() => { const l = Buffer.alloc(4); l.writeUInt32LE(40, 0); return l; })(), filled(40)])]],
    ];
    for (const [label, bs] of ops) {
      const p = file(joinPosenc(line, bs), '.posvault');
      const store = new AppVaultSecretStore(p);
      expectPosError(() => store.unlock(PW), `coffre ${label}`, ['VALIDATION']);
      expect(() => store.keys()).toThrow(/verrouill/i);
    }
  });

  it.each<[string, Buffer]>([
    ['payload non JSON', Buffer.from('pas du json', 'utf8')],
    ['version absente', Buffer.from('{"secrets":{}}')],
    ['version 2', Buffer.from('{"version":2,"secrets":{}}')],
    ['secrets tableau', Buffer.from('{"version":1,"secrets":["a"]}')],
    ['valeur non chaîne', Buffer.from('{"version":1,"secrets":{"providers/x":42}}')],
    ['clé __proto__', Buffer.from('{"version":1,"secrets":{"__proto__":"x"}}')],
    ['clé constructor', Buffer.from('{"version":1,"secrets":{"constructor":"x"}}')],
    ['clé hors gabarit', Buffer.from('{"version":1,"secrets":{"Sans Module":"x"}}')],
    ['secret imbriqué objet', Buffer.from('{"version":1,"secrets":{"providers/x":{"y":1}}}')],
    ['trop de secrets', Buffer.from(`{"version":1,"secrets":{${Array.from({ length: 5001 }, (_, i) => `"providers/k${i}":"v"`).join(',')}}}`)],
  ])('contenu du coffre hostile : %s → refus, jamais lu comme vide', (_label, body) => {
    const p = file(craftPosenc({ kind: 'vault', password: PW, plaintext: body, chunkBytes: 64 }), '.posvault');
    const store = new AppVaultSecretStore(p);
    expectPosError(() => store.unlock(PW), `payload « ${_label} »`, ['VALIDATION']);
    // Et le global n'est jamais pollué par les clés hostiles.
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('coffre déclaré trop volumineux (> 4 Mio) : refus explicite, jamais lu', () => {
    const payload = JSON.stringify({ version: 1, secrets: { 'providers/big': 'x'.repeat(4 * 1024 * 1024 + 10) } });
    const p = file(craftPosenc({ kind: 'vault', password: PW, plaintext: Buffer.from(payload), chunkBytes: 64 * 1024 }), '.posvault');
    const store = new AppVaultSecretStore(p);
    expectPosError(() => store.unlock(PW), 'coffre > 4 Mio', ['VALIDATION']);
  });

  it('écriture sur un coffre corrompu : aucune réécriture silencieuse, octets inchangés', () => {
    const p = file(makeVault(), '.posvault');
    const store = new AppVaultSecretStore(p);
    store.unlock(PW);
    // Corruption externe du fichier après déverrouillage.
    const raw = readFileSync(p);
    raw[raw.length - 5] = raw[raw.length - 5]! ^ 0xff;
    writeFileSync(p, raw);
    const before = readFileSync(p);
    expectPosError(() => store.set('providers/x', 'y'), 'set sur coffre corrompu', ['VALIDATION']);
    expect(readFileSync(p).equals(before)).toBe(true);
    expectPosError(() => store.get('providers/openai'), 'get sur coffre corrompu', ['VALIDATION']);
  });

  it('corruption sur place sans changer nœud, taille ni date (horloge grossière de NTFS) : jamais servie, jamais réécrite', () => {
    // Le coffre contrefait n'a que N = 2 : le déverrouillage ne prend rien, la corruption tombe dans le même pas
    // d'horloge que l'écriture du fichier. Sous NTFS (pas grossier probable, établi par élimination), `set` réussissait alors en silence et
    // remplaçait le fichier corrompu (poste Windows hébergé). Ici, la date est figée à la main : même cas sur tout système.
    const frozen = new Date('2026-06-01T12:00:00.000Z');
    const p = file(makeVault(), '.posvault');
    utimesSync(p, frozen, frozen);
    const store = new AppVaultSecretStore(p);
    store.unlock(PW);
    const raw = readFileSync(p);
    const identity = () => {
      const st = statSync(p, { bigint: true });
      return [st.dev, st.ino, st.size, st.mtimeNs].join(':');
    };
    const before = identity();
    raw[raw.length - 5] = raw[raw.length - 5]! ^ 0xff;
    writeFileSync(p, raw);
    utimesSync(p, frozen, frozen);
    expect(identity(), 'préalable : le fichier altéré garde appareil, nœud, taille et date').toBe(before);
    const corrupted = readFileSync(p);
    expectPosError(() => store.set('providers/x', 'y'), 'set sur coffre corrompu à métadonnées inchangées', ['VALIDATION']);
    expect(readFileSync(p).equals(corrupted)).toBe(true);
    expectPosError(() => store.get('providers/openai'), 'get sur coffre corrompu à métadonnées inchangées', ['VALIDATION']);
    expectPosError(() => store.keys(), 'keys sur coffre corrompu à métadonnées inchangées', ['VALIDATION']);
  });
});

/* ================================================================== (f) stream-zip sur source déchiffrée */

describe('fuzz stream-zip sur source POSENC (f)', () => {
  /** Construit une petite archive ZIP réelle et rend ses octets. */
  function buildZip(forceZip64 = false): { zip: Buffer; contents: Map<string, Buffer> } {
    const path = join(dir, `src-${seq++}.zip`);
    const w = new StreamZipWriter(path, { forceZip64 });
    const contents = new Map<string, Buffer>();
    const mk = (name: string, n: number) => {
      const data = filled(n);
      contents.set(name, data);
      const gen = w.add(name, { kind: 'buffer', data }, new Date('2026-01-01T00:00:00Z'));
      while (!gen.next().done) {
        /* épuise le générateur */
      }
    };
    mk('manifest.json', 400);
    mk('dossier/data.bin', 3000);
    mk('vide.txt', 0);
    w.finish();
    return { zip: readFileSync(path), contents };
  }

  /** Ré-ouvre le ZIP chiffré : répertoire + relecture complète de chaque entrée. */
  async function openZipAndReadAll(posencPath: string): Promise<Map<string, Buffer>> {
    const reader = StreamZipReader.fromSource(posencPath, PosencReader.openSync(posencPath, { password: PW }));
    try {
      const out = new Map<string, Buffer>();
      for (const e of reader.entries) {
        out.set(e.name, await reader.readSmall(e));
      }
      return out;
    } finally {
      reader.close();
    }
  }

  it('socle : ZIP contrefait-chiffré → répertoire et entrées relus intacts', async () => {
    const { zip, contents } = buildZip();
    const p = file(craftPosenc({ password: PW, plaintext: zip, chunkBytes: 128 }));
    const got = await openZipAndReadAll(p);
    expect([...got.keys()].sort()).toEqual([...contents.keys()].sort());
    for (const [name, data] of contents) expect(got.get(name)!.equals(data), name).toBe(true);
  });

  it('socle ZIP64 : idem avec `forceZip64`', async () => {
    const { zip, contents } = buildZip(true);
    const p = file(craftPosenc({ password: PW, plaintext: zip, chunkBytes: 128 }));
    const got = await openZipAndReadAll(p);
    expect([...got.keys()].sort()).toEqual([...contents.keys()].sort());
  });

  // Champs menteurs de la structure ZIP (le corps chiffré est intègre ; la structure déchiffrée ment).
  it.each<[string, (z: Buffer) => Buffer]>([
    ['signature fin absente', (z) => z.subarray(0, z.length - 22)],
    ['cdOffset menteur', (z) => { const c = Buffer.from(z); c.writeUInt32LE(0, c.length - 6); return c; }],
    ['cdSize menteur', (z) => { const c = Buffer.from(z); c.writeUInt32LE(c.readUInt32LE(c.length - 10) + 8, c.length - 10); return c; }],
    ['compte d’entrées menteur', (z) => { const c = Buffer.from(z); c.writeUInt16LE(9, c.length - 14); return c; }],
    ['méthode inconnue', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt16LE(9, cd + 10); return c; }],
    ['drapeau « chiffré »', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt16LE(0x0001, cd + 8); return c; }],
    ['compressedSize exagérée', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt32LE(c.readUInt32LE(cd + 20) + 500, cd + 20); return c; }],
    ['offset d’entrée hors bornes', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt32LE(z.length, cd + 42); return c; }],
    ['nom d’entrée tronqué déclaré', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt16LE(0xfff0, cd + 28); return c; }],
    ['signature centrale cassée', (z) => { const c = Buffer.from(z); const cd = c.readUInt32LE(c.length - 6); c.writeUInt32LE(0xdeadbeef, cd); return c; }],
  ])('structure ZIP menteuse dans l’enveloppe : %s → PosError, jamais de contenu silencieux', async (_label, mutate) => {
    const { zip } = buildZip();
    const p = file(craftPosenc({ password: PW, plaintext: mutate(zip), chunkBytes: 128 }));
    await expectPosErrorAsync(() => openZipAndReadAll(p), `zip menteur « ${_label} »`, ['WORKSPACE_INVALID', 'VALIDATION']);
  });

  it('taille déclarée d’entrée menteuse (déclaré ≠ contenu) : rejet à la lecture', async () => {
    const { zip } = buildZip();
    const c = Buffer.from(zip);
    const cd = c.readUInt32LE(c.length - 6);
    c.writeUInt32LE(c.readUInt32LE(cd + 24) + 1, cd + 24); // size +1 → décompression produit autre chose
    const p = file(craftPosenc({ password: PW, plaintext: c, chunkBytes: 128 }));
    await expectPosErrorAsync(() => openZipAndReadAll(p), 'taille déclarée menteuse', ['WORKSPACE_INVALID', 'VALIDATION']);
  });

  it('descripteur de données / ZIP64 dans l’enveloppe : réordonnancement EOCD → refus propre', async () => {
    const { zip } = buildZip(true);
    // Échange les deux dernières structures (fin ZIP64 / localisateur / EOCD) : incohérence → refus.
    const c = Buffer.from(zip);
    const tail = c.subarray(c.length - 20 - 56 - 22);
    const p = file(craftPosenc({ password: PW, plaintext: Buffer.concat([c.subarray(0, c.length - 98), tail.subarray(56), tail.subarray(0, 56)]), chunkBytes: 128 }));
    await expectPosErrorAsync(() => openZipAndReadAll(p), 'structures EOCD/ZIP64 permutées', ['WORKSPACE_INVALID', 'VALIDATION']);
  });
});

/* ================================================================== (g) oracle : uniformité des erreurs et coût KDF */

describe('fuzz POSENC (g) : oracle et coût de dérivation', () => {
  it('mauvais mot de passe : message dédié ; corruption d’un bloc et troncature : fichier abîmé (FSE-04), même code', () => {
    const buf = craftPosenc({ password: PW, plaintext: filled(80), chunkBytes: 64 });
    const wrongPw = expectPosError(() => openAndReadAll(file(buf), 'mauvais-mot-de-passe'), 'mauvais mot de passe', ['VALIDATION']);
    const corrupt = Buffer.from(buf);
    corrupt[corrupt.length - 1] = corrupt[corrupt.length - 1]! ^ 0x80;
    const corruptErr = expectPosError(() => openAndReadAll(file(corrupt)), 'corps corrompu', ['VALIDATION']);
    const truncErr = expectPosError(() => openAndReadAll(file(buf.subarray(0, buf.length - 3))), 'troncature', ['VALIDATION']);
    expect(corruptErr.message).toBe(DAMAGED_FILE_MESSAGE);
    expect(truncErr.message).toBe(DAMAGED_FILE_MESSAGE);
    expect(wrongPw.message).toBe('Mot de passe incorrect ou fichier modifié/endommagé.');
  });

  it('coût réel du KDF émis (N=2^15, r=8, p=1) : mesuré pour le dossier, pas de tempo ajoutée', () => {
    const t0 = performance.now();
    const buf = encryptPayload('vault', PW, Buffer.from(JSON.stringify({ version: 1, secrets: { 'a/b': 'c' } })));
    const p = file(buf, '.posvault');
    const t1 = performance.now();
    const store = new AppVaultSecretStore(p);
    const t2 = performance.now();
    const wrong = expectPosError(() => store.unlock('mauvais-mot-de-passe-ici'), 'unlock mauvais mot de passe', ['VALIDATION']);
    const t3 = performance.now();
    // Mesures consignées : le coût scrypt est le frein des tentatives (voir point 7 du rapport CH-90).
    console.info(
      `[CH-90] encrypt N=2^15 : ${(t1 - t0).toFixed(1)} ms ; unlock avec mauvais mot de passe : ${(t3 - t2).toFixed(1)} ms ; message : ${wrong.message}`,
    );
    expect(t3 - t2).toBeGreaterThan(10);
  });
});

/* ================================================================== (h) régressions des constats corrigés */

describe('fuzz CH-90 : régressions (bornes de lecture et erreurs normalisées)', () => {
  it('PosencReader.chunks / readAt : positions hors bornes → PosError, jamais de tranche fautive', () => {
    const p = file(craftPosenc({ password: PW, plaintext: filled(100), chunkBytes: 64 }));
    const reader = PosencReader.openSync(p, { password: PW });
    try {
      expectPosError(() => reader.readAt(-1, 5), 'readAt position négative', ['VALIDATION']);
      expectPosError(() => reader.readAt(0, reader.size + 1), 'readAt au-delà', ['VALIDATION']);
      expectPosError(() => [...reader.chunks(-5, 10)], 'chunks position négative', ['VALIDATION']);
      expectPosError(() => [...reader.chunks(0, reader.size + 1)], 'chunks au-delà', ['VALIDATION']);
      expectPosError(() => reader.readAt(0, -1), 'longueur négative', ['VALIDATION']);
    } finally {
      reader.close();
    }
  });

  it('PosencReader : lectures après close() → PosError, jamais l’erreur brute EBADF', () => {
    const p = file(craftPosenc({ password: PW, plaintext: filled(50), chunkBytes: 64 }));
    const reader = PosencReader.openSync(p, { password: PW });
    reader.close();
    expectPosError(() => reader.readAt(0, 4), 'readAt après close');
    expectPosError(() => [...reader.chunks(0, 4)], 'chunks après close');
  });

  it('PosencReader : descripteur coupé en cours de route (E/S) → erreur normalisée', () => {
    const p = file(craftPosenc({ password: PW, plaintext: filled(50), chunkBytes: 64 }));
    const reader = PosencReader.openSync(p, { password: PW });
    // Simule une perte d'E/S en fermant le descripteur sous le lecteur.
    closeSync((reader as unknown as { fd: number }).fd);
    expectPosError(() => reader.readAt(0, 10), 'E/S en cours de lecture');
  });

  it('FileZipSource : bornes et fermeture → erreurs normalisées (corrupted/INTERNAL), jamais RangeError/EBADF', () => {
    const p = file(filled(200));
    const src = new FileZipSource(p, 200);
    expectPosError(() => src.readAt(-1, 4), 'readAt négatif', ['WORKSPACE_INVALID']);
    expectPosError(() => [...src.chunks(-5, 10)], 'chunks négatif', ['WORKSPACE_INVALID']);
    expectPosError(() => [...src.chunks(0, 300)], 'chunks au-delà', ['WORKSPACE_INVALID']);
    src.close();
    expectPosError(() => src.readAt(0, 4), 'readAt après close', ['INTERNAL']);
    expectPosError(() => [...src.chunks(0, 4)], 'chunks après close', ['INTERNAL']);
  });
});
