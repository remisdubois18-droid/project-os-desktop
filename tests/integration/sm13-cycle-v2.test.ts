/**
 * SM-13 — cycle complet d'une méthode au format 2 par l'API (UC-13, UC-04, UC-14, UC-03 ; critères (3) à (8), (13), (14), (J),
 * ARBITRAGE (14)). Un bloc par critère. Application réelle sur un dossier temporaire ; aucun écran.
 * Les constats utiles au journal de la fiche sont écrits dans la sortie (« CONSTAT SM-13 »).
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { suggestMilestoneDates } from '../../src/core/domain/phases';
import { phasesMethod } from '../../src/core/methods/builtin';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { testEnv, type TestEnv } from '../helpers/backend';
import { INJECTION, definitionV2Essai, expectNoSensitive } from '../helpers/journal-technique';

const PHRASE = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
type Souple = any;
type Refus = { code: string; message: string; details?: unknown };

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
afterAll(() => configureTechLog(null));

async function espace(nom = 'ws'): Promise<BackendApp> {
  env ??= testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env.workspacesDir, nom), name: 'Espace' });
  return app;
}
const journal = (): Record<string, unknown>[] => readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
const ouvrirJournal = () => configureTechLog(mkdtempSync(join(tmpdir(), 'sm13-journal-')));
const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const compte = (app: BackendApp) => {
  const db = app.requireSession().db;
  const n = (sql: string) => db.get<{ n: number }>(sql)!.n;
  return { versions: n('SELECT COUNT(*) AS n FROM method_versions'), archives: n('SELECT COUNT(*) AS n FROM method_draft_archive'), events: n('SELECT COUNT(*) AS n FROM events') };
};

/** v1 de l'espace : la méthode fournie « phases », sous une clé de l'espace. */
const v1 = (key = 'user.sm13'): MethodDefinition => ({ ...structuredClone(phasesMethod), key, version: '1.0.0', name: 'Méthode SM-13' });
/** v2 : la même, avec chaque membre neuf (définition commune, `tests/helpers/journal-technique.ts`). */
const v2 = (key = 'user.sm13'): Souple => definitionV2Essai(key);
const MEMBRES = ['projectCriticality', 'durationUnit', 'deliverableCategories', 'deliverables', 'expectedMeetings', 'conditionalRules'] as const;

