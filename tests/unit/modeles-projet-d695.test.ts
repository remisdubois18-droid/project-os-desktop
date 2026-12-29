/** Modèles de projet (D-695 à D-697), calcul pur : tirer un modèle d'un projet, le composer, en tirer le plan d'un projet neuf. Dates fixes. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import type { ProjectCopyInput, SourceItem } from '../../src/core/domain/project-copy';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import {
  addItem, addLink, addRole, checkProjectTemplate, dateOf, dayLabel, dayOf, emptyProjectTemplate, encodeProjectTemplate, fitTemplate, followable, heldBy, lossCount, nameRoles, neededRoles, openRoles, nextKey, parseProjectTemplate,
  pickVersion, planFromTemplate, removeItem, removeRole, setItem, setMethodRole, setSpan, shownSpans, templateFromProject, versionsToTry, type ProjectTemplateContent,
} from '../../src/core/project-templates';

const def = structuredClone(phasesMethod) as MethodDefinition;
def.projectRoles = [{ key: 'chef', label: 'Chef de projet' }, { key: 'sponsor', label: 'Commanditaire' }];
def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'suite_de', label: 'Suite de', type: 'reference', refType: 'action' }, { key: 'relecteurs', label: 'Relecteurs', type: 'people' });
const action = def.objectTypes.find((t) => t.key === 'action')!;
/** Lundi à vendredi, jours fériés de France. */
const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;

let seq = 0;
const item = (id: string, over: Partial<SourceItem> = {}): SourceItem => ({ id, typeKey: 'action', title: id, fields: {}, phase: 'cadrage', ref: `A-${++seq}`, deletedAt: null, rank: `${String(seq).padStart(8, '0')}V`, ...over });

function source(over: Partial<ProjectCopyInput> = {}): Omit<ProjectCopyInput, 'typeKeys' | 'dates'> {
  return {
    description: 'Projet de Camille',
    projectFields: def.projectFields,
    projectValues: { objectifs: 'Livrer', chef_projet: 'Camille Martin', date_debut: '2026-03-02', date_fin: '2026-04-10' },
    types: def.objectTypes,
    phases: [{ key: 'cadrage', plannedEnd: '2026-03-13' }, { key: 'realisation', plannedEnd: null }],
    items: [
      // Lundi 2 mars au vendredi 6 ; mardi 10 au samedi 14 ; livrable le 20.
      item('a1', { title: 'Préparer', fields: { debut: '2026-03-02', echeance: '2026-03-06', responsable: 'Camille Martin', description: 'Un texte', charge: 3 } }),
      item('a2', { title: 'Réaliser', phase: 'realisation', parentId: undefined, fields: { debut: '2026-03-10', echeance: '2026-03-14', responsable: 'Alex Petit', suite_de: 'a1', relecteurs: ['Camille Martin', 'Alex Petit'] }, scheduling: { constraint: { type: 'snet', date: '2026-03-09' }, deadline: '2026-03-20' }, coverColor: 'bleu' }),
      item('l1', { typeKey: 'livrable', title: 'Rapport', fields: { echeance: '2026-03-20', valideur: 'Dominique Roy' }, parentId: 'a2' }),
      item('r1', { typeKey: 'risque', title: 'Un risque' }),
    ],
    labels: [{ id: 'e1', name: 'Urgent', color: 'rouge' }, { id: 'e2', name: 'Vide', color: 'bleu' }],
    assignments: [{ itemId: 'a1', labelId: 'e1' }],
    archivedItemIds: new Set(),
    listsOf: new Map([['a1', [{ title: 'À faire', entries: ['Appeler', 'Écrire'], details: [{ assignee: 'Alex Petit', dueOn: '2026-03-04' }, { assignee: null, dueOn: null, done: true }] }]]]),
    links: [{ fromId: 'a2', toId: 'a1', kind: 'depends_on', lagDays: 1 }],
    ...over,
  };
}
const made = (over: Partial<ProjectCopyInput> = {}, withSheet = false) => {
  const r = templateFromProject({ source: source(over), method: { key: def.key, version: def.version, name: def.name }, methodRoles: [{ key: 'chef', label: 'Chef de projet', person: 'Camille Martin', inMethod: true }, { key: 'sponsor', label: 'Commanditaire', person: null, inMethod: true }], calendar: cal, typeKeys: ['action', 'livrable'], withSheet });
  if (!r.ok) throw new Error(r.message);
  return r;
};
const planned = (content: ProjectTemplateContent, startsOn: string, people: [string, string][] = [], d = def) => {
  const r = planFromTemplate({ content, def: d, startsOn, calendar: cal, people: new Map(people) });
  if (!r.ok) throw new Error(r.message);
  return r;
};

