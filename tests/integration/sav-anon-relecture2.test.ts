/**
 * Chantier SAV-ANON-COURRIELS — seconde relecture indépendante de l'intégration D-260 (« à corriger »), constats corrigés
 * dans `backup/anonymize.ts`. Décision de l'orchestrateur, en attendant le propriétaire (le plus strict) :
 * 1. le titre d'une partie prenante est remplacé **partout**, quelle que soit sa forme (un mot, particule, virgule,
 *    minuscules, parenthèses), sous le même pseudonyme dans toutes ses positions : événements qui le recopient sous un autre
 *    genre (étiquette, carte du tableau, affectation) et paramètres d'une opération du journal reçue par le point ;
 * 2. un nombre servant de libellé n'abîme pas une date : mois abrégé, mm/aaaa, aaaa/aaaa, trimestre, espaces multiples ;
 * 3. mineurs : JSON précédé d'un préfixe ou sur plusieurs lignes, chaîne JSON faite d'un nombre, montants, port sans « :// ».
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { methodeEssai } from '../fixtures/bao12/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { PSEUDONYM, anonymizerOver, dump, expectAbsent, openSpace, type Space } from './sav-anon-commun';

interface Doc {
  methods: never[];
  projects: never[];
  links: never[];
  items: { id: string; typeKey: string; title: string; fields: Record<string, unknown> }[];
  proposals: never[];
  events: { entityKind: string; entityId: string; action: string; data: Record<string, unknown> | null; changes: { field: string; before: unknown; after: unknown }[] }[];
  tables: { name: string; columns: string[]; rows: Record<string, unknown>[] }[];
}

/** Méthode d'essai avec un tableau des parties prenantes (la carte d'une partie prenante se range dans une colonne). */
function methode() {
  const def = methodeEssai();
  const kanban = def.views.find((v) => v.kind === 'kanban')!;
  def.views.push({ ...structuredClone(kanban), key: 'parties', label: 'Parties prenantes', typeKeys: ['partie_prenante'] } as never);
  // … et la charge : une personne s'affecte à une partie prenante (événement d'affectation, qui recopie le titre).
  def.objectTypes.find((t) => t.key === 'partie_prenante')!.fields.push({ key: 'charge', label: 'Charge', type: 'number' } as never, { key: 'fin', label: 'Fin', type: 'date' } as never);
  (def.modules as Record<string, unknown>).finance = { workload: { types: [{ typeKey: 'partie_prenante', loadField: 'charge', resourceField: 'personne', endField: 'fin' }], period: 'week', unit: 'j' } };
  return def;
}

/** Titres sans la forme « deux à quatre mots à majuscule » : un mot, parenthèses, particule, virgule, minuscules. */
const TITRES = ['Durand', 'Durand (riverain)', 'Jean de La Fontaine', 'Dupont, Jean', 'jean dupont'];

