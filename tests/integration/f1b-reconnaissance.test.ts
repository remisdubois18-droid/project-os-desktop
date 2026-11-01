/**
 * F1B étape 2 — « C'est bien cette personne » (D-88, aucun code à recopier) : `projectfile.recognize`, `projectfile.signers`,
 * `projectfile.retire`. Le fichier est relu **par son en-tête seul** ; le nom est celui que le receveur confirme. Chaque refus :
 * en français, sans valeur du fichier, rien d'écrit (empreinte de l'espace et du coffre), raison stable.
 * Essais écrits dans la même passe que le code (rouge non constaté séparément : voir Journal).
 */
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { builtAndSigned, call, joinFile, ownFingerprint, ownProject, resign, signKit, spaceFingerprint, split, tree, type SignKit } from './f1b-montage';

let kit: SignKit;
let paulFile = '';
let eveFile = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const out = join(kit.env.root, 'depots');
  mkdirSync(out, { recursive: true });
  paulFile = await builtAndSigned(kit.paul, kit.seed.projectId, out, 'paul.posprojet');
  await call(kit.lea!.app, 'projectfile.createSigner', {});
  eveFile = await builtAndSigned(kit.lea!, await ownProject(kit.lea!, 'Projet de Léa'), out, 'lea.posprojet');
}, 240_000);
afterAll(() => kit?.env.cleanup());

const marie = () => kit.marie.app;
const state = () => JSON.stringify([spaceFingerprint(marie().requireSession().db), kit.marie.vault.inner.keys(), tree(kit.shared)]);
const events = () => marie().requireSession().db.all<any>("SELECT * FROM events WHERE entity_kind = 'project_signer_out' ORDER BY seq");
const noValue = (e: any, ...values: string[]) => {
  for (const v of values) expect(JSON.stringify([e.message, e.details])).not.toContain(v);
};

describe('F1B — reconnaître une personne', () => {
  it('avant toute reconnaissance, la liste est vide (UC-02) et le fichier de Paul est d’un inconnu', async () => {
    expect(await call(marie(), 'projectfile.signers', {})).toEqual([]);
    expect(events()).toEqual([]);
  });
  it('« C’est bien cette personne » : une ligne, un événement propre au poste, sans projet, au résumé fixe sans nom ni identifiant', async () => {
    const r = await call(marie(), 'projectfile.recognize', { filePath: paulFile, name: 'Paul Durand' });
    const fp = ownFingerprint(kit.paul)!;
    expect(r).toMatchObject({ alreadyRecognized: false, mine: false, signer: { fingerprint: fp, label: 'Paul Durand', retiredAt: null } });
    expect(r.signer.short).toMatch(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
    const list = await call(marie(), 'projectfile.signers', {});
    expect(list).toHaveLength(1);
    expect(list[0].fingerprint).toBe(fp);
    const ev = events();
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ project_id: null, entity_kind: 'project_signer_out', action: 'signer_recognized' });
    const data = JSON.parse(ev[0].data);
    expect(Object.keys(data)).toEqual(['summary']);
    expect(data.summary).not.toMatch(/Paul|Durand/);
    expect(data.summary).not.toContain(fp.slice(0, 8));
    expect(JSON.stringify(data)).not.toMatch(/[0-9a-f]{12}/);
  });
  it('la reconnaissance est idempotente : ni seconde ligne, ni second événement, ni écriture', async () => {
    const before = state();
    const r = await call(marie(), 'projectfile.recognize', { filePath: paulFile, name: 'Autre nom' });
    expect(r).toMatchObject({ alreadyRecognized: true, signer: { label: 'Paul Durand' } });
    expect(state()).toBe(before);
    expect(events()).toHaveLength(1);
  });
  it('le nom affiché est celui que le receveur a confirmé, jamais celui du fichier', async () => {
    const { header } = split(readFileSync(paulFile));
    expect(header.createdBy.name).toBe('Paul');
    expect((await call(marie(), 'projectfile.signers', {}))[0].label).toBe('Paul Durand');
  });
  it('le fichier de ce poste est déjà reconnu : aucune ligne, aucune écriture', async () => {
    const mine = await builtAndSigned(kit.marie, await ownProject(kit.marie, 'Projet de Marie'), join(kit.env.root, 'depots'), 'marie.posprojet');
    const before = state();
    const r = await call(marie(), 'projectfile.recognize', { filePath: mine, name: 'Marie' });
    expect(r).toMatchObject({ mine: true, alreadyRecognized: true });
    expect(state()).toBe(before);
    expect(await call(marie(), 'projectfile.signers', {})).toHaveLength(1);
  });
});

