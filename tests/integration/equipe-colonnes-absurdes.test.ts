/**
 * Une valeur absurde dans chaque colonne échangée (D-532, D-542), écrite par un membre dont le programme a été modifié : tous les ordinateurs en
 * tirent la même chose, et aucun ne perd la lecture du projet, son ouverture ni sa sauvegarde. Les colonnes viennent du catalogue : une colonne
 * ajoutée plus tard s'éprouve seule. À chaque passage, quelques valeurs ; toutes, à la main : `EQUIPE_ABSURDES=tout npx vitest run …`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { PosError } from '../../src/core/contracts/errors';
import { TEAM_LIMITS, type TeamProjectScope, type TeamRow } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { REQUEST_SLOTS, starterForm } from '../../src/core/forms';
import { fromTemplate } from '../../src/core/surveys';
import type { ExchangedTable } from '../../src/backend/modules/team/changes/catalog';
import { sha256 } from '../../src/backend/util/hash';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { faireGeste, GESTES_DE_TEMPS, GESTES_DU_PROJET, preparerTemps } from '../helpers/gestes-equipe';
import { hasard } from '../helpers/hasard';
import { echanger, fermerPostes, memeEtat, partage, postes, suivre, type Envoi, type Poste } from '../helpers/postes';
import { READ_METHODS } from './f3b-lectures';

afterEach(fermerPostes);
type V = string | number | null;
type Ligne = Record<string, V>;
const QUAND = '2027-01-01T00:00:00.000Z';

/** Ce qu'aucune saisie ne donne, quelle que soit la colonne. */
const ABSURDES: readonly (readonly [string, V])[] = [
  ['vide', ''],
  ['nul', null],
  ['espaces et caractère nul', ' \u0000\u202e '],
  ['très long', 'é'.repeat(TEAM_LIMITS.cellChars)],
  ['chemin qui sort', '../../../ailleurs.bat'],
  ['chemin réservé', 'project-os.db'],
  ['date fausse', '2027-02-31T99:99:99.999Z'],
  ['JSON d’une autre forme', '[null,{"a":[]},1e999]'],
  ['JSON coupé', '{"a":'],
  ['JSON d’un autre sens', '{"kind":7,"person":{},"absences":[1],"sections":3,"__proto__":{"x":1}}'],
  ['texte pour un nombre', '12'],
  ['nombre négatif', -1],
  ['nombre immense', Number.MAX_SAFE_INTEGER],
  ['nombre à virgule', 0.1],
  ['nom d’un autre', 'Ana'],
  ['identifiant inconnu', newId()],
];

/** Contenu des fichiers cités par ces lignes : un octet, la taille qu'elles annoncent. */
const FICHIER = 'x';
/** Celles de chaque passage : une par famille de colonnes. */
const PAR_DEFAUT = new Set(['vide', 'chemin qui sort', 'JSON d’un autre sens', 'nombre à virgule']);

/** Ce que les règles de la base ne disent pas : une table neuve dont l'application relit les colonnes ajoute ici sa ligne. */
const PRECISIONS: Readonly<Record<string, (v: Ligne) => Ligne>> = {
  board_card_covers: () => ({ color: 'bleu' }),
  board_card_templates: () => ({ fields: '{}' }),
  board_extra: () => ({ type_keys: '[]' }),
  card_files: (v) => ({ file_name: 'x.txt', relative_path: `files/cards/${v.item_id}/${v.id}-x.txt` }),
  document_details: (v) => ({ working_path: `files/documents/${v.document_id}/x.docx` }),
  document_versions: (v) => ({ file_name: 'v1-x.docx', relative_path: `files/documents/${v.document_id}/versions/v1-x.docx`, bindings: '[]', reference_values: null, report: null }),
  form_defs: () => ({ definition: JSON.stringify(starterForm({ kind: 'item', typeKey: 'action' }, REQUEST_SLOTS)), removed_at: null }),
  import_batches: () => ({ settings: '{}', counts: '{}' }),
  import_mappings: () => ({ entries: '[]', value_mappings: '{}' }),
  meeting_attachments: (v) => ({ file_name: 'x.txt', relative_path: `files/meetings/${v.meeting_id}/${v.id}-x.txt` }),
  milestone_decisions: () => ({ checks: '[]' }),
  proposals: () => ({ payload: '{}' }),
  project_migrations: () => ({ snapshot: '{}' }),
  survey_defs: () => {
    const { title, intro, info, questions } = fromTemplate('satisfaction');
    return { title, intro, info, questions: JSON.stringify(questions), layout: null, threshold: 5, results: null };
  },
  survey_responses: () => ({ answers: '{}' }),
};

