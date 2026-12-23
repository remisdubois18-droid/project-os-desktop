/**
 * CAL-l, partie 2 (D-183 (3), D-184 QL-5 ; D-136 Q1, Q5 (a), Q6 (a)) — la charge partagée du portefeuille compte un projet tenu par un prêt
 * avec les jours portés par le prêt, comme son onglet « Charge » ; la capacité partagée et les jours dits sous chaque nom restent ceux de
 * l'espace. Noyau pur : `WorkloadProjectInput.carried?: WorkloadDaysInput | null` (absent : jours communs ; `null` : ce projet seul en jours du
 * calendrier ; sinon les jours portés). Horloge absente, dates écrites en dur, calendriers passés en paramètre, `TZ=Europe/Paris`.
 * Chaque essai neuf est marqué « [rouge attendu] » ou « [témoin : vert avant et après] ».
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { SharedCapacity } from '../../src/core/contracts/api/portfolio';
import type { PersonCalendarData, TeamCalendarData, WorkcalCalendars } from '../../src/core/domain/workcal-resolve';
import { computeWorkload, resolveFinanceConfig, withRecommendedFinance, type WorkloadDaysInput } from '../../src/core/finance';
import { computeSharedWorkload, type WorkloadProjectInput } from '../../src/core/portfolio/workload';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.cal-charge-pret', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const ASOF = '2026-08-08';

/** Entrée du portefeuille avec le champ neuf `carried` (typé ici pour que l'essai se lise avant le code). */
type Input = WorkloadProjectInput & { carried?: WorkloadDaysInput | null };

let seq = 0;
const action = (projectId: string, fields: FieldValues): Item =>
  ({ id: `id-${++seq}`, projectId, typeKey: 'action', ref: `A-${seq}`, title: `Élément ${seq}`, state: 'a_faire', fields, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null }) as unknown as Item;
const project = (id: string, name: string): Project => ({ id, name, status: 'active', methodKey: def.key, methodVersion: def.version, archivedAt: null, deletedAt: null }) as unknown as Project;

const team = (over: Partial<TeamCalendarData> = {}): TeamCalendarData => ({ rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], ...over });
const person = (name: string, over: Partial<PersonCalendarData> = {}): PersonCalendarData => ({ name, rhythm: null, off: [], worked: [], rhythms: [], account: null, ...over });
const span = (from: string, to: string = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });
/** Jours de l'espace de l'emprunteur (équipe et personnes de son poste). */
const space = (people: PersonCalendarData[] = []): WorkloadDaysInput => ({ calendars: { team: null, people, project: null } satisfies WorkcalCalendars, asOf: ASOF });
/** Jours portés par le prêt : le calendrier de projet (équipe du prêteur et personnes nommées), comme `readCalendars(db, { projectId })`. */
const carriedBy = (people: PersonCalendarData[], teamData: TeamCalendarData = team()): WorkloadDaysInput => ({
  calendars: { team: null, people: [], project: { team: teamData, people } },
  asOf: ASOF,
});
const claireOff = () => person('Claire', { off: [span('2026-08-10', '2026-08-14')] });

const NAME = 'Déménagement';
const TEN_DAYS = (projectId = 'p') => action(projectId, { responsable: 'Claire', charge: 10, debut: '2026-08-03', echeance: '2026-08-16' });
const claireOf = (w: ReturnType<typeof computeSharedWorkload>) => w.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
const loads = (w: ReturnType<typeof computeSharedWorkload>) => claireOf(w).cells.map((c) => [c.period, c.load]);
const shared = (inputs: Input[], days: WorkloadDaysInput | null | undefined, capacities: SharedCapacity[] = []) => computeSharedWorkload(inputs, 'week', capacities, false, days);

const PHRASE_CARRIED = `Projet emprunté « ${NAME} » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans sa rubrique « Charge » ; les jours dits sous chaque nom sont ceux de votre Espace de travail : ils réduisent la capacité de chaque période, pas la charge de ce projet.`;
const PHRASE_UNREADABLE = `Projet emprunté « ${NAME} » : les jours de travail portés par le prêt ne se lisent pas ; sa charge est répartie en jours du calendrier, jamais avec les jours de votre Espace de travail.`;

