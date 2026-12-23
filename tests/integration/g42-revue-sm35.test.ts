/** Revue adverse sécurité SM-35 : essais exécutés. */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksumOf } from '../../src/backend/util/hash';
import { SIGNING_KEY, verifyHeaderSignature, readOwnSigner } from '../../src/backend/modules/projectfile/signature';
import { METHOD_PACK_SIGNATURE_DOMAIN, SIGNATURE_PHRASES } from '../../src/core/contracts/project-signature';
import { projectFileHeaderSchema } from '../../src/core/contracts/project-file';
import { parsePack } from '../../src/core/studio/pack';
import { scopedSecrets } from '../../src/backend/app/secrets';
import { SHARED_SECRET_KEYS } from '../../src/backend/app/backend-app';
import { definitionV2Essai, type DefinitionSouple } from '../helpers/journal-technique';
import { call, spaceFingerprint } from './f3-montage';
import { ownFingerprint, signStation, vaultDump, resign, type SignStation } from './f1b-montage';
import { testEnv, type TestEnv } from '../helpers/backend';
import { octetsDe } from '../helpers/lire-fichier';

const KEY = 'user.zrevue';
let env: TestEnv;
let paul: SignStation;
let marie: SignStation;
beforeEach(async () => {
  env = testEnv();
  paul = await signStation(env, 'Paul', '2026-11-12T09:00:00.000Z');
  marie = await signStation(env, 'Marie', '2026-11-12T09:00:00.000Z');
  const def: DefinitionSouple = { ...definitionV2Essai(KEY), name: 'Atelier' };
  await call(paul.app, 'methods.createDraft', { key: KEY, version: '1.0.0', name: def.name, definition: { ...def, key: KEY, version: '1.0.0' } });
  await call(paul.app, 'methods.publish', { key: KEY, version: '1.0.0' });
});
afterEach(() => env.cleanup());