describe('jours d’un modèle', () => {
  it('compte les jours de travail depuis le début ; un début chômé avance, une fin chômée recule', () => {
    expect(dayOf(cal, '2026-03-02', '2026-03-02', 'start')).toBe(0);
    expect(dayOf(cal, '2026-03-02', '2026-03-09', 'start')).toBe(5);
    expect(dayOf(cal, '2026-03-02', '2026-03-07', 'start')).toBe(5);
    expect(dayOf(cal, '2026-03-02', '2026-03-07', 'end')).toBe(4);
    expect(dayOf(cal, '2026-03-02', '2026-02-27', 'end')).toBe(-1);
    expect(dayOf(cal, '2026-03-02', '2026-02-23', 'end')).toBe(-5);
    expect(dayOf(cal, '2026-03-02', 'demain', 'end')).toBeNull();
    expect(dayOf(cal, '2026-03-02', '2099-01-01', 'end')).toBeNull();
  });
  it('le retour rend la même date, avant comme après', () => {
    for (const iso of ['2026-02-23', '2026-02-27', '2026-03-02', '2026-03-31', '2026-05-04']) expect(dateOf(cal, '2026-03-02', dayOf(cal, '2026-03-02', iso, 'end')!)).toBe(iso);
  });
  it('« Jour 1 » est le jour du début', () => {
    expect([0, 4, -1, -3].map(dayLabel)).toEqual(['Jour 1', 'Jour 5', '1 jour avant le début', '3 jours avant le début']);
  });
});

