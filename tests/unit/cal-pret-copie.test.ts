/**
 * CAL-i (D-136 Q5 (a), D-177) — domaine pur de la copie des jours de travail portée par un prêt (`core/domain/workcal-lent.ts`) :
 * copie de l'équipe et des personnes nommées dans le projet (dates seules), lecture stricte, résumé, choix du calendrier d'un
 * projet porté, règle des fichiers (`commonStateTables`, `fileTables`). Dates écrites en dur, aucune horloge.
 */
import { describe, expect, it } from 'vitest';
import type { WorkcalPerson, WorkcalProjectCalendar, WorkcalState, WorkcalTeam } from '../../src/core/contracts/api/workcal';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { buildLentCopy, calendarsForProject, LentCopyError, lentCopySummary, namesInProject, newCopyId, parseLentCopy, type LentCopyRow } from '../../src/core/domain/workcal-lent';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { countWorkdays } from '../../src/core/domain/workdays';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { commonStateTables, fileTables, LENT_COPY_TABLES } from '../../src/backend/modules/projectfile/select';

const MON_FRI = { weeks: [[1, 2, 3, 4, 5].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const MON_THU = { weeks: [[1, 2, 3, 4].map((day) => ({ day, part: 'day' as const }))], anchor: null };
const team = (over: Partial<WorkcalTeam> = {}): WorkcalTeam => ({ source: 'team', rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [], updatedAt: '2026-01-01T00:00:00.000Z', updatedBy: 'Paul', ...over });
const person = (name: string, over: Partial<WorkcalPerson> = {}): WorkcalPerson => ({ name, account: null, rhythm: null, rhythms: [], off: [], worked: [], ...over });
const span = (from: string, to = from, part: 'day' | 'am' | 'pm' = 'day') => ({ from, to, part });

/** Méthode d'essai : un type « tâche » dont le responsable est un champ personne, un « intervenant » en texte (ressource de la charge). */
function method(): MethodDefinition {
  const def = structuredClone(simpleMethod) as MethodDefinition;
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields = action.fields.map((f) => (f.key === 'responsable' ? { ...f, defaultValue: 'Défaut Resp' } : f));
  action.fields.push({ key: 'intervenant', label: 'Intervenant', type: 'text', defaultValue: 'Défaut Interv' });
  action.fields.push({ key: 'charge', label: 'Charge', type: 'number' });
  const decision = def.objectTypes.find((t) => t.key === 'decision')!;
  decision.fields = decision.fields.map((f) => (f.key === 'decideur' ? { ...f, defaultValue: 'Défaut Décideur' } : f));
  def.modules = { finance: { workload: { types: [{ typeKey: 'action', loadField: 'charge', resourceField: 'intervenant' }], period: 'week', unit: 'j' } } };
  return def;
}
const names = (over: Partial<Parameters<typeof namesInProject>[0]> = {}) => namesInProject({ definition: method(), items: [], cardTemplates: [], buttons: [], ...over });

describe('CAL-i : copie de l’équipe', () => {
  it('l’équipe réglée voyage avec ses rythmes datés : le compte du 2031-09-01 au 2031-09-14 vaut 9 sur la copie comme chez Paul', () => {
    const paul = team({ rhythm: MON_FRI, rhythms: [{ from: '2031-09-08', rhythm: MON_THU }], alsaceMoselle: true, closed: [span('2030-12-24')], holidaysOff: [{ year: 2030, key: 'lundi-de-pentecote' }] });
    const rows = buildLentCopy({ team: paul, people: [] }, []);
    expect(rows.map((r) => r.kind)).toEqual(['team']);
    const copy = parseLentCopy(rows);
    const chezPaul = calendarFor(null, calendarsOf({ team: paul, people: [], project: null })).calendar;
    const surCopie = calendarFor(null, calendarsOf({ team: copy.team, people: [], project: null })).calendar;
    expect(countWorkdays(chezPaul, '2031-09-01', '2031-09-14')).toBe(9);
    expect(countWorkdays(surCopie, '2031-09-01', '2031-09-14')).toBe(9);
    expect(copy.team).toMatchObject({ alsaceMoselle: true, closed: [span('2030-12-24')], holidaysOff: [{ year: 2030, key: 'lundi-de-pentecote' }] });
  });
  it('l’équipe au départ (rien de réglé) voyage avec la marque « départ »', () => {
    const rows = buildLentCopy({ team: team({ source: 'default' }), people: [] }, []);
    expect(parseLentCopy(rows).team.source).toBe('default');
  });
});

describe('CAL-i : personnes nommées dans le projet (`namesInProject`), un cas par source', () => {
  it('1. champ « personne » d’un élément, archivé et à la corbeille compris ; la fiche du projet ne compte pas', () => {
    const items = [
      { typeKey: 'decision', fields: { decideur: 'Ana' } },
      { typeKey: 'decision', fields: { decideur: 'Bob (corbeille)' } },
    ];
    expect(names({ items })).toEqual(expect.arrayContaining(['Ana', 'Bob (corbeille)']));
    // `responsable` de la FICHE du projet (projectFields) n'est jamais pris.
    expect(names({ items })).not.toContain('Chef de projet');
  });
  it('2. champ du rôle « responsable » de type texte', () => {
    const def = method();
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.map((f) => (f.key === 'responsable' ? { ...f, type: 'text' as const } : f));
    expect(names({ definition: def, items: [{ typeKey: 'action', fields: { responsable: 'Claire Texte' } }] })).toContain('Claire Texte');
  });
  it('3. modèle de carte non archivé (l’archivé est exclu par l’appelant, jamais lu ici)', () => {
    expect(names({ cardTemplates: [{ typeKey: 'action', fields: { responsable: 'Dom Modèle' } }] })).toContain('Dom Modèle');
  });
  it('4. étape « responsable » nommée d’un bouton', () => {
    const buttons = [{ target: { kind: 'card' as const }, steps: [{ kind: 'assignee' as const, who: 'person' as const, name: 'Éva Bouton' }, { kind: 'assignee' as const, who: 'me' as const }] }];
    expect(names({ buttons })).toEqual(expect.arrayContaining(['Éva Bouton']));
    expect(names({ buttons })).not.toContain('me');
  });
  it('5. valeur par défaut du champ responsable et des champs personne de chaque type', () => {
    expect(names()).toEqual(expect.arrayContaining(['Défaut Resp', 'Défaut Décideur']));
  });
  it('6. ressource de la charge en champ texte distinct du responsable : valeur et valeur par défaut', () => {
    const got = names({ items: [{ typeKey: 'action', fields: { intervenant: 'Félix Ressource' } }] });
    expect(got).toEqual(expect.arrayContaining(['Félix Ressource', 'Défaut Interv']));
  });
  it('règle PD-5 : espaces de bord retirés, doublons fusionnés, jamais une valeur vide', () => {
    const got = names({ items: [{ typeKey: 'action', fields: { responsable: '  Ana  ' } }, { typeKey: 'action', fields: { responsable: 'Ana' } }, { typeKey: 'action', fields: { responsable: '   ' } }] });
    expect(got.filter((n) => n === 'Ana')).toHaveLength(1);
    expect(got).not.toContain('');
  });
});

describe('CAL-i : contenu de la copie (dates seules)', () => {
  const claire = person('Claire', { off: [span('2026-08-10', '2026-08-14')], worked: [span('2026-08-12', '2026-08-12', 'am')], rhythms: [{ from: '2026-01-01', rhythm: MON_THU }], account: 'compte-secret-1' });
  it('une ligne par personne nommée qui a des jours ; aucune pour une personne sans jours ni pour un nom absent', () => {
    const rows = buildLentCopy({ team: team(), people: [claire, person('Sans Jours')] }, ['Claire', 'Sans Jours', 'Inconnu']);
    expect(rows.filter((r) => r.kind === 'person').map((r) => r.name)).toEqual(['Claire']);
  });
  it('ne contient jamais : compte, ligne retirée, qui ou quand, motif', () => {
    const rows = buildLentCopy({ team: team(), people: [claire] }, ['Claire']);
    const text = JSON.stringify(rows);
    expect(text).not.toContain('compte-secret-1');
    expect(text).not.toMatch(/updatedBy|updatedAt|removed|account|motif|Paul/);
    expect(text).not.toContain('2026-01-01T00:00:00');
  });
  it('les rythmes datés d’une personne sont copiés tels quels : un compte qui franchit un changement de rythme donne le même résultat', () => {
    const p = person('Lou', { rhythms: [{ from: '2026-09-01', rhythm: MON_THU }] });
    const copy = parseLentCopy(buildLentCopy({ team: team({ rhythm: MON_FRI }), people: [p] }, ['Lou']));
    const chezPaul = calendarFor('Lou', calendarsOf({ team: team({ rhythm: MON_FRI }), people: [p], project: null })).calendar;
    const surCopie = calendarFor('Lou', calendarsOf({ team: copy.team, people: [], project: copy })).calendar;
    expect(countWorkdays(surCopie, '2026-08-24', '2026-09-11')).toBe(countWorkdays(chezPaul, '2026-08-24', '2026-09-11'));
  });
  it('entre homonymes, la personne à compte l’emporte', () => {
    const rows = buildLentCopy({ team: team(), people: [person('Ana', { off: [span('2026-03-02')] }), person('Ana', { account: 'a1', off: [span('2026-03-03')] })] }, ['Ana']);
    const ana = rows.filter((r) => r.kind === 'person');
    expect(ana).toHaveLength(1);
    expect(ana[0]!.data).toContain('2026-03-03');
  });
  it('l’identifiant est un UUID aléatoire de version 4 : aucun horodatage', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newCopyId()));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(UUID_PATTERN);
      expect(id[14]).toBe('4');
    }
  });
});

