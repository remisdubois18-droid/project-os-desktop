/**
 * Chantier `fuites-historique-listes`, second tour (sécurité ; UC-08, UC-12, UC-14, UC-17, UC-24, UC-29, UC-33) —
 * balayage complété après relecture (sondes S3 à S6 de la relecture du premier tour). Une lecture accordée par le
 * groupe d'un module ne désigne plus un objet que `items.get` refuse au compte :
 * - `documents.list`, `documents.search` : entrée d'un document illisible retirée (comme `meetings.list`) ;
 * - `recordings.list` : intitulé d'une réunion illisible neutralisé (l'enregistrement reste) ;
 * - `projects.migrationPlan` : valeurs perdues et contrôles d'un objet illisible retirés ;
 * - `imports.get` : objet, référence, titre et message d'une ligne liée à un objet illisible neutralisés ;
 * - `portfolio.overview` : prochain jalon porté par un objet illisible — ni libellé, ni objet, ni date, ni retard ;
 * - `risks.register` : anomalie `rows.<réf.>` d'un risque illisible retirée (simulation du filtre, mutation M7).
 * Non-régression : administrateur et lecteur de tout l'espace reçoivent la même réponse qu'en mode individuel.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { RiskRegister } from '../../src/core/contracts/api/risks';
import type { Actor } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedRisks } from '../../src/core/risks';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ALL: AccessPermission = { grant: READ, scope: WS };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();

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
/** Méthode dérivée de `builtin.simple`, modifiée par `edit`, publiée ; renvoie sa clé et sa version. */
async function derived(app: BackendApp, key: string, edit: (d: MethodDefinition) => void, from = { key: 'builtin.simple', version: '1.3.0' }) {
  const draft = await app.call('methods.createDraft', { from, ...(from.key === 'builtin.simple' ? { key, name: `Méthode ${key}` } : {}) });
  const def = structuredClone(draft.definition) as MethodDefinition;
  edit(def);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return { key: draft.key, version: draft.version };
}