describe('tirer un modèle d’un projet', () => {
  it('garde tâches, durées, enchaînements, étapes, étiquettes et cases ; aucun nom de personne ni identifiant', () => {
    const { content, roles, lost } = made();
    expect(content.items.map((i) => i.title)).toEqual(['Préparer', 'Réaliser', 'Rapport']);
    const [a, b, l] = content.items;
    expect(a).toMatchObject({ days: { debut: 0, echeance: 4 }, fields: { description: 'Un texte', charge: 3 }, labels: ['Urgent'], phase: 'cadrage' });
    // La fin écrite un samedi recule au vendredi.
    expect(b).toMatchObject({ days: { debut: 6, echeance: 9 }, refs: { suite_de: a!.key }, scheduling: { constraint: { type: 'snet', day: 5 }, deadline: 14 }, coverColor: 'bleu' });
    expect(l).toMatchObject({ days: { echeance: 14 }, parent: b!.key });
    expect(a!.lists).toEqual([{ title: 'À faire', entries: [{ text: 'Appeler', role: 'r2', day: 2 }, { text: 'Écrire' }] }]);
    expect(content.links).toEqual([{ from: b!.key, to: a!.key, lag: 1 }]);
    expect(content.phases).toEqual([{ phaseKey: 'cadrage', day: 9 }]);
    expect(content.projectDays).toEqual({ date_debut: 0, date_fin: 28 });
    expect(content.labels).toEqual([{ name: 'Urgent', color: 'rouge' }]);
    expect(content.methodRoles).toEqual({ chef: 'r1' });
    expect(roles.map((r) => [r.label, r.person, r.held])).toEqual([['Chef de projet', 'Camille Martin', 2], ['Intervenant 2', 'Alex Petit', 3], ['Intervenant 3', 'Dominique Roy', 1]]);
    expect(lost.notChosen).toBe(1);
    const text = JSON.stringify(content);
    for (const secret of ['Camille', 'Alex', 'Dominique', '2026-', 'a1', 'l1"']) expect(text).not.toContain(secret);
    expect(parseProjectTemplate(encodeProjectTemplate(content).text)).toEqual(content);
  });
  it('la fiche du projet et sa description ne viennent que si on le demande', () => {
    expect(made().content).toMatchObject({ description: '', projectFields: {} });
    expect(made({}, true).content).toMatchObject({ description: 'Projet de Camille', projectFields: { objectifs: 'Livrer' } });
  });
  it('un planning qui commence un jour chômé part du jour de travail suivant', () => {
    const { content } = made({ items: [item('x', { fields: { debut: '2026-03-07', echeance: '2026-03-10' } }), item('y', { fields: { debut: '2026-03-07', echeance: '2026-03-08' } })], links: [], assignments: [], listsOf: new Map(), phases: [] });
    expect(content.items.map((i) => i.days)).toEqual([{ debut: 0, echeance: 1 }, { debut: 0, echeance: 0 }]);
  });
  it('une date de la fiche passée avant le début : le début du projet suit le planning, une fin est laissée', () => {
    const { content, lost } = made({ projectValues: { date_debut: '2026-01-05', date_fin: '2026-01-30' } });
    expect(content.projectDays).toEqual({ date_debut: 0 });
    expect(lost.datesDropped).toBe(1);
  });
  it('un jalon tombé le même jour chômé que le début reste « Jour 1 »', () => {
    const { content } = made({ items: [item('x', { fields: { debut: '2026-03-07', echeance: '2026-03-10' } }), item('l', { typeKey: 'livrable', fields: { echeance: '2026-03-07' } })], links: [], assignments: [], listsOf: new Map(), phases: [] });
    expect(content.items.map((i) => i.days['echeance'])).toEqual([1, 0]);
  });
  it('dit quels textes citent une personne du projet', () => {
    expect(made().named).toEqual([]);
    expect(made({ listsOf: new Map([['a1', [{ title: 'À faire', entries: ['Appeler Camille'] }]]]) }, true).named).toEqual(['Fiche du projet', 'Préparer']);
    expect(made({ listsOf: new Map([['a1', [{ title: 'À faire', entries: ['Un petit essai'] }]]]) }).named).toEqual([]);
  });
  it('sans aucune date de planning, les tâches viennent sans date', () => {
    const { content } = made({ items: [item('x')], links: [], assignments: [], listsOf: new Map(), phases: [], projectValues: {} });
    expect(content.items[0]!.days).toEqual({});
  });
  it('rôles nommés par la personne : même nom réunis, nom vide retiré', () => {
    const { content } = made();
    const named = nameRoles(content, new Map([['r1', 'Pilote'], ['r2', ' pilote '], ['r3', '']]));
    expect(named.roles).toEqual([{ key: 'r1', label: 'Pilote' }]);
    expect(named.items[1]!.people).toEqual({ responsable: ['r1'], relecteurs: ['r1'] });
    expect(named.items[2]!.people).toEqual({});
    expect(named.items[0]!.lists[0]!.entries[0]).toEqual({ text: 'Appeler', role: 'r1', day: 2 });
    expect(() => checkProjectTemplate(named)).not.toThrow();
  });
});

