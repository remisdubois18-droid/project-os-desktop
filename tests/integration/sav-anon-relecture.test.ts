/**
 * Chantier SAV-ANON-COURRIELS — relecture indépendante de l'intégration D-260 (« à corriger »), constats corrigés dans
 * `backup/anonymize.ts` :
 * 1. un identifiant ou un libellé fait d'un nombre de quatre chiffres ou plus est remplacé partout, mais jamais dans un JSON
 *    rangé en texte hors d'une chaîne (le JSON se relit), ni dans une date, un montant ou le port d'une adresse ;
 * 2. titre d'une partie prenante écrit dans une proposition (toute source, en attente ou refusée) et dans ses événements ;
 * 3. un titre de partie prenante est remplacé partout, quelle que soit sa forme (règle de la seconde relecture, voir
 *    `sav-anon-relecture2.test.ts` ; la restriction « forme d'un nom de personne » de la première relecture est retirée) ;
 * 4. mineurs : personne citée dans le titre (borne de mot), opérations du journal restées sur le poste (`pending` comprise),
 *    port d'une adresse, nom entre guillemets doublement échappés (limite constatée) ;
 * 5. GANTT-LIENS : auteur (`createdBy`) gardé par l'événement d'un lien remplacé.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { WITHHELD_SYNC_STATES } from '../../src/backend/modules/backup/anonymize';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { newId } from '../../src/core/domain/ids';
import { methodeEssai } from '../fixtures/bao12/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { PSEUDONYM, anonymizerOver, dump, expectAbsent, openSpace, type Space } from './sav-anon-commun';

interface Doc {
  items: { id: string; typeKey: string; title: string; fields: Record<string, unknown> }[];
  proposals: { id: string; status: string; sourceKind: string; payload: { title: string }; expected: { title?: string } | null }[];
  events: { entityKind: string; entityId: string; action: string; data: Record<string, unknown> | null; changes: { field: string; before: unknown; after: unknown }[] }[];
}

/** Connexion dont l'identifiant de connexion est `username` (relevé par l'export anonymisé). */
const connection = (username: string, label = 'Suivi du lot', url = 'https://nuage.exemple.test/dav/suivi.csv') => ({
  id: newId(),
  label,
  remote: JSON.stringify({ kind: 'webdav', url, auth: 'basic', username }),
  config: '{}',
  file_path: url,
  created_by: 'Bernard',
});

