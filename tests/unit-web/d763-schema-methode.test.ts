/** D-763, D-765 — rendu réel du schéma de la méthode : en édition et en lecture, sans aucune clé, chaque bouton nommé. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { etapes_2_0_0 } from '../../src/core/methods/library/etapes-2.0.0';
import { methodColumns, sameItem, type MapItem } from '../../src/core/studio/method-map';
import { ColumnCards, EndColumn, MethodMapReading, MethodWide, type MapEdit } from '../../src/renderer/features/studio/MethodMap';

const def = etapes_2_0_0;
const noop = () => undefined;
const editing = (selected: MapItem | null = null, wrong: MapItem | null = null): MapEdit => ({ selected, hasProblem: (i) => sameItem(i, wrong), onPick: noop, onRename: noop, onAdd: noop, onMove: noop, onAsk: noop });
const columns = methodColumns(def);
const first = def.phases[0]!;
const html = (edit: MapEdit) =>
  renderToStaticMarkup(createElement('div', null, createElement(ColumnCards, { column: columns[0]!, name: first.label, edit }), createElement(EndColumn, { column: columns.at(-1)!, edit }), createElement(MethodWide, { def, edit })));
const document = def.deliverables![0]!;

describe('schéma en édition', () => {
  it('aucune clé ni identifiant de la méthode dans la page', () => {
    const out = html(editing()) + renderToStaticMarkup(createElement(MethodMapReading, { def }));
    const internal = [def.key, ...def.workflows.map((w) => w.key), ...def.deliverables!.map((d) => d.id), ...def.expectedMeetings!.map((m) => m.id), ...def.phases.flatMap((p) => (p.points ?? []).map((x) => x.id))].filter((k) => /[_.\d]/.test(k));
    expect(internal.length).toBeGreaterThan(5);
    for (const k of internal) expect(out, k).not.toContain(k);
  });

  it('chaque ajout dit où il ajoute ; la fin du projet n’a pas de validation à ajouter', () => {
    const out = html(editing());
    for (const name of ['Nouveau document', 'Nouvelle réunion', 'Nouvelle validation']) expect(out).toContain(`aria-label="${name} dans « ${first.label} »"`);
    expect(out).toContain('aria-label="Nouveau document dans « Fin du projet »"');
    expect(out).not.toContain('Nouvelle validation dans « Fin du projet »');
  });

  it('la case choisie et la case à corriger se disent autrement que par la couleur', () => {
    const item: MapItem = { kind: 'document', id: document.id };
    const out = html(editing(item, item));
    expect(out.match(/aria-current="true"/g)).toHaveLength(1);
    expect(out).toContain('à corriger, ');
    expect(html(editing())).not.toContain('à corriger');
  });

  it('documents et réunions se glissent ; une validation, non', () => {
    const cards = html(editing()).match(/<button[^>]*studio-map-card[^>]*>/g)!;
    for (const c of cards) expect(c.includes('draggable="true"'), c).toBe(/data-map="(document|meeting)"/.test(c));
  });

  it('statuts, règles et rôles de toute la méthode', () => {
    const out = html(editing());
    for (const w of def.workflows) expect(out).toContain(w.states[0]!.label);
    expect(out).toContain('Règles « Si… alors… »');
    const none = renderToStaticMarkup(createElement(MethodWide, { def: { ...def, workflows: [] }, edit: editing() }));
    expect(none).toContain('Aucun statut');
    for (const r of def.projectRoles ?? []) expect(out).toContain(r.label);
  });
});

describe('schéma en lecture (D-765)', () => {
  it('les mêmes cases, sans aucun bouton ni rien à glisser', () => {
    const out = renderToStaticMarkup(createElement(MethodMapReading, { def }));
    expect(out).not.toMatch(/<button|draggable|<input|<select/);
    for (const c of columns.flatMap((x) => [...x.documents, ...x.meetings, ...x.points])) expect(out).toContain(c.label);
    expect(out).toContain('Fin du projet');
  });
});
