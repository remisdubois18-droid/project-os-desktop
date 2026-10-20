/**
 * Chantier `sec-fuites-modules` (sécurité ; UC-06, UC-36) — oracle d'existence d'`imports.preview` et
 * d'`imports.execute`. (Import d'un dossier de documents, décision SEC-4 : `sec-imports-documents`.)
 *
 * Constat : le module rapprochait les lignes du fichier de **tous** les objets du projet ; le filtre S1 neutralisait
 * ensuite la ligne rapprochée d'un objet illisible (erreur neutre), alors que la même ligne sur un objet absent donnait
 * une création : l'erreur elle-même disait qu'un objet de cette référence (ou de ce titre) existe ; l'empreinte portait
 * les révisions des objets illisibles (`CONFLICT` à l'exécution s'ils changeaient) ; une cellule d'un champ « référence »
 * vers un objet illisible était acceptée (écriture au travers d'une frontière de lecture).
 *
 * Exigence (décisions SEC-1 et SEC-3 du propriétaire, 2026-10-20 : « Pas de création par import ») : un compte partiel
 * ne fait, par import, que mettre à jour des objets qu'il lit ; toute ligne qui créerait un objet — référence
 * inexistante, référence cachée, titre caché, titre nouveau — est refusée avec le même message, rien n'est créé ;
 * rapprochement sur les seuls objets lus ; une ligne refusée ne « réserve » aucun objet lu ; comptes, décisions prises
 * et empreinte sans les objets cachés. Critère d'oracle : la réponse ne dépend que des objets lus (monde réel ≡ monde où
 * les objets cachés n'existent plus).
 * « Compte partiel » : propriété des seules permissions — il ne lit pas sans condition tout objet de chaque type de la
 * méthode dans le projet. Un lecteur de chaque type par portées « type » n'est pas partiel ; un lecteur du seul type
 * importé l'est, comme un lecteur de tous les types sauf un, que ce type ait des objets ou non ; une copie partielle
 * détenue (qui accorde la cible d'espace) n'y change rien.
 * Non-régression : mode individuel, administrateur, lecteurs de tout l'espace, du projet ou de chaque type reçoivent la
 * même réponse (`toEqual`, empreinte comprise).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ImportPreview, ImportRowPreview } from '../../src/core/contracts/api/imports';
import type { Actor } from '../../src/core/contracts/entities';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const writeType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey } });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const ALL: AccessPermission = { grant: READ, scope: WS };
/** Règle « @moi » sur le responsable (même forme que les essais des copies partielles). */
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const IMPORTER = [group('projects'), group('imports'), group('imports', 'write'), writeType('action')];

/** Message unique de refus d'une ligne à un compte partiel (SEC-1, SEC-3) — sans conseil de retirer la colonne de référence. */
const REFUSAL =
  'Ce compte ne peut, par import, que mettre à jour des éléments qu’il voit : cette ligne ne correspond à aucun d’eux, elle n’est pas importée (rien n’est créé ni modifié). Créez l’élément à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';
/** Forme d'une ligne refusée (tout sauf les cellules et le titre écrits par la personne). */
const REFUSED = { status: 'error', proposed: null, decision: null, allowed: [], match: null, ambiguous: [], duplicateOf: null, state: null, changes: [], errors: [{ column: null, message: REFUSAL }], warnings: [], warningDetails: [], decisionTaken: false };
/** Pose d'une copie partielle détenue par le poste (même forme que `acces-copies`). */
const poseCopie = (app: BackendApp, kind: 'item' | 'project', id: string, document: unknown) =>
  app.requireSession().db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, 1, JSON.stringify(document), '2026-10-09T10:00:00Z');
/** Décision « à blanc » de lecture de tout l'espace (`items.get` sans projet) pour le compte de la session. */
const spaceRead = (app: BackendApp): boolean => {
  const s = app.requireSession();
  return s.checkServiceWrite({ operation: { kind: 'import', operationId: 'sonde', accountId: s.actor.id, accountName: s.actor.name }, action: 'update', method: 'items.get', target: { projectId: null } }).allowed;
};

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
/** Refus d'un appel (code, message), pour comparer des refus entre eux. */
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown };
    return { code: x.code, message: x.message };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

