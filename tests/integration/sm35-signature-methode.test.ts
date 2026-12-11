/**
 * SM-35 (UC-13, F1B) — Signature facultative du fichier de méthode, sur de vrais espaces (postes simulés : deux applications, deux
 * espaces, deux coffres mémoire ; jamais deux PC, jamais un vrai trousseau). Critères 1 à 5 de la fiche.
 * La signature est celle du fichier de projet (même clé du poste, même jugement) : ces essais ne la refont pas, ils montrent que le
 * fichier de méthode s'en sert et que ce qui existait avant ne bouge pas.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksumOf } from '../../src/backend/util/hash';
import { readTechLog, configureTechLog } from '../../src/backend/app/tech-log';
import { recognizeSigner, retireSigner } from '../../src/backend/modules/projectfile/signers';
import { SIGNING_KEY } from '../../src/backend/modules/projectfile/signature';
import { SIGNATURE_PHRASES } from '../../src/core/contracts/project-signature';
import { buildPack, serializePack } from '../../src/core/studio/pack';
// Version figée (1.3.0) : l'empreinte « avant le lot » a été relevée avec elle ; la courante est la 1.4.0 (ch-rd-m, D-294 ; CH-342).
import { phasesMethod_1_3_0 as phasesMethod } from '../../src/core/methods/builtin';
import { definitionV2Essai, type DefinitionSouple } from '../helpers/journal-technique';
import { call, spaceFingerprint } from './f3-montage';
import { METHOD_KEY as V1_KEY } from './f1a-montage';
import { ownFingerprint, signStation, type SignStation } from './f1b-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'user.sm35_atelier';
const ABIME = 'Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.';
let env: TestEnv;
let paul: SignStation;
let marie: SignStation;
beforeEach(async () => {
  env = testEnv();
  paul = await signStation(env, 'Paul', '2026-11-12T09:00:00.000Z');
  marie = await signStation(env, 'Marie', '2026-11-12T09:00:00.000Z');
  await publier(paul, KEY, '1.0.0');
});
afterEach(() => env.cleanup());
afterAll(() => configureTechLog(null));

async function publier(s: SignStation, key: string, version: string): Promise<void> {
  const def: DefinitionSouple = { ...definitionV2Essai(key), name: 'Atelier' };
  await call(s.app, 'methods.createDraft', { key, version, name: def.name, definition: { ...def, key, version } });
  await call(s.app, 'methods.publish', { key, version });
}
const dossier = (): string => {
  const d = join(env.root, 'echanges');
  mkdirSync(d, { recursive: true });
  return d;
};
const exporter = async (s: SignStation, nom: string, extra: Record<string, unknown> = {}, key = KEY): Promise<string> => {
  const path = join(dossier(), nom);
  await call(s.app, 'studio.exportPack', { key, version: '1.0.0', path, ...extra });
  return path;
};
const lire = (p: string): Record<string, any> => JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;
const ecrire = (p: string, v: unknown): string => (writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`), p);
/** Recalcule le code de contrôle de l'enveloppe 2, comme le ferait quelqu'un qui retouche le fichier avec soin. */
const reconteler = (pack: Record<string, any>): Record<string, any> => {
  const { checksum: _c, signature, ...body } = pack;
  void _c;
  return { ...body, checksum: checksumOf(body), ...(signature === undefined ? {} : { signature }) };
};
const refus = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  const r = await p.then(
    () => null,
    (e) => e as { code: string; message: string },
  );
  if (r === null) throw new Error('appel accepté');
  return r;
};
const etat = (s: SignStation): string => JSON.stringify([spaceFingerprint(s.app.requireSession().db), s.vault.inner.keys()]);
const lignes = (s: SignStation, sql: string): any[] => s.app.requireSession().db.all<any>(sql);

