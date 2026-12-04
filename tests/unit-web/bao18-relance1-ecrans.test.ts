/**
 * BAO-18, relance 1 — écrans et textes : « Créer l'action suivante » proposé seulement avec les droits de réclamer l'exécution (`press`) et de créer
 * (`create`), sinon la phrase le dit ; l'aide et le guide disent ce que l'action suivante ne reprend pas (parent, étape, pièces jointes, dépendances,
 * commentaires). Le guide est lu par `tests/unit/bao18-relance1-guide.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AutomationState, DueRepeatRecord } from '../../src/core/contracts/api/automations';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { StatusRepeatPanel, type StatusRepeatPanelProps } from '../../src/renderer/features/projects/status-repeat/StatusRepeatSection';
import * as M from '../../src/renderer/features/projects/status-repeat/status-repeat-messages';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';
const S = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d';
const def = structuredClone(blankMethod) as MethodDefinition;
const repeat: DueRepeatRecord = { series: S, cardId: I, viewKey: 'kanban', unit: 'month', every: 1, anchorDay: 10, paused: false, archivedAt: null };
const state: AutomationState = { projectId: P, paused: false, buttons: [], runs: [], dueRepeats: [repeat], dueOccurrences: [], cardRepeats: [] } as never;
const render = (rights: { press: boolean; create: boolean }) =>
  renderToStaticMarkup(
    createElement(StatusRepeatPanel, {
      item: { id: I, projectId: P, typeKey: 'action', title: 'Relevé', ref: 'A-4', state: 'fait', fields: { echeance: '2026-03-10' }, deletedAt: null } as never,
      def,
      projectId: P,
      ui: { dueSet: true, me: 'Moi', today: () => '2026-03-10', setDueRepeat: async () => undefined, state, rights } as unknown as StatusRepeatPanelProps['ui'],
      writable: true,
      note: null,
      busy: false,
      onCreate: () => undefined,
      onUndo: () => undefined,
      onCloseNote: () => undefined,
      messageRef: { current: null },
    }),
  );

describe('BAO-18 relance 1 : écrans et textes', () => {
  it('« Créer l’action suivante » seulement avec les droits press et create ; sinon la phrase le dit', () => {
    expect(render({ press: true, create: true })).toContain('>Créer l’action suivante<');
    for (const r of [{ press: false, create: true }, { press: true, create: false }, { press: false, create: false }]) {
      const out = render(r);
      expect(out).not.toContain('status-repeat-create');
      expect(out).toContain(M.STATUS_NO_RIGHT);
    }
  });

  it('l’aide dit ce que l’action suivante ne reprend pas', () => {
    for (const w of ['ne reprend pas', 'étape', 'pièces jointes', 'dépendances', 'commentaires']) expect(M.STATUS_HELP).toContain(w);
    // FINITIONS-D280 F3 (BAO-18-D4) : l'élément parent est repris ; il n'est plus dans la liste de ce qui ne l'est pas.
    expect(M.STATUS_HELP).toContain('garde son élément parent');
    expect(M.STATUS_HELP).not.toMatch(/ne reprend pas l’élément parent/);
  });

  it('le message dit quand le parent n’a pas pu être repris (FINITIONS-D280 F3)', () => {
    expect(M.statusCreated('A-5', '2026-04-10', 0)).not.toContain(M.STATUS_PARENT_DROPPED);
    expect(M.statusCreated('A-5', '2026-04-10', 0, true)).toBe(`Action suivante créée : A-5, échéance le 10/04/2026, au statut de départ. ${M.STATUS_PARENT_DROPPED} L’action terminée reste telle quelle.`);
  });

});