/** Ce qu'un compte voit d'une ligne, sans le texte qu'il a lui-même écrit dans le fichier (cellules, titre, référence). */
const shape = (r: ImportRowPreview, ref: string | null = null) => ({
  status: r.status,
  proposed: r.proposed,
  decision: r.decision,
  allowed: r.allowed,
  match: r.match,
  ambiguous: r.ambiguous,
  duplicateOf: r.duplicateOf,
  state: r.state,
  changes: r.changes,
  errors: r.errors.map((e) => ({ column: e.column, message: ref ? e.message.replaceAll(ref, '«REF»') : e.message })),
  warningCodes: r.warningDetails.map((w) => w.code),
  decisionTaken: r.decisionTaken,
});

/* Lignes du fichier (index) — chaque cas a sa ligne témoin. */
const R = {
  refCachee: 0, // (a) référence d'une action illisible
  refInexistante: 1, // (b) référence qui n'a jamais existé
  titreCache: 2, // (c) titre d'une action illisible
  titreLibre: 3, // (c témoin) titre sans aucun objet
  homonymeMixte: 4, // (d) titre porté par une action lue ET une action illisible
  homonymeCache: 5, // (d') titre porté par deux actions illisibles
  autreTypeCache: 6, // (f) référence d'une décision illisible (autre type)
  autreTypeInexistant: 7, // (f témoin) référence de décision qui n'a jamais existé
  champRefCache: 8, // (g) mise à jour d'une action lue, champ « référence » vers une décision illisible
  champRefInexistant: 9, // (g témoin) mise à jour d'une autre action lue, même champ vers une référence inexistante
  refCacheeSansTitre: 10, // (a') référence d'une action illisible, titre vide
  refInexistanteSansTitre: 11, // (b') référence inexistante, titre vide
  refLue: 12, // référence d'une action lue : rapprochement du module
  autreTypeLu: 13, // référence d'une décision lue (autre type), titre nouveau : créerait un objet
  autreTypeLuSansTitre: 14, // référence d'une décision lue, titre vide : erreur du module (ne crée rien)
} as const;
/** Lignes qu'un compte partiel (Ivo) refuse : chacune créerait un objet, ou vise un objet qu'il ne lit pas. */
const REFUSED_FOR_IVO = [R.refCachee, R.refInexistante, R.titreCache, R.titreLibre, R.homonymeCache, R.autreTypeCache, R.autreTypeInexistant, R.refCacheeSansTitre, R.refInexistanteSansTitre, R.autreTypeLu];

/* ------------------------------------------------------------------ Équivalence de la primitive */

