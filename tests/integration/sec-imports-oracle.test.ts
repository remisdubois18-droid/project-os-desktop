/**
 * Chantier `sec-fuites-modules`, correctif F (sécurité ; UC-06, UC-36) — oracle d'existence d'`imports.preview` et
 * d'`imports.execute` (sonde `sec-sonde-imports`, rapport `sondes/imports.md`).
 *
 * Constat : le module rapprochait les lignes du fichier de **tous** les objets du projet ; le filtre S1 neutralisait
 * ensuite la ligne rapprochée d'un objet illisible (erreur neutre), alors que la même ligne sur un objet absent donnait
 * une création : l'erreur elle-même disait qu'un objet de cette référence (ou de ce titre) existe ; l'empreinte portait
 * les révisions des objets illisibles (`CONFLICT` à l'exécution s'ils changeaient) ; une cellule d'un champ « référence »
 * vers un objet illisible était acceptée (écriture au travers d'une frontière de lecture).
 *
 * Exigence (décision SEC-1, interprétation inscrite) : pour un compte partiel (qui ne lit pas sans condition tout objet
 * du projet), toute référence qu'il ne lit pas — cachée ou inexistante — donne la même erreur, sans rien créer ni
 * modifier ; rapprochement par titre sur les seuls objets lus ; comptes et empreinte sans les objets cachés. Critère :
 * la réponse ne dépend que des objets lus (monde réel ≡ monde où les objets cachés n'existent plus).
 * Non-régression : mode individuel, administrateur et lecteurs de tout le projet reçoivent la même réponse (`toEqual`,
 * empreinte comprise).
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
const ALL: AccessPermission = { grant: READ, scope: WS };
/** Règle « @moi » sur le responsable (même forme que les essais des copies partielles). */
const MINE: AccessPermission['rule'] = { op: 'eq', field: 'responsable', value: '@moi' };
const profileOf = (app: BackendApp): Actor => (app as unknown as { profile: () => Actor }).profile();
const IMPORTER = [group('projects'), group('imports'), group('imports', 'write'), writeType('action')];

/** Message de SEC-1 pour une référence que le compte ne lit pas (cachée ou inexistante). */
const unread = (ref: string) =>
  `La référence « ${ref} » ne désigne aucun élément que ce compte lit dans ce projet : la ligne n’est ni rapprochée ni créée (aucun doublon, rien de modifié). Si l’élément existe, faites importer la ligne par un compte qui le lit ; sinon, excluez la colonne de référence.`;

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
  champRefCache: 8, // (g) cellule d'un champ « référence » vers une décision illisible
  champRefInexistant: 9, // (g témoin) même cellule vers une référence inexistante
  refCacheeSansTitre: 10, // (a') référence d'une action illisible, titre vide
  refInexistanteSansTitre: 11, // (b') référence inexistante, titre vide
  refLue: 12, // référence d'une action lue : rapprochement du module
  autreTypeLu: 13, // référence d'une décision lue (autre type) : rendu du module
} as const;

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
});

/* ------------------------------------------------------------------ Aperçu : monde réel ≡ monde sans objets cachés */