describe('contenu d’un modèle', () => {
  const base = made().content;
  const bad = (over: Partial<ProjectTemplateContent>) => () => checkProjectTemplate({ ...base, ...over });
  it('refuse ce qui ne se tient pas, avec une phrase en français', () => {
    const [a, b, l] = base.items as [ProjectTemplateContent['items'][0], ProjectTemplateContent['items'][0], ProjectTemplateContent['items'][0]];
    expect(bad({ items: [a, a] })).toThrow(/même clé/);
    expect(bad({ roles: [] })).toThrow(/rôle cité/);
    expect(bad({ items: [a, b] })).not.toThrow();
    expect(bad({ items: [a, l], links: [] })).toThrow(/n’existe pas/);
    expect(bad({ links: [...base.links, { from: a.key, to: b.key }] })).toThrow(/s’attendent/);
    expect(bad({ items: [a, { ...b, parent: l.key }, l] })).toThrow(/dans lui-même/);
    expect(bad({ items: [{ ...a, title: ' ' }, b, l] })).toThrow('Chaque élément a un titre.');
    expect(bad({ schemaVersion: 2 as never })).toThrow(/n’a pas la forme attendue/);
    expect(() => parseProjectTemplate('{')).toThrow(/ne se lit pas/);
  });
  it('borne la taille', () => {
    const big = { ...base, items: base.items.map((i) => ({ ...i, fields: { description: 'x'.repeat(100_000) } })) };
    expect(() => encodeProjectTemplate(big)).not.toThrow();
    const many = Array.from({ length: 30 }, (_, n) => ({ ...big.items[0]!, key: `e${n + 10}` }));
    expect(() => encodeProjectTemplate({ ...base, items: many, links: [] })).toThrow(/trop lourd/);
  });
});

describe('la méthode a changé', () => {
  it('ce qui n’a plus de place est retiré et compté ; le modèle reçu n’est pas changé', () => {
    const { content } = made();
    const before = structuredClone(content);
    const later = structuredClone(def);
    later.objectTypes = later.objectTypes.filter((t) => t.key !== 'livrable');
    later.objectTypes.find((t) => t.key === 'action')!.fields = action.fields.filter((f) => f.key !== 'charge' && f.key !== 'suite_de');
    later.phases = later.phases.filter((p) => p.key !== 'realisation');
    later.projectRoles = [];
    const { content: fit, lost } = fitTemplate(content, later);
    expect(lost).toEqual({ items: ['Rapport'], values: 2, phases: 1, links: 0, meetings: [], flows: [], roles: 1 });
    expect(fit.items[1]!.phase).toBe('cadrage');
    expect(content).toEqual(before);
    expect(() => checkProjectTemplate(fit)).not.toThrow();
  });
  it('version retenue : la plus récente sans perte, sinon celle du modèle, sinon la plus récente', () => {
    const { content } = made();
    const poorer = { ...structuredClone(def), objectTypes: def.objectTypes.filter((t) => t.key !== 'livrable') };
    const [v1, v2] = [{ v: 1, definition: def }, { v: 2, definition: poorer }];
    expect(pickVersion(content, [{ v: 2, definition: def }, v1])!.method.v).toBe(2);
    expect(pickVersion(content, [v2, v1])!.method.v).toBe(1);
    expect(lossCount(pickVersion(content, [v2])!.lost)).toBeGreaterThan(0);
    expect(pickVersion(content, [])).toBeNull();
    expect(versionsToTry({ methodVersion: '1.0.0' }, ['1.2.0', '1.1.0', '1.0.0'])).toEqual(['1.2.0', '1.0.0']);
    expect(versionsToTry({ methodVersion: '0.9.0' }, ['1.2.0', '1.1.0'])).toEqual(['1.2.0']);
  });
});