/** Un lot bien formé de Bo, dont les lignes sont celles-ci. */
function forger(modele: Envoi, seq: number, rows: TeamRow[]): Envoi {
  const n = modele.header.seq + seq;
  // Rien reçu depuis le lot d'avant : `seen` et `teamSeen` ne disent que ce qui a avancé.
  return { header: { ...modele.header, seen: {}, teamSeen: {}, seq: n, previous: n === 1 ? null : 'b'.repeat(64), stamp: modele.header.stamp.replace(/^\d+/, (t) => String(Number(t) + seq).padStart(t.length, '0')) }, op: { ...modele.op, rows, files: [] }, sha256: sha256(newId()) };
}
const cle = (t: ExchangedTable, r: Ligne): (string | number)[] => t.key.map((c) => r[c] ?? '');
/**
 * Une ligne vraisemblable, pour une table que les gestes d'essai ne remplissent pas : ses références mènent à des lignes qui existent, ses mots sont
 * ceux que la base admet. `json` : ce que contient une colonne de données.
 */
function vraisemblable(p: Poste, t: ExchangedTable, projet: string, json = '[]'): TeamRow {
  const { sql } = p.s.db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", t.name)!;
  const admis = new Map([...sql.matchAll(/(\w+) IN \('([^']*)'/g)].map((m) => [m[1]!, m[2]!]));
  const donnees = new Set([...sql.matchAll(/json_valid\((\w+)\)/g)].map((m) => m[1]!));
  const v: Ligne = {};
  for (const c of t.columns) {
    // Un numéro d'événement voyage sous l'identifiant de l'événement.
    if (c === t.eventNumber) v[c] = p.s.db.get<{ id: string }>('SELECT id FROM events WHERE project_id = ?', projet)!.id;
    else if (t.numeric.has(c)) v[c] = 1;
    else if (admis.has(c)) v[c] = admis.get(c)!;
    else if (donnees.has(c)) v[c] = json;
    else if (c.endsWith('_at')) v[c] = QUAND;
    else if (/date|day|start|end/.test(c)) v[c] = '2027-01-01';
    else if (/sha256|checksum/.test(c)) v[c] = sha256(FICHIER);
    else v[c] = t.notNull.has(c) ? 'x' : null;
  }
  if (t.key.length === 1) v[t.key[0]!] = newId();
  for (const r of t.references) {
    const cible = p.s.db.get<Ligne>(`SELECT * FROM ${r.table} ORDER BY rowid DESC LIMIT 1`);
    r.from.forEach((c, i) => (v[c] = cible ? (cible[r.to[i]!] ?? null) : null));
  }
  if (t.columns.includes('project_id')) v.project_id = projet;
  Object.assign(v, PRECISIONS[t.name]?.(v));
  return { table: t.name, key: cle(t, v), kind: 'insert', cells: t.columns.map((column) => ({ column, value: v[column] ?? null })) };
}

/** Lectures de l'écran qu'on sait demander avec ces seuls identifiants. */
function lectures(p: Poste, projet: string): { methode: string; params: Record<string, string> }[] {
  const un = (sql: string): string => p.s.db.get<{ id: string }>(sql)?.id ?? newId();
  const ids = { projectId: projet, itemId: un("SELECT id FROM items WHERE type_key = 'action'"), meetingId: un('SELECT meeting_id AS id FROM meeting_details'), documentId: un("SELECT id FROM items WHERE type_key = 'document'") };
  const choix: Record<string, string>[] = [{}, { projectId: projet }, { projectId: projet, viewKey: 'kanban' }, { id: ids.itemId }, { itemId: ids.itemId }, { meetingId: ids.meetingId }, { documentId: ids.documentId }, { projectId: projet, itemId: ids.itemId }, { projectId: projet, from: '2027-01-01', to: '2027-01-31' }];
  return [...new Set([...READ_METHODS, 'team.review'])].flatMap((methode) => {
    const forme = API_PARAM_SCHEMAS[methode as keyof typeof API_PARAM_SCHEMAS];
    // Ce qui concerne l'ordinateur ou un service extérieur ne lit pas le projet ; « À vérifier » montre ce que les lots disent.
    if (!forme || (methode !== 'team.review' && /^(app|backup|workspace|providers?|team|connect|mail|assistant|extension|update)/i.test(methode))) return [];
    return choix.filter((params) => forme.safeParse(params).success).map((params) => ({ methode, params }));
  });
}
const demander = (p: Poste, { methode, params }: { methode: string; params: object }): Promise<unknown> => (p.app.call as (m: string, x: unknown) => Promise<unknown>)(methode, params);
/** Lectures en panne : une erreur interne, ou une lecture du projet entier qui marchait et ne marche plus. */
async function enPanne(p: Poste, a: ReturnType<typeof lectures>, marchaient: ReadonlySet<string>): Promise<string[]> {
  const out: string[] = [];
  for (const l of a) {
    const nom = `${l.methode} ${Object.keys(l.params).join('+')}`;
    await demander(p, l).catch((e: unknown) => {
      const interne = !PosError.is(e) || e.code === 'INTERNAL';
      const entier = marchaient.has(nom) && Object.keys(l.params).every((k) => k === 'projectId');
      if (interne || entier) out.push(`${p.nom}, ${nom} : ${(e as Error).message.slice(0, 200)}`);
    });
  }
  return out;
}

/** Un projet dont les temps, les visas et les affectations se partagent aussi. */
async function partageAvecTemps() {
  const liste = await postes('Ana', 'Bo', 'Cléo');
  const a = liste[0]!;
  const projet = await preparerTemps(a.app.call.bind(a.app) as Parameters<typeof preparerTemps>[0]);
  const scope = a.changes.shareProject(projet) as TeamProjectScope;
  suivre(liste.slice(1), scope);
  echanger(liste);
  return { postes: liste, scope: timeScopeOf(scope), projet };
}

/** Un projet rempli : chaque table de cette portée a une ligne au moins, si la base et l'application acceptent celle qu'on lui prête. */
async function projetRempli(portee: 'project' | 'time') {
  const { postes: liste, scope, projet } = portee === 'time' ? await partageAvecTemps() : await partage('Ana', 'Bo', 'Cléo');
  const [a, b, c] = liste as [Poste, Poste, Poste];
  const h = hasard(3);
  for (let i = 0; i < 3; i++) for (const g of portee === 'time' ? GESTES_DE_TEMPS : GESTES_DU_PROJET) if (!/supprimer|effacer|retirer|délier/.test(g[1])) await faireGeste(a, h, projet, g);
  const recus = a.envoyer();
  for (const p of [b, c]) p.recevoir(recus);
  if (portee === 'project') await b.app.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note de Bo' });
  else await b.app.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'month' });
  const siens = b.envoyer();
  const modele = siens.findLast((e) => e.header.scope.kind === portee)!;
  for (const p of [a, c]) p.recevoir(siens);
  let seq = 0;
  const envoyer = (rows: TeamRow[]): Envoi => forger(modele, (seq += 1), rows);
  const tables = a.changes.catalog.tables.filter((t) => t.scope === portee);
  const vide = (t: ExchangedTable): boolean => a.s.db.get(`SELECT 1 AS x FROM ${t.name}`) === undefined;
  for (const json of ['[]', '{}']) {
    for (const t of tables.filter(vide)) {
      const lot = envoyer([vraisemblable(a, t, projet, json)]);
      for (const p of [a, c]) p.recevoir([lot]);
    }
  }
  // Une table neuve se remplit seule, ou par `PRECISIONS`.
  expect(tables.filter(vide).map((t) => t.name)).toEqual([]);
  return { a, c, scope, projet, tables, envoyer };
}

