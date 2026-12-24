/**
 * D-586 (UC-39), écran d'analyse d'un agenda : choix pour tout un groupe, et choix gardés d'une comparaison à la suivante.
 * Calcul pur (`agenda/review.ts`), sur les lignes que rend le vrai moteur.
 */
import { describe, expect, it } from 'vitest';
import { momentsOf } from '../../src/core/connectors/agenda/moments';
import { agendaTotals, baseOf, choicesProblem, conflictKey, planAgenda, type AgendaChoices, type AgendaLink, type AgendaObject, type AgendaPlanInput, type AgendaRow } from '../../src/core/connectors/agenda/plan';
import type { AgendaEvent } from '../../src/core/connectors/agenda/port';
import { groupChoices, grouped, keepChoices, withDecision } from '../../src/renderer/features/connectors/agenda/review';

const object = (n: number, over: Partial<AgendaObject> = {}): AgendaObject => ({ key: `r${n}@project-os`, kind: 'meeting', itemId: `r${n}`, phaseKey: null, ref: `REU-${n}`, title: `Point ${n}`, when: { date: `2026-11-${10 + n}` }, place: '', done: false, ...over });
const event = (o: AgendaObject, over: Partial<AgendaEvent> = {}): AgendaEvent => ({ id: `/e/${o.key}`, uid: o.key, etag: '"1"', ownKey: o.key, title: o.title, description: '', location: o.place ?? '', ...momentsOf(o.when), cancelled: false, private: false, recurring: false, ...over });
const link = (o: AgendaObject, over: Partial<AgendaLink> = {}): AgendaLink => ({ key: o.key, itemId: o.itemId, eventId: `/e/${o.key}`, foreign: false, state: 'followed', base: baseOf(o), ...over });
const gone = (o: AgendaObject) => ({ key: o.key, kind: o.kind, itemId: o.itemId, ref: o.ref, title: o.title, reason: 'Cet élément a été supprimé du projet.' });
const rowsOf = (over: Partial<AgendaPlanInput>): AgendaRow[] =>
  planAgenda({ projectName: 'P', objects: [], gone: [], links: [], events: [], fetched: new Map(), include: { actions: true, meetings: true, milestones: true }, proposeNew: true, from: '2026-11-01', to: '2026-12-01', stationZone: 'Europe/Paris', writable: true, ...over }).rows;
const only = (rows: AgendaRow[], key: string) => {
  const g = grouped(rows).find((x) => x.key === key)!;
  return { labels: (c: AgendaChoices = {}) => groupChoices(g, c).map((x) => `${x.label}${x.current ? ' *' : ''}`), pick: (label: string, c: AgendaChoices = {}) => withDecision(c, groupChoices(g, c).find((x) => x.label === label)!) };
};
const [a, b, d] = [object(1), object(2), object(3)];