describe('SM-35 (1) — un fichier signé : signature vérifiée à l’import, signataire montré', () => {
  it('l’export signé pose le membre signature (clé publique et signature seulement) ; le poste qui signe se reconnaît', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const json = lire(p);
    expect(Object.keys(json.signature).sort()).toEqual(['alg', 'publicKey', 'signature', 'v']);
    expect(json.formatVersion).toBe(2);
    const aperçu = await call(paul.app, 'studio.readPack', { path: p });
    expect(aperçu.signature).toMatchObject({ state: 'mine', fingerprint: ownFingerprint(paul) });
  });

  it('un fichier de Paul est « inconnu » chez Marie : montré, importable, à vérifier ; son nom est celui du fichier, non vérifié', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const aperçu = await call(marie.app, 'studio.readPack', { path: p });
    expect(aperçu.signature).toMatchObject({ state: 'unknown', name: 'Paul', nameConfirmed: false });
    expect(aperçu.signature.short).toMatch(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
    expect(aperçu.signature.sentence).toContain('que ce poste ne connaît pas');
    const r = await call(marie.app, 'studio.importPack', { path: p, checksum: aperçu.checksum });
    expect(r.created).toBe(true);
  });

  it('une fois Paul reconnu par Marie (mécanisme du fichier de projet), son fichier est « reconnu » sous le nom confirmé', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    recognizeSigner({ session: marie.app.requireSession(), fingerprint: ownFingerprint(paul)!, publicKey: lire(p).signature.publicKey, label: 'Paul Durand' });
    const aperçu = await call(marie.app, 'studio.readPack', { path: p });
    expect(aperçu.signature).toMatchObject({ state: 'recognized', name: 'Paul Durand', nameConfirmed: true });
    expect(aperçu.signature.sentence).toContain('Paul Durand');
    expect((await call(marie.app, 'studio.importPack', { path: p, checksum: aperçu.checksum })).created).toBe(true);
  });

  it('une personne qu’on ne reconnaît plus : fichier refusé, phrase du fichier de projet, rien écrit', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const fp = ownFingerprint(paul)!;
    recognizeSigner({ session: marie.app.requireSession(), fingerprint: fp, publicKey: lire(p).signature.publicKey, label: 'Paul Durand' });
    retireSigner(marie.app.requireSession(), fp);
    const avant = etat(marie);
    const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: SIGNATURE_PHRASES.signer_retired });
    expect((await refus(call(marie.app, 'studio.importPack', { path: p, checksum: lire(p).checksum }))).message).toBe(SIGNATURE_PHRASES.signer_retired);
    expect(etat(marie)).toBe(avant);
  });

  it('signer crée la clé au premier geste qui signe, jamais en exportant sans signer', async () => {
    expect(ownFingerprint(paul)).toBeNull();
    await exporter(paul, 'non-signe.json');
    expect(ownFingerprint(paul)).toBeNull();
    await exporter(paul, 'signe.json', { sign: true });
    expect(ownFingerprint(paul)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('coffre verrouillé : l’export signé est refusé, aucun fichier, aucune clé', async () => {
    paul.vault.locked = true;
    const path = join(dossier(), 'verrou.json');
    await refus(call(paul.app, 'studio.exportPack', { key: KEY, version: '1.0.0', path, sign: true }));
    expect(existsSync(path)).toBe(false);
    paul.vault.locked = false;
    expect(ownFingerprint(paul)).toBeNull();
  });

  it('une méthode au format 1 ne se signe pas : refus en français, aucun fichier', async () => {
    const path = join(dossier(), 'v1.json');
    const e = await refus(call(paul.app, 'studio.exportPack', { key: V1_KEY, version: '1.0.0', path, sign: true }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toContain('format 1');
    expect(existsSync(path)).toBe(false);
  });
});

describe('SM-35 (2) — un fichier non signé reste importable, l’aperçu le dit', () => {
  it('export par défaut : aucun membre signature ; aperçu « non signé » ; import comme avant', async () => {
    const p = await exporter(paul, 'non-signe.json');
    expect('signature' in lire(p)).toBe(false);
    const aperçu = await call(marie.app, 'studio.readPack', { path: p });
    expect(aperçu.signature).toMatchObject({ state: 'unsigned', short: null, fingerprint: null });
    expect(aperçu.signature.sentence).toContain('n’est pas signé');
    expect((await call(marie.app, 'studio.importPack', { path: p, checksum: aperçu.checksum })).created).toBe(true);
  });

  it('une enveloppe 1 (méthode au format 1) : « non signé » aussi, importable', async () => {
    const p = await exporter(paul, 'v1.json', {}, V1_KEY);
    expect(lire(p).formatVersion).toBe(1);
    const aperçu = await call(marie.app, 'studio.readPack', { path: p });
    expect(aperçu.signature.state).toBe('unsigned');
  });
});

describe('SM-35 (3) — une signature cassée : refus en français, rien d’écrit', () => {
  const comptes = (s: SignStation) => ({ versions: lignes(s, 'SELECT count(*) n FROM method_versions')[0].n, evenements: lignes(s, 'SELECT count(*) n FROM events')[0].n });

  it('fichier retouché avec son code de contrôle recalculé : la signature est fausse, refus', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const json = lire(p);
    json.release.note = 'Note changée à la main';
    ecrire(p, reconteler(json));
    const avant = [etat(marie), comptes(marie)];
    const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: SIGNATURE_PHRASES.signature_invalid });
    expect((await refus(call(marie.app, 'studio.importPack', { path: p, checksum: checksumOf({}) }))).message).toBe(SIGNATURE_PHRASES.signature_invalid);
    expect([etat(marie), comptes(marie)]).toEqual(avant);
  });

  it('fichier retouché sans recalculer le code de contrôle : refus « abîmé ou modifié », rien d’écrit', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const json = lire(p);
    json.release.note = 'Note changée à la main';
    ecrire(p, json);
    const avant = etat(marie);
    expect((await refus(call(marie.app, 'studio.readPack', { path: p }))).message).toBe(ABIME);
    expect(etat(marie)).toBe(avant);
  });

  it('membre signature mal formé ou signature d’un autre fichier : refus, même phrase', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const autre = await exporter(paul, 'autre.json', { sign: true, overwrite: true }, KEY);
    const json = lire(p);
    json.signature = { ...json.signature, signature: 'AAAA' };
    ecrire(p, json);
    expect((await refus(call(marie.app, 'studio.readPack', { path: p }))).message).toBe(SIGNATURE_PHRASES.signature_invalid);
    const j2 = lire(autre);
    j2.signature = 'oui';
    ecrire(autre, j2);
    expect((await refus(call(marie.app, 'studio.readPack', { path: autre }))).message).toBe(SIGNATURE_PHRASES.signature_invalid);
  });

  it('un membre signature sur une enveloppe 1 est refusé (enveloppe 1 non signable), rien d’écrit', async () => {
    const p = await exporter(paul, 'v1.json', {}, V1_KEY);
    const json = lire(p);
    json.signature = lire(await exporter(paul, 'signe.json', { sign: true })).signature;
    ecrire(p, json);
    const avant = etat(marie);
    const e = await refus(call(marie.app, 'studio.readPack', { path: p }));
    expect(e.code).toBe('VALIDATION');
    expect(etat(marie)).toBe(avant);
  });

  it('chaque refus laisse une ligne au journal technique, sans chemin ni valeur du fichier', async () => {
    configureTechLog(join(env.root, 'journal'));
    const p = await exporter(paul, 'signe.json', { sign: true });
    const json = lire(p);
    json.release.note = 'Note secrète à ne pas retrouver';
    ecrire(p, reconteler(json));
    await refus(call(marie.app, 'studio.readPack', { path: p }));
    const journal = readTechLog();
    expect(journal).toContain('METHOD_IMPORT_REFUSED');
    expect(journal).not.toContain('Note secrète');
    expect(journal).not.toContain('echanges');
  });
});