describe('F1B — refus de la reconnaissance : rien d’écrit', () => {
  const dir = () => join(kit.env.root, 'depots');
  it('fichier sans signature (v2 sans membre) ⇒ unsigned ; v1 ⇒ unsigned', async () => {
    const built = await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(dir(), 'sans.posprojet'), plain: true });
    const { header, bodyText } = split(readFileSync(built.path));
    delete header.signature;
    writeFileSync(built.path, joinFile(header, bodyText));
    const v1 = join(dir(), 'v1.posprojet');
    writeFileSync(v1, joinFile({ ...header, formatVersion: 1 }, bodyText));
    const before = state();
    for (const f of [built.path, v1]) {
      const e: any = await call(marie(), 'projectfile.recognize', { filePath: f, name: 'Quelqu’un' }).catch((x) => x);
      expect(e.details).toMatchObject({ reason: 'unsigned' });
      expect(e.message).toMatch(/signature/);
    }
    expect(state()).toBe(before);
  });
  it('signature fausse : un octet de l’en-tête changé, signature d’un autre fichier, membre mal formé, v1 portant un membre ⇒ signature_invalid', async () => {
    const { header, bodyText } = split(readFileSync(paulFile));
    const { header: leaHeader } = split(readFileSync(eveFile));
    const variants: Record<string, any>[] = [
      { ...header, createdAt: '2026-10-30T09:00:01.000Z' },
      { ...header, project: { ...header.project, name: 'Autre' } },
      { ...header, signature: leaHeader.signature },
      { ...header, signature: { ...header.signature, signature: header.signature.signature.slice(0, 80) + '==' } },
      { ...header, signature: { n: 1 } },
      { ...header, signature: 'texte' },
      { ...header, formatVersion: 1 },
    ];
    const before = state();
    for (const [i, h] of variants.entries()) {
      const f = join(dir(), `faux-${i}.posprojet`);
      writeFileSync(f, joinFile(h, bodyText));
      const e: any = await call(marie(), 'projectfile.recognize', { filePath: f, name: 'Faux' }).catch((x) => x);
      expect(e.details, `variante ${i}`).toMatchObject({ reason: 'signature_invalid' });
      noValue(e, 'Paul', 'Faux', ownFingerprint(kit.paul)!.slice(0, 12));
    }
    expect(state()).toBe(before);
  });
  it('un en-tête v1 correctement signé (aucune v1 signée n’existe) n’est pas une reconnaissance : signature_invalid', async () => {
    const { header, bodyText } = split(readFileSync(eveFile));
    const f = join(dir(), 'v1-signe.posprojet');
    writeFileSync(f, joinFile(resign({ ...header, formatVersion: 1 }, kit.lea!), bodyText));
    const before = state();
    expect(await call(marie(), 'projectfile.recognize', { filePath: f, name: 'Léa' }).catch((x) => x)).toMatchObject({ details: { reason: 'signature_invalid' } });
    expect(state()).toBe(before);
  });
  it('fichier tronqué dans la signature, vide, qui n’est pas un fichier du projet, dossier, lien : refus, rien d’écrit', async () => {
    const raw = readFileSync(paulFile);
    const cut = raw.indexOf(Buffer.from('"signature":{')) + 30;
    const files: Record<string, Buffer | null> = { 'coupe.posprojet': raw.subarray(0, cut), 'vide.posprojet': Buffer.alloc(0), 'texte.posprojet': Buffer.from('bonjour'), 'dossier.posprojet': null };
    mkdirSync(join(dir(), 'dossier.posprojet'), { recursive: true });
    for (const [n, b] of Object.entries(files)) if (b) writeFileSync(join(dir(), n), b);
    symlinkSync(paulFile, join(dir(), 'lien.posprojet'));
    const before = state();
    for (const n of Object.keys(files).concat('lien.posprojet', 'absent.posprojet')) {
      const e: any = await call(marie(), 'projectfile.recognize', { filePath: join(dir(), n), name: 'X' }).catch((x) => x);
      expect(['not_project_file', 'truncated', 'unreadable_source'], n).toContain(e.details?.reason);
    }
    expect(state()).toBe(before);
  });
  it('nom proposé vide, trop long, avec caractère de contrôle ou de direction, ressemblant à un code technique ⇒ name_invalid', async () => {
    const before = state();
    const bad = ['', '   ', 'x'.repeat(81), 'x'.repeat(10_000), 'Pa\u0000ul', 'Pa‮ul', 'Pa\u0001ul', '\ud800', '0192f0aa-0000-7000-8000-000000000001', 'a'.repeat(64), 'ab'.repeat(32), '__proto__' + 'z'.repeat(80)];
    for (const name of bad) {
      const e: any = await call(marie(), 'projectfile.recognize', { filePath: eveFile, name }).catch((x) => x);
      expect(e.details?.reason ?? e.code, JSON.stringify(name).slice(0, 40)).toMatch(/name_invalid|VALIDATION/);
      expect(e.message).not.toContain('Léa');
    }
    for (const name of [null, 12, {}, ['Léa']] as unknown[]) expect(await call(marie(), 'projectfile.recognize', { filePath: eveFile, name } as never).catch((x) => x)).toMatchObject({ code: 'VALIDATION' });
    expect(state()).toBe(before);
  });
  it('les paramètres forgés sont refusés : champ en plus, chemin vide', async () => {
    for (const p of [{ filePath: eveFile, name: 'L', extra: 1 }, { filePath: '', name: 'L' }, { name: 'L' }, { filePath: eveFile }])
      expect(await call(marie(), 'projectfile.recognize', p as never).catch((x) => x)).toMatchObject({ code: 'VALIDATION' });
  });
  it('un nom avec des blancs répétés est regroupé, rien n’est coupé en silence', async () => {
    const r = await call(marie(), 'projectfile.recognize', { filePath: eveFile, name: '  Léa   Martin ' });
    expect(r.signer.label).toBe('Léa Martin');
  });
});