describe('SM-13 (8) : cycle v2 complet par l’API', () => {
  it('brouillon v2 créé, modifié, vérifié, publié ; projet, sortie d’étape, réouverture, copie, nouvelle version, archive, export puis import, sauvegarde', async () => {
    const app = await espace();
    const def = v2();
    const draft = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    expect(draft.definition).toEqual(def);
    expect(draft.checksum).toBe(checksumOf(def));

    const modifiee = structuredClone(def);
    modifiee.description = 'Décrite';
    modifiee.deliverables.push({ id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: 'document', obligation: 'optional' });
    const maj = await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: modifiee, baseChecksum: draft.checksum });
    expect(maj.definition).toEqual(modifiee);
    expect((await app.call('methods.validate', { definition: modifiee })).issues).toEqual([]);

    const pub = await app.call('methods.publish', { key: def.key, version: def.version });
    expect(pub.status).toBe('published');
    expect(pub.checksum).toBe(checksumOf(modifiee));

    // Projet sur la version v2 : il avance comme sur la v1 jumelle (aucune règle d'exécution d'un membre neuf dans ce lot).
    await app.call('methods.importDefinition', { definition: v1('user.sm13_jumelle') });
    const p2 = await app.call('projects.create', { name: 'Projet v2', methodKey: def.key });
    const p1 = await app.call('projects.create', { name: 'Projet v1', methodKey: 'user.sm13_jumelle' });
    const forme = (o: Json) => o.phases.map((p: Json) => [p.key, p.status, p.milestone?.status ?? null, (p.checks ?? p.milestone?.checks ?? []).length]);
    const o2 = (await app.call('phases.overview', { projectId: p2.id })) as Json;
    const o1 = (await app.call('phases.overview', { projectId: p1.id })) as Json;
    expect(forme(o2)).toEqual(forme(o1));
    // SM-17 : le document obligatoire que demande ce point est fourni (« Terminé » de son cycle : catégorie « fait ») avant la décision du point
    // (assertion rendue fausse, relevée au journal de la fiche de SM-17 avant cette retouche).
    const note = (await app.call('items.create', { projectId: p2.id, typeKey: 'document', title: 'Note signée', methodElement: 'doc_note' } as never)) as Json;
    await app.call('items.transition', { id: note.id, rev: note.rev, to: 'termine' });
    // SM-14 : le point « obligatoire » de l'étape se décide avant le passage (assertion relevée au journal de la fiche de SM-14, retouchée ici).
    await app.call('phases.decide', { projectId: p2.id, rev: (await app.call('projects.get', { id: p2.id })).project.rev, phaseKey: 'cadrage', pointKey: 'pt_revue', kind: 'approved' });
    for (const p of [p2, p1]) await app.call('phases.decide', { projectId: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Sortie décidée pour l’essai' });
    const apres2 = (await app.call('phases.overview', { projectId: p2.id })) as Json;
    const apres1 = (await app.call('phases.overview', { projectId: p1.id })) as Json;
    expect(forme(apres2)).toEqual(forme(apres1));
    expect((await app.call('projects.get', { id: p2.id })).project.currentPhase).toBe('realisation');

    // Fermeture puis réouverture de l'espace : même définition, même empreinte, `durationUnit` relu.
    const dir = app.requireSession().info.directory;
    await app.call('workspace.close');
    await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    const relue = await app.call('methods.get', { key: def.key, version: def.version });
    expect(relue.definition).toEqual(modifiee);
    expect(relue.checksum).toBe(pub.checksum);
    expect(app.requireSession().methods.model(def.key, def.version).durationUnit).toBe('work');
    expect(app.requireSession().methods.model(def.key, def.version)).toBe(app.requireSession().methods.model(def.key, def.version));

    // Copie et nouvelle version : v2 gardée, même contenu hors clé, version et nom.
    const copie = await app.call('methods.createDraft', { from: { key: def.key, version: def.version }, key: 'user.sm13_copie' });
    expect(copie.definition).toEqual({ ...modifiee, key: 'user.sm13_copie', version: '1.0.0', name: copie.name });
    const suivante = await app.call('methods.createDraft', { from: { key: def.key, version: def.version } });
    expect(suivante.version).toBe('1.1.0');
    expect(suivante.definition).toEqual({ ...modifiee, version: '1.1.0' });

    // Archivage puis restauration du brouillon : même empreinte.
    const archive = await app.call('methods.archiveDraft', { key: def.key, version: '1.1.0', checksum: suivante.checksum });
    const restauree = await app.call('methods.restoreDraft', { id: archive.id, version: archive.restoreAs });
    expect(restauree.checksum).toBe(suivante.checksum);
    expect(restauree.definition).toEqual(suivante.definition);

    // Export : enveloppe 2 ; import dans un espace vide : même empreinte.
    const fichier = join(env!.root, 'methode-v2.json');
    const exporte = await app.call('studio.exportPack', { key: def.key, version: def.version, path: fichier });
    // SM-18 : l'empreinte du fichier couvre toute l'enveloppe ; celle de la méthode est `methodChecksum`, celle de la version stockée.
    expect((JSON.parse(readFileSync(fichier, 'utf8')) as Json).methodChecksum).toBe(pub.checksum);
    expect((JSON.parse(readFileSync(fichier, 'utf8')) as Json).checksum).toBe(exporte.checksum);
    expect((JSON.parse(readFileSync(fichier, 'utf8')) as Json).formatVersion).toBe(2);
    const sauvegarde = join(env!.root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: sauvegarde });

    const autre = env!.makeApp({ settingsDir: join(env!.root, 'reglages-autre') });
    await autre.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env!.root, 'autre'), name: 'Autre' });
    const apercu = await autre.call('studio.readPack', { path: fichier });
    expect(apercu.issues).toEqual([]);
    expect(apercu.checksum).toBe(exporte.checksum);
    const importe = await autre.call('studio.importPack', { path: fichier, checksum: apercu.checksum });
    expect(importe.created).toBe(true);
    expect(importe.record.checksum).toBe(pub.checksum);
    expect(importe.record.definition).toEqual(modifiee);

    // Sauvegarde restaurée dans un dossier vide : même empreinte, même définition.
    const restaure = env!.makeApp({ settingsDir: join(env!.root, 'reglages-restaure') });
    await restaure.call('backup.restore', { path: sauvegarde, directory: join(env!.root, 'restaure'), workspacePassword: 'essai-chiffrement' });
    await restaure.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env!.root, 'restaure') });
    const rendue = await restaure.call('methods.get', { key: def.key, version: def.version });
    expect(rendue.checksum).toBe(pub.checksum);
    expect(rendue.definition).toEqual(modifiee);
    for (const m of MEMBRES) expect(m in rendue.definition, m).toBe(true);
  }, 120_000);

  it('TÉMOIN — plan de changement de version v1 → v2 rendu comme aujourd’hui (les membres neufs n’y figurent pas : SM-26)', async () => {
    // Deux espaces jumeaux : même projet sur la même v1 ; la version suivante ne diffère que par ses membres neufs.
    const plans: Json[] = [];
    for (const [nom, neufs] of [['avec', true], ['sans', false]] as const) {
      const app = await espace(nom);
      await app.call('methods.importDefinition', { definition: v1() });
      const p = await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm13' });
      const suite: Souple = { ...v1(), version: '1.1.0', description: 'Suite' };
      if (neufs) {
        Object.assign(suite, { formatVersion: 2, durationUnit: 'work', deliverables: [{ id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: 'document', obligation: 'optional' }] });
        suite.phases[0].color = 'blue';
        suite.phases[0].points = [{ id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] }];
      }
      const r = await app.call('methods.importDefinition', { definition: suite });
      expect(r.record.definition.formatVersion).toBe(neufs ? 2 : 1);
      const plan = JSON.parse(JSON.stringify(await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.1.0' })).replaceAll(p.id, 'P')) as Json;
      // SM-26 : `impacts` (ce qui change pour ce projet) nomme désormais le document neuf ; le reste du plan reste identique.
      if (neufs) expect(plan.impacts).toEqual(['Le document « Bilan » est ajouté (facultatif) pour ce projet.']);
      delete plan.impacts;
      plans.push(plan);
    }
    expect(plans[0]).toEqual(plans[1]);
  }, 60_000);
});