describe('documents : liste et recherche (S3)', () => {
  it('lecteur des documents sans le type du document : ni dans la liste ni dans la recherche ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const p = await app.call('projects.create', { name: 'P', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Objectif', responsable: 'Zed' } });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const secret = (await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Note SECRET-DOCUMENT' })).document.item;
    const lue = (await app.call('documents.generate', { projectId: p.id, templateId: t.id, title: 'Note lisible' })).document.item;
    const list = () => app.call('documents.list', { projectId: p.id });
    const search = () => app.call('documents.search', { projectId: p.id, query: 'Note' });
    const individual = { list: await list(), search: await search() };
    expect(leaks(individual, ['SECRET-DOCUMENT'])).toEqual(['SECRET-DOCUMENT']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect({ list: await list(), search: await search() }).toEqual(individual);
    await member(app, owner.id, 'Dana', [group('projects'), group('documents'), readType('action'), { grant: READ, scope: { kind: 'object', objectId: lue.id } }]);
    await expect(app.call('items.get', { id: secret.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = { list: await list(), search: await search() };
    expect(leaks(seen, ['SECRET-DOCUMENT', secret.id])).toEqual([]);
    expect(seen.list).toEqual(individual.list.filter((d) => d.item.id === lue.id));
    expect(seen.search).toEqual(individual.search.filter((h) => h.document.item.id === lue.id));
    await member(app, owner.id, 'Lou', [ALL]);
    expect({ list: await list(), search: await search() }).toEqual(individual);
  }, 60_000);
});

describe('recordings.list : intitulé d’une réunion illisible (S4)', () => {
  it('lecteur des enregistrements sans le type « réunion » : enregistrement listé, intitulé de la réunion neutre', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Réunion SECRET-REC', date: '2026-10-10' })).meeting;
    mkdirSync(join(env.root, 'sources'), { recursive: true });
    const audio = join(env.root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Dir', recipients: 'Membres', contact: 'p@exemple.invalid', other: '' } });
    await app.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await app.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    const list = () => app.call('recordings.list', { projectId: p.id });
    const individual = await list();
    expect(individual.map((r) => r.meetingTitle)).toEqual(['Réunion SECRET-REC']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await list()).toEqual(individual);
    await member(app, owner.id, 'Rex', [group('projects'), group('recordings'), readType('action')]);
    await expect(app.call('items.get', { id: meeting.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await list();
    expect(leaks(seen, ['SECRET-REC'])).toEqual([]);
    expect(seen).toEqual(individual.map((r) => ({ ...r, meetingTitle: 'Réunion (élément du projet non présenté)' })));
    // Lecteur de la réunion (son type) : intitulé rendu.
    await member(app, owner.id, 'Rea', [group('projects'), group('recordings'), readType('reunion')]);
    expect(await list()).toEqual(individual);
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await list()).toEqual(individual);
  }, 60_000);
});

describe('projects.migrationPlan : valeurs perdues d’un objet illisible (S5)', () => {
  it('lecteur des projets sans le type « décision » : ni valeur, ni référence, ni objet de la décision', async () => {
    const app = await workspace();
    const v1 = await derived(app, 'test.mig', (d) => {
      const t = d.objectTypes.find((x) => x.key === 'decision')!;
      t.fields = [...t.fields, { key: 'note_secrete', label: 'Note secrète', type: 'text' } as never];
    });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: v1.key });
    const dec = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Objet SECRET-MIG-TITRE', fields: { note_secrete: 'Valeur SECRET-MIG-VALEUR' } });
    const act = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lisible' });
    const v2 = await derived(
      app,
      v1.key,
      (d) => {
        const t = d.objectTypes.find((x) => x.key === 'decision')!;
        t.fields = t.fields.filter((f) => f.key !== 'note_secrete');
      },
      v1,
    );
    const plan = () => app.call('projects.migrationPlan', { id: p.id, toVersion: v2.version });
    const individual = await plan();
    expect(individual.dataLoss.map((d) => d.itemId)).toContain(dec.id);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await plan()).toEqual(individual);
    await member(app, owner.id, 'Mo', [group('projects'), readType('action')]);
    await expect(app.call('items.get', { id: dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await plan();
    expect(leaks(seen, ['SECRET-MIG', dec.id, dec.ref])).toEqual([]);
    expect(seen).toEqual({ ...individual, dataLoss: individual.dataLoss.filter((d) => d.itemId !== dec.id), ruleViolations: individual.ruleViolations.filter((v) => v.itemId !== dec.id) });
    void act;
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await plan()).toEqual(individual);
  }, 60_000);

  it('contrôle non respecté d’un objet illisible retiré ; valeur perdue de la fiche gardée au seul lecteur du projet', async () => {
    const app = await workspace();
    const v1 = await derived(app, 'test.mig2', (d) => {
      d.projectFields = [...d.projectFields, { key: 'fiche_secrete', label: 'Fiche secrète', type: 'text' } as never];
    });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: v1.key, fields: { fiche_secrete: 'Fiche SECRET-MIG-FICHE' } });
    const dec = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Objet SECRET-MIG-CONTROLE' });
    const v2 = await derived(
      app,
      v1.key,
      (d) => {
        d.projectFields = d.projectFields.filter((f) => f.key !== 'fiche_secrete');
        const t = d.objectTypes.find((x) => x.key === 'decision')!;
        t.fields = [...t.fields, { key: 'motif_obligatoire', label: 'Motif obligatoire', type: 'text' } as never];
        t.rules = [...(t.rules ?? []), { key: 'motif_rempli', condition: { op: 'filled', field: 'motif_obligatoire' }, severity: 'error', message: 'Motif obligatoire manquant' } as never];
      },
      v1,
    );
    const plan = () => app.call('projects.migrationPlan', { id: p.id, toVersion: v2.version });
    const individual = await plan();
    // Sonde de départ : un contrôle non respecté sur la décision, une valeur perdue de la fiche.
    expect(individual.ruleViolations.map((v) => v.itemId)).toEqual([dec.id]);
    expect(individual.dataLoss.filter((d) => d.itemId === null).map((d) => d.value)).toEqual(['Fiche SECRET-MIG-FICHE']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Mo : lit le projet (groupe « projets »), pas les décisions.
    await member(app, owner.id, 'Mo', [group('projects'), readType('action')]);
    const mo = await plan();
    expect(mo.ruleViolations).toEqual([]);
    expect(leaks(mo, ['SECRET-MIG-CONTROLE', dec.id])).toEqual([]);
    expect(mo.dataLoss).toEqual(individual.dataLoss.filter((d) => d.itemId !== dec.id));
    // Max : la seule préparation de migration, sans « Lire un projet » — ni la valeur de la fiche.
    await member(app, owner.id, 'Max', [{ grant: { kind: 'capability', method: 'projects.migrationPlan' }, scope: WS }, readType('action')]);
    await expect(app.call('projects.get', { id: p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const max = await plan();
    expect(leaks(max, ['SECRET-MIG'])).toEqual([]);
    expect(max.dataLoss.filter((d) => d.itemId === null)).toEqual([]);
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await plan()).toEqual(individual);
  }, 60_000);
});

describe('imports.get : lignes d’objets illisibles', () => {
  it('lecteur des imports sans le type importé : rang, ligne et issue gardés, ni objet, ni référence, ni titre', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const csv = join(env.root, 'import.csv');
    writeFileSync(csv, 'Titre;Échéance\nAction SECRET-IMPORT;15/10/2026\n');
    const preview = await app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action' });
    const batch = await app.call('imports.execute', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    const get = () => app.call('imports.get', { id: batch.id });
    const individual = await get();
    expect(leaks(individual.rows, ['SECRET-IMPORT'])).toEqual(['SECRET-IMPORT']);
    const created = individual.rows.find((r) => r.itemId)!;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await get()).toEqual(individual);
    await member(app, owner.id, 'Ivo', [group('projects'), group('imports'), readType('decision')]);
    await expect(app.call('items.get', { id: created.itemId! })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // SEC-4A (Q1 de la coordination, D-267 au plus strict) : Ivo ne lit pas tout le projet, le lot ne lui est plus
    // montré (réponse d'un identifiant inconnu, liste vide). Le filtre des lignes reste en place derrière la garde : il
    // est vérifié ici sur le détail du module (simulation du filtre, comme `documents.syncExternal` au balayage complet).
    await expect(get()).rejects.toMatchObject({ code: 'NOT_FOUND', message: `Lot d’import introuvable : ${batch.id}` });
    expect(await app.call('imports.list', { projectId: p.id })).toEqual([]);
    // Lecture interne du module (service déjà créé par les appels précédents), calculée pour Ivo (motifs d'annulation).
    const internal = app.requireSession().service('imports', (): { get(id: string): typeof individual } => {
      throw new Error('service des imports absent');
    });
    const seen = accessService(app.requireSession()).filterResult('imports.get', internal.get(batch.id), profileOf(app)) as typeof individual;
    expect(leaks(seen, ['SECRET-IMPORT', created.itemId!])).toEqual([]);
    // Annulation : motifs calculés pour Ivo (il ne peut pas supprimer) ; celui qui cite l'objet illisible (sa référence,
    // le projet et le type) est remplacé par un motif neutre.
    expect(seen.revertible).toEqual({ ok: false, reasons: ['Un élément de l’import que ce compte ne lit pas empêche l’annulation (détail non présenté).'] });
    expect(JSON.stringify(seen.revertible)).not.toContain(`${created.ref!} `);
    const { revertible: _r, ...rest } = seen;
    const { revertible: _f, ...fullRest } = individual;
    expect(rest).toEqual({ ...fullRest, rows: individual.rows.map((r) => (r.itemId ? { ...r, itemId: null, ref: null, title: 'élément du projet', message: null } : r)) });
    // Lecteur de tout l'espace : lignes inchangées ; motifs d'annulation calculés pour lui (lecture seule), non réduits.
    await member(app, owner.id, 'Lou', [ALL]);
    const lou = await get();
    expect({ ...lou, revertible: individual.revertible }).toEqual(individual);
    expect(lou.revertible.reasons[0]).toMatch(new RegExp(`^${created.ref!} : `, 'u'));
  }, 60_000);
});

describe('portfolio.overview : prochain jalon d’un objet illisible (S6, mutation M13)', () => {
  it('ni libellé, ni objet, ni date, ni retard du jalon illisible ; lecteur de tout : inchangé', async () => {
    const app = await workspace();
    const m = await derived(app, 'test.jalons', (d) => {
      const t = d.objectTypes.find((x) => x.key === 'decision')!;
      t.traits = [...t.traits, 'milestone'];
    });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: m.key });
    const ms = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Jalon SECRET-JALON', fields: { date_decision: '2031-03-17' } });
    // Objet que Pia lit : sans lui, Alpha n'est pas dans sa liste des projets et, depuis SEC-2a, pas dans son portefeuille.
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue' });
    const overview = () => app.call('portfolio.overview', { today: '2026-10-17' });
    const individual = await overview();
    const row = (o: typeof individual) => o.rows.find((r) => r.projectId === p.id)!;
    // Sonde de départ : le jalon de l'objet, avec sa date.
    expect(row(individual).nextMilestone).toMatchObject({ applicable: true, value: { source: 'item', date: '2031-03-17', item: { id: ms.id } } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await overview()).toEqual(individual);
    await member(app, owner.id, 'Pia', [group('portfolio'), readType('action')]);
    const seen = await overview();
    expect(leaks(seen, ['SECRET-JALON', '2031-03-17', ms.id])).toEqual([]);
    // SEC-2a (REV-PI-2) : le prochain jalon est calculé sur les seuls objets lus — le jalon illisible n'existe pas pour
    // Pia (avant : « Jalon porté par un élément du projet », sans libellé, date ni objet).
    expect(row(seen).nextMilestone).toEqual({ applicable: true, value: null });
    // Relecture SEC-2a (AC-3, A1) : la neutralisation du filtre d'accès reste éprouvée seule (mutation M13), par un appel
    // direct sur la synthèse du module **non** réduite (celle du mode individuel, où le jalon illisible figure).
    const filtered = accessService(app.requireSession()).filterResult('portfolio.overview', individual, profileOf(app)) as typeof individual;
    expect(leaks(filtered, ['SECRET-JALON', '2031-03-17', ms.id])).toEqual([]);
    expect(row(filtered).nextMilestone).toEqual({ ...row(individual).nextMilestone, value: { label: 'Jalon porté par un élément du projet', date: null, late: false, item: null, source: 'item' } });
    await member(app, owner.id, 'Lou', [ALL]);
    expect(await overview()).toEqual(individual);
  }, 60_000);
});

describe('risks.register : anomalie d’une ligne illisible (mutation M7)', () => {
  it('anomalie `rows.<réf.>` d’un risque illisible retirée, celle d’un risque lisible et celles de la configuration gardées', async () => {
    const app = await workspace();
    const m = await derived(app, 'test.risques', (d) => Object.assign(d, withRecommendedRisks(d)));
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: m.key });
    const secret = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque caché', fields: { probabilite: 'probable', impact: 'fort' } });
    const visible = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Risque lisible', fields: { probabilite: 'rare', impact: 'faible' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const full = await app.call('risks.register', { projectId: p.id, scope: 'all' });
    // Anomalies posées sur le registre réel (une formule de criticité incomplète les produit ; le filtre, seul en cause
    // ici, ne dépend que du chemin `rows.<réf.>`).
    const issues: RiskRegister['issues'] = [
      { path: 'modules.risks.types.0.scoreField', message: 'Formule incomplète' },
      { path: `rows.${secret.ref}`, message: `${secret.ref} est coté mais sa criticité n’est pas calculable : il n’a pas de niveau.` },
      { path: `rows.${visible.ref}`, message: `${visible.ref} est coté mais sa criticité n’est pas calculable : il n’a pas de niveau.` },
    ];
    const withIssues = { ...full, issues };
    await member(app, owner.id, 'Basile', [group('projects'), group('risks'), readType('action'), { grant: READ, scope: { kind: 'object', objectId: visible.id } }]);
    const out = accessService(app.requireSession()).filterResult('risks.register', withIssues, profileOf(app)) as RiskRegister;
    expect(out.issues).toEqual([issues[0], issues[2]]);
    expect(out.rows.map((r) => r.id)).toEqual([visible.id]);
    await member(app, owner.id, 'Lou', [ALL]);
    expect(accessService(app.requireSession()).filterResult('risks.register', withIssues, profileOf(app))).toEqual(withIssues);
  }, 60_000);
});