describe('1 — nombre servant d’identifiant ou de libellé : JSON rangé en texte, date, montant', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('matricule `104233` : le même nombre nu d’un JSON rangé en texte reste un nombre, le JSON se relit ; dans une chaîne, il est remplacé', () => {
    const sync = { id: newId(), details: JSON.stringify({ size: 104233, sizes: [104233, 7], note: 'Compte 104233 relié.', id: '104233' }) };
    const report = { id: newId(), budget: '{"total": 104233, "lignes": [{"montant":104233.5}]}' };
    const op = { id: newId(), state: 'applied', params: JSON.stringify({ quantity: 104233, inner: JSON.stringify({ size: 104233, who: '104233' }) }) };
    const analysis = { id: newId(), data: '[104233,"104233"]' };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')]), dump('connector_syncs', [sync]), dump('progress_reports', [report]), dump('sync_ops', [op]), dump('analyses', [analysis])]);
    const p = a.text('104233');
    expect(p).toMatch(PSEUDONYM);
    expect(JSON.parse(a.deep(sync).details)).toEqual({ size: 104233, sizes: [104233, 7], note: `Compte ${p} relié.`, id: p });
    expect(JSON.parse(a.deep(report).budget)).toEqual({ total: 104233, lignes: [{ montant: 104233.5 }] });
    const params = JSON.parse(a.deep(op).params) as { quantity: number; inner: string };
    expect(params.quantity).toBe(104233);
    // JSON rangé dans une chaîne d'un JSON : même règle, de l'intérieur.
    expect(JSON.parse(params.inner)).toEqual({ size: 104233, who: p });
    expect(JSON.parse(a.deep(analysis).data)).toEqual([104233, p]);
  });

  it('matricule seul ou cité dans un texte libre : encore remplacé', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    expect(a.text('104233')).toMatch(PSEUDONYM);
    expect(a.text('Le compte 104233 est ouvert, voir /dav/files/104233/suivi.csv.')).toMatch(/^Le compte Personne (\d+) est ouvert, voir \/dav\/files\/Personne \1\/suivi\.csv\.$/);
    expect(a.text('Matricules : 104233, 104234.')).toMatch(/^Matricules : Personne \d+, 104234\.$/);
    expect(a.text('matricule=104233;service=12')).toMatch(/^matricule=Personne \d+;service=12$/);
  });

  it('libellé `2026` : une date et un montant restent ; le libellé seul est remplacé', () => {
    const report = { id: newId(), budget: JSON.stringify({ date: '19/11/2026', annee: 2026, libelle: '2026', note: 'Compte 2026 relié le 19/11/2026.' }) };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('bernard.lot', '2026')]), dump('progress_reports', [report])]);
    const p = a.text('2026');
    expect(p).toMatch(PSEUDONYM);
    expect(JSON.parse(a.deep(report).budget)).toEqual({ date: '19/11/2026', annee: 2026, libelle: p, note: `Compte ${p} relié le 19/11/2026.` });
    for (const kept of ['Réunion du 19/11/2026.', 'Le 19.11.2026 à 9 h.', '2026/11/19', 'Le 19 novembre 2026.', '1er août 2026', 'Coût : 2026 €', 'Coût : 2026,50', '2026.5 jours', '€ 2026', '2026 k€', '2026 euros']) {
      expect(a.text(kept), kept).toBe(kept);
    }
    expect(a.text('Compte 2026 relié.')).toBe(`Compte ${p} relié.`);
  });

  it('nom entre guillemets fait d’un nombre (« "2024" <adresse> ») : le nombre nu d’un JSON et une date restent', () => {
    const note = { id: newId(), body: 'Reçu de "2024" <compte.2024@exemple.test> hier.' };
    const sync = { id: newId(), details: '{"year":2024,"when":"01/02/2024"}' };
    const a = anonymizerOver(sp.app, [dump('notes_libres', [note]), dump('connector_syncs', [sync])]);
    expect(a.deep(note).body).toMatch(/^Reçu de "Personne (\d+)" <personne-\1@anonyme\.invalid> hier\.$/);
    expect(JSON.parse(a.deep(sync).details)).toEqual({ year: 2024, when: '01/02/2024' });
  });

  it('port d’une adresse : jamais remplacé, que l’identifiant soit gardé dans sa colonne (`443`) ou remplacé partout (`8080`)', () => {
    const short = connection('443', 'Suivi', 'https://nuage.exemple.test:443/dav/files/443/suivi.csv');
    const long = connection('8080', 'Suivi', 'https://nuage.exemple.test:8080/dav/files/8080/suivi.csv');
    for (const row of [short, long]) {
      const a = anonymizerOver(sp.app, [dump('connector_connections', [row])]);
      const out = a.deep(row);
      const remote = JSON.parse(out.remote) as { username: string; url: string };
      const port = /:(\d+)\//.exec(row.file_path)![1]!;
      expect(remote.username).toMatch(PSEUDONYM);
      expect(remote.url, row.file_path).toBe(`https://nuage.exemple.test:${port}/dav/files/${remote.username}/suivi.csv`);
      expect(out.file_path).toBe(remote.url);
    }
  });

  it('nom entre guillemets doublement échappés (JSON rangé dans une chaîne d’un JSON) : remplacé ; limite constatée à trois niveaux — l’adresse est remplacée, le JSON se relit, le nom reste', () => {
    const inner = JSON.stringify({ note: 'Reçu de "Lambert, Zoé" <zoe@exemple.test> hier.' });
    const stored = JSON.stringify({ inner });
    expect(stored).toContain('\\\\\\"Lambert, Zoé\\\\\\" <zoe@exemple.test>');
    const sync = { id: newId(), details: stored };
    const a = anonymizerOver(sp.app, [dump('connector_syncs', [sync])]);
    const out = a.deep(sync).details;
    const relu = JSON.parse((JSON.parse(out) as { inner: string }).inner) as { note: string };
    expectAbsent(out, ['zoe@exemple.test']);
    expect(relu.note).toMatch(/<personne-\d+@anonyme\.invalid> hier\.$/);
    // Constat : à deux niveaux, le nom est relevé de l'intérieur et remplacé.
    expect(relu.note).toMatch(/^Reçu de "Personne \d+" </);
    // Limite (écrite au guide 02) : à trois niveaux, l'adresse est remplacée et le JSON se relit, mais le nom reste.
    const deeper = { id: newId(), details: JSON.stringify({ outer: JSON.stringify({ inner: JSON.stringify({ note: 'Reçu de "Morel, Paul" <paul@exemple.test> hier.' }) }) }) };
    const b = anonymizerOver(sp.app, [dump('connector_syncs', [deeper])]);
    const third = JSON.parse((JSON.parse((JSON.parse(b.deep(deeper).details) as { outer: string }).outer) as { inner: string }).inner) as { note: string };
    expect(third.note).toMatch(/^Reçu de "Morel, Paul" <personne-\d+@anonyme\.invalid> hier\.$/);
  });
});