describe('1 — titre d’une partie prenante : remplacé partout, quelle que soit sa forme', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  async function espace() {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    await app.call('methods.importDefinition', { definition: methode() });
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

  it('étiquette, carte du tableau, affectation, autre élément : le titre recopié par un événement d’un autre genre ne reste pas en clair', async () => {
    const { app, projectId, exported } = await espace();
    const label = (await app.call('label.create', { projectId, name: 'À rencontrer', color: 'bleu' })).labels[0]!;
    const [col] = (await app.call('board.createColumns', { projectId, viewKey: 'parties', columns: [{ label: 'À voir', rank: '00000001V' }] })).columns;
    const personId = (await app.call('people.add', { name: 'Agent Affecté' })).people[0]!.id;
    const ids: string[] = [];
    for (const title of TITRES) {
      const item = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title, fields: {} });
      ids.push(item.id);
      await app.call('label.attach', { itemId: item.id, labelId: label.id });
      await app.call('board.placeCard', { itemId: item.id, viewKey: 'parties', columnId: col!.id });
      await app.call('resources.assign', { projectId, itemId: item.id, parts: [{ personId, percent: 50 }] });
    }
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Appeler Durand, puis Jean de La Fontaine', fields: {} });

    const kinds = ['board', 'label', 'resource_assignment'];
    const copies = (doc: Doc, id: string) => doc.events.filter((e) => kinds.includes(e.entityKind) && e.entityId === id);
    const clear = await exported(false);
    // Témoin : l'export complet porte bien le titre dans un événement de chacun des trois genres.
    ids.forEach((id, n) => {
      const found = copies(clear.doc, id);
      expect(found.map((e) => e.entityKind).sort(), TITRES[n]).toEqual(kinds);
      for (const e of found) expect(e.data!.title).toBe(TITRES[n]);
    });

    const { raw, doc } = await exported(true);
    // (« Riverains » est écrit dans la méthode d'essai : seul le titre entre parenthèses est cherché.)
    expectAbsent(raw, ['Durand', '(riverain)', 'Fontaine', 'Dupont', 'jean dupont']);
    ids.forEach((id, n) => {
      const title = doc.items.find((i) => i.id === id)!.title;
      expect(title, TITRES[n]).toMatch(PSEUDONYM);
      const found = copies(doc, id);
      expect(found.length).toBe(3);
      // Même pseudonyme dans toutes les positions.
      for (const e of found) expect(e.data!.title, `${TITRES[n]} — ${e.entityKind}`).toBe(title);
    });
    expect(doc.items.find((i) => i.id === action.id)!.title).toMatch(/^Appeler Personne \d+, puis Personne \d+$/);

    // Opération du journal reçue par le point (`applied`, `refused`) : ses paramètres sont gardés, le titre y est remplacé.
    const c = clear.doc;
    for (const state of ['applied', 'refused']) {
      const ops = TITRES.map((title, n) => ({ id: newId(), method: 'items.update', state, params: JSON.stringify({ id: ids[n], title, overrides: { title }, note: `Renommer ${title}.` }) }));
      const a = anonymizerOver(app, [...c.tables, dump('sync_ops', ops)], { methods: c.methods, projects: c.projects, items: c.items as never, links: c.links, proposals: c.proposals, events: c.events as never });
      ops.forEach((op, n) => {
        const out = a.deep(a.row('sync_ops', op)) as { params: string };
        const params = JSON.parse(out.params) as { id: string; title: string; overrides: { title: string }; note: string };
        const title = doc.items.find((i) => i.id === ids[n])!.title;
        expect(params.title, `${state} — ${TITRES[n]}`).toBe(title);
        expect(params.overrides.title).toBe(title);
        expect(params.note).toBe(`Renommer ${title}.`);
        expect(params.id).toBe(ids[n]);
      });
    }
  }, 120_000);

  it('titre de groupe (« Presse », « Usagers ») : remplacé partout où il apparaît (conséquence acceptée)', async () => {
    const { app, projectId, exported } = await espace();
    const presse = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: 'Presse', fields: { attentes: 'La Presse attend un communiqué.' } });
    await app.call('items.update', { id: presse.id, rev: presse.rev, title: 'Usagers' });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer le dossier de Presse pour les Usagers', fields: {} });
    const { raw, doc } = await exported(true);
    expectAbsent(raw, ['Presse', 'Usagers']);
    expect(doc.items.find((i) => i.id === action.id)!.title).toMatch(/^Préparer le dossier de Personne \d+ pour les Personne \d+$/);
    expect(doc.items.find((i) => i.id === presse.id)!.fields.attentes).toMatch(/^La Personne \d+ attend un communiqué\.$/);
  }, 120_000);
});