describe('créer un projet depuis un modèle', () => {
  const { content } = made();
  it('pose les dates en jours de travail et les noms sur les rôles', () => {
    // 1er mai 2026 : férié ; le projet commence le lundi 27 avril.
    const { plan, start, finish, methodRoles, obstacles } = planned(content, '2026-04-27', [['r1', 'Sacha Bernard'], ['r2', 'Morgan Leroy']]);
    expect(start).toBe('2026-04-27');
    const [a, b, l] = plan.items;
    expect(a!.fields).toMatchObject({ debut: '2026-04-27', echeance: '2026-05-04', responsable: 'Sacha Bernard' });
    expect(b!.fields).toMatchObject({ debut: '2026-05-06', responsable: 'Morgan Leroy', suite_de: a!.sourceId, relecteurs: ['Sacha Bernard', 'Morgan Leroy'] });
    expect(b!.scheduling!.constraint).toEqual({ type: 'snet', date: '2026-05-05' });
    // Rôle à pourvoir plus tard : le champ reste vide.
    expect(l!.fields).not.toHaveProperty('valideur');
    expect(l!.parentSourceId).toBe(b!.sourceId);
    expect(a!.lists[0]!.details).toEqual([{ assignee: 'Morgan Leroy', dueOn: '2026-04-29' }, { assignee: null, dueOn: null }]);
    expect(plan.projectFields).toMatchObject({ chef_projet: 'Sacha Bernard', date_debut: '2026-04-27' });
    expect(plan.links).toEqual([{ fromSourceId: b!.sourceId, toSourceId: a!.sourceId, lagDays: 1 }]);
    expect(methodRoles).toEqual([{ roleKey: 'chef', person: 'Sacha Bernard' }]);
    expect(finish).toBe(l!.fields.echeance);
    expect(obstacles).toEqual([]);
  });
  it('une date de début chômée part au jour de travail suivant', () => {
    expect(planned(content, '2026-05-01').start).toBe('2026-05-04');
    expect(planFromTemplate({ content, def, startsOn: '', calendar: cal, people: new Map() })).toMatchObject({ ok: false });
    expect(planFromTemplate({ content, def, startsOn: '2999-12-20', calendar: cal, people: new Map() })).toMatchObject({ ok: false });
  });
  it('un champ obligatoire tenu par un rôle rend ce rôle nécessaire ; un autre obstacle est dit', () => {
    const strict = structuredClone(def);
    strict.objectTypes.find((t) => t.key === 'livrable')!.fields.find((f) => f.key === 'valideur')!.required = true;
    expect([...neededRoles(content, strict, cal, '2026-04-27')]).toEqual(['r3']);
    expect(planned(content, '2026-04-27', [['r3', 'Sacha Bernard']], strict).obstacles).toEqual([]);
    strict.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'charge')!.required = true;
    expect(planned(content, '2026-04-27', [['r3', 'Sacha Bernard']], strict).obstacles).toEqual([{ title: 'Réaliser', message: 'Le champ « Charge estimée (j) » est obligatoire.', roles: [] }].map((o) => ({ ...o, message: expect.stringContaining('est obligatoire') })));
  });
});

describe('profils à pourvoir', () => {
  it('un rôle laissé vide revient au profil du même nom, jamais à une personne', () => {
    const { content } = made();
    const labels = { r1: 'Chef de projet', r2: 'Développeur', r3: 'Dominique Roy' } as Record<string, string>;
    const t = { ...content, roles: [...content.roles.map((r) => ({ ...r, label: labels[r.key]! })), { key: 'r9', label: 'Sans usage' }] };
    const known = [{ name: 'Dév', aliases: ['Développeur'], profile: true }, { name: 'Dominique Roy' }];
    const all = openRoles(t, new Map(), known);
    expect([Object.fromEntries(all.people), all.profiles]).toEqual([{ r1: 'Chef de projet', r2: 'Dév' }, ['Chef de projet']]);
    expect(openRoles(t, new Map([['r1', 'Sacha Bernard']]), known).profiles).toEqual([]);
    // Une écriture voisine : la personne n'est pas doublée, le profil est repris.
    const near = openRoles(t, new Map(), [{ name: 'dominique  ROY' }, { name: 'developpeur', profile: true }, { name: 'chef de projet' }]);
    expect([Object.fromEntries(near.people), near.profiles]).toEqual([{ r2: 'developpeur' }, []]);
    const double = { ...t, roles: t.roles.map((r) => ({ ...r, label: `${r.label}, adjoint` })) };
    expect(openRoles(double, new Map(), known)).toEqual({ people: new Map(), profiles: [] });
    expect(openRoles(t, new Map(), null)).toEqual({ people: new Map(), profiles: [] });
  });
  it('un profil du projet devient le rôle du même nom, sans avertissement', () => {
    const lists = new Map([['a1', [{ title: 'À faire', entries: ['Voir avec Alex', 'Appeler Camille'] }]]]);
    const read = { source: source({ listsOf: lists }), method: { key: def.key, version: def.version, name: def.name }, methodRoles: [], calendar: cal, typeKeys: ['action', 'livrable'], withSheet: false };
    const r = templateFromProject({ ...read, profiles: [{ name: 'Alex Petit', aliases: [] }, { name: 'Camille Martin', aliases: [] }] });
    if (!r.ok) throw new Error(r.message);
    expect(r.roles.map((x) => [x.label, x.profile])).toEqual([['Camille Martin', true], ['Alex Petit', true], ['Intervenant 3', undefined]]);
    expect(r.named).toEqual([]);
    // Un profil renommé : son ancien nom, celui d'une personne, n'entre pas dans le modèle, et son texte reste signalé.
    const renamed = templateFromProject({ ...read, profiles: [{ name: 'Développeur', aliases: ['Alex Petit'] }] });
    if (!renamed.ok) throw new Error(renamed.message);
    expect(renamed.roles.map((x) => x.label)).toContain('Développeur');
    expect(JSON.stringify(renamed.content.roles)).not.toContain('Alex');
    expect(renamed.named).toEqual(['Préparer']);
    // Le rôle « Chef de projet » d'une personne laisse son nom au profil qui le porte.
    const chef = templateFromProject({ ...read, methodRoles: [{ key: 'chef', label: 'Alex Petit', person: 'Camille Martin', inMethod: true }], profiles: [{ name: 'Alex Petit', aliases: [] }] });
    expect(chef.ok && chef.roles.slice(0, 2).map((x) => x.label)).toEqual(['Alex Petit 2', 'Alex Petit']);
  });
});

