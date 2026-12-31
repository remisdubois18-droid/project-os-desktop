/**
 * D-1415 : ce qui est nouveau est signalé jusqu'à ce qu'on ouvre sa rubrique, et « Toutes les fonctions » n'oublie rien. Les deux viennent
 * des gestes de la recherche : un geste sans besoin, ou une version mal écrite, échoue ici.
 */
import { describe, expect, it } from 'vitest';
import nouveautes from '../../docs/guide/NOUVEAUTES.md?raw';
import { compareVersions } from '../../src/core/updates/manifest';
import { everySpace, spaceOfTab } from '../../src/renderer/features/projects/projectNavAdapter';
import { workspaceSections } from '../../src/renderer/features/registry';
import { APP_GESTURES, PROJECT_GESTURES } from '../../src/renderer/features/search/gestures';
import { allFunctions, answers, NEEDS } from '../../src/renderer/shell/menu/all-functions';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import { firstMarks, isUnseen, newEntries, newTabs, parseMarks, type NewMarks } from '../../src/renderer/shell/new-marks';

const entries = [...SHELL_ENTRIES, ...workspaceSections()].map((e) => ({ key: e.key, label: e.label }));
const lines = allFunctions(entries);
const all = [...PROJECT_GESTURES, ...APP_GESTURES];
const dated = all.filter((g) => g.since);
const latest = dated.map((g) => g.since!).sort(compareVersions).at(-1)!;
const OLD: NewMarks = { base: '0.10.10', seen: [] };
const HOUR = 3600 * 1000;

describe('D-1415 : signaler ce qui est nouveau', () => {
  it('un poste neuf ne signale rien, un poste qui a déjà servi signale les versions d’après', () => {
    const now = Date.parse('2027-01-10T12:00:00Z');
    const fresh = firstMarks(new Date(now - HOUR).toISOString(), now);
    const used = firstMarks(new Date(now - 72 * HOUR).toISOString(), now);
    expect(all.filter((g) => isUnseen(g, fresh))).toEqual([]);
    expect(all.filter((g) => isUnseen(g, used)).length).toBeGreaterThan(0);
  });

  it('ouvrir la rubrique éteint sa fonction, et elle seule ; la case éteint tout', () => {
    const gesture = APP_GESTURES.find((g) => g.since === latest) ?? PROJECT_GESTURES.find((g) => g.since === latest)!;
    expect(isUnseen(gesture, OLD)).toBe(true);
    const seen: NewMarks = { ...OLD, seen: [gesture.label] };
    expect(isUnseen(gesture, seen)).toBe(false);
    expect(all.filter((g) => isUnseen(g, OLD)).length - all.filter((g) => isUnseen(g, seen)).length).toBe(1);
    expect(all.filter((g) => isUnseen(g, { ...OLD, off: true }))).toEqual([]);
    expect(all.filter((g) => isUnseen(g, null))).toEqual([]);
  });

  it('chaque fonction nouvelle a une rubrique où son point se voit', () => {
    const nav = everySpace();
    const marked = new Set([...newTabs(OLD, nav).values(), ...newEntries(OLD, 'groups').values()].flat());
    expect(all.filter((g) => isUnseen(g, OLD) && !marked.has(g.label)).map((g) => g.label)).toEqual([]);
    for (const tab of newTabs(OLD, nav).keys()) expect(spaceOfTab(nav, tab), tab).toBeTruthy();
  });

  it('une version signalée est une version connue ou celle qui se prépare', () => {
    const known = [...nouveautes.matchAll(/^## (\d+\.\d+\.\d+)/gmu)].map((m) => m[1]!);
    expect(known.length).toBeGreaterThan(3);
    const top = known.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    const next = top.replace(/\d+$/, (n) => String(Number(n) + 1));
    expect([...new Set(dated.map((g) => g.since!))].filter((v) => !known.includes(v) && v !== next)).toEqual([]);
  });

  it('un réglage abîmé est ignoré, jamais une erreur', () => {
    for (const text of [null, '', '{', '[]', '{"base":3,"seen":[]}', '{"base":"0.10.10"}', '{"base":"x","seen":[]}']) expect(parseMarks(text), String(text)).toBeNull();
    expect(parseMarks('{"base":"0.10.10","seen":["a",4],"off":true}')).toEqual({ base: '0.10.10', seen: ['a'], off: true });
  });
});

describe('D-1415 : toutes les fonctions, par besoin', () => {
  it('chaque geste de la recherche est là, une seule fois', () => {
    const labels = lines.map((l) => l.label);
    expect(all.filter((g) => !labels.includes(g.label)).map((g) => g.label)).toEqual([]);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });

  it('chaque rubrique de l’application et d’un projet complet est atteinte', () => {
    const reached = new Set(lines.map((l) => l.entry));
    expect(entries.filter((e) => e.key !== 'shell:help' && !reached.has(e.key)).map((e) => e.key)).toEqual([]);
  });

  it('chaque besoin a ses fonctions, aucune n’est sans besoin', () => {
    const known = new Set(NEEDS.map((n) => n.key));
    expect(lines.filter((l) => !known.has(l.need))).toEqual([]);
    for (const n of NEEDS) expect(lines.filter((l) => l.need === n.key).length, n.title).toBeGreaterThan(1);
  });

  it('une fonction qui se prépare dans les réglages dit une rubrique qui existe', () => {
    const before = lines.flatMap((l) => l.before ?? []);
    expect(before.length).toBeGreaterThan(0);
    for (const key of before) expect(entries.some((e) => e.key === key), key).toBe(true);
  });

  it('un RAID sans la partie demandée n’y mène pas', () => {
    const nav = { projectId: 'p', projectName: 'P', openTab: () => undefined, groups: everySpace() };
    const risk = lines.find((l) => l.space === 'risks')!;
    expect(risk.tab!(nav)).toBeTruthy();
    expect(risk.tab!({ ...nav, raidMissing: ['risks'] })).toBeUndefined();
  });

  it('une rubrique absente ne propose rien qui y mène', () => {
    expect(allFunctions(entries.filter((e) => e.key !== 'people')).some((l) => l.entry === 'people')).toBe(false);
  });

  it('se cherche avec ses mots, sans les accents, et par besoin', () => {
    const found = (q: string) => lines.filter((l) => answers(l, q)).map((l) => l.label);
    expect(found('dicter')).toContain('Dicter une tâche');
    expect(found('organigramme').length).toBeGreaterThan(0);
    expect(found('proteger sauvegarder').length).toBeGreaterThan(0);
    expect(found('zzzz')).toEqual([]);
    expect(found('')).toHaveLength(lines.length);
  });
});