describe('décision de lecture du module (à blanc) ≡ appel direct d’items.get', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  it('objet lu, caché, introuvable, lu par la règle « @moi » ; lecture de tout le projet : accordée à l’administrateur et au lecteur de tout', async () => {
    // Import dynamique : avant le correctif, l'assistant n'existe pas (seul cet essai échoue alors).
    const { readDecider } = await import('../../src/backend/modules/imports/reads');
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue' });
    const cachee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée' });
    const deMia = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action de Mia', fields: { responsable: 'Mia' } });
    const decision = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision' });
    const ids = [lue.id, cachee.id, deMia.id, decision.id, 'introuvable'];
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const session = app.requireSession();
    const compare = async () => {
      const direct: boolean[] = [];
      for (const id of ids) direct.push(await app.call('items.get', { id }).then(() => true, () => false));
      const reads = readDecider(session, 'import');
      return { direct, module: ids.map((id) => reads.item(id)), allItems: reads.allItems(p.id) };
    };
    const ownerView = await compare();
    // Introuvable : `NOT_FOUND` à l'appel direct, lecture accordée au lecteur de tout l'espace (cible non résolue couverte).
    expect(ownerView.direct).toEqual([true, true, true, true, false]);
    expect(ownerView.module).toEqual([true, true, true, true, true]);
    expect(ownerView.allItems).toBe(true);
    for (const [name, permissions, expected, all] of [
      ['Ivo', [...IMPORTER, readObject(lue.id)], [true, false, false, false, false], false],
      ['Mia', [...IMPORTER, { grant: READ, scope: WS, rule: MINE }], [false, false, true, false, false], false],
      ['Lou', [...IMPORTER, ALL], [true, true, true, true, false], true],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      const v = await compare();
      expect(v.direct.slice(0, 4)).toEqual(expected.slice(0, 4));
      // Introuvable : refusé à un compte partiel ; le lecteur de tout l'espace est accordé (« introuvable » ensuite).
      expect(v.module).toEqual(name === 'Lou' ? [...expected.slice(0, 4), true] : v.direct);
      expect(v.allItems).toBe(all);
    }
    // Aucune trace : une décision à blanc n'écrit aucun refus au Journal. (Un appel accordé avant chaque décideur : le
    // compte de la session suit le compte choisi.)
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('projects.list', {});
    const reads = readDecider(session, 'import');
    await member(app, owner.id, 'Zoé', [...IMPORTER]);
    await app.call('projects.list', {});
    const denied = session.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;
    const zoe = readDecider(session, 'import');
    expect([reads.item(cachee.id), zoe.item(cachee.id), zoe.item('introuvable')]).toEqual([true, false, false]);
    expect(session.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n).toBe(denied);
  }, 60_000);

  it('objet qui ne se relit plus (valeurs illisibles) : non lu, sans exception (comme la copie de référence du portefeuille)', async () => {
    const { readDecider } = await import('../../src/backend/modules/imports/reads');
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A', fields: { responsable: 'Mia' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const s = app.requireSession();
    for (const [name, permissions] of [
      ['Mia', [...IMPORTER, { grant: READ, scope: WS, rule: MINE }]],
      ['Tom', [...IMPORTER, readType('action')]],
    ] as const) {
      await member(app, owner.id, name, [...permissions]);
      expect(readDecider(s, 'import').item(a.id)).toBe(true);
      s.db.run('UPDATE items SET fields = ? WHERE id = ?', '{illisible', a.id);
      const reads = readDecider(s, 'import');
      expect(() => reads.item(a.id)).not.toThrow();
      expect(reads.item(a.id)).toBe(false);
      s.db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ responsable: 'Mia' }), a.id);
    }
  }, 60_000);
});


/* ------------------------------------------------------------------ Aperçu : monde réel ≡ monde sans objets cachés */

interface World {
  env: TestEnv;
  app: BackendApp;
  projectId: string;
  csv: string;
  ids: { ivo: string };
  hidden: { id: string; ref: string; title: string }[];
  refs: { parRef: string; parRefSansTitre: string; decision: string; decisionCible: string };
  individual: ImportPreview;
  team: Record<'owner' | 'Lou' | 'Pia' | 'Tom', ImportPreview>;
  seen: ImportPreview; // monde réel, vu par Ivo (lecteur de quelques objets)
  seenCreateAsked: ImportPreview; // même aperçu d'Ivo, « créer » demandé sur des lignes rapprochées
  seenCopy: ImportPreview; // monde réel, vu par Ivo, une copie partielle détenue par le poste
  spaceReadIvo: { before: boolean; withCopy: boolean }; // décision « tout l'espace » d'Ivo avant et après la copie
  filteredAgain: ImportPreview; // filtre S1 réappliqué à l'aperçu vu par Ivo
  without: ImportPreview; // contre-épreuve d'Ivo : objets qu'il ne lit pas supprimés
  ada: ImportPreview; // monde réel, vu par Ada (lit toutes les actions et une décision, pas les autres décisions)
  adaWithout: ImportPreview; // contre-épreuve d'Ada : décisions qu'elle ne lit pas supprimées
}