describe('liens et dates de la méthode', () => {
  it('un élément cité par un lien obligatoire est créé avant celui qui le cite', () => {
    const strict = structuredClone(def);
    strict.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'suite_de')!.required = true;
    const { content } = made();
    // « Préparer » cite « Réaliser », placé après lui ; « Réaliser » ne cite rien : lui seul reste à compléter.
    const refs: Record<string, Record<string, string>> = { Préparer: { suite_de: 'e2' } };
    const r = planned({ ...content, items: content.items.map((i) => ({ ...i, refs: refs[i.title] ?? {} })) }, '2026-04-27', [], strict);
    expect(r.plan.items.map((i) => i.title).slice(0, 2)).toEqual(['Réaliser', 'Préparer']);
    expect(r.obstacles.map((o) => o.title)).toEqual(['Réaliser']);
  });
  it('une étape n’a qu’une fin prévue ; seul le début prévu du projet est rempli', () => {
    const { content } = made();
    expect(() => checkProjectTemplate({ ...content, phases: [...content.phases, { phaseKey: 'cadrage', day: 3 }] })).toThrow('deux fins prévues');
    const real = structuredClone(def);
    real.projectFields.unshift({ key: 'debut_reel', label: 'Début réel', type: 'date' });
    const fields = planned({ ...content, projectDays: {} }, '2026-04-27', [], real).plan.projectFields;
    expect(fields).toMatchObject({ date_debut: '2026-04-27' });
    expect(fields).not.toHaveProperty('debut_reel');
  });
});