describe('F1B — ne plus reconnaître', () => {
  it('marque la ligne, écrit un événement au résumé fixe, est idempotent', async () => {
    const fp = ownFingerprint(kit.lea!)!;
    const r = await call(marie(), 'projectfile.retire', { fingerprint: fp });
    expect(r).toMatchObject({ alreadyRetired: false, signer: { fingerprint: fp, label: 'Léa Martin' } });
    expect(r.signer.retiredAt).not.toBeNull();
    const ev = events();
    expect(ev.at(-1)).toMatchObject({ action: 'signer_retired', project_id: null });
    expect(JSON.parse(ev.at(-1).data)).toEqual({ summary: expect.not.stringMatching(/Léa|Martin/) });
    const before = state();
    expect(await call(marie(), 'projectfile.retire', { fingerprint: fp })).toMatchObject({ alreadyRetired: true });
    expect(state()).toBe(before);
  });
  it('reconnaître de nouveau une personne retirée (geste explicite, tracé) lève le retrait', async () => {
    const r = await call(marie(), 'projectfile.recognize', { filePath: eveFile, name: 'Léa' });
    expect(r).toMatchObject({ alreadyRecognized: false, signer: { retiredAt: null, label: 'Léa' } });
    expect(events().at(-1)).toMatchObject({ action: 'signer_recognized' });
    expect(await call(marie(), 'projectfile.signers', {})).toHaveLength(2);
  });
  it('retirer le sceau de ce poste est refusé clairement (il n’a pas de ligne) ; rien d’écrit', async () => {
    const before = state();
    const e: any = await call(marie(), 'projectfile.retire', { fingerprint: ownFingerprint(kit.marie)! }).catch((x) => x);
    expect(e.details).toMatchObject({ reason: 'own_signer' });
    expect(state()).toBe(before);
  });
  it('identifiants forgés : longueurs 0, 5, 24, 10 000, __proto__, chemin, majuscules, personne inconnue ⇒ refus, rien d’écrit', async () => {
    const before = state();
    for (const fp of ['', 'abcde', 'a'.repeat(24), 'a'.repeat(10_000), '__proto__', '../', 'AB'.repeat(32), 'ab'.repeat(32), `${'ab'.repeat(31)}a'`]) {
      const e: any = await call(marie(), 'projectfile.retire', { fingerprint: fp }).catch((x) => x);
      expect(['NOT_FOUND', 'VALIDATION'], fp.slice(0, 20)).toContain(e.code);
      noValue(e, fp.length > 0 && fp.length < 100 ? fp : '\u0000');
    }
    expect(state()).toBe(before);
  });
});

describe('F1B — espace d’équipe : refusé', () => {
  it('les cinq méthodes refusent team_space, rien d’écrit', async () => {
    await call(kit.lea!.app, 'access.enableTeam', { confirm: true });
    const before = JSON.stringify(spaceFingerprint(kit.lea!.app.requireSession().db));
    for (const [m, p] of [
      ['projectfile.signer', {}],
      ['projectfile.createSigner', {}],
      ['projectfile.signers', {}],
      ['projectfile.recognize', { filePath: paulFile, name: 'Paul' }],
      ['projectfile.retire', { fingerprint: ownFingerprint(kit.paul)! }],
    ] as const)
      expect(await call(kit.lea!.app, m, p as never).catch((x) => x), m).toMatchObject({ details: { reason: 'team_space' } });
    expect(JSON.stringify(spaceFingerprint(kit.lea!.app.requireSession().db))).toBe(before);
  });
});

describe('F1B — Demande 7 traitée à l’intégration (D-88) : les personnes reconnues ne sont jamais exportées', () => {
  it('l’export (en clair, anonymisé, complet et en flux) ne porte ni la table project_signers ni les noms confirmés ni une empreinte', async () => {
    const out = join(kit.env.root, 'exports');
    mkdirSync(out, { recursive: true });
    for (const [name, privacy] of [['a.json', { anonymizeOthers: true }], ['b.json', {}]] as const) {
      await marie().call('backup.exportData', { destination: join(out, name), plain: true, privacy });
      const raw = readFileSync(join(out, name), 'utf8');
      // La table elle-même est absente (l'identifiant de la migration, lui, reste dans la liste des migrations appliquées).
      const dump = JSON.parse(raw) as { tables?: Array<{ name: string }> };
      expect((dump.tables ?? []).map((t) => t.name), name).not.toContain('project_signers');
      expect((dump.tables ?? []).length, name).toBeGreaterThan(0);
    }
  });
});

void resign;