describe('SM-13 (5), STU-05 : un brouillon s’écrit toujours au format 2', () => {
  it('TÉMOIN — copie d’une v1 fournie : `formatVersion` 2, même contenu hors `key`, `version`, `name`, unité inchangée', async () => {
    const app = await espace();
    const source = await app.call('methods.get', { key: 'builtin.phases', version: '1.3.0' });
    const copie = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' } });
    expect(copie.definition).toEqual({ ...source.definition, formatVersion: 2, key: copie.key, version: copie.version, name: copie.name });
    // La version de départ ne change pas.
    expect(source.definition.formatVersion).toBe(1);
    expect(await app.call('methods.get', { key: 'builtin.phases', version: '1.3.0' })).toEqual(source);
    expect('durationUnit' in copie.definition).toBe(false);
    expect(copie.checksum).toBe(checksumOf(copie.definition));
  });

  it('`updateDraft` d’une définition DÉCLARÉE 1 qui porte `durationUnit: "work"` → enregistrée en 2, sans paramètre de plus ; retrait → empreinte d’avant, toujours en 2', async () => {
    const app = await espace();
    const d = await app.call('methods.createDraft', { key: 'user.sm13', name: 'Méthode SM-13', definition: v1() });
    expect(d.definition.formatVersion).toBe(2);
    const avec = await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: { ...d.definition, formatVersion: 1, durationUnit: 'work' } as never });
    expect(avec.definition.formatVersion).toBe(2);
    expect((avec.definition as Json).durationUnit).toBe('work');
    expect(avec.checksum).toBe(checksumOf({ ...d.definition, formatVersion: 2, durationUnit: 'work' }));
    // L'écran renvoie ce qu'il tient (déclaré 2), membre retiré.
    const { durationUnit: _u, ...sans } = avec.definition as Souple;
    void _u;
    const retour = await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: sans as never });
    expect(retour.definition.formatVersion).toBe(2);
    expect(retour.checksum).toBe(d.checksum);
    expect(retour.definition).toEqual(d.definition);
    // Tableau vide et « jours du calendrier » : égaux à l'absence, retirés.
    const vide = await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: { ...d.definition, formatVersion: 2, deliverables: [], durationUnit: 'calendar' } as never });
    expect(vide.checksum).toBe(d.checksum);
    // `createDraft` : même règle sur le document reçu.
    const cree = await app.call('methods.createDraft', { key: 'user.sm13_b', name: 'B', definition: { ...v1(), durationUnit: 'work' } as never });
    expect(cree.definition.formatVersion).toBe(2);
    const creeNu = await app.call('methods.createDraft', { key: 'user.sm13_c', name: 'C', definition: { ...v1(), formatVersion: 2, conditionalRules: [] } as never });
    expect(creeNu.definition.formatVersion).toBe(2);
    expect('conditionalRules' in creeNu.definition).toBe(false);
  });

  it('(3) import d’une v1 déclarée 2 : stockée telle quelle, même empreinte, projet créé comme sur la v1 ; sa copie puis sa nouvelle version : brouillons en `formatVersion` 2, même contenu', async () => {
    const app = await espace();
    const declaree2 = { ...v1('user.sm13_declaree'), formatVersion: 2 } as unknown as MethodDefinition;
    const r = await app.call('methods.importDefinition', { definition: declaree2 });
    expect(r.created).toBe(true);
    expect(r.record.definition).toEqual(declaree2);
    expect(r.record.checksum).toBe(checksumOf(declaree2));
    expect((await app.call('methods.importDefinition', { definition: declaree2 })).created).toBe(false);
    await app.call('methods.importDefinition', { definition: v1('user.sm13_jumelle') });
    const p2 = await app.call('projects.create', { name: 'Sur déclarée 2', methodKey: 'user.sm13_declaree' });
    const p1 = await app.call('projects.create', { name: 'Sur v1', methodKey: 'user.sm13_jumelle' });
    // Même vue des étapes, aux identifiants et aux horodatages près.
    const vue = async (id: string) => JSON.stringify(await app.call('phases.overview', { projectId: id })).replaceAll(id, 'P').replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, 'T');
    expect(await vue(p2.id)).toBe(await vue(p1.id));
    const copie = await app.call('methods.createDraft', { from: { key: 'user.sm13_declaree', version: '1.0.0' }, key: 'user.sm13_copie' });
    expect(copie.definition).toEqual({ ...v1('user.sm13_copie'), formatVersion: 2, name: copie.name });
    const suivante = await app.call('methods.createDraft', { from: { key: 'user.sm13_declaree', version: '1.0.0' } });
    expect(suivante.definition).toEqual({ ...v1('user.sm13_declaree'), formatVersion: 2, version: '1.1.0' });
  });
});