describe('composer un modèle', () => {
  const start = emptyProjectTemplate({ key: def.key, version: def.version, name: def.name });
  const one = addItem(start, action, 'Une', 'cadrage');
  const two = addItem(one.content, action, 'Deux', 'cadrage');
  const three = addItem(two.content, action, 'Trois', 'cadrage');
  const [a, b, c] = [one.key, two.key, three.key];
  const days = (t: ProjectTemplateContent, k: string) => t.items.find((i) => i.key === k)!.days;

  it('une durée allongée repousse toute la suite, jamais l’inverse', () => {
    let t = addLink(addLink(three.content, def, b, a), def, c, b);
    expect([a, b, c].map((k) => days(t, k))).toEqual([{ debut: 0, echeance: 0 }, { debut: 1, echeance: 1 }, { debut: 2, echeance: 2 }]);
    t = setSpan(t, def, a, { start: 0, end: 4 });
    expect([a, b, c].map((k) => days(t, k).debut)).toEqual([0, 5, 6]);
    t = setSpan(t, def, a, { start: 0, end: 0 });
    expect(days(t, b).debut).toBe(5);
    t = setSpan(t, def, b, { start: 0, end: 0 });
    expect(days(t, b)).toEqual({ debut: 1, echeance: 1 });
    expect(() => checkProjectTemplate(t)).not.toThrow();
  });
  it('refuse une boucle, un lien en double et un lien entre un élément et son parent', () => {
    const t = addLink(addLink(three.content, def, b, a), def, c, b);
    const after = (x: ProjectTemplateContent, k: string) => followable(x, k).map((i) => i.key);
    expect([a, b, c].map((k) => after(t, k))).toEqual([[], [], [a]]);
    expect(addLink(t, def, a, c)).toBe(t);
    const nested = { ...three.content, items: three.content.items.map((i) => (i.key === b ? { ...i, parent: a } : i)) };
    expect([a, b, c].map((k) => after(nested, k))).toEqual([[c], [c], [a, b]]);
    // Ce qu'attend un parent retient ses sous-éléments : la boucle passe aussi par lui.
    expect(after(addLink(nested, def, c, a), b)).toEqual([]);
    expect(followable(t, null)).toHaveLength(3);
  });
  it('un élément à une seule date ne reçoit pas l’autre ; sa contrainte et sa date limite se décalent avec lui', () => {
    const single = { ...two.content, items: two.content.items.map((i) => (i.key === b ? { ...i, days: { echeance: 0 }, scheduling: { constraint: { type: 'mso' as const, day: 0 }, deadline: 3 } } : i)) };
    const t = addLink(setSpan(single, def, a, { start: 0, end: 4 }), def, b, a);
    expect(t.items[1]).toMatchObject({ days: { echeance: 5 }, scheduling: { constraint: { day: 5 }, deadline: 8 } });
    expect(t.items[1]!.days).not.toHaveProperty('debut');
  });
  it('déplacer un élément ne touche pas à un chevauchement qui ne le suit pas', () => {
    const linked = { ...three.content, links: [{ from: b, to: a }] };
    expect(days(setSpan(linked, def, c, { start: 9, end: 9 }), b)).toEqual({ debut: 0, echeance: 0 });
  });
  it('un élément retiré emporte ses liens ; ses sous-éléments remontent', () => {
    const linked = addLink(three.content, def, b, a);
    const nested = { ...linked, items: linked.items.map((i) => (i.key === c ? { ...i, parent: b, refs: { suite_de: b } } : i)) };
    const t = removeItem(nested, def, b);
    expect(t.links).toEqual([]);
    expect(t.items.map((i) => [i.key, i.parent, i.refs])).toEqual([[a, undefined, {}], [c, undefined, {}]]);
  });
  it('un parent montre la période de ses sous-éléments', () => {
    const nested = setSpan({ ...three.content, items: three.content.items.map((i) => (i.key === c ? { ...i, parent: b } : i)) }, def, c, { start: 4, end: 7 });
    expect(shownSpans(nested, def).get(b)).toEqual({ start: 4, end: 7 });
  });
  it('rôles : ajoutés, posés, comptés ; les autres données de la tâche restent', () => {
    const { content: withRole, key } = addRole(made().content, 'Testeur');
    const t = setMethodRole(setItem(withRole, 'e1', { people: { responsable: [key] } }), 'sponsor', key);
    expect(t.items[0]).toMatchObject({ people: { responsable: [key] }, labels: ['Urgent'], fields: { charge: 3 } });
    expect(heldBy(t, key)).toBe(2);
    const bare = removeRole(addRole(t, '').content, key);
    expect([bare.roles.at(-1)!.label, bare.items[0]!.people, bare.methodRoles['sponsor']]).toEqual(['', {}, undefined]);
    expect(nextKey('e', ['e1', 'e9', 'x'])).toBe('e10');
  });
});