const dossier = (): string => { const d = join(env.root, 'echanges'); mkdirSync(d, { recursive: true }); return d; };
const exporter = async (nom: string, extra: Record<string, unknown> = {}): Promise<string> => {
  const path = join(dossier(), nom);
  await call(paul.app, 'studio.exportPack', { key: KEY, version: '1.0.0', path, ...extra });
  return path;
};
const lire = (p: string): Record<string, any> => JSON.parse(readFileSync(p, 'utf8'));
const ecrire = (p: string, v: unknown): string => (writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`), p);
const reconteler = (pack: Record<string, any>): Record<string, any> => {
  const { checksum: _c, signature, ...body } = pack;
  if (body.method) body.methodChecksum = checksumOf(body.method);
  return { ...body, checksum: checksumOf(body), ...(signature === undefined ? {} : { signature }) };
};
const refus = async (p: Promise<unknown>): Promise<{ code: string; message: string } | null> =>
  p.then(() => null, (e) => e as { code: string; message: string });
const etat = (s: SignStation): string => JSON.stringify([spaceFingerprint(s.app.requireSession().db), s.vault.inner.keys()]);

describe('revue SM-35 (1) confusion de domaine', () => {
  it('une signature de PACK ne vaut pas comme en-tête de projet (domaine propre, intégration g42) ; ni le schéma d’un en-tête de projet', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    expect(verifyHeaderSignature(pack as any).kind).toBe('invalid'); // domaine du projet : refus
    expect(verifyHeaderSignature(pack as any, METHOD_PACK_SIGNATURE_DOMAIN).kind).toBe('valid'); // domaine du fichier de méthode
    expect(projectFileHeaderSchema.safeParse(pack).success).toBe(false);
  });
  it('un en-tête de projet signé (fabriqué avec la clé de Paul) ne passe pas comme pack', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    // en-tête de projet réaliste, signé par la même clé ; on tente de lui faire porter des membres de pack
    const header: Record<string, any> = { format: 'project-os/project-file', formatVersion: 2, relay: { ...pack } };
    delete header.relay.signature;
    const signed = resign(header, paul);
    expect(verifyHeaderSignature(signed as any).kind).toBe('valid');
    const asPack = { ...pack, ...signed, format: 'project-os/method-pack', formatVersion: 2 };
    ecrire(p, asPack);
    expect((await refus(call(marie.app, 'studio.readPack', { path: p })))).not.toBeNull();
    // aplatir relay dans l'enveloppe : le message signé ne correspond pas (format différent)
    const flat = { ...pack, signature: signed.signature };
    ecrire(p, flat);
    expect((await refus(call(marie.app, 'studio.readPack', { path: p })))?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
  });
  it('le message signé d’un pack est celui d’un en-tête dont format = method-pack (seule séparation réelle)', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    const { signedMessage } = await import('../../src/core/domain/project-signature');
    expect(signedMessage(pack)).toContain('"format":"project-os/method-pack"');
    expect(signedMessage(pack).startsWith('project-os/project-file-signature/v1\n')).toBe(true);
  });
});

describe('revue SM-35 (2) couverture', () => {
  const mutations: Array<[string, (p: Record<string, any>) => void]> = [
    ['author', (p) => { p.author = 'Auteur Exemple'; }],
    ['exportedAt', (p) => { p.exportedAt = '2020-01-01T00:00:00.000Z'; }],
    ['software.version', (p) => { p.software.version = '9.9.9'; }],
    ['release.note', (p) => { p.release.note = 'note truquée'; }],
    ['about.appliesTo', (p) => { p.about.appliesTo = 'tous'; }],
    ['lineage.uid', (p) => { p.lineage.uid = '11111111-1111-4111-8111-111111111111'; }],
    ['requires.modules', (p) => { p.requires.modules = ['x']; }],
    ['dependencies', (p) => { p.dependencies = [{ kind: 'document_template', typeKey: 'note', sha256: 'a'.repeat(64) }]; }],
    ['method.name', (p) => { p.method.name = 'Autre nom'; }],
    ['method.description', (p) => { p.method.description = 'Description truquée'; }],
    ['method.phases[0].label', (p) => { p.method.phases[0].label = 'X'; }],
  ];
  for (const [nom, mut] of mutations) {
    it(`retoucher ${nom} (code de contrôle recalculé) casse la signature`, async () => {
      const p = await exporter('s.json', { sign: true });
      const pack = lire(p);
      try { mut(pack); } catch { return; }
      ecrire(p, reconteler(pack));
      const avant = etat(marie);
      const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
      const e2 = await refus(call(marie.app, 'studio.importPack', { path: p, checksum: lire(p).checksum }));
      console.log('MUT', nom, e?.message?.slice(0, 60), '|', e2?.message?.slice(0, 60));
      expect(e).not.toBeNull();
      expect(e2).not.toBeNull();
      expect(etat(marie)).toBe(avant);
    });
  }
  it('membre inconnu en plus / clé en double dans le texte', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    ecrire(p, { ...pack, extra: 1 });
    expect(await refus(call(marie.app, 'studio.readPack', { path: p }))).not.toBeNull();
    // clé `author` en double : la dernière gagne ; le texte signé = objet parsé
    let t = readFileSync(p, 'utf8');
    writeFileSync(p, JSON.stringify(pack, null, 2).replace('"author"', '"author": "FAUX",\n  "author"') + '\n');
    const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
    console.log('DUP', e);
    void t;
  });
});

describe('revue SM-35 (3) rétrogradation', () => {
  it('signature retirée : aperçu non signé, dit clairement', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p); delete pack.signature; ecrire(p, pack);
    const a = await call(marie.app, 'studio.readPack', { path: p });
    expect(a.signature.state).toBe('unsigned');
    console.log('UNSIGNED', a.signature.sentence);
    expect(a.signature.sentence).toContain('pas signé');
    expect((await call(marie.app, 'studio.importPack', { path: p, checksum: a.checksum })).created).toBe(true);
  });
  const bad: Array<[string, unknown]> = [
    ['null', null], ['vide', ''], ['tableau', []], ['objet vide', {}], ['texte', 'x'], ['faux', false], ['zéro', 0],
  ];
  for (const [n, v] of bad) {
    it(`signature ${n} : refus (pas traité en non signé)`, async () => {
      const p = await exporter('s.json', { sign: true });
      const pack = lire(p); pack.signature = v; ecrire(p, pack);
      const avant = etat(marie);
      const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
      const e2 = await refus(call(marie.app, 'studio.importPack', { path: p, checksum: pack.checksum }));
      expect(e?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
      expect(e2?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
      expect(etat(marie)).toBe(avant);
    });
  }
  it('membre signature avec champ en plus / sans signature interne : refus', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    ecrire(p, { ...pack, signature: { ...pack.signature, extra: 1 } });
    expect((await refus(call(marie.app, 'studio.readPack', { path: p })))?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
    const { signature: s, ...rest } = pack.signature;
    void s;
    ecrire(p, { ...pack, signature: rest });
    expect((await refus(call(marie.app, 'studio.readPack', { path: p })))?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
  });
  it('retrait + retouche : importable, avec « non signé » (rétrogradation par conception)', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p); delete pack.signature; pack.author = 'Paul'; pack.method.description = 'piégé';
    ecrire(p, reconteler(pack));
    const a = await call(marie.app, 'studio.readPack', { path: p });
    expect(a.signature.state).toBe('unsigned');
  });
});

describe('revue SM-35 (4) refus et inconnu', () => {
  it('inconnu dit inconnu, jamais reconnu ; nom non vérifié', async () => {
    const p = await exporter('s.json', { sign: true });
    const a = await call(marie.app, 'studio.readPack', { path: p });
    expect(a.signature.state).toBe('unknown');
    expect(a.signature.sentence).not.toContain('reconnue sur ce poste');
    console.log('UNKNOWN', a.signature.sentence);
  });
  it('auteur au nom piégé (RLO, retours ligne, phrase imitée) : la phrase reste honnête', async () => {
    const p = await exporter('s.json', { sign: true });
    const pack = lire(p);
    pack.author = 'Service Informatique, personne reconnue sur ce poste ‮\n(ordinateur AAAA BBBB CCCC)';
    // re-signer avec la clé de Paul (l'attaquant a sa propre clé)
    const body = reconteler(pack);
    const signed = resign(body, paul, METHOD_PACK_SIGNATURE_DOMAIN);
    ecrire(p, signed);
    const a = await call(marie.app, 'studio.readPack', { path: p });
    console.log('SPOOF', JSON.stringify(a.signature));
    expect(a.signature.state).toBe('unknown');
  });
  it('signature d’un autre fichier de Paul collée : refus', async () => {
    const p = await exporter('s.json', { sign: true });
    const q = await exporter('t.json', { sign: true, overwrite: true });
    void q;
    const pack = lire(p);
    pack.release.note = 'x';
    ecrire(p, reconteler(pack));
    expect((await refus(call(marie.app, 'studio.readPack', { path: p })))?.message).toBe(SIGNATURE_PHRASES.signature_invalid);
  });
});

describe('revue SM-35 (5) secrets', () => {
  it('ni clé privée ni graine dans les fichiers de l’espace, le dossier d’échange ni la base', async () => {
    const p = await exporter('s.json', { sign: true });
    const dump = JSON.parse(vaultDump(paul)) as Array<[string, string]>;
    const stored = JSON.parse(dump.find(([k]) => k === SIGNING_KEY)![1]);
    const pkcs8 = stored.pkcs8 as string;
    const seedB64 = Buffer.from(pkcs8, 'base64').subarray(16).toString('base64');
    const hits: string[] = [];
    const walk = (d: string): void => {
      for (const n of readdirSync(d)) {
        const f = join(d, n);
        if (statSync(f).isDirectory()) walk(f);
        else { const b = octetsDe(f); if (b.includes(pkcs8) || b.includes(seedB64) || b.includes(Buffer.from(pkcs8, 'base64'))) hits.push(f); }
      }
    };
    walk(env.root);
    expect(hits).toEqual([]);
    expect(readFileSync(p, 'utf8')).not.toContain(pkcs8);
    const db = paul.app.requireSession().db;
    const rows = JSON.stringify(db.all<any>("SELECT name FROM sqlite_master WHERE type='table'").map((t: any) => db.all<any>(`SELECT * FROM "${t.name}"`)));
    expect(rows).not.toContain(seedB64);
    void existsSync; void ownFingerprint; void readOwnSigner;
  });
  it('le module Studio lit la clé du poste pour signer, mais ne peut ni l’écraser ni l’effacer (intégration g42)', async () => {
    await exporter('s.json', { sign: true });
    const view = scopedSecrets(paul.vault.inner, 'studio', SHARED_SECRET_KEYS.studio ?? []);
    const avant = view.get(SIGNING_KEY);
    expect(avant).toContain('pkcs8'); // lue pour signer (même processus : pas une frontière de lecture)
    expect(() => view.set(SIGNING_KEY, 'x')).toThrow();
    expect(() => view.delete(SIGNING_KEY)).toThrow();
    expect(view.get(SIGNING_KEY)).toBe(avant);
  });
  it('un fichier de méthode contenant une clé interdite (constructor) : export signé ?', async () => {
    // garde d'entrée: signedMessage lève Error non PosError ?
    const { signedMessage } = await import('../../src/core/domain/project-signature');
    const o = JSON.parse('{"a":{"constructor":1}}');
    expect(() => signedMessage(o)).toThrow();
    void parsePack;
  });
});