describe('SM-13 (4) (J) : format inconnu — phrase unique, rien d’écrit, une ligne au journal technique', () => {
  /** Jeu A : déclarée 2, sans membre neuf, avec une clé inconnue. Jeu B : déclarée 2, un membre neuf et une clé inconnue. */
  const jeuA = () => ({ ...v1(), formatVersion: 2, cleFuture: { valeur: INJECTION.valeur, titre: INJECTION.titre } });
  const jeuB = () => ({ ...v2(), cleFuture: INJECTION.personne, description: INJECTION.cheminPosix, name: INJECTION.titre });
  const format3 = () => ({ ...v2(), formatVersion: 3, name: INJECTION.personne, description: INJECTION.cheminWindows });

  it('jeux A, B et format 3 par `createDraft`, `updateDraft`, `importDefinition` : phrase unique, ni ligne, ni archive, ni événement, ni opération ; une ligne `METHOD_FORMAT_UNKNOWN` par refus', async () => {
    const app = await espace();
    const d = await app.call('methods.createDraft', { key: 'user.sm13', name: 'Méthode SM-13', definition: v1() });
    ouvrirJournal();
    const avant = compte(app);
    const attendues: { method: string; ref?: string }[] = [];
    for (const [nom, jeu] of [['A', jeuA], ['B', jeuB], ['format 3', format3]] as const) {
      const appels: [string, Promise<unknown>, string | undefined][] = [
        ['methods.createDraft', app.call('methods.createDraft', { key: 'user.sm13_neuf', version: '1.0.0', name: 'Neuf', definition: jeu() as never }), 'user.sm13_neuf@1.0.0'],
        ['methods.updateDraft', app.call('methods.updateDraft', { key: d.key, version: d.version, definition: jeu() as never }), `${d.key}@${d.version}`],
        ['methods.importDefinition', app.call('methods.importDefinition', { definition: { ...jeu(), key: 'user.sm13_importee', name: 'Importée' } as never }), 'user.sm13_importee@1.0.0'],
      ];
      for (const [method, appel, ref] of appels) {
        const e = await refus(appel);
        expect(e.code, `${nom} ${method}`).toBe('VALIDATION');
        expect(e.message, `${nom} ${method}`).toBe(PHRASE);
        expect(JSON.stringify(e.details ?? null), `${nom} ${method} : aucun message technique à côté`).not.toMatch(/Unrecognized|Invalid|cleFuture/);
        attendues.push({ method, ...(ref ? { ref } : {}) });
      }
    }
    expect(compte(app)).toEqual(avant);
    expect((await app.call('methods.get', { key: d.key, version: d.version })).checksum).toBe(d.checksum);
    const lignes = journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN');
    expect(lignes).toHaveLength(9);
    expect(lignes.map((l) => ({ method: l.method, ref: l.ref }))).toEqual(attendues.map((a) => ({ method: a.method, ref: a.ref })));
    for (const l of lignes) expect(Object.keys(l).sort()).toEqual(['at', 'code', 'method', 'ref']);
    // Injection (SM-05, critère (J)) : aucune valeur, aucun titre, aucun nom, aucun chemin de la définition n'atteint le journal.
    expectNoSensitive(readTechLog());
    expect(readTechLog()).not.toContain('cleFuture');
  });

  it('aucune ligne pour `methods.validate`, ni pour une définition seulement mal formée (absent, 0, « 2 ») ; déclarée 1 + clé inconnue seule : message v1 d’aujourd’hui', async () => {
    const app = await espace();
    const d = await app.call('methods.createDraft', { key: 'user.sm13', name: 'Méthode SM-13', definition: v1() });
    ouvrirJournal();
    const avant = compte(app);
    // `validate` : la phrase est rendue comme seul problème, sans ligne au journal technique (appelé à chaque retouche de l'écran).
    for (const jeu of [jeuA(), jeuB(), format3()]) expect((await app.call('methods.validate', { definition: jeu as never })).issues).toEqual([{ path: '', message: PHRASE }]);
    for (const fv of [undefined, 0, '2']) {
      const malFormee: Json = { ...v1(), formatVersion: fv };
      if (fv === undefined) delete malFormee.formatVersion;
      for (const appel of [
        app.call('methods.createDraft', { key: 'user.sm13_neuf', name: 'Neuf', definition: malFormee as never }),
        app.call('methods.updateDraft', { key: d.key, version: d.version, definition: malFormee as never }),
        app.call('methods.importDefinition', { definition: malFormee as never }),
      ]) {
        const e = await refus(appel);
        expect(e.code).toBe('VALIDATION');
        expect(e.message).not.toBe(PHRASE);
        expect(JSON.stringify(e.details)).toContain('Invalid input: expected 1');
      }
      const v = await app.call('methods.validate', { definition: malFormee as never });
      expect(v.issues).toEqual([{ path: 'formatVersion', message: 'Invalid input: expected 1' }]);
    }
    const seule = await refus(app.call('methods.updateDraft', { key: d.key, version: d.version, definition: { ...v1(), cleFuture: 1 } as never }));
    expect(seule.message).toBe('La définition de méthode est mal formée.');
    expect(seule.details).toEqual([{ path: '', message: 'Unrecognized key: "cleFuture"' }]);
    expect(compte(app)).toEqual(avant);
    expect(journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN')).toEqual([]);
  });

  it('entrées difformes par `createDraft`, `updateDraft`, `validate` : `VALIDATION`, jamais `INTERNAL`', async () => {
    const app = await espace();
    const d = await app.call('methods.createDraft', { key: 'user.sm13', name: 'Méthode SM-13', definition: v2() });
    const difformes: Json[] = [
      { ...v1(), phases: 'a' },
      { ...v1(), phases: [null] },
      { ...v2(), phases: 'a' },
      { ...v2(), phases: [null] },
      { ...v2(), conditionalRules: {} },
      { ...v1(), conditionalRules: {} },
      { ...v2(), phases: [{ ...v2().phases[0], points: 3 }] },
      { ...v1(), phases: [{ ...v1().phases[0], points: 3 }] },
      { ...v2(), deliverables: [null] },
    ];
    for (const entree of difformes) {
      for (const appel of [
        app.call('methods.createDraft', { key: 'user.sm13_neuf', name: 'Neuf', definition: entree as never }),
        app.call('methods.updateDraft', { key: d.key, version: d.version, definition: entree as never }),
      ]) {
        const e = await refus(appel);
        expect(e.code, JSON.stringify(entree).slice(0, 60)).toBe('VALIDATION');
        expect(e.message).not.toBe(PHRASE);
      }
      const v = await app.call('methods.validate', { definition: entree as never });
      expect(v.issues.length).toBeGreaterThan(0);
    }
    expect((await app.call('methods.get', { key: d.key, version: d.version })).checksum).toBe(d.checksum);
  });

  it('version ENREGISTRÉE au format 3 (insérée en base) : refus à la lecture par la phrase, une ligne au journal technique par version et par ouverture, `methods.list` la montre', async () => {
    const app = await espace();
    const def = { ...v2('user.sm13_futur'), formatVersion: 3 } as unknown as MethodDefinition;
    const db = app.requireSession().db;
    db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      def.key, def.version, def.name, def.description, JSON.stringify(def), checksumOf(def),
    );
    ouvrirJournal();
    for (let i = 0; i < 2; i++) {
      const e = await refus(app.call('methods.get', { key: def.key, version: def.version }));
      expect(e.code).toBe('VALIDATION');
      expect(e.message).toBe(PHRASE);
    }
    expect((await refus(app.call('projects.create', { name: 'Projet', methodKey: def.key }))).message).toBe(PHRASE);
    const lignes = journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN');
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ ref: 'user.sm13_futur@1.0.0' });
    const liste = await app.call('methods.list', { includeDrafts: true });
    expect(liste.find((m) => m.key === def.key)).toMatchObject({ version: '1.0.0', status: 'published' });
    // Les autres versions restent lues.
    expect((await app.call('methods.get', { key: 'builtin.phases', version: '1.3.0' })).status).toBe('published');

    // CONSTAT, sans l'approuver (limite de la fiche, Demande L3) : ce que font l'export complet et l'aperçu d'un fichier de la même clé.
    const exportComplet = await app.call('backup.exportData', { destination: join(env!.root, 'export-complet.zip'), plain: true }).then(() => 'accepté', (e: Refus) => `refusé (${e.code}) : ${e.message}`);
    const fichier = join(env!.root, 'meme-cle.json');
    const autre = env!.makeApp({ settingsDir: join(env!.root, 'reglages-autre') });
    await autre.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(env!.root, 'autre'), name: 'Autre' });
    await autre.call('methods.importDefinition', { definition: { ...v1('user.sm13_futur'), version: '2.0.0' } });
    await autre.call('studio.exportPack', { key: 'user.sm13_futur', version: '2.0.0', path: fichier });
    const apercu = await app.call('studio.readPack', { path: fichier }).then(() => 'accepté', (e: Refus) => `refusé (${e.code}) : ${e.message}`);
    console.log(`CONSTAT SM-13 (Demande L3) — version enregistrée au format 3 : backup.exportData → ${exportComplet} ; studio.readPack d’un fichier de la même clé → ${apercu}`);
    expect(typeof exportComplet).toBe('string');
    expect(typeof apercu).toBe('string');
  }, 60_000);

  it('ARBITRAGE (14) — empreinte invalide d’une version enregistrée : erreur de chargement, une ligne `METHOD_ALTERED` au journal technique', async () => {
    const app = await espace();
    // Ligne insérée avec une empreinte qui n'est pas celle de son contenu (une version publiée ne se modifie pas en base).
    const def = v1();
    app.requireSession().db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      def.key, def.version, def.name, def.description, JSON.stringify(def), 'f'.repeat(64),
    );
    ouvrirJournal();
    await refus(app.call('methods.get', { key: 'user.sm13', version: '1.0.0' }));
    const e = await refus(app.call('methods.get', { key: 'user.sm13', version: '1.0.0' }));
    expect(e.code).toBe('WORKSPACE_INVALID');
    const lignes = journal().filter((l) => l.code === 'METHOD_ALTERED');
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ ref: 'user.sm13@1.0.0' });
    expect(Object.keys(lignes[0]!).sort()).toEqual(['at', 'code', 'ref']);
  });
});