describe('4 — journal local des opérations : paramètres des opérations restées sur ce poste', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('`interrupted`, `pending`, `local`, `open` : paramètres retirés ; `applied` et `refused` (reçues par le point) : gardés', () => {
    const a = anonymizerOver(sp.app, []);
    const params = '{"amount":457.25}';
    for (const state of ['interrupted', 'pending', 'local', 'open']) {
      expect(WITHHELD_SYNC_STATES.has(state), state).toBe(true);
      expect(a.row('sync_ops', { id: newId(), method: 'resources.setRate', state, params }), state).toMatchObject({ state, params: null, method: 'resources.setRate' });
    }
    for (const state of ['applied', 'refused']) expect(a.row('sync_ops', { id: newId(), method: 'items.create', state, params }).params, state).toBe(params);
  });
});

describe('2, 3, 4 — parties prenantes : propositions, titres de groupe, personne citée dans le titre', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  async function espace() {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await app.call('methods.importDefinition', { definition: methodeEssai() });
    const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'test.parties' })).id;
    let n = 0;
    const exported = async (anonymize: boolean): Promise<{ raw: string; doc: Doc }> => {
      const dest = join(env.root, `export-${(n += 1)}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      return { raw, doc: JSON.parse(raw) as Doc };
    };
    return { app, projectId, exported };
  }

  it('2 — proposition d’une partie prenante (réunion, import, IA, courriel ; en attente ou refusée) : le titre et son événement ne restent pas en clair', async () => {
    const { app, projectId, exported } = await espace();
    const names = { meeting: 'Octave Lemarchand', import: 'Solange Petitbois', ai: 'Firmin Castelnau', mail: 'Augustin Vernouillet' };
    const ids: Record<string, string> = {};
    for (const [sourceKind, title] of Object.entries(names)) {
      ids[sourceKind] = (await app.call('proposals.create', { projectId, sourceKind, targetTypeKey: 'partie_prenante', payload: { title } })).id;
    }
    await app.call('proposals.reject', { id: ids.import!, note: 'Doublon.' });
    await app.call('proposals.reject', { id: ids.mail! });
    // Témoin d'un autre type : le titre d'une proposition d'action n'est pas un nom.
    const action = await app.call('proposals.create', { projectId, sourceKind: 'meeting', targetTypeKey: 'action', payload: { title: 'Rédiger la convention' } });

    const clear = await exported(false);
    for (const title of Object.values(names)) expect(clear.raw).toContain(title);
    const { raw, doc } = await exported(true);
    expectAbsent(raw, [...Object.values(names), 'Lemarchand', 'Petitbois', 'Castelnau', 'Vernouillet']);
    const proposals = doc.proposals.filter((p) => Object.values(ids).includes(p.id));
    expect(proposals.map((p) => p.status).sort()).toEqual(['pending', 'pending', 'rejected', 'rejected']);
    for (const p of proposals) expect(p.payload.title, p.sourceKind).toMatch(PSEUDONYM);
    const created = doc.events.filter((e) => e.entityKind === 'proposal' && e.action === 'created' && Object.values(ids).includes(e.entityId));
    expect(created.length).toBe(4);
    for (const e of created) expect(e.data!.title).toMatch(PSEUDONYM);
    expect(doc.proposals.find((p) => p.id === action.id)!.payload.title).toBe('Rédiger la convention');
  });

  it('2 — proposition de renommer une partie prenante : nouveau titre et titre attendu, même sans la forme d’un nom', async () => {
    const { app, projectId, exported } = await espace();
    const item = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Lemarchand', fields: {} });
    const p = await app.call('proposals.create', { projectId, sourceKind: 'meeting', kind: 'update', itemId: item.id, baseRev: item.rev, payload: { title: 'Lemarchand (O.)' } });
    const { raw, doc } = await exported(true);
    expectAbsent(raw, ['Lemarchand']);
    const out = doc.proposals.find((x) => x.id === p.id)!;
    expect(out.payload.title).toMatch(PSEUDONYM);
    expect(out.expected?.title).toMatch(PSEUDONYM);
  });

  it('3 — titre de groupe (« Presse », « Direction ») : remplacé partout où il est écrit, sous le même pseudonyme (seconde relecture : le plus strict)', async () => {
    const { app, projectId, exported } = await espace();
    const presse = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Presse', fields: { attentes: 'La Presse attend un communiqué.' } });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Direction', fields: {} });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer le dossier de Presse pour la Direction', fields: {} });
    await app.call('items.update', { id: presse.id, rev: presse.rev, title: 'Usagers' });
    const proposal = await app.call('proposals.create', { projectId, sourceKind: 'meeting', targetTypeKey: 'partie_prenante', payload: { title: 'Presse' } });

    const { doc } = await exported(true);
    const stakeholders = doc.items.filter((i) => i.typeKey === 'partie_prenante');
    expect(stakeholders.length).toBe(2);
    for (const i of stakeholders) expect(i.title).toMatch(PSEUDONYM);
    // Historique de l'élément : titre de la création, titres avant et après le renommage.
    const history = doc.events.filter((e) => e.entityKind === 'item' && e.entityId === presse.id);
    const titles = history.flatMap((e) => [e.data?.title, ...e.changes.filter((c) => c.field === 'title').flatMap((c) => [c.before, c.after])]).filter((t) => t !== undefined && t !== null);
    expect(titles.length).toBeGreaterThanOrEqual(3);
    for (const t of titles) expect(t).toMatch(PSEUDONYM);
    // Le même titre porte le même pseudonyme dans toutes ses positions (proposition comprise)…
    const pseudo = history.find((e) => e.action === 'created')!.data!.title as string;
    expect(doc.proposals.find((p) => p.id === proposal.id)!.payload.title).toBe(pseudo);
    expect(doc.events.find((e) => e.entityKind === 'proposal' && e.entityId === proposal.id && e.action === 'created')!.data!.title).toMatch(PSEUDONYM);
    // … et ailleurs aussi (conséquence acceptée, écrite au guide 02) : titre d'un autre élément, texte d'un champ.
    expect(doc.items.find((i) => i.id === action.id)!.title).toMatch(new RegExp(`^Préparer le dossier de ${pseudo} pour la Personne \\d+$`));
    expect(doc.items.find((i) => i.id === presse.id)!.fields.attentes).toBe(`La ${pseudo} attend un communiqué.`);
  });

  it('3 — titre qui a la forme d’un nom de personne, ou nom connu de la liste des personnes : remplacé partout', async () => {
    const { app, projectId, exported } = await espace();
    await app.call('people.add', { name: 'Vernouillet' });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Octave Lemarchand', fields: {} });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Vernouillet', fields: {} });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Appeler Octave Lemarchand puis Vernouillet', fields: {} });
    const { raw, doc } = await exported(true);
    expectAbsent(raw, ['Lemarchand', 'Vernouillet']);
    expect(doc.items.find((i) => i.id === action.id)!.title).toMatch(/^Appeler Personne \d+ puis Personne \d+$/);
  });

  it('4 — personne citée dans le titre : borne de mot (« Martin » n’est pas dans « Martine Dubosc ») ; titre plus long que la personne : relevé entier, sous le même numéro', async () => {
    const { app, projectId, exported } = await espace();
    const fred = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Martine Dubosc', fields: { personne: 'Martin' } });
    const ines = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Inès Rochebrune', fields: { personne: 'Inès' } });
    const riveraine = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Claire Vasselin (riveraine)', fields: { personne: 'Claire Vasselin' } });
    const { raw, doc } = await exported(true);
    expectAbsent(raw, ['Martin', 'Dubosc', 'Rochebrune', 'Vasselin']);
    const item = (id: string) => doc.items.find((i) => i.id === id)!;
    expect(item(fred.id).title).toMatch(PSEUDONYM);
    expect(item(fred.id).fields.personne).toMatch(PSEUDONYM);
    expect(item(fred.id).title).not.toBe(item(fred.id).fields.personne);
    // Une seule personne citée, entre bornes de mot : le titre entier prend son numéro.
    expect(item(ines.id).title).toBe(item(ines.id).fields.personne);
    expect(item(riveraine.id).title).toBe(item(riveraine.id).fields.personne);
  });
});

describe('5 — GANTT-LIENS : auteur gardé par l’événement d’un lien remplacé', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  it('lien remplacé au rejeu (API réelle) : `createdBy` de l’événement « retiré » est le pseudonyme de son auteur', async () => {
    env = testEnv();
    const contexts = new Map<string, ModuleContext>();
    const modules: BackendModule[] = BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
    const app: BackendApp = env.makeApp({ settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: env.workspacesDir, defaultUserName: 'Profil', modules });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    const author = await app.call('access.createAccount', { name: 'Barnabé Lienard' });
    await app.call('access.assign', { accountId: author.id, roleId: admin.id, scope: { kind: 'workspace' } });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id as string;
    const aval = (await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Aval' })).id as string;
    const amont = (await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Amont' })).id as string;
    await app.call('access.selectAccount', { accountId: author.id });
    const link = await app.call('links.create', { projectId: alpha, fromId: aval, toId: amont, kind: 'depends_on' });
    await app.call('access.selectAccount', { accountId: camille.id });
    // Pose rejouée d'un autre poste, plus petit identifiant, heure d'avant : elle remplace le lien d'ici.
    const replayed = await contexts.get('sync')!.capture.replay({
      id: 'op-relecture-1',
      method: 'links.create',
      params: { projectId: alpha, fromId: aval, toId: amont, kind: 'depends_on' },
      createdIds: ['00000000-0000-7000-8000-000000000001'],
      accountId: camille.id,
      accountName: camille.name,
      at: '2020-01-01T00:00:00.000Z',
      source: 'received',
    });
    expect(replayed).toMatchObject({ ok: true });
    const read = async (anonymize: boolean) => {
      const dest = join(env.root, `export-${anonymize ? 'anonyme' : 'clair'}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const raw = readFileSync(dest, 'utf8');
      const doc = JSON.parse(raw) as Doc;
      return { raw, superseded: doc.events.filter((e) => e.entityKind === 'link' && e.entityId === link.id && e.action === 'deleted' && e.data?.superseded === true) };
    };
    const clear = await read(false);
    expect(clear.superseded.map((e) => e.data!.createdBy)).toEqual(['Barnabé Lienard']);
    const anon = await read(true);
    expect(anon.superseded.length).toBe(1);
    expect(anon.superseded[0]!.data!.createdBy).toMatch(PSEUDONYM);
    expectAbsent(anon.raw, ['Barnabé', 'Lienard']);
  }, 120_000);

  it('auteur que l’espace ne connaît plus (lien venu d’ailleurs, écrit nulle part ailleurs) : relevé dans l’événement du lien', async () => {
    const sp = await openSpace();
    env = sp.env;
    const event = { id: newId(), entityKind: 'link', entityId: newId(), action: 'deleted', actorName: 'Bernard', changes: [], data: { fromId: newId(), toId: newId(), kind: 'depends_on', superseded: true, replacedBy: null, createdAt: '2026-11-01T08:00:00.000Z', createdBy: 'Odile Ancienne' } };
    const a = anonymizerOver(sp.app, [], { events: [event as never] });
    const out = a.deep(event);
    expect(out.data.createdBy).toMatch(PSEUDONYM);
    expect(out.data.kind).toBe('depends_on');
    expect(a.text('Lien posé par Odile Ancienne.')).toBe(`Lien posé par ${out.data.createdBy}.`);
  }, 120_000);
});