describe('CAL-i : lecture stricte', () => {
  const ok = (): LentCopyRow[] => buildLentCopy({ team: team(), people: [person('Claire', { off: [span('2026-08-10')] })] }, ['Claire']);
  const withData = (data: unknown, kind: 'team' | 'person' = 'team'): LentCopyRow[] => [{ kind: 'team', name: null, data: kind === 'team' ? JSON.stringify(data) : JSON.stringify(team()) }, ...(kind === 'person' ? [{ kind: 'person' as const, name: 'Claire', data: JSON.stringify(data) }] : [])];
  it('une copie bien formée est lue', () => {
    expect(parseLentCopy(ok()).people.map((p) => p.name)).toEqual(['Claire']);
  });
  it('refuse : champ inconnu (« motif »), date hors de 2000 à 2999, rythme vide, nom de plus de 500 signes, données trop longues', () => {
    const base = JSON.parse(ok()[0]!.data) as Record<string, unknown>;
    expect(() => parseLentCopy(withData({ ...base, motif: 'congé' }))).toThrow();
    expect(() => parseLentCopy(withData({ ...base, closed: [span('1999-12-31')] }))).toThrow();
    expect(() => parseLentCopy(withData({ ...base, closed: [span('3000-01-01')] }))).toThrow();
    expect(() => parseLentCopy(withData({ ...base, rhythm: { weeks: [[]], anchor: null } }))).toThrow();
    expect(() => parseLentCopy([...withData(base), { kind: 'person', name: 'x'.repeat(501), data: JSON.stringify({ rhythms: [], off: [span('2026-08-10')], worked: [] }) }])).toThrow();
    expect(() => parseLentCopy([{ kind: 'team', name: null, data: ' '.repeat(1_000_001) }])).toThrow();
    expect(() => parseLentCopy([{ kind: 'team', name: null, data: 'pas du json' }])).toThrow();
  });
  it('une copie forgée marquée « départ » dont l’équipe ne se compte pas est illisible : « jours non lus » chez tous les lecteurs, jamais une RangeError', () => {
    // Le lecteur serveur (`readCarried1`) rend `calendar: null` quand la lecture lève ; l'écran et le serveur comptent ensuite avec `calendarsForProject`.
    const lecteur = (rows: LentCopyRow[], name: string | null): string => {
      let calendar: WorkcalProjectCalendar | null;
      try {
        calendar = parseLentCopy(rows);
      } catch (e) {
        if (!(e instanceof LentCopyError)) throw e;
        calendar = null;
      }
      try {
        calendarFor(name, calendarsForProject({ team: team(), people: [], project: null, carried: [{ projectId: 'p1', calendar }] }, 'p1'));
        return 'lu';
      } catch (e) {
        if (e instanceof LentCopyError) return 'jours non lus';
        throw e;
      }
    };
    const depart = { source: 'default', rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] };
    const forgees: [string, Record<string, unknown>][] = [
      ['rythme vide', { ...depart, rhythm: { weeks: [[]], anchor: null } }],
      ['deux semaines dont l’ancre n’est pas un lundi', { ...depart, rhythm: { weeks: [[{ day: 1, part: 'day' }], [{ day: 2, part: 'day' }]], anchor: '2026-09-02' } }],
      ['rythme daté vide', { ...depart, rhythms: [{ from: '2026-09-07', rhythm: { weeks: [[]], anchor: null } }] }],
      ['fermeture à l’envers', { ...depart, closed: [span('2026-08-14', '2026-08-10')] }],
      ['jour travaillé à l’envers', { ...depart, worked: [span('2026-08-14', '2026-08-10')] }],
    ];
    for (const [label, data] of forgees) {
      const rows: LentCopyRow[] = [{ kind: 'team', name: null, data: JSON.stringify(data) }];
      expect(() => parseLentCopy(rows), label).toThrow(LentCopyError);
      expect(lecteur(rows, null), label).toBe('jours non lus');
      expect(lecteur(rows, 'Inconnu'), label).toBe('jours non lus');
    }
    // La même copie « départ », bien formée, se lit toujours.
    expect(lecteur([{ kind: 'team', name: null, data: JSON.stringify(depart) }], null)).toBe('lu');
  });
});