describe('SM-13 (6) : publication d’une v2 fautive refusée', () => {
  it('identifiant en double : `VALIDATION`, `PUBLISH_REFUSED` au journal technique, le brouillon reste', async () => {
    const app = await espace();
    const def = v2();
    def.deliverables.push({ ...def.deliverables[0], label: 'Doublon' });
    const d = await app.call('methods.createDraft', { key: def.key, name: def.name, definition: def });
    expect(d.definition.formatVersion).toBe(2);
    const vus = (await app.call('methods.validate', { definition: def })).issues.map((i) => i.message).join(' ');
    expect(vus).toMatch(/même identifiant/);
    expect(vus).not.toContain('doc_note');
    ouvrirJournal();
    const e = await refus(app.call('methods.publish', { key: def.key, version: d.version }));
    expect(e.code).toBe('VALIDATION');
    expect(JSON.stringify(e.details)).toMatch(/même identifiant/);
    expect(journal().filter((l) => l.code === 'PUBLISH_REFUSED')).toHaveLength(1);
    expect((await app.call('methods.get', { key: def.key, version: d.version })).status).toBe('draft');
  });
});

describe('SM-13 (7) : version v2 hors bornes en base — lisible', () => {
  it('101 étapes, 21 points, une règle à 21 effets : `methods.get` et `projects.create` passent ; la récrire en brouillon est refusé par la phrase du genre ; la copier rend `VALIDATION`, jamais `INTERNAL`', async () => {
    const app = await espace();
    const def = v2('user.sm13_hors_bornes');
    def.phases = [...def.phases, ...Array.from({ length: 98 }, (_, i) => ({ key: `etape_${i}`, label: `Étape ${i}` }))];
    // SM-14 : les points d'essai sont « obligatoires » (un point « pour information » ne peut pas demander le document obligatoire ; assertion relevée au journal de SM-14).
    def.phases[0].points = Array.from({ length: 21 }, (_, i) => ({ id: `pt_n${i}`, label: `Point ${i}`, level: 'required', checks: [] }));
    def.deliverables[0].point = 'pt_n0';
    def.conditionalRules[0].then = Array.from({ length: 21 }, () => ({ do: 'require', target: { kind: 'deliverable', id: 'doc_note' } }));
    expect(def.phases).toHaveLength(101);
    const db = app.requireSession().db;
    db.run(
      `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
       VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-11-01T00:00:00.000Z', 'test', '2026-11-01T00:00:00.000Z', 'test')`,
      def.key, def.version, def.name, def.description, JSON.stringify(def), checksumOf(def),
    );
    const lue = await app.call('methods.get', { key: def.key, version: def.version });
    expect(lue.definition).toEqual(def);
    const p = await app.call('projects.create', { name: 'Projet hors bornes', methodKey: def.key });
    expect(p.methodVersion).toBe('1.0.0');
    expect(((await app.call('phases.overview', { projectId: p.id })) as Json).phases).toHaveLength(101);

    const PHRASES = [/101 étapes : 100 étapes au plus/, /21 points de validation : 20 points au plus par étape/, /21 effets : 20 effets au plus par règle/];
    const brouillon = await app.call('methods.createDraft', { key: 'user.sm13_petit', name: 'Petit', definition: v2('user.sm13_petit') });
    const recrit = await refus(app.call('methods.updateDraft', { key: brouillon.key, version: brouillon.version, definition: { ...def, key: brouillon.key } as never }));
    expect(recrit.code).toBe('VALIDATION');
    for (const p of PHRASES) expect(JSON.stringify(recrit.details)).toMatch(p);
    expect(JSON.stringify(recrit.details)).not.toMatch(/Too big|Invalid/);
    for (const params of [{ from: { key: def.key, version: def.version }, key: 'user.sm13_copie_hb' }, { from: { key: def.key, version: def.version } }]) {
      const copie = await refus(app.call('methods.createDraft', params));
      expect(copie.code).toBe('VALIDATION');
      for (const p of PHRASES) expect(JSON.stringify(copie.details)).toMatch(p);
    }
    const importee = await refus(app.call('methods.importDefinition', { definition: { ...def, key: 'user.sm13_importee_hb' } as never }));
    expect(importee.code).toBe('VALIDATION');
    for (const p of PHRASES) expect(JSON.stringify(importee.details)).toMatch(p);
  }, 60_000);
});

