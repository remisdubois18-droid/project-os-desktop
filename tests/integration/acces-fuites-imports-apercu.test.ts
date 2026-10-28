/**
 * Chantier `fuites-historique-listes`, quatrième tour (sécurité ; UC-06, UC-12, UC-19, UC-36) — constats de la
 * relecture du troisième tour et balayage final :
 * - S1 : `imports.preview` rendait, à un compte qui ne lit pas un objet, l'objet rapproché d'une ligne (identifiant,
 *   référence, titre), ses valeurs actuelles (`changes[].before`), les candidats d'un titre ambigu et, par
 *   l'avertissement « référence d'un autre type », la référence et le titre d'un objet d'un autre type ; les références
 *   étant séquentielles, tout un type se lisait. Exigence : rien de ces objets ; une ligne rapprochée d'un objet
 *   illisible est en erreur neutre et ne s'exécute pas ; les autres lignes sont celles du module ;
 * - S2 : `imports.scanDocuments` rapprochait un fichier d'un document illisible du même titre (objet, référence,
 *   titre). Exigence : rapprochement sur les seuls documents lus, comme si les autres n'existaient pas ;
 * - balayage final : `portfolio.targets` rendait les objets candidats d'une dépendance (référence, titre, état) que
 *   le compte ne lit pas ; `documents.previewTemplate` rendait, avec les données d'un projet, les listes de ses objets.
 * Non-régression : administrateur et lecteurs de tout reçoivent la réponse du mode individuel (`toEqual`).
 * Révisé par le chantier `sec-fuites-modules` (décisions SEC-1 et SEC-3, essai `sec-imports-oracle`) : l'erreur neutre
 * de S1 disait qu'un objet de cette référence ou de ce titre existe ; le module rapproche désormais sur les seuls objets
 * lus, et un compte partiel ne crée rien par import : toute ligne qui créerait un objet (référence non lue, cachée ou
 * inexistante ; titre d'un objet illisible ou titre nouveau) est refusée avec le même message, non écrite.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import type { Actor } from '../../src/core/contracts/entities';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const TYPES = ['action', 'decision', 'document', 'reunion', 'risque'];
/** Ivo : importe (lecture et écriture du module), lit une seule action, écrit les actions (une écriture sans lecture
 * ne lui ouvre pas un objet : `items.get` refusé). */
const IVO = (readId: string): AccessPermission[] => [
  group('projects'),
  group('imports'),
  { grant: { kind: 'group', group: 'imports', nature: 'write' }, scope: WS },
  readObject(readId),
  { grant: WRITE, scope: { kind: 'type', typeKey: 'action' } },
];
/** Décisions SEC-1 et SEC-3 (remplacent l'erreur neutre S1 de ces lignes) : ligne d'un compte partiel qui ne met à
 * jour aucun objet qu'il lit (référence cachée ou inexistante, titre caché ou nouveau) — même message pour toutes. */
const REFUSAL =
  'Ce compte ne peut, par import, que mettre à jour des éléments qu’il voit : cette ligne ne correspond à aucun d’eux, elle n’est pas importée (rien n’est créé ni modifié). Créez l’élément à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';

/** Décision SEC-4 : fichier d'un dossier qui créerait un document, refusé à un compte partiel — même message pour tous. */
const DOCUMENT_REFUSAL =
  'Ce compte ne peut, par import, que rattacher des fichiers aux documents qu’il voit : ce fichier ne correspond à aucun d’eux, il n’est pas importé. Créez le document à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';

/** Compte créé par l'administrateur, avec un rôle à ces permissions sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};
async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

/* ------------------------------------------------------------------ Aperçu d'un import (S1) */