describe('1 — titre en minuscules à côté d’un compte du même nom', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('titre écrit dans une autre casse que le nom d’un compte : remplacé lui aussi, dans l’élément et dans un événement d’un autre genre', () => {
    const def = methode();
    // Le compte actif (exportateur) est « Bernard » ; le créateur de l'espace est un autre compte.
    const titre = sp.creator.name.toLocaleUpperCase('fr') === sp.creator.name ? sp.creator.name.toLocaleLowerCase('fr') : sp.creator.name.toLocaleUpperCase('fr');
    expect(titre).not.toBe(sp.creator.name);
    const project = { id: newId(), methodKey: def.key, methodVersion: def.version, fields: {} };
    const item = { id: newId(), projectId: project.id, typeKey: 'partie_prenante', title: titre, fields: {}, origin: { kind: 'manual' } };
    const event = { id: newId(), entityKind: 'label', entityId: item.id, action: 'label.attached', actorName: 'Bernard', changes: [], data: { ref: 'PP-1', title: titre, summary: 'PP-1 : étiquette posée' } };
    const a = anonymizerOver(sp.app, [], { methods: [{ key: def.key, version: def.version, definition: def } as never], projects: [project as never], items: [item as never], events: [event as never] });
    expect(a.deep(item).title).toMatch(PSEUDONYM);
    expect(a.deep(event).data.title).toBe(a.deep(item).title);
    expect(a.text(`Voir ${titre} demain.`)).toBe(`Voir ${a.deep(item).title} demain.`);
  });
  it('titre fait d’un mot gardé (« 12 », « de ») : remplacé dans les positions de titre et dans l’événement d’un autre genre de l’élément ; le mot reste ailleurs', () => {
    const def = methode();
    const project = { id: newId(), methodKey: def.key, methodVersion: def.version, fields: {} };
    for (const titre of ['12', 'de']) {
      const item = { id: newId(), projectId: project.id, typeKey: 'partie_prenante', title: titre, fields: {}, origin: { kind: 'manual' } };
      const event = { id: newId(), entityKind: 'board', entityId: item.id, action: 'board.cardPlaced', actorName: 'Bernard', changes: [], data: { ref: 'PP-1', title: titre, summary: 'PP-1 placée dans « À voir »' } };
      const a = anonymizerOver(sp.app, [], { methods: [{ key: def.key, version: def.version, definition: def } as never], projects: [project as never], items: [item as never], events: [event as never] });
      expect(a.deep(item).title, titre).toMatch(PSEUDONYM);
      expect(a.deep(event).data.title).toBe(a.deep(item).title);
      expect(a.text(`Lot ${titre} du marché.`)).toBe(`Lot ${titre} du marché.`);
    }
  });
});

/** Connexion dont l'identifiant de connexion est `username` et le libellé `label` (relevés par l'export anonymisé). */
const connection = (username: string, label = 'Suivi du lot') => ({
  id: newId(),
  label,
  remote: JSON.stringify({ kind: 'webdav', url: 'https://nuage.exemple.test/dav/suivi.csv', auth: 'basic', username }),
  config: '{}',
  file_path: 'https://nuage.exemple.test/dav/suivi.csv',
  created_by: 'Bernard',
});