describe('CAL-i : résumé et choix du calendrier d’un projet porté', () => {
  const copy = (): WorkcalProjectCalendar => parseLentCopy(buildLentCopy({ team: team({ closed: [span('2026-12-24')] }), people: [person('Claire', { off: [span('2026-08-10', '2026-08-14')] })] }, ['Claire']));
  it('le résumé liste les dates', () => {
    const s = lentCopySummary(copy());
    expect(s.team.closed).toEqual([span('2026-12-24')]);
    expect(s.people).toEqual([expect.objectContaining({ name: 'Claire', off: [span('2026-08-10', '2026-08-14')] })]);
  });
  const state = (carried?: WorkcalState['carried']): Pick<WorkcalState, 'team' | 'people' | 'project' | 'carried'> => ({
    team: team({ source: 'default' }),
    people: [person('Marie', { off: [span('2026-08-12')] })],
    project: null,
    ...(carried ? { carried } : {}),
  });
  it('entrée lisible : les personnes de l’emprunteur ne servent pas, le calendrier porté sert', () => {
    const calendars = calendarsForProject(state([{ projectId: 'p1', calendar: copy() }]), 'p1');
    expect(calendars.people).toEqual([]);
    expect(calendars.project).not.toBeNull();
    expect(calendarFor('Marie', calendars).origin).toBe('project');
  });
  it('entrée illisible (`null`) : erreur, jamais un repli sur les jours de l’emprunteur', () => {
    expect(() => calendarsForProject(state([{ projectId: 'p1', calendar: null }]), 'p1')).toThrow();
  });
  it('pas d’entrée pour ce projet : les calendriers communs', () => {
    const common = calendarsForProject(state([{ projectId: 'autre', calendar: copy() }]), 'p1');
    expect(common.people.map((p) => p.name)).toEqual(['Marie']);
    expect(common.project).toBeNull();
    expect(calendarsForProject(state(), 'p1').people.map((p) => p.name)).toEqual(['Marie']);
  });
});