describe('SM-13 (13) (14) : jeu ×3 v2 et unité des durées', () => {
  it('(13) le jeu ×3 v2 est créé puis publié par l’API', async () => {
    const app = await espace();
    const def = methodeVolumineuse({ types: 'types', facteur: 3, modulesPlafonnes: true, v2: true });
    expect(def.key).toBe('user.essai_volumineux_x3p_v2');
    const d = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    expect(d.definition.formatVersion).toBe(2);
    expect(d.checksum).toBe(checksumOf(def));
    const pub = await app.call('methods.publish', { key: def.key, version: def.version });
    expect(pub.status).toBe('published');
    const lue = await app.call('methods.get', { key: def.key, version: def.version });
    expect(canonicalJson(lue.definition)).toBe(canonicalJson(def));
  }, 180_000);

  it('(14) `durationUnit` relu après réouverture ; absent d’une v1 (= jours du calendrier) ; TÉMOIN : dates suggérées inchangées pour une v2 « work » (calcul : SM-33)', async () => {
    const app = await espace();
    await app.call('methods.importDefinition', { definition: v2() });
    await app.call('methods.importDefinition', { definition: { ...v2('user.sm13_calendrier'), durationUnit: 'calendar' } });
    await app.call('methods.importDefinition', { definition: v1('user.sm13_v1') });
    const dir = app.requireSession().info.directory;
    await app.call('workspace.close');
    await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    const methods = app.requireSession().methods;
    expect((await app.call('methods.get', { key: 'user.sm13', version: '1.0.0' })).definition).toMatchObject({ durationUnit: 'work' });
    expect(methods.model('user.sm13', '1.0.0').durationUnit).toBe('work');
    // Importée telle que déclarée : `calendar` écrit reste écrit (seul un brouillon reçoit la forme minimale).
    expect((await app.call('methods.get', { key: 'user.sm13_calendrier', version: '1.0.0' })).definition).toMatchObject({ durationUnit: 'calendar' });
    expect(methods.model('user.sm13_calendrier', '1.0.0').durationUnit).toBe('calendar');
    const stockeeV1 = (await app.call('methods.get', { key: 'user.sm13_v1', version: '1.0.0' })).definition;
    expect('durationUnit' in stockeeV1).toBe(false);
    expect(methods.model('user.sm13_v1', '1.0.0').durationUnit).toBe('calendar');
    expect(methods.model('builtin.phases', '1.3.0').durationUnit).toBe('calendar');
    // Le modèle n'est jamais rendu par l'API : la définition rendue est la définition stockée, sans valeur par défaut.
    expect(canonicalJson(stockeeV1)).toBe(canonicalJson(v1('user.sm13_v1')));

    // TÉMOIN : 20 jours dès le lundi 2 novembre 2026 donnent le dimanche 22 novembre, pour « work » comme pour « calendar ».
    const creation = '2026-11-02T08:00:00.000Z';
    const travail = suggestMilestoneDates(v2(), [], creation).get('cadrage');
    const calendrier = suggestMilestoneDates({ ...v2(), durationUnit: 'calendar' } as MethodDefinition, [], creation).get('cadrage');
    expect(travail).toEqual(calendrier);
    expect(travail!.suggestedEnd).toBe('2026-11-22');
  });
});