describe('SM-35 (4) — un fichier exporté avant ce lot s’importe à l’identique', () => {
  const META = { author: 'Camille', exportedAt: '2026-11-10T08:00:00.000Z', software: { name: 'Project OS', version: '0.0.0' } };

  it('un fichier fabriqué par la fonction d’avant (sans signature) est lu, a la même empreinte et s’importe', async () => {
    const def: DefinitionSouple = { ...definitionV2Essai('user.sm35_ancien'), name: 'Ancien' };
    const pack = buildPack(def, META, checksumOf);
    expect('signature' in pack).toBe(false);
    const p = join(dossier(), 'ancien.json');
    writeFileSync(p, serializePack(pack));
    const aperçu = await call(marie.app, 'studio.readPack', { path: p });
    expect(aperçu.checksum).toBe(pack.checksum);
    expect(aperçu.signature.state).toBe('unsigned');
    const r = await call(marie.app, 'studio.importPack', { path: p, checksum: aperçu.checksum });
    expect(r.record.checksum).toBe(checksumOf(def));
  });

  // Empreintes SHA-256 du texte écrit, relevées avec le code de la tête d'avant le lot (`10a66ffd`) puis avec le code de ce lot : identiques.
  const AVANT_LOT = { v2: '4c1322fc1c06ed604651f9a5743cca52715d44c10885a0b670dae803fe2812b0', v1: '9f8166c65728c15249be8607cda9e26d12b9275d29592d8d651b6296991011ff' };
  const sha = (t: string): string => createHash('sha256').update(t).digest('hex');

  it('la fabrication du fichier non signé est celle d’avant le lot, à l’octet (enveloppe 2 et enveloppe 1)', () => {
    const v2 = serializePack(buildPack({ ...definitionV2Essai('user.sm35_ancien'), name: 'Ancien' }, META, checksumOf));
    const v1 = serializePack(buildPack({ ...phasesMethod, key: 'user.sm35_v1', version: '1.0.0' }, META, checksumOf));
    expect(sha(v2)).toBe(AVANT_LOT.v2);
    expect(sha(v1)).toBe(AVANT_LOT.v1);
  });

  it('l’export non signé garde les membres et leur ordre d’avant, sans membre signature, et le texte est le JSON indenté + saut de ligne', async () => {
    const p = await exporter(paul, 'non-signe.json');
    const texte = readFileSync(p, 'utf8');
    expect(Object.keys(JSON.parse(texte))).toEqual(['format', 'formatVersion', 'exportedAt', 'author', 'software', 'requires', 'method', 'methodChecksum', 'release', 'about', 'lineage', 'dependencies', 'checksum']);
    expect(texte).toBe(`${JSON.stringify(JSON.parse(texte), null, 2)}\n`);
  });

  it('signer ne change pas le code de contrôle : le même export, signé ou non, a la même empreinte', async () => {
    const non = lire(await exporter(paul, 'non-signe.json'));
    const oui = lire(await exporter(paul, 'signe.json', { sign: true }));
    expect(oui.checksum).toBe(non.checksum);
    expect(oui.methodChecksum).toBe(non.methodChecksum);
    const { signature: _s, ...sansSignature } = oui;
    void _s;
    expect(sansSignature).toEqual(non);
  });

  it('un fichier de l’enveloppe 1 d’avant Studio garde ses membres et son ordre', async () => {
    const texte = readFileSync(await exporter(paul, 'v1.json', {}, V1_KEY), 'utf8');
    expect(Object.keys(JSON.parse(texte))).toEqual(['format', 'formatVersion', 'exportedAt', 'author', 'software', 'checksum', 'method', 'dependencies']);
    expect(texte).toBe(`${JSON.stringify(JSON.parse(texte), null, 2)}\n`);
  });
});