describe('imports.preview : rien d’un objet illisible ; référence illisible en erreur, non écrite (S1, puis SEC-1)', () => {
  async function setup() {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue', fields: { description: 'Desc lue' } });
    const parRef = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-PREV', fields: { description: 'Texte SECRET-DESC' } });
    const ambi = [
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-AMBI' }),
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-AMBI' }),
    ];
    const parTitre = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-TITRE', fields: { description: 'Texte SECRET-DESC2' } });
    const autre = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision SECRET-AUTRE' });
    const hidden = [parRef, ...ambi, parTitre, autre];
    // Fichier écrit par la personne (titres en minuscules : le fichier ne contient aucun des secrets cherchés).
    const csv = join(env.root, 'import.csv');
    const lines = (withHidden: boolean) =>
      [
        'Référence;Titre;Description',
        `${lue.ref};Action lue;Nouvelle desc`,
        ...(withHidden ? [`${parRef.ref};titre du fichier;y`] : []),
        ';action secret-ambi;z',
        `${autre.ref};nouvelle action;w`,
        ...(withHidden ? [';action secret-titre;t'] : []),
      ].join('\n') + '\n';
    writeFileSync(csv, lines(true));
    const preview = () => app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action' });
    const individual = await preview();
    return { app, p, lue, parRef, ambi, parTitre, autre, hidden, csv, lines, preview, individual };
  }

  it('lecteur d’une seule action : ni objet, ni référence, ni titre, ni valeur d’un objet illisible ; lignes refusées non écrites, aucun objet illisible touché', async () => {
    const s = await setup();
    // État de chaque objet illisible avant tout (mode individuel) : comparé après l'exécution d'Ivo.
    const hiddenState = async () => Promise.all(s.hidden.map(async (h) => {
      const x = await s.app.call('items.get', { id: h.id });
      return [x.id, x.rev, x.title, x.fields];
    }));
    const hiddenBefore = await hiddenState();
    // Sonde de départ (mode individuel) : l'aperçu porte les objets rapprochés, leurs valeurs, les candidats et l'objet
    // d'un autre type.
    const SECRETS = ['SECRET-PREV', 'SECRET-DESC', 'SECRET-AMBI', 'SECRET-TITRE', 'SECRET-AUTRE', ...s.hidden.filter((h) => h !== s.autre).map((h) => h.id), s.ambi[0]!.ref, s.ambi[1]!.ref, s.parTitre.ref];
    expect(leaks(s.individual, SECRETS)).toEqual(SECRETS);
    expect(s.individual.rows.map((r) => r.status)).toEqual(['update', 'update', 'create', 'create', 'update']);
    expect(s.individual.rows[3]!.warningDetails.map((w) => w.code)).toEqual(['other_type_ref', 'unknown_ref']);
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Ivo', IVO(s.lue.id));
    for (const h of s.hidden) await expect(s.app.call('items.get', { id: h.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await s.preview();
    expect(leaks(seen, SECRETS)).toEqual([]);
    const [lue, parRef, ambi, autre, parTitre] = seen.rows;
    // Ligne d'un objet lu : celle du module, « créer » retiré des choix (SEC-3 : un compte partiel ne crée rien).
    expect(lue).toEqual({ ...s.individual.rows[0]!, allowed: ['update', 'skip'] });
    // Décisions SEC-1 et SEC-3 (chantier `sec-fuites-modules`, essai `sec-imports-oracle`), qui remplacent la règle S1 de
    // ces lignes : le module rapproche sur les seuls objets lus et ne crée rien pour un compte partiel. Référence d'un
    // objet illisible (de ce type ou d'un autre), titre d'un objet illisible, titre ambigu entre objets illisibles :
    // toutes refusées avec le même message et la même forme que pour une référence ou un titre sans objet.
    for (const [row, title] of [[parRef!, 'titre du fichier'], [ambi!, 'action secret-ambi'], [autre!, 'nouvelle action'], [parTitre!, 'action secret-titre']] as const) {
      expect(row).toMatchObject({ title, status: 'error', proposed: null, decision: null, allowed: [], match: null, ambiguous: [], duplicateOf: null, state: null, changes: [], warnings: [], warningDetails: [], decisionTaken: false });
      expect(row.errors).toEqual([{ column: null, message: REFUSAL }]);
    }
    expect(seen.counts).toEqual({ create: 0, update: 1, unchanged: 0, skip: 0, error: 4 });
    // Décision importée comme prise sur une ligne masquée (simulation du filtre sur l'aperçu réel) : plus comptée.
    const taken: ImportPreview = { ...s.individual, rows: s.individual.rows.map((r, i) => (i === 1 ? { ...r, decisionTaken: true } : r)), decisionsTaken: 1 };
    const filtered = accessService(s.app.requireSession()).filterResult('imports.preview', taken, profileOf(s.app)) as ImportPreview;
    expect([filtered.decisionsTaken, filtered.rows[1]!.decisionTaken]).toEqual([0, false]);
    // SEC-1 : l'empreinte est celle du module (objets lus) ; l'exécution passe et n'écrit que la ligne de l'objet lu
    // (SEC-3 : rien n'est créé) — S1 refusait l'exécution (`CONFLICT`) tant que la ligne restait dans le fichier.
    const batch = await s.app.call('imports.execute', { target: { projectId: s.p.id }, sourcePath: s.csv, typeKey: 'action', fingerprint: seen.fingerprint });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1, error: 4 });
    expect(leaks(batch, SECRETS)).toEqual([]);
    await s.app.call('access.selectAccount', { accountId: owner.id });
    // Aucun objet illisible touché (référence, titre — `parTitre`, que le mode individuel aurait mis à jour —,
    // les deux homonymes et la décision) ; aucun objet créé.
    expect(await hiddenState()).toEqual(hiddenBefore);
    expect((await s.app.call('items.list', { projectId: s.p.id })).length).toBe(s.hidden.length + 1);
    expect((await s.app.call('items.get', { id: s.lue.id })).fields.description).toBe('Nouvelle desc');
  }, 60_000);

  it('titre d’un objet illisible ≡ titre nouveau : refusé, empreinte des seuls objets lus (SEC-1, SEC-3) ; administrateur et lecteur de chaque type : aperçu inchangé', async () => {
    const s = await setup();
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await s.preview()).toEqual(s.individual);
    await member(s.app, owner.id, 'Tom', [group('projects'), group('imports'), ...TYPES.map(readType), { grant: WRITE, scope: WS }]);
    expect(await s.preview()).toEqual(s.individual);
    // Seule la ligne « inchangée » (rapprochée par titre) désigne un objet illisible : rien ne s'écrirait par elle.
    writeFileSync(s.csv, ['Référence;Titre', ';action secret-titre', ';titre jamais vu'].join('\n') + '\n');
    const unchanged = await s.preview();
    expect(unchanged.rows.map((r) => r.status)).toEqual(['unchanged', 'create']);
    const ivo = await member(s.app, owner.id, 'Ivo', IVO(s.lue.id));
    const seen = await s.preview();
    // SEC-1 et SEC-3 (remplacent S1) : titre d'un objet illisible ≡ titre sans objet, refusé (ni rapprochement, ni
    // création) ; l'empreinte ne porte que les révisions des objets lus par Ivo : une modification de l'objet illisible
    // ne la change pas.
    expect(seen.rows.map((r) => ({ ...r, cells: [], title: '', line: 0, index: 0 }))).toEqual([0, 1].map(() => ({ ...seen.rows[1]!, cells: [], title: '', line: 0, index: 0 })));
    expect(seen.rows[0]).toMatchObject({ status: 'error', errors: [{ column: null, message: REFUSAL }] });
    await s.app.call('access.selectAccount', { accountId: owner.id });
    await s.app.call('items.update', { id: s.parTitre.id, rev: s.parTitre.rev, title: 'Action SECRET-TITRE renommée' });
    await s.app.call('access.selectAccount', { accountId: ivo.id });
    expect((await s.preview()).fingerprint).toBe(seen.fingerprint);
  }, 60_000);
});

