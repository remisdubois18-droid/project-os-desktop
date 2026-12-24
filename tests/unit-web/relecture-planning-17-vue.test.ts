/**
 * planning-17 (relecture d'ensemble) — le clavier sur la vraie `GanttView` assemblée : corriger une durée, continuer, puis « Annuler », sans jamais perdre
 * le focus. L'application est un faux pont ; ses écritures attendent que l'essai les laisse finir.
 */
import { createElement } from 'react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { gestures, installPetitDocument, settle } from '../helpers/petit-dom';

vi.mock('@svar-ui/react-gantt', () => ({ Gantt: () => null, registerScaleUnit: () => undefined }));

const def = {
  objectTypes: [{ key: 'carte', label: 'Carte', traits: [], fields: [], roles: { start: 'debut', due: 'echeance' }, workflow: 'wf' }],
  workflows: [{ key: 'wf', states: [{ key: 'afaire', label: 'À faire', category: 'todo' }] }],
  phases: [],
  views: [],
} as unknown as MethodDefinition;
let stored = { id: 'i1', projectId: 'p', typeKey: 'carte', ref: 'A-1', title: 'Poncer', state: 'afaire', fields: { debut: '2027-02-01', echeance: '2027-02-02' }, phase: null, rev: 1, deletedAt: null } as unknown as Item;
let release: () => void = () => undefined;
const doc = installPetitDocument();
Object.assign(globalThis, {
  projectOs: {
    invoke: async (method: string, params: { fields: object }) => {
      if (method === 'items.update') {
        await new Promise<void>((done) => (release = done));
        stored = { ...stored, fields: { ...stored.fields, ...params.fields }, rev: stored.rev + 1 };
        return { ok: true, data: stored };
      }
      if (method === 'items.get') return { ok: true, data: stored };
      if (method === 'links.list') return { ok: true, data: [] };
      return method.startsWith('batch.') ? { ok: true, data: { id: 'lot' } } : { ok: false, error: { code: 'UNSUPPORTED', message: method } };
    },
    on: () => () => undefined,
  },
});
const { createRoot } = await import('react-dom/client');
const { GanttView } = await import('../../src/renderer/features/projects/gantt/GanttView');
const person = gestures(doc);
let root: ReturnType<typeof createRoot>;
const draw = async () => {
  const ctx = { project: { id: 'p', name: 'Atelier', status: 'active', fields: {} }, method: { definition: def }, items: [stored], moduleData: {}, openItem: () => undefined };
  root.render(createElement(GanttView, { view: { key: 'planning', kind: 'timeline', label: 'Planning', typeKeys: ['carte'] }, ctx } as never));
  for (let i = 0; i < 12; i++) await settle();
};
const finish = async () => {
  release();
  for (let i = 0; i < 12; i++) await settle();
  await draw();
};
const here = () => (doc.activeElement === doc.body ? 'la page' : (doc.activeElement.getAttribute('aria-label') ?? doc.activeElement.getAttribute('data-testid') ?? doc.activeElement.textContent));

beforeAll(async () => {
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  root = createRoot(host as unknown as Element);
  await draw();
});
afterAll(() => root.unmount());

it('fin corrigée, puis « Annuler » : le focus reste dans la case, sur le bouton, puis dans le Gantt', async () => {
  const button = (start: string) => doc.body.querySelectorAll('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent).startsWith(start))!;
  button('Fin de A-1').focus();
  await person.key('Enter');
  await person.type('2027-02-04');
  await person.key('Enter');
  expect(here()).toBe('Fin de A-1 : 02/02/2027. Changer');
  await finish();
  expect(here()).toBe('Fin de A-1 : 04/02/2027. Changer');

  doc.body.querySelector('[data-testid="gantt-undo"]')!.focus();
  await person.key('Enter');
  expect(here()).toBe('gantt-undo');
  // Une seconde Entrée pendant l'annulation ne la relance pas.
  await person.key('Enter');
  await finish();
  expect([doc.body.querySelector('[data-testid="gantt-undo"]'), here()]).toEqual([null, 'gantt-view']);
  expect(stored.fields.echeance).toBe('2027-02-02');
});