describe('2, 3 — nombre servant de libellé ou d’identifiant : dates, montants, JSON, port', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('2 — libellé `2026` : mois abrégé (avec ou sans point), mm/aaaa, aaaa/aaaa, trimestre, espaces multiples — la date reste entière', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('bernard.lot', '2026')])]);
    const p = a.text('2026');
    expect(p).toMatch(PSEUDONYM);
    const dates = [
      '19 nov. 2026',
      'Sept. 2026',
      'sept 2026',
      'janv. 2026',
      'févr. 2026',
      'fév 2026',
      'avr. 2026',
      'juil. 2026',
      'août 2026',
      'oct. 2026',
      'déc. 2026',
      'Dec 2026',
      'Livraison en 11/2026.',
      'Comité de 1/2026',
      'Année 2025/2026',
      'Exercice 2026/2027.',
      'T4 2026',
      'Bilan du T1 2026.',
      'mars  2026',
      'le 19 novembre   2026',
      'nov. 2026',
    ];
    for (const kept of dates) expect(a.text(kept), kept).toBe(kept);
    // Hors d'une date, le libellé reste remplacé : chemin d'une adresse, mot qui finit comme un mois, trimestre inconnu.
    expect(a.text('Voir /dav/11/2026/suivi.csv')).toBe(`Voir /dav/11/${p}/suivi.csv`);
    expect(a.text('Voir /dav/2025/2026/suivi.csv')).toBe(`Voir /dav/2025/${p}/suivi.csv`);
    expect(a.text('Lot 13/2026')).toBe(`Lot 13/${p}`);
    expect(a.text('Poste T5 2026')).toBe(`Poste T5 ${p}`);
    expect(a.text('Le compte Renov 2026 est relié.')).toBe(`Le compte Renov ${p} est relié.`);
    expect(a.text('Compte 2026 relié.')).toBe(`Compte ${p} relié.`);
  });

  it('3 — matricule `104233` : montants reconnus (décimales, €, HT, TTC, CHF, %) ; trois décimales : remplacé (limite écrite)', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    const p = a.text('104233');
    expect(p).toMatch(PSEUDONYM);
    for (const kept of ['Total : 104233,12', '104233 €', '104233 € HT', '104233 HT', '104233 TTC', '104233 CHF', 'CHF 104233', '104233 %', '104233%', '104233 USD']) {
      expect(a.text(kept), kept).toBe(kept);
    }
    // Limite : trois chiffres après la virgule peuvent être une liste (« 104233,125 ») : dans le doute, remplacé.
    expect(a.text('104233,125')).toBe(`${p},125`);
    expect(a.text('Agent 104233 HTTP')).toBe(`Agent ${p} HTTP`);
  });

  it('3 — JSON précédé d’un préfixe, ou une ligne par objet : le nombre nu reste un nombre, la chaîne est remplacée', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    const p = a.text('104233');
    expect(a.text('Réponse : {"size":104233}')).toBe('Réponse : {"size":104233}');
    const out = a.text('Réponse : {"size":104233,"id":"104233","sizes":[104233]} pour 104233.');
    expect(out).toBe(`Réponse : {"size":104233,"id":"${p}","sizes":[104233]} pour ${p}.`);
    expect(JSON.parse(out.slice('Réponse : '.length, out.indexOf(' pour ')))).toEqual({ size: 104233, id: p, sizes: [104233] });
    const lines = a.text('{"size":104233}\n{"id":"104233","n":104233}\n[{"n":104233}]');
    expect(lines.split('\n').map((l) => JSON.parse(l) as unknown)).toEqual([{ size: 104233 }, { id: p, n: 104233 }, [{ n: 104233 }]]);
    // JSON écrit sur plusieurs lignes (indenté) : constat, déjà lu comme un JSON.
    const pretty = JSON.stringify({ size: 104233, who: '104233' }, null, 2);
    expect(JSON.parse(a.text(pretty))).toEqual({ size: 104233, who: p });
    // Hors d'un objet JSON, le texte libre garde sa règle (une liste de nombres entre crochets n'est pas un JSON reconnu).
    expect(a.text('Matricules [104233] et {104233}')).toBe(`Matricules [${p}] et {${p}}`);
  });

  it('3 — chaîne d’un JSON faite d’un nombre : remplacée seulement si elle est exactement l’identifiant relevé (valeur ou clé)', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('3100', '2026')])]);
    const p = a.text('2026');
    const q = a.text('3100');
    // Limite écrite au guide : une chaîne exactement égale à l'identifiant est remplacée, même si elle dit une année.
    expect(JSON.parse(a.text('{"annee":"2026","an":2026,"cp":"03100","code":"12026","ville":"3100"}'))).toEqual({ annee: p, an: 2026, cp: '03100', code: '12026', ville: q });
    expect(JSON.parse(a.text('{"2026":1,"12026":2,"03100":3}'))).toEqual({ [p]: 1, '12026': 2, '03100': 3 });
    expect(JSON.parse(a.text('{"date":"19 nov. 2026","prix":"2026 € HT"}'))).toEqual({ date: '19 nov. 2026', prix: '2026 € HT' });
  });

  it('3 — port d’un hôte écrit sans « :// » (« smtp.ville.fr:1430 », « localhost:1430 ») : jamais remplacé', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('1430')])]);
    const p = a.text('1430');
    expect(p).toMatch(PSEUDONYM);
    for (const kept of ['smtp.ville.fr:1430', 'Serveur smtp.ville.fr:1430 ouvert.', 'localhost:1430', 'sur 192.168.1.10:1430/', '{"host":"smtp.ville.fr:1430"}']) expect(a.text(kept), kept).toBe(kept);
    expect(a.text('Compte : 1430')).toBe(`Compte : ${p}`);
    expect(a.text('Compte:1430')).toBe(`Compte:${p}`);
    expect(a.text('jean.dupont:1430@nuage.exemple.test')).not.toContain('1430');
  });

  it('3 — deux JSON rangés l’un dans l’autre, lus tour à tour : même résultat (cache des chaînes, coût seulement)', () => {
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection('104233')])]);
    const p = a.text('104233');
    const stored = JSON.stringify({ a: JSON.stringify({ n: 104233, who: '104233' }), b: '104233', c: 104233, d: JSON.stringify({ who: 'x 104233' }) });
    const out = JSON.parse(a.text(stored)) as { a: string; b: string; c: number; d: string };
    expect(JSON.parse(out.a)).toEqual({ n: 104233, who: p });
    expect(out.b).toBe(p);
    expect(out.c).toBe(104233);
    expect(JSON.parse(out.d)).toEqual({ who: `x ${p}` });
  });
});