/* ------------------------------------------------------------------ Dossier de documents (S2) */

describe('imports.scanDocuments : rapprochement sur les seuls documents lus (S2, puis SEC-4)', () => {
  it('document illisible du même titre : non rapproché ; document lu de même titre qu’un illisible : rapproché ; lecteur de chaque type : inchangé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action' });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const generate = async (title: string) => (await app.call('documents.generate', { projectId: p.id, templateId: t.id, title })).document.item;
    const secret = await generate('Doc secret');
    const lu = await generate('Doc commun');
    // Document illisible de même titre, créé après : c'est lui que le module retient (dernier de même titre).
    const ombre = await generate('Doc commun');
    const dir = join(env.root, 'scan');
    mkdirSync(dir, { recursive: true });
    for (const name of ['Doc secret.docx', 'doc commun.docx', 'Autre.docx']) writeFileSync(join(dir, name), 'x');
    const scan = async () => {
      const r = await app.call('imports.scanDocuments', { projectId: p.id, directory: dir, typeKey: 'note' });
      return { ...r, batchId: '' };
    };
    const individual = await scan();
    expect(individual.files.map((f) => f.match?.itemId ?? null)).toEqual([null, ombre.id, secret.id]);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await scan()).toEqual(individual);
    await member(app, owner.id, 'Ivo', [group('projects'), group('imports'), readType('action'), readObject(lu.id)]);
    for (const h of [secret, ombre]) await expect(app.call('items.get', { id: h.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await scan();
    expect(leaks(seen, [secret.id, secret.ref, ombre.id, ombre.ref])).toEqual([]);
    expect(seen.files.map((f) => f.match)).toEqual([null, { itemId: lu.id, ref: lu.ref, title: 'Doc commun' }, null]);
    // Décision SEC-4 (Ivo est partiel) : fichier rattaché au document lu, les autres refusés avec le même message ;
    // aucun fichier importable (détail : `sec-imports-documents`). Le reste : celui du module.
    expect(seen.files.map((f) => f.problem)).toEqual([DOCUMENT_REFUSAL, `Rattaché au document ${lu.ref} « Doc commun », déjà présent : non importé à nouveau (ce compte ne crée pas de document par import).`, DOCUMENT_REFUSAL]);
    expect(seen.files.map((f) => ({ ...f, match: null, problem: null }))).toEqual(individual.files.map((f) => ({ ...f, match: null, problem: null })));
    // Lecteur de chaque type de la méthode (non partiel) : réponse du mode individuel. (Un lecteur des seules notes est
    // partiel, critère commun aux imports.)
    await member(app, owner.id, 'Nina', [group('projects'), group('imports'), ...noteMethod().objectTypes.map((t) => readType(t.key))]);
    expect(await scan()).toEqual(individual);
  }, 60_000);
});