describe('choix pour tout un groupe', () => {
  it('à envoyer : ne rien envoyer, tout envoyer, ne plus rien suivre ; rien d’autre, et rien sur une seule ligne', () => {
    const rows = rowsOf({ objects: [a, b, d] });
    const g = only(rows, 'send');
    expect(g.labels()).toEqual(['Tout envoyer dans l’agenda *', 'Ne plus rien suivre', 'Ne rien envoyer']);
    const none = g.pick('Ne rien envoyer');
    expect(agendaTotals(rows, none)).toMatchObject({ toAgenda: 0, settled: 0 });
    expect(g.labels(none)).toEqual(['Tout envoyer dans l’agenda', 'Ne plus rien suivre', 'Ne rien envoyer *']);
    expect(only(rowsOf({ objects: [a] }), 'send').labels()).toEqual([]);
  });

  it('réunions retirées du projet : tout retirer de l’agenda, sauf ce que Project OS n’a pas écrit, qui garde son choix', () => {
    const rows = rowsOf({ gone: [a, b, d].map(gone), links: [link(a), link(b), link(d, { foreign: true })], events: [event(a), event(b), event(d)] });
    const g = only(rows, 'attention');
    expect(g.labels()).toEqual(['Tout retirer de l’agenda (2 sur 3)', 'Ne plus rien suivre', 'Ne rien faire *']);
    const c = g.pick('Tout retirer de l’agenda (2 sur 3)', { rows: { [`object:${d.key}`]: 'unfollow' } });
    expect(c.rows).toEqual({ [`object:${a.key}`]: 'remove', [`object:${b.key}`]: 'remove', [`object:${d.key}`]: 'unfollow' });
    expect(choicesProblem(rows, c)).toBeNull();
    expect(agendaTotals(rows, c)).toMatchObject({ toAgenda: 2, settled: 1, signals: 0 });
  });

  it('un conflit se tranche champ par champ : aucun choix d’ensemble ne le touche', () => {
    const clash = (o: AgendaObject) => ({ object: { ...o, title: `${o.title} nord` }, event: event(o, { title: `${o.title} sud` }) });
    const [x, y] = [clash(a), clash(b)];
    expect(only(rowsOf({ objects: [x.object, y.object], links: [link(a), link(b)], events: [x.event, y.event] }), 'attention').labels()).toEqual([]);
    const [e, f] = [object(4), object(5)];
    const rows = rowsOf({ objects: [x.object], gone: [gone(e), gone(f)], links: [link(a), link(e), link(f)], events: [x.event, event(e), event(f)] });
    const g = only(rows, 'attention');
    expect(g.labels()).toEqual(['Tout retirer de l’agenda (2 sur 3)', 'Ne plus rien suivre (2 sur 3)', 'Ne rien faire (2 sur 3) *']);
    expect(Object.keys(g.pick('Ne rien faire (2 sur 3)').rows!)).not.toContain(`object:${a.key}`);
  });

  it('un événement que Project OS n’a pas écrit ne se modifie pas par un choix d’ensemble : ses invités peuvent être prévenus', () => {
    const moved = (o: AgendaObject): AgendaObject => ({ ...o, title: `${o.title} bis` });
    const rows = rowsOf({ objects: [a, b, d].map(moved), links: [link(a), link(b), link(d, { foreign: true })], events: [event(a), event(b), event(d)] });
    const g = only(rows, 'changes');
    expect(g.labels()).toEqual(['Tout mettre à jour (2 sur 3) *', 'Ne rien mettre à jour']);
    const c = g.pick('Tout mettre à jour (2 sur 3)', g.pick('Ne rien mettre à jour'));
    expect(c.rows).toMatchObject({ [`object:${a.key}`]: 'apply', [`object:${b.key}`]: 'apply', [`object:${d.key}`]: 'skip' });
  });

  it('nouveaux événements : tout cocher, tout décocher ; identiques : tout relier ; non suivis : tout suivre à nouveau', () => {
    const strangers = [a, b].map((o) => event(o, { ownKey: null, uid: `x-${o.key}` }));
    expect(only(rowsOf({ events: strangers }), 'new').labels()).toEqual(['Tout cocher', 'Tout décocher *']);
    expect(only(rowsOf({ objects: [a, b], events: strangers }), 'same').labels()).toEqual(['Tout relier *', 'Ne rien relier']);
    expect(only(rowsOf({ objects: [a, b], links: [a, b].map((o) => link(o, { state: 'unfollowed', eventId: null })) }), 'unfollowed').labels()).toEqual(['Tout suivre à nouveau', 'Ne rien suivre à nouveau *']);
  });
});

describe('choix gardés d’une comparaison à la suivante', () => {
  const read = (over: Partial<AgendaEvent> = {}) => rowsOf({ gone: [gone(a), gone(b)], links: [link(a), link(b)], events: [event(a), event(b, over)] });
  const chosen: AgendaChoices = { rows: { [`object:${a.key}`]: 'remove', [`object:${b.key}`]: 'remove' } };

  it('lignes identiques : tout est gardé ; ligne changée : revient à la proposition et se compte', () => {
    expect(keepChoices(read(), read(), chosen)).toEqual({ choices: { ...chosen, conflicts: {} }, redo: 0 });
    expect(keepChoices(read(), read({ etag: '"2"' }), chosen)).toEqual({ choices: { rows: { [`object:${a.key}`]: 'remove' }, conflicts: {} }, redo: 1 });
  });

  it('ligne disparue, ou jamais choisie : rien à refaire', () => {
    expect(keepChoices(read(), [], chosen)).toEqual({ choices: { rows: {}, conflicts: {} }, redo: 0 });
    expect(keepChoices(read(), read({ etag: '"2"' }), {})).toEqual({ choices: { rows: {}, conflicts: {} }, redo: 0 });
  });

  it('conflit tranché : gardé si la ligne est la même, à refaire si l’agenda a encore changé', () => {
    const clash = (title: string) => rowsOf({ objects: [{ ...a, title: 'Point nord' }], links: [link(a)], events: [event(a, { title })] });
    const key = conflictKey(`object:${a.key}`, 'title');
    const c: AgendaChoices = { conflicts: { [key]: 'agenda' } };
    expect(keepChoices(clash('Point sud'), clash('Point sud'), c)).toEqual({ choices: { rows: {}, conflicts: { [key]: 'agenda' } }, redo: 0 });
    expect(keepChoices(clash('Point sud'), clash('Point est'), c)).toEqual({ choices: { rows: {}, conflicts: {} }, redo: 1 });
  });
});
