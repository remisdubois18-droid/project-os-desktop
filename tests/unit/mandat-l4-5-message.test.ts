/**
 * Mandat D-288, tranche l4-5 (S12-c) — message de relève à copier (`src/core/communications/handover-message.ts`) : un message par projet, rien
 * de non lu n'y figure, rien n'est envoyé (Q7 ouverte). Données fictives.
 */
import { describe, expect, it } from 'vitest';

const MODULE = '../../src/core/communications';
const m = (await import(MODULE)) as Partial<typeof import('../../src/core/communications/handover-message')>;

const candidate = (projectId: string, projectName: string, itemId: string, ref: string, title: string, due: string | null = null) => ({
  projectId,
  projectName,
  itemId,
  ref,
  title,
  rev: 1,
  field: 'responsable',
  due,
});
const plan = {
  candidates: [
    candidate('pf', 'École Ferry', 'b', 'A-3', 'Baies', '2026-12-11'),
    candidate('pf', 'École Ferry', 'c', 'A-4', 'Recette des baies'),
    candidate('pj', 'École Jaurès', 'f', 'A-7', 'Fibre'),
  ],
};
const meta = { from: 'Paul', to: 'Marie Martin', date: '2026-12-09', author: 'Claire' };

describe('mandat-l4-5 — message de relève, à copier', () => {
  it('exporté par le noyau « Communications »', () => {
    expect(typeof m.handoverMessages).toBe('function');
  });

  it('un message par projet, avec les seules actions réaffectées de ce projet', () => {
    const out = m.handoverMessages!(plan, ['b', 'c', 'f'], meta);
    expect(out.map((x) => [x.projectId, x.projectName])).toEqual([
      ['pf', 'École Ferry'],
      ['pj', 'École Jaurès'],
    ]);
    const ferry = out[0]!.text;
    expect(ferry).toContain('Objet : Relève de Paul par Marie Martin — École Ferry');
    expect(ferry).toContain('Marie Martin reprend, dans le projet « École Ferry », 2 actions :');
    // Accord par `plural()` : une seule action.
    expect(out[1]!.text).toContain('Marie Martin reprend, dans le projet « École Jaurès », 1 action :');
    expect(ferry).toContain('- A-3 Baies (échéance 11/12/2026)');
    expect(ferry).toContain('- A-4 Recette des baies');
    expect(ferry).not.toContain('A-7');
    expect(ferry).toContain('Claire');
    expect(ferry).toContain('09/12/2026');
    expect(out[1]!.text).toContain('- A-7 Fibre');
    expect(out[1]!.text).not.toContain('A-3');
  });

  it('rien de non lu : un identifiant écrit hors des actions lues n’est jamais nommé ; un projet sans action réaffectée n’a pas de message', () => {
    const out = m.handoverMessages!(plan, ['b', 'secret'], meta);
    expect(out.map((x) => x.projectId)).toEqual(['pf']);
    expect(out[0]!.text).not.toContain('secret');
    expect(out[0]!.text).not.toContain('A-4');
    expect(m.handoverMessages!(plan, [], meta)).toEqual([]);
  });

  it('texte saisi neutralisé (aucune variable, une ligne) ; rien n’est dit envoyé', () => {
    const out = m.handoverMessages!({ candidates: [candidate('pf', 'École {{projet}}', 'b', 'A-3', 'Baies\nsuite')] }, ['b'], { ...meta, to: 'Marie {{x}}' });
    expect(out[0]!.text).not.toContain('{{');
    expect(out[0]!.text).toContain('- A-3 Baies suite');
    expect(out[0]!.text).not.toMatch(/envoy/i);
  });
});