describe.each([['du projet', 'project'], ['des temps', 'time']] as const)('une valeur absurde dans chaque colonne %s', (_, portee) => {
  it.each(ABSURDES.filter(([nom]) => process.env.EQUIPE_ABSURDES === 'tout' || PAR_DEFAUT.has(nom)))('%s : le même état partout ; le projet se lit, l’Espace de travail se rouvre et se sauvegarde', async (_nom, valeur) => {
    const { a, c, scope, projet, tables, envoyer } = await projetRempli(portee);
    const demandes = lectures(a, projet);
    const marchaient = new Set<string>();
    for (const l of demandes) await demander(a, l).then(() => marchaient.add(`${l.methode} ${Object.keys(l.params).join('+')}`), () => undefined);
    expect(marchaient.size).toBeGreaterThan(60);
    const reglages = a.s.db.all('SELECT * FROM team_ops').length;

    const lots = tables.flatMap((t) => {
      const la = a.s.db.get<Ligne>(`SELECT * FROM ${t.name} ORDER BY rowid DESC LIMIT 1`);
      return t.columns.flatMap((column) => {
        const neuve = vraisemblable(a, t, projet);
        const cells = neuve.cells.map((x) => (x.column === column ? { column, value: valeur } : x));
        const ajout: TeamRow = { ...neuve, key: cle(t, Object.fromEntries(cells.map((x) => [x.column, (x as { value: V }).value]))), cells };
        return [ajout, ...(la ? [{ table: t.name, key: cle(t, la), kind: 'update' as const, cells: [{ column, value: valeur }] }] : [])].map((r) => envoyer([r]));
      });
    });
    a.recevoir(lots);
    c.recevoir(hasard(4).melanger([...lots]));

    // Les fichiers sont arrivés aussi : ce n'est pas eux qu'on éprouve ici. Une ligne mise de côté peut revenir plus tard : on attend la fin.
    for (const p of [a, c])
      for (const t of tables.filter((x) => x.columns.includes('relative_path')))
        for (const { ou } of p.s.db.all<{ ou: string }>(`SELECT relative_path AS ou FROM ${t.name} WHERE relative_path IS NOT NULL`)) {
          mkdirSync(dirname(join(p.s.info.directory, ou)), { recursive: true });
          writeFileSync(join(p.s.info.directory, ou), FICHIER);
        }
    memeEtat([a, c], scope);
    const verdicts = (p: Poste): unknown => p.s.db.all('SELECT device_id, seq, state, reason FROM team_ops ORDER BY scope, device_id, seq');
    expect(verdicts(c)).toEqual(verdicts(a));
    expect(a.s.db.all('SELECT * FROM team_ops').length).toBe(reglages + lots.length);
    for (const p of [a, c]) {
      expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
      expect(await enPanne(p, demandes, marchaient), p.nom).toEqual([]);
    }
    const { directory } = a.s.info;
    await a.app.call('workspace.close');
    await a.app.call('workspace.open', { directory, password: 'essai-chiffrement' });
    expect(await enPanne(a, demandes, marchaient)).toEqual([]);
    const archive = join(directory, '..', 'copie.posbackup');
    await a.app.call('backup.create', { destination: archive, password: 'Mot-de-passe-solide-1' });
    await a.app.call('backup.restore', { path: archive, directory: join(directory, '..', 'copie'), copy: {}, password: 'Mot-de-passe-solide-1' });
  }, 1_200_000);
});