interface World {
  env: TestEnv;
  app: BackendApp;
  projectId: string;
  hidden: { id: string; ref: string; title: string }[];
  refs: { parRef: string; parRefSansTitre: string; decision: string };
  individual: ImportPreview;
  team: Record<'owner' | 'Lou' | 'Pia', ImportPreview>;
  seen: ImportPreview; // monde réel, vu par Ivo
  filteredAgain: ImportPreview; // filtre S1 réappliqué à l'aperçu vu par Ivo
  without: ImportPreview; // contre-épreuve : objets illisibles supprimés, vu par Ivo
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
  const homonymeLu = await mk('action', 'Homonyme mixte');
  const decisionLue = await mk('decision', 'Décision lue');
  // Objets illisibles pour Ivo.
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
      `;texte huit;${h.decisionCible.ref}`,
      `;texte neuf;D-998`,
      `${h.parRefSansTitre.ref};;`,
      `A-998;;`,
      `${lue.ref};Action lue;`,
      `${decisionLue.ref};texte treize;`,
    ].join('\n') + '\n',
  );
  const preview = () => app.call('imports.preview', { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', settings: { mapping: ['ref', 'title', 'field:liee'] } });
  const individual = await preview();
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const team = { owner: await preview() } as World['team'];
  await member(app, owner.id, 'Lou', [...IMPORTER, ALL]);
  team.Lou = await preview();
  await member(app, owner.id, 'Pia', [...IMPORTER, { grant: READ, scope: { kind: 'project', projectId: p.id } }]);
  team.Pia = await preview();
  const ivo = await member(app, owner.id, 'Ivo', [...IMPORTER, readObject(lue.id), readObject(homonymeLu.id), readObject(decisionLue.id)]);
  for (const x of Object.values(h)) await expect(app.call('items.get', { id: x.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(app.call('items.get', { id: homonymeLu.id })).resolves.toMatchObject({ id: homonymeLu.id });
  const seen = await preview();
  const filteredAgain = accessService(app.requireSession()).filterResult('imports.preview', seen, profileOf(app)) as ImportPreview;
  // Contre-épreuve : le propriétaire supprime les objets illisibles ; Ivo reprévisualise le même fichier.
  await app.call('access.selectAccount', { accountId: owner.id });
  for (const x of Object.values(h)) await app.call('items.delete', { id: x.id, rev: x.rev });
  await app.call('access.selectAccount', { accountId: ivo.id });
  const without = await preview();
  return {
    env,
    app,
    projectId: p.id,
    hidden: Object.values(h),
    refs: { parRef: h.parRef.ref, parRefSansTitre: h.parRefSansTitre.ref, decision: h.decision.ref },
    individual,
    team,
    seen,
    filteredAgain,
    without,
  };
}

describe('imports.preview, compte partiel : la réponse ne dépend que des objets lus (SEC-1)', () => {
  let w: World;
  beforeAll(async () => {
    w = await buildWorld();
  }, 120_000);
  afterAll(() => w?.env.cleanup());
  const row = (p: ImportPreview, i: number) => p.rows[i]!;

  it('non-régression : administrateur, lecteur de tout l’espace et lecteur du projet ≡ mode individuel (empreinte comprise)', () => {
    expect(w.individual.rows).toHaveLength(14);
    expect(w.team.owner).toEqual(w.individual);
    expect(w.team.Lou).toEqual(w.individual);
    expect(w.team.Pia).toEqual(w.individual);
    // Mode individuel : comportement du module (références absentes : création ; homonymes : ambiguïté).
    expect(w.individual.rows.map((r) => r.status)).toEqual(['update', 'create', 'unchanged', 'create', 'create', 'create', 'create', 'create', 'create', 'error', 'unchanged', 'error', 'unchanged', 'create']);
  });

  it('aperçu entier (lignes, comptes, empreinte) ≡ contre-épreuve sans les objets cachés', () => {
    expect(w.seen).toEqual(w.without);
  });

  it('aucun identifiant, titre ni valeur d’un objet caché', () => {
    // « Homonyme mixte » est aussi le titre d'une action lue : seul l'identifiant de l'homonyme caché est cherché.
    expect(leaks(w.seen, [...w.hidden.flatMap((x) => [x.id, ...(x.title === 'Homonyme mixte' ? [] : [x.title])])])).toEqual([]);
  });

  it('(a/b, a’/b’, f) référence cachée ≡ référence inexistante : même erreur, même message, rien de proposé', () => {
    for (const [hidden, ref, absent, absentRef] of [
      [R.refCachee, w.refs.parRef, R.refInexistante, 'A-999'],
      [R.refCacheeSansTitre, w.refs.parRefSansTitre, R.refInexistanteSansTitre, 'A-998'],
      [R.autreTypeCache, w.refs.decision, R.autreTypeInexistant, 'D-999'],
    ] as const) {
      expect(row(w.seen, hidden).errors).toEqual([{ column: 'Référence', message: unread(ref) }]);
      expect(row(w.seen, absent).errors).toEqual([{ column: 'Référence', message: unread(absentRef) }]);
      expect(shape(row(w.seen, hidden), ref)).toEqual(shape(row(w.seen, absent), absentRef));
      expect(row(w.seen, hidden)).toMatchObject({ status: 'error', proposed: null, decision: null, allowed: [], match: null, warningDetails: [] });
    }
  });

  it('(c, d, d’) titres : rapprochement sur les seuls objets lus', () => {
    expect(shape(row(w.seen, R.titreCache))).toEqual(shape(row(w.seen, R.titreLibre)));
    expect(row(w.seen, R.titreCache).status).toBe('create');
    expect(row(w.seen, R.homonymeMixte).ambiguous).toEqual([]);
    expect(row(w.seen, R.homonymeMixte).match).toMatchObject({ title: 'Homonyme mixte', by: 'title' });
    expect(shape(row(w.seen, R.homonymeCache))).toEqual(shape(row(w.seen, R.titreLibre)));
  });

  it('(g) cellule d’un champ « référence » vers une décision cachée ≡ référence inexistante', () => {
    expect(shape(row(w.seen, R.champRefCache))).toEqual({ ...shape(row(w.seen, R.champRefInexistant)), errors: row(w.seen, R.champRefCache).errors });
    expect(row(w.seen, R.champRefCache).status).toBe('error');
    expect(row(w.seen, R.champRefCache).errors.map((e) => e.message.replace(/« [A-Z]-\d+ »/u, '«REF»'))).toEqual(
      row(w.seen, R.champRefInexistant).errors.map((e) => e.message.replace(/« [A-Z]-\d+ »/u, '«REF»')),
    );
  });

  it('références d’objets lus : rendu du module (rapprochement, autre type)', () => {
    expect(row(w.seen, R.refLue)).toEqual(row(w.individual, R.refLue));
    expect(row(w.seen, R.autreTypeLu)).toEqual(row(w.individual, R.autreTypeLu));
  });

  it('filtre S1 sans effet sur la réponse du module (empreinte comprise)', () => {
    expect(w.filteredAgain).toEqual(w.seen);
  });
});

/* ------------------------------------------------------------------ Exécution */

describe('imports.execute, compte partiel : référence cachée ≡ inexistante, rien créé ni modifié ; empreinte sans les objets cachés', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  async function setup() {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lue = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action lue' });
    const cachee = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action cachée', fields: { description: 'Texte caché' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const ivo = await member(app, owner.id, 'Ivo', [...IMPORTER, readObject(lue.id)]);
    const params = (name: string, content: string) => {
      const csv = join(env.root, `${name}.csv`);
      writeFileSync(csv, content);
      return { target: { projectId: p.id }, sourcePath: csv, typeKey: 'action', settings: { mapping: ['ref', 'title'] } };
    };
    const asOwner = async <T>(fn: () => Promise<T>): Promise<T> => {
      await app.call('access.selectAccount', { accountId: owner.id });
      try {
        return await fn();
      } finally {
        await app.call('access.selectAccount', { accountId: ivo.id });
      }
    };
    const state = () => asOwner(async () => (await app.call('items.list', { projectId: p.id })).map((i) => [i.id, i.rev, i.title]));
    return { app, p, lue, cachee, params, asOwner, state };
  }

  it('fichier d’une seule ligne : même refus pour une référence cachée et une référence inexistante ; rien d’écrit', async () => {
    const s = await setup();
    const before = await s.state();
    const run = async (ref: string) => {
      const params = s.params(ref, `Référence;Titre\n${ref};nouvelle ligne\n`);
      const pv = await s.app.call('imports.preview', params);
      return { preview: shape(pv.rows[0]!, ref), execute: await failure(s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint })) };
    };
    const surCachee = await run(s.cachee.ref);
    const surInexistante = await run('A-999');
    expect(surCachee.execute).toEqual({ code: 'VALIDATION', message: 'Aucune ligne à importer : toutes les lignes sont ignorées, inchangées ou en erreur.' });
    expect(surCachee).toEqual(surInexistante);
    expect(await s.state()).toEqual(before);
  }, 60_000);

  it('ligne lue et ligne à référence cachée : seule la ligne lue est écrite, l’objet caché est intact', async () => {
    const s = await setup();
    const params = s.params('mixte', `Référence;Titre\n${s.lue.ref};Action lue modifiée\n${s.cachee.ref};titre écrasé\n`);
    const pv = await s.app.call('imports.preview', params);
    expect(pv.rows.map((r) => r.status)).toEqual(['update', 'error']);
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    expect(batch.counts).toMatchObject({ created: 0, updated: 1 });
    const hidden = await s.asOwner(() => s.app.call('items.get', { id: s.cachee.id }));
    expect([hidden.rev, hidden.title, hidden.fields.description]).toEqual([s.cachee.rev, 'Action cachée', 'Texte caché']);
  }, 60_000);

  it('empreinte : une modification d’un objet caché entre l’aperçu et l’exécution ne change rien (plus de CONFLICT)', async () => {
    const s = await setup();
    const params = s.params('anodin', `Référence;Titre\n;nouvelle action\n`);
    const pv = await s.app.call('imports.preview', params);
    await s.asOwner(() => s.app.call('items.update', { id: s.cachee.id, rev: s.cachee.rev, title: 'Action cachée renommée' }));
    const batch = await s.app.call('imports.execute', { ...params, fingerprint: pv.fingerprint });
    expect(batch.counts).toMatchObject({ created: 1 });
  }, 60_000);
});