async function buildWorld(): Promise<World> {
  const env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const def = noteMethod();
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'liee', label: 'Décision liée', type: 'reference', refType: 'decision' });
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Alpha', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'O', responsable: 'Zed' } });
  const mk = (typeKey: string, title: string) => app.call('items.create', { projectId: p.id, typeKey, title });
  // Objets lus par Ivo.
  const lue = await mk('action', 'Action lue');
  const lue2 = await mk('action', 'Action lue deux');
  const lue3 = await mk('action', 'Action lue trois');
  const homonymeLu = await mk('action', 'Homonyme mixte');
  const decisionLue = await mk('decision', 'Décision lue');
  // Objets illisibles pour Ivo (Ada lit les actions, pas ces deux décisions).
  const h = {
    parRef: await mk('action', 'Cachée par référence'),
    parTitre: await mk('action', 'Cachée par titre'),
    homonymeMixte: await mk('action', 'Homonyme mixte'),
    homonymeA: await mk('action', 'Homonyme caché'),
    homonymeB: await mk('action', 'Homonyme caché'),
    decision: await mk('decision', 'Décision cachée'),
    decisionCible: await mk('decision', 'Décision cible'),
    parRefSansTitre: await mk('action', 'Cachée sans titre'),
  };
  const csv = join(env.root, 'import.csv');
  writeFileSync(
    csv,
    [
      'Référence;Titre;Décision liée',
      `${h.parRef.ref};texte zéro;`,
      `A-999;texte un;`,
      `;cachée par titre;`,
      `;titre jamais vu;`,
      `;homonyme mixte;`,
      `;homonyme caché;`,
      `${h.decision.ref};texte six;`,
      `D-999;texte sept;`,
      `${lue2.ref};Action lue deux;${h.decisionCible.ref}`,
      `${lue3.ref};Action lue trois;D-998`,
      `${h.parRefSansTitre.ref};;`,
      `A-998;;`,
      `${lue.ref};Action lue;`,
      `${decisionLue.ref};texte treize;`,
      `${decisionLue.ref};;`,
    ].join('\n') + '\n',
  );
  const settings = { mapping: ['ref', 'title', 'field:liee'] };
  const preview = (extra: object = {}) => app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', settings: { ...settings, ...extra } });
  const individual = await preview();
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const team = { owner: await preview() } as World['team'];
  await member(app, owner.id, 'Lou', [...IMPORTER, ALL]);
  team.Lou = await preview();
  await member(app, owner.id, 'Pia', [...IMPORTER, { grant: READ, scope: { kind: 'project', projectId: p.id } }]);
  team.Pia = await preview();
  // Tom : lit chaque type de la méthode par une portée « type » (aucune lecture du projet ni de l'espace) : non partiel.
  await member(app, owner.id, 'Tom', [...IMPORTER, ...def.objectTypes.map((t) => readType(t.key))]);
  team.Tom = await preview();
  // Ada : lit tout le type importé (actions) et une décision : partielle (champ « référence » et références d'autre type).
  const ada = await member(app, owner.id, 'Ada', [...IMPORTER, readType('action'), readObject(decisionLue.id)]);
  for (const x of [h.decision, h.decisionCible]) await expect(app.call('items.get', { id: x.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  const adaSeen = await preview();
  const ivo = await member(app, owner.id, 'Ivo', [...IMPORTER, ...[lue, lue2, lue3, homonymeLu, decisionLue].map((x) => readObject(x.id))]);
  for (const x of Object.values(h)) await expect(app.call('items.get', { id: x.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(app.call('items.get', { id: homonymeLu.id })).resolves.toMatchObject({ id: homonymeLu.id });
  const seen = await preview();
  const seenCreateAsked = await preview({ decisions: { [String(R.homonymeMixte)]: 'create', [String(R.refLue)]: 'create', [String(R.titreLibre)]: 'create' } });
  const filteredAgain = accessService(app.requireSession()).filterResult('imports.preview', seen, profileOf(app)) as ImportPreview;
  // Copie partielle détenue par le poste (permission dérivée, `access/reach.ts`) : elle accorde à Ivo la cible d'espace.
  const before = spaceRead(app);
  poseCopie(app, 'project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
  poseCopie(app, 'item', 'itm-c1', { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Objet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
  const spaceReadIvo = { before, withCopy: spaceRead(app) };
  const seenCopy = await preview();
  // Contre-épreuves : le propriétaire supprime d'abord les décisions qu'Ada ne lit pas, puis le reste des objets d'Ivo.
  await app.call('access.selectAccount', { accountId: owner.id });
  for (const x of [h.decision, h.decisionCible]) await app.call('items.delete', { id: x.id, rev: x.rev });
  await app.call('access.selectAccount', { accountId: ada.id });
  const adaWithout = await preview();
  await app.call('access.selectAccount', { accountId: owner.id });
  for (const x of Object.values(h)) if (x !== h.decision && x !== h.decisionCible) await app.call('items.delete', { id: x.id, rev: x.rev });
  await app.call('access.selectAccount', { accountId: ivo.id });
  const without = await preview();
  return {
    env,
    app,
    projectId: p.id,
    csv,
    ids: { ivo: ivo.id },
    hidden: Object.values(h),
    refs: { parRef: h.parRef.ref, parRefSansTitre: h.parRefSansTitre.ref, decision: h.decision.ref, decisionCible: h.decisionCible.ref },
    individual,
    team,
    seen,
    seenCreateAsked,
    seenCopy,
    spaceReadIvo,
    filteredAgain,
    without,
    ada: adaSeen,
    adaWithout,
  };
}

describe('imports.preview, compte partiel : mises à jour des seuls objets lus, aucune création, réponse indépendante des objets cachés (SEC-1, SEC-3)', () => {
  let w: World;
  beforeAll(async () => {
    w = await buildWorld();
  }, 180_000);
  afterAll(() => w?.env.cleanup());
  const row = (p: ImportPreview, i: number) => p.rows[i]!;

  it('non-régression : administrateur, lecteurs de tout l’espace, du projet et de chaque type (portées « type ») ≡ mode individuel (empreinte comprise)', () => {
    expect(w.individual.rows).toHaveLength(15);
    expect(w.team.owner).toEqual(w.individual);
    expect(w.team.Lou).toEqual(w.individual);
    expect(w.team.Pia).toEqual(w.individual);
    // Le lecteur de chaque type garde la création, référence inconnue comprise (lignes « A-999 », « D-999 »).
    expect(w.team.Tom).toEqual(w.individual);
    // Mode individuel : comportement du module (références absentes : création ; homonymes : ambiguïté).
    expect(w.individual.rows.map((r) => r.status)).toEqual(['update', 'create', 'unchanged', 'create', 'create', 'create', 'create', 'create', 'update', 'error', 'unchanged', 'error', 'unchanged', 'create', 'error']);
    expect(row(w.individual, R.refInexistante).warningDetails.map((x) => x.code)).toEqual(['unknown_ref']);
  });

  it('aperçu entier (lignes, comptes, décisions prises, empreinte) ≡ contre-épreuve sans les objets cachés', () => {
    expect(w.seen).toEqual(w.without);
    expect(w.ada).toEqual(w.adaWithout);
  });

  it('SEC-3 : aucune création — toute ligne qui créerait un objet est refusée, même message et même forme ; « créer » jamais permis ni retenu', () => {
    expect(w.seen.rows.map((r) => r.status)).toEqual(['error', 'error', 'error', 'error', 'unchanged', 'error', 'error', 'error', 'error', 'error', 'error', 'error', 'unchanged', 'error', 'error']);
    for (const i of REFUSED_FOR_IVO) {
      const r = row(w.seen, i);
      expect({ ...r, index: 0, line: 0, title: '', cells: [] }).toEqual({ ...REFUSED, index: 0, line: 0, title: '', cells: [] });
    }
    for (const p of [w.seen, w.ada]) {
      expect(p.rows.filter((r) => r.status === 'create' || r.decision === 'create' || r.proposed === 'create' || r.allowed.includes('create'))).toEqual([]);
      expect(p.counts.create).toBe(0);
      expect(JSON.stringify(p)).not.toContain('colonne de référence');
    }
    // « Créer » demandé sur des lignes rapprochées ou refusées : sans effet (aperçu identique, empreinte comprise).
    expect(w.seenCreateAsked).toEqual(w.seen);
    // Ligne sans titre d'une référence lue d'un autre type : ne crée rien, rendu du module — sauf le doublon de la ligne
    // précédente (même référence), refusée : une ligne refusée ne réserve rien.
    const ind = row(w.individual, R.autreTypeLuSansTitre);
    expect(ind.warningDetails.at(-1)!.code).toBe('duplicate_ref');
    expect(row(w.seen, R.autreTypeLuSansTitre)).toEqual({ ...ind, duplicateOf: null, warnings: ind.warnings.slice(0, -1), warningDetails: ind.warningDetails.slice(0, -1) });
  });

  it('aucun identifiant, titre ni valeur d’un objet caché', () => {
    // « Homonyme mixte » est aussi le titre d'une action lue : seul l'identifiant de l'homonyme caché est cherché.
    expect(leaks(w.seen, [...w.hidden.flatMap((x) => [x.id, ...(x.title === 'Homonyme mixte' ? [] : [x.title])])])).toEqual([]);
    expect(leaks(w.ada, [w.hidden[5]!.id, w.hidden[5]!.title, w.hidden[6]!.id, w.hidden[6]!.title])).toEqual([]);
  });

  it('(a/b, a’/b’, f) référence cachée ≡ référence inexistante ; (c, d’) titre caché ≡ titre nouveau : même refus', () => {
    for (const [hidden, absent] of [
      [R.refCachee, R.refInexistante],
      [R.refCacheeSansTitre, R.refInexistanteSansTitre],
      [R.autreTypeCache, R.autreTypeInexistant],
      [R.titreCache, R.titreLibre],
      [R.homonymeCache, R.titreLibre],
    ] as const) {
      expect(shape(row(w.seen, hidden))).toEqual(shape(row(w.seen, absent)));
      expect(row(w.seen, hidden).errors).toEqual([{ column: null, message: REFUSAL }]);
    }
    // Ada (lit toutes les actions) : référence d'une décision cachée ≡ référence de décision inexistante.
    expect(shape(row(w.ada, R.autreTypeCache))).toEqual(shape(row(w.ada, R.autreTypeInexistant)));
    expect(row(w.ada, R.autreTypeCache)).toMatchObject(REFUSED);
  });

  it('(d) titre porté par une action lue et une action cachée : mise à jour de l’action lue, sans candidat caché', () => {
    expect(row(w.seen, R.homonymeMixte).ambiguous).toEqual([]);
    expect(row(w.seen, R.homonymeMixte).match).toMatchObject({ title: 'Homonyme mixte', by: 'title' });
    expect(row(w.seen, R.homonymeMixte).allowed).toEqual(['update', 'skip']);
  });

  it('(g) champ « référence » d’une ligne de mise à jour vers une décision cachée ≡ référence inexistante (Ivo et Ada)', () => {
    for (const p of [w.seen, w.ada]) {
      const masked = (i: number, ref: string) => ({ ...shape(row(p, i), ref), match: null });
      expect(masked(R.champRefCache, w.refs.decisionCible)).toEqual(masked(R.champRefInexistant, 'D-998'));
      expect(row(p, R.champRefCache).status).toBe('error');
      expect(row(p, R.champRefCache).match).toMatchObject({ title: 'Action lue deux', by: 'ref' });
    }
  });

  it('références d’objets lus : rendu du module, « créer » retiré des choix', () => {
    const noCreate = (r: ImportRowPreview) => ({ ...r, allowed: r.allowed.filter((d) => d !== 'create') });
    expect(row(w.seen, R.refLue)).toEqual(noCreate(row(w.individual, R.refLue)));
    expect(row(w.seen, R.refLue).allowed).toEqual(['update', 'skip']);
  });

  it('copie partielle détenue : elle accorde la cible d’espace à Ivo, sans rien changer à sa réponse (le critère ne s’en sert pas)', () => {
    expect(w.spaceReadIvo).toEqual({ before: false, withCopy: true });
    expect(w.seenCopy).toEqual(w.seen);
  });

  it('filtre S1 sans effet sur la réponse du module (empreinte comprise)', () => {
    expect(w.filteredAgain).toEqual(w.seen);
  });
});

/* ------------------------------------------------------------------ Exécution */

describe('imports.execute, compte partiel : rien créé, seuls les objets lus mis à jour ; empreinte sans les objets cachés', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  async function setup(permissions: (ids: { lue: string; decision: string }) => AccessPermission[] = ({ lue }) => [...IMPORTER, readObject(lue)], name = 'Ivo') {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue', fields: { description: 'Desc lue' } });
    const cachee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée', fields: { description: 'Texte caché' } });
    const decision = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision lue' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const ivo = await member(app, owner.id, name, permissions({ lue: lue.id, decision: decision.id }));
    const params = (name: string, content: string, mapping = ['ref', 'title'], typeKey = 'action') => {
      const csv = join(env.root, `${name}.csv`);
      writeFileSync(csv, content);
      return { target: { projectId: p.id }, sourcePath: csv, typeKey, settings: { mapping } };
    };
    const asOwner = async <T>(fn: () => Promise<T>): Promise<T> => {
      await app.call('access.selectAccount', { accountId: owner.id });
      try {
        return await fn();
      } finally {
        await app.call('access.selectAccount', { accountId: ivo.id });
      }
    };
    const state = () => asOwner(async () => (await app.call('items.list', { projectId: p.id })).map((i) => [i.id, i.rev, i.title, i.fields]));
    return { app, p, lue, cachee, decision, params, asOwner, state };
  }

  it('fichier d’une seule ligne : même refus pour référence cachée, référence inexistante, titre caché et titre nouveau ; rien d’écrit', async () => {
    const s = await setup();
    const before = await s.state();
    const run = async (name: string, line: string) => {
      const params = s.params(name, `Référence;Titre\n${line}\n`);
      const pv = await s.app.call('imports.preview', params);
      return { preview: { ...pv.rows[0]!, line: 0, cells: [], title: '' }, counts: pv.counts, execute: await failure(s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint })) };
    };
    const results = [await run('cachee', `${s.cachee.ref};nouvelle ligne`), await run('inexistante', 'A-999;nouvelle ligne'), await run('titre-cache', ';action cachée'), await run('titre-nouveau', ';titre nouveau')];
    expect(results[0]!.execute).toEqual({ code: 'VALIDATION', message: 'Aucune ligne à importer : toutes les lignes sont ignorées, inchangées ou en erreur.' });
    expect(results[0]!.preview).toMatchObject(REFUSED);
    for (const r of results.slice(1)) expect(r).toEqual(results[0]);
    expect(await s.state()).toEqual(before);
  }, 60_000);

  it('ligne lue et lignes refusées : seule la ligne lue est écrite, aucun objet créé, l’objet caché est intact', async () => {
    const s = await setup();
    const params = s.params('mixte', `Référence;Titre\n${s.lue.ref};Action lue modifiée\n${s.cachee.ref};titre écrasé\n;action cachée\n;tout nouveau\n`);
    const pv = await s.app.call('imports.preview', params);
    expect(pv.rows.map((r) => r.status)).toEqual(['update', 'error', 'error', 'error']);
    const before = await s.state();
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1 });
    const after = await s.state();
    expect(after).toHaveLength(before.length);
    expect(after.filter((x) => x[0] !== s.lue.id)).toEqual(before.filter((x) => x[0] !== s.lue.id));
  }, 60_000);

  it('une ligne refusée ne « réserve » pas l’objet lu de même titre : la ligne légitime suivante est une mise à jour', async () => {
    const s = await setup();
    const mapping = ['ref', 'title', 'field:description'];
    for (const second of [`${s.lue.ref};Action lue;nouvelle description`, `;action lue;nouvelle description`]) {
      const params = s.params('reserve', `Référence;Titre;Description\n${s.cachee.ref};Action lue;x\n${second}\n`, mapping);
      const pv = await s.app.call('imports.preview', params);
      expect(pv.rows[0]).toMatchObject(REFUSED);
      expect(pv.rows[1]).toMatchObject({ status: 'update', proposed: 'update', duplicateOf: null, warningDetails: [], match: { itemId: s.lue.id } });
    }
    // Ligne refusée par son seul titre (titre nouveau, sans référence) : elle ne réserve pas non plus ce titre ; la ligne
    // suivante, qui renomme l'objet lu en ce titre, est une mise à jour (et non « doublon de la ligne 2 »).
    const parTitre = s.params('reserve-titre', `Référence;Titre;Description\n;Titre libre;x\n${s.lue.ref};Titre libre;nouvelle description\n`, mapping);
    const pvTitre = await s.app.call('imports.preview', parTitre);
    expect(pvTitre.rows[0]).toMatchObject(REFUSED);
    expect(pvTitre.rows[1]).toMatchObject({ status: 'update', proposed: 'update', duplicateOf: null, warningDetails: [], match: { itemId: s.lue.id } });
    const params = s.params('reserve', `Référence;Titre;Description\n${s.cachee.ref};Action lue;x\n${s.lue.ref};Action lue;nouvelle description\n`, mapping);
    const pv = await s.app.call('imports.preview', params);
    await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    expect((await s.app.call('items.get', { id: s.lue.id })).fields.description).toBe('nouvelle description');
    const hidden = await s.asOwner(() => s.app.call('items.get', { id: s.cachee.id }));
    expect([hidden.rev, hidden.title, hidden.fields.description]).toEqual([s.cachee.rev, 'Action cachée', 'Texte caché']);
  }, 60_000);

  it('empreinte : une modification d’un objet caché entre l’aperçu et l’exécution ne change rien (plus de CONFLICT)', async () => {
    const s = await setup();
    const params = s.params('anodin', `Référence;Titre\n${s.lue.ref};Action lue renommée\n`);
    const pv = await s.app.call('imports.preview', params);
    await s.asOwner(() => s.app.call('items.update', { id: s.cachee.id, rev: s.cachee.rev, title: 'Action cachée renommée' }));
    expect((await s.app.call('imports.preview', params)).fingerprint).toBe(pv.fingerprint);
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1 });
  }, 60_000);

  it('critère « compte partiel » : lecteur de tous les types sauf un (les réunions), ce type vide puis avec un objet caché — même aperçu, aucune création', async () => {
    // Eva lit sans condition les actions et les décisions, aucune réunion. Le critère ne dépend ni de l'existence
    // d'objets d'un type (type vide d'abord), ni des seuls types visés par le fichier ou ses champs « référence ».
    const s = await setup(() => [...IMPORTER, readType('action'), readType('decision')], 'Eva');
    const params = s.params('eva', `Référence;Titre\n;titre nouveau\nR-1;x\n${s.lue.ref};Action lue renommée\n`);
    const before = await s.app.call('imports.preview', params);
    const reunion = await s.asOwner(() => s.app.call('items.create', { projectId: s.p.id, typeKey: 'reunion', title: 'Réunion cachée', fields: { date_reunion: '2026-10-01' } }));
    expect(reunion.ref).toBe('R-1');
    await expect(s.app.call('items.get', { id: reunion.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const after = await s.app.call('imports.preview', params);
    expect(after).toEqual(before);
    expect(before.rows.map((r) => r.status)).toEqual(['error', 'error', 'update']);
    for (const i of [0, 1]) expect(before.rows[i]).toMatchObject(REFUSED);
    expect(before.rows.filter((r) => r.status === 'create' || r.allowed.includes('create'))).toEqual([]);
    expect(before.counts.create).toBe(0);
    const state = await s.state();
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: before.fingerprint });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1 });
    expect(await s.state()).toHaveLength(state.length);
  }, 60_000);

  it('décisions prises : comptées sur les seules lignes de mise à jour d’objets lus (homonyme caché déjà pris ≡ titre nouveau)', async () => {
    const s = await setup(({ decision }) => [group('projects'), group('imports'), group('imports', 'write'), writeType('decision'), readObject(decision)]);
    const cachee = await s.asOwner(async () => {
      const d = await s.app.call('items.create', { projectId: s.p.id, typeKey: 'decision', title: 'Décision cachée', fields: { decideur: 'Zed', date_decision: '2026-01-01' } });
      return s.app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' });
    });
    const params = s.params(
      'decisions',
      'Titre;Statut;Décideur;Date de décision\nDécision lue;Prise;Zed;2026-01-01\ndécision cachée;Prise;Zed;2026-01-01\ntitre libre;Prise;Zed;2026-01-01\n',
      ['title', 'state', 'field:decideur', 'field:date_decision'],
      'decision',
    );
    const seen = await s.app.call('imports.preview', params);
    expect(seen.rows.map((r) => [r.status, r.decisionTaken])).toEqual([['update', true], ['error', false], ['error', false]]);
    expect(seen.decisionsTaken).toBe(1);
    expect(await failure(s.app.call('imports.execute', { ...params, fingerprint: seen.fingerprint }))).toMatchObject({ code: 'VALIDATION' });
    await s.asOwner(() => s.app.call('items.delete', { id: cachee.id, rev: cachee.rev }));
    expect(await s.app.call('imports.preview', params)).toEqual(seen);
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: seen.fingerprint, confirmDecisionsTaken: true });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1 });
  }, 60_000);
});