describe('SM-35 (5) — aucun secret écrit dans le fichier', () => {
  it('ni la clé privée, ni sa forme PKCS8, ni rien du coffre ne se retrouve dans le fichier signé', async () => {
    const p = await exporter(paul, 'signe.json', { sign: true });
    const texte = readFileSync(p, 'utf8');
    const stocke = JSON.parse(paul.vault.inner.get(SIGNING_KEY)!) as { pkcs8: string };
    expect(texte).not.toContain(stocke.pkcs8);
    expect(texte).not.toContain(stocke.pkcs8.slice(16, 48));
    expect(texte).not.toContain('pkcs8');
    expect(texte).not.toContain('PRIVATE');
    for (const k of paul.vault.inner.keys()) expect(texte).not.toContain(paul.vault.inner.get(k)!);
    // La clé publique, elle, est bien dans le fichier (c’est ce qui permet de reconnaître la personne).
    expect(lire(p).signature.publicKey).toMatch(/^[A-Za-z0-9+/]{58}[AEIMQUYcgkosw048]=$/);
  });

  it('le journal de l’espace garde la même ligne d’export (empreinte seule) ; ni nom de fichier, ni identifiant de clé', async () => {
    await exporter(paul, 'signe.json', { sign: true });
    const ev = lignes(paul, "SELECT data FROM events WHERE entity_kind = 'method' AND action = 'exported'");
    expect(ev).toHaveLength(1);
    const data = JSON.parse(ev[0].data);
    expect(Object.keys(data)).toEqual(['checksum']);
    expect(ev[0].data).not.toContain(ownFingerprint(paul)!.slice(0, 12));
  });
});
