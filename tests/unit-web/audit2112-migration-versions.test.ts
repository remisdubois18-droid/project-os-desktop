/**
 * Audit du 21/12/2026 (NOV-18) : une ligne commune aux versions plus récentes et antérieures ; le signal « importée d'un
 * fichier » (STU-01, demande n° 153) y reste, dans les deux listes.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { simpleMethod } from '../../src/core/methods/builtin';
import { lossWords, VersionTarget } from '../../src/renderer/features/projects/MigrationPanel';

const version = (origin: 'created' | 'imported', key = 'org.ma-methode') => ({ key, version: '1.2.0', name: 'Ma méthode', status: 'published', origin }) as never;
const render = (v: never, newer: boolean) => renderToStaticMarkup(createElement(VersionTarget, { version: v, newer, onExamine: () => undefined }));

describe('ligne d’une version proposée à la migration', () => {
  it('plus récente ou antérieure, avec le bouton d’examen', () => {
    expect(render(version('created'), true)).toContain('plus récente');
    expect(render(version('created'), false)).toContain('antérieure');
    expect(render(version('created'), true)).toMatch(/<button[^>]*>Examiner le passage à la version 1\.2\.0<\/button>/);
  });
  it('version importée d’un fichier : signalée dans les deux listes', () => {
    expect(render(version('imported'), true)).toContain('importée d’un fichier');
    expect(render(version('imported'), false)).toContain('importée d’un fichier');
    expect(render(version('created'), true)).not.toContain('importée d’un fichier');
  });
});

describe('V-21 : valeur retirée au changement de version, dite en mots', () => {
  const action = simpleMethod.objectTypes.find((t) => t.key === 'action')!;
  const choice = action.fields.find((f) => f.type === 'enum')!;
  const loss = (field: string, value: unknown, itemId: string | null = 'i1') => ({ itemId, ref: itemId ? `${action.refPrefix}-3` : 'Projet', field, value });
  it('libellé du champ et du choix, pas leur clé', () => {
    const option = choice.options![0]!;
    expect(lossWords(loss(choice.key, option.key), simpleMethod, [])).toBe(`${action.refPrefix}-3 — ${choice.label} : ${option.label}`);
  });
  it('statut, étape et fiche projet', () => {
    const state = simpleMethod.workflows.find((w) => w.key === action.workflow)!.states[1]!;
    expect(lossWords(loss('state', state.key), simpleMethod, [])).toBe(`${action.refPrefix}-3 — Statut : ${state.label}`);
    const f = simpleMethod.projectFields[0]!;
    expect(lossWords(loss(f.key, 'x', null), simpleMethod, [])).toContain(`Projet — ${f.label} : `);
  });
  it('ancienne version pas encore lue : libellé du plan, valeur telle quelle', () => {
    expect(lossWords(loss('cout', 12), null, [{ typeKey: 'action', fieldKey: 'cout', label: 'Coût estimé', change: 'removed', affectedItems: 1 }])).toBe(`${action.refPrefix}-3 — Coût estimé : 12`);
  });
});