describe('CAL-l 4 : charge partagée d’un projet emprunté (noyau)', () => {
  it('4.1 un projet porté compte sa charge avec les jours portés, cellule à cellule comme `computeWorkload` (10 et 0, jamais 5 et 5) [rouge attendu]', () => {
    const items = [TEN_DAYS()];
    const carried = carriedBy([claireOff()]);
    const w = shared([{ project: project('p', NAME), def, items, carried }], space());
    // Semaine du 3 : 5 jours de travail ; semaine du 10 : Claire absente toute la semaine → 10 et 0.
    expect(loads(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    // Chaque cellule est celle de l'onglet « Charge » du projet, calculé avec les mêmes jours portés.
    const own = computeWorkload(def, state, items, {}, carried);
    expect(own.resources.find((r) => r.resource === 'Claire')!.cells.map((c) => [c.period, c.load])).toEqual(loads(w));
    // Les jours communs (sans `carried`) donneraient 5 et 5 : c'est le défaut d'aujourd'hui.
    expect(loads(shared([{ project: project('p', NAME), def, items }], space()))).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
  });

  it('4.1b seul le projet porté prend ses jours : un autre projet de la même ressource garde les jours de l’espace [rouge attendu]', () => {
    const w = shared(
      [
        { project: project('p', NAME), def, items: [TEN_DAYS('p')], carried: carriedBy([claireOff()]) },
        { project: project('q', 'Autre'), def, items: [TEN_DAYS('q')] },
      ],
      space(),
    );
    // Déménagement : 10 et 0 ; Autre (jours de l'espace) : 5 et 5 → 15 et 5.
    expect(loads(w)).toEqual([['2026-08-03', 15], ['2026-08-10', 5]]);
    expect(claireOf(w).byProject.map((b) => [b.projectName, b.total])).toEqual([['Autre', 10], [NAME, 10]]);
  });

  it('4.2 `carried: null` : ce projet seul en jours du calendrier, et la phrase [rouge attendu]', () => {
    // Du vendredi 7 au lundi 10 : jours du calendrier 7,5 et 2,5 ; jours communs lundi-vendredi 5 et 5.
    const items = [action('p', { responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })];
    const other = [action('q', { responsable: 'Claire', charge: 10, debut: '2026-08-07', echeance: '2026-08-10' })];
    const w = shared([{ project: project('p', NAME), def, items, carried: null }, { project: project('q', 'Autre'), def, items: other }], space());
    // Déménagement 7,5 et 2,5 + Autre 5 et 5.
    expect(loads(w)).toEqual([['2026-08-03', 12.5], ['2026-08-10', 7.5]]);
    expect(w.explanations).toContain(PHRASE_UNREADABLE);
    expect(w.explanations).not.toContain(PHRASE_CARRIED);
  });

  it('4.3 `carried` absent : rien ne change (mêmes cellules, mêmes explications, aucune phrase de projet emprunté) [témoin : vert avant et après]', () => {
    const items = [TEN_DAYS()];
    const absent = shared([{ project: project('p', NAME), def, items }], space([claireOff()]));
    const explicit = shared([{ project: project('p', NAME), def, items, carried: undefined }], space([claireOff()]));
    // Jours de l'espace : Claire absente du 10 au 14 → 10 et 0 ici aussi, par ses propres jours (l'espace).
    expect(loads(absent)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
    expect(explicit).toEqual(absent);
    expect(absent.explanations.some((e) => e.startsWith('Projet emprunté'))).toBe(false);
    expect(loads(shared([{ project: project('p', NAME), def, items }], undefined))).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
    expect(loads(shared([{ project: project('p', NAME), def, items }], null))).toEqual([['2026-08-03', 5], ['2026-08-10', 5]]);
  });

  it('4.4a la charge du projet porté suit les jours portés même quand l’espace a d’autres jours [rouge attendu]', () => {
    // Espace : Claire absente le 13 et le 14 ; prêt : Claire absente du 10 au 14.
    const w = shared([{ project: project('p', NAME), def, items: [TEN_DAYS()], carried: carriedBy([claireOff()]) }], space([person('Claire', { off: [span('2026-08-13', '2026-08-14')] })]));
    expect(loads(w)).toEqual([['2026-08-03', 10], ['2026-08-10', 0]]);
  });

  it('4.4b la capacité partagée et les jours dits sous chaque nom restent ceux de l’espace (QL-5) [témoin : vert avant et après]', () => {
    const capacities: SharedCapacity[] = [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }];
    const spaceDays = space([person('Claire', { off: [span('2026-08-13', '2026-08-14')] })]);
    const w = shared([{ project: project('p', NAME), def, items: [TEN_DAYS()], carried: carriedBy([claireOff()]) }], spaceDays, capacities);
    const r = claireOf(w);
    // Capacité : celle de l'espace (3 sur 5 la semaine du 10, deux jours d'absence), pas celle du prêt (0).
    expect(r.cells[1]).toMatchObject({ period: '2026-08-10', capacity: 3 });
    expect(r.capacity).toBe(5);
    expect(r.days).toEqual({ origin: 'person', person: 'Claire' });
  });

  it('4.5 phrases mot pour mot (projet lisible, projet illisible), apostrophes ’, aucune date d’absence dans la réponse [rouge attendu]', () => {
    const w = shared([{ project: project('p', NAME), def, items: [TEN_DAYS()], carried: carriedBy([claireOff()]) }], space());
    expect(w.explanations).toContain(PHRASE_CARRIED);
    expect(w.explanations).not.toContain(PHRASE_UNREADABLE);
    const phrases = w.explanations.filter((e) => e.startsWith('Projet emprunté'));
    expect(phrases).toEqual([PHRASE_CARRIED]);
    expect(phrases.join('')).not.toContain("'");
    // Les jours d'absence de Claire (10 au 14 août) ne figurent jamais dans la réponse ; ni motif.
    const json = JSON.stringify(w);
    for (const hidden of ['2026-08-12', '2026-08-14', 'congé']) expect(json, hidden).not.toContain(hidden);
    // Deux projets portés : une phrase chacun, dans l'ordre des projets.
    const two = shared(
      [
        { project: project('p', NAME), def, items: [TEN_DAYS('p')], carried: carriedBy([claireOff()]) },
        { project: project('q', 'Cloisons'), def, items: [TEN_DAYS('q')], carried: null },
      ],
      space(),
    );
    expect(two.explanations.filter((e) => e.startsWith('Projet emprunté'))).toEqual([PHRASE_CARRIED, PHRASE_UNREADABLE.replace(NAME, 'Cloisons')]);
  });
});

const lire = (nom: string) => readFileSync(new URL(`../../docs/guide/${nom}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const flat = (s: string) => s.replace(/\s+/g, ' ');
/** Texte d'un titre jusqu'au titre de même rang suivant. */
function section(guide: string, title: string): string {
  const debut = guide.indexOf(title);
  if (debut < 0) return '';
  const fin = guide.indexOf('\n## ', debut + 1);
  return flat(guide.slice(debut, fin < 0 ? undefined : fin));
}

describe('CAL-l 4.6 : guides de la charge partagée d’un projet emprunté', () => {
  const g07 = section(lire('07-portefeuille.md'), '## Charge partagée');
  const g16 = flat(lire('16-partage-de-projet.md'));
  const g04 = lire('04-projets-vues.md');
  const paragraphe04 = g04.split('\n').find((l) => l.startsWith('**Règles d\'échéance : « dans N jours de travail ».**')) ?? '';

  it('guide 07, « Charge partagée » : un projet emprunté compte avec les jours portés ; les jours dits sous chaque nom restent ceux de l’espace [rouge attendu]', () => {
    expect(g07).not.toBe('');
    expect(g07).toContain('un projet que l’on vous a prêté compte sa charge avec les jours de travail portés par le prêt, comme sa rubrique « Charge »');
    expect(g07).toContain('les jours dits sous chaque nom restent ceux de votre Espace de travail');
    expect(g07).toContain('la capacité de chaque période');
  });

  it('guide 07, « Charge partagée » (relance 1, R10) : la phrase est dans « Règles de calcul », et un prêt plus ancien est situé par la mise à jour qui fait voyager les jours [rouge attendu]', () => {
    expect(g07).toContain('l’écran le dit sous le tableau, dans « Règles de calcul » (« Projet emprunté « … » »)');
    expect(g07).not.toContain('au bas du tableau');
    expect(g07).toContain('un prêt fait avant la mise à jour qui fait voyager les jours de travail (voir le [chapitre 16](16-partage-de-projet.md), « Jours de travail portés par un prêt ») ne porte aucun jour');
    expect(g07).not.toContain('un prêt fait avant cette mise à jour');
  });

  it('guide 16, puce « La charge partagée (portefeuille) » : plus de « pas avec ceux d’un prêt », la charge du projet emprunté compte avec les jours portés [rouge attendu]', () => {
    const debut = g16.indexOf('**La charge partagée (portefeuille)**');
    expect(debut).toBeGreaterThanOrEqual(0);
    const puce = g16.slice(debut, g16.indexOf(' ## ', debut) < 0 ? undefined : g16.indexOf(' ## ', debut));
    expect(puce).not.toContain('pas avec ceux d’un prêt');
    expect(puce).not.toContain('point à décider avec le propriétaire');
    expect(puce).toContain('jours de travail portés par le prêt');
    expect(puce).toContain('de votre Espace de travail');
  });

  it('guide 04 (« Limites actuelles ») : plus de « la charge partagée du portefeuille garde les jours de votre espace », la clause du projet emprunté [rouge attendu]', () => {
    expect(paragraphe04).not.toBe('');
    expect(paragraphe04).not.toContain('la charge partagée du portefeuille garde les jours de votre Espace de travail');
    expect(paragraphe04).toContain('la charge partagée du portefeuille compte un projet emprunté avec les jours portés par le prêt');
  });

  it('aucun accent grave (aucune clé technique) dans ces passages [rouge attendu : les passages neufs n’existent pas encore]', () => {
    for (const [nom, texte] of [['guide 07', g07], ['guide 04', paragraphe04]] as const) {
      expect(texte, nom).not.toBe('');
      expect(texte, nom).not.toContain('`');
    }
    expect(g16.slice(g16.indexOf('**La charge partagée (portefeuille)**'))).toContain('jours de travail portés par le prêt');
    const puce16 = g16.slice(g16.indexOf('**La charge partagée (portefeuille)**'), g16.indexOf('**La charge partagée (portefeuille)**') + 600);
    expect(puce16).not.toContain('`');
  });
});