describe('CAL-i : règle des fichiers (`commonStateTables`, `fileTables`)', () => {
  const COPIES = Object.keys(LENT_COPY_TABLES)[0]!;
  const tables = [
    { name: 'projects', columns: ['id'], rows: [['p']] },
    { name: COPIES, columns: ['id'], rows: [['c1'], ['c2']] },
  ];
  it('la carte nomme la seule table de copie', () => {
    expect(Object.keys(LENT_COPY_TABLES)).toEqual(['workcal_project_copies']);
  });
  it('`commonStateTables` retire la seule table nommée', () => {
    expect(commonStateTables(tables).map((t) => t.name)).toEqual(['projects']);
  });
  it('`fileTables` garde les lignes pour un prêt et un retour, les vide ailleurs ; aucune autre table n’est touchée', () => {
    const kinds: [string, { kind: 'give' | 'return' | 'copy'; until: string | null } | undefined, number][] = [
      ['prêt', { kind: 'give', until: '2026-11-20' }, 2],
      ['retour', { kind: 'return', until: null }, 2],
      ['enregistrement avec offre « copie »', { kind: 'copy', until: null }, 0],
      ['don définitif', { kind: 'give', until: null }, 0],
      ['aucune offre', undefined, 0],
    ];
    for (const [label, offer, n] of kinds) {
      const out = fileTables(tables, offer);
      expect(out.find((t) => t.name === COPIES)!.rows, label).toHaveLength(n);
      expect(out.find((t) => t.name === COPIES)!.columns, label).toEqual(['id']);
      expect(out.find((t) => t.name === 'projects'), label).toEqual(tables[0]);
    }
  });
});