/* ------------------------------------------------------------------ Balayage final */

describe('balayage final : objets candidats d’une dépendance, aperçu d’un modèle avec les données d’un projet', () => {
  it('portfolio.targets : seulement les objets lus ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const q = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const from = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de départ' });
    const lue = await app.call('items.create', { projectId: q.id, typeKey: 'action', title: 'Action lue' });
    const cachee = await app.call('items.create', { projectId: q.id, typeKey: 'decision', title: 'Décision SECRET-CIBLE' });
    const targets = () => app.call('portfolio.targets', { projectId: q.id, fromId: from.id });
    const individual = await targets();
    expect(individual.map((x) => x.itemId).sort()).toEqual([lue.id, cachee.id].sort());
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await targets()).toEqual(individual);
    await member(app, owner.id, 'Ivo', [group('projects'), group('portfolio'), readType('action')]);
    await expect(app.call('items.get', { id: cachee.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await targets();
    expect(leaks(seen, ['SECRET-CIBLE', cachee.id, cachee.ref])).toEqual([]);
    expect(seen).toEqual(individual.filter((x) => x.itemId === lue.id));
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await targets()).toEqual(individual);
  }, 60_000);

  it('documents.previewTemplate : avec les données du projet, refusé à qui ne lit pas tout l’espace ; avec des exemples, ouvert ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action SECRET-LISTE' });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const versionId = t.versions[0]!.id;
    const real = () => app.call('documents.previewTemplate', { versionId, projectId: p.id });
    const sample = () => app.call('documents.previewTemplate', { versionId });
    const individual = { real: await real(), sample: await sample() };
    // Sonde de départ : la liste des actions du projet est dans l'aperçu.
    expect(leaks(individual.real, ['SECRET-LISTE'])).toEqual(['SECRET-LISTE']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect({ real: await real(), sample: await sample() }).toEqual(individual);
    await member(app, owner.id, 'Ivo', [group('projects'), group('templates'), readType('note')]);
    await expect(real()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await sample()).toEqual(individual.sample);
    await member(app, owner.id, 'Lou', [ALL]);
    expect({ real: await real(), sample: await sample() }).toEqual(individual);
  }, 60_000);
});
