/**
 * stu-T7 — Éléments de départ proposés à la création d'un projet (Q-STU-4) : appel de création de chaque élément (élément ou
 * réunion), valeurs demandées à la création, coché par défaut, champs d'exemple éditables au Studio.
 */
import { describe, expect, it } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition, type StarterItemDef } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import {
  isStarterMeeting,
  starterBlockIssues,
  starterCheckedByDefault,
  starterExampleFields,
  starterFieldsToAsk,
  starterItems,
  starterRequest,
} from '../../src/core/studio/starter-items';

const def: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  modules: {
    ...(phasesMethod_1_0_0.modules ?? {}),
    [STARTER_MODULE_ID]: {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage', fields: { description: 'Objectifs.' } },
        { key: 'action', typeKey: 'action', title: 'Recenser', fields: { priorite: 'haute' }, checked: false },
        { key: 'transverse', typeKey: 'decision', title: 'Choisir', phase: null },
        { key: 'lancement', typeKey: 'reunion', title: 'Lancement', meetingType: 'generique' },
      ],
    },
  },
};
const item = (key: string) => starterItems(def).find((i) => i.key === key)!;

describe('stu-T7 : création des éléments de départ', () => {
  it('le bloc d’essai est valide (sinon les cas suivants ne prouvent rien)', () => {
    expect(starterBlockIssues(def)).toEqual([]);
  });

  it('coché par défaut, sauf `checked: false`', () => {
    expect(starterCheckedByDefault(item('note'))).toBe(true);
    expect(starterCheckedByDefault(item('action'))).toBe(false);
  });

  it('élément : `items.create` avec phase, valeurs d’exemple et valeurs demandées (qui l’emportent)', () => {
    expect(starterRequest(def, item('note'), 'p1')).toEqual({
      method: 'items.create',
      params: { projectId: 'p1', typeKey: 'livrable', title: 'Note de cadrage', fields: { description: 'Objectifs.' }, phase: 'cadrage' },
    });
    expect(starterRequest(def, item('action'), 'p1', { priorite: 'basse', responsable: 'Lou' }).params).toMatchObject({ fields: { priorite: 'basse', responsable: 'Lou' } });
    // Phase explicitement nulle : transverse (transmise telle quelle) ; absente : phase courante (rien transmis).
    expect(starterRequest(def, item('transverse'), 'p1').params).toMatchObject({ phase: null });
    expect('phase' in starterRequest(def, item('action'), 'p1').params).toBe(false);
  });

  it('valeur demandée vide : ignorée (la valeur d’exemple reste)', () => {
    expect(starterRequest(def, item('action'), 'p1', { priorite: '' }).params).toMatchObject({ fields: { priorite: 'haute' } });
  });

  it('réunion : `meetings.schedule`, la date du type devient le paramètre `date`, type de réunion transmis', () => {
    expect(isStarterMeeting(def, item('lancement'))).toBe(true);
    const asked = Object.fromEntries(starterFieldsToAsk(def, item('lancement')).map((f) => [f.key, '2026-11-04']));
    const dateKey = def.objectTypes.find((t) => t.key === 'reunion')!.roles!.date!;
    expect(Object.keys(asked)).toContain(dateKey);
    const req = starterRequest(def, item('lancement'), 'p1', asked);
    expect(req.method).toBe('meetings.schedule');
    expect(req.params).toMatchObject({ projectId: 'p1', typeKey: 'reunion', title: 'Lancement', date: '2026-11-04', meetingType: 'generique' });
    expect((req.params as { fields?: Record<string, unknown> }).fields?.[dateKey]).toBeUndefined();
  });

  it('champs d’exemple éditables : ni personne, ni date, ni référence, ni calculé', () => {
    for (const entry of METHOD_LIBRARY) {
      const d = entry.definition;
      for (const t of d.objectTypes) {
        const keys = starterExampleFields(d, t.key).map((f) => f.key);
        for (const f of t.fields) {
          if (f.formula || f.type === 'date' || f.type === 'reference' || f.type === 'person' || t.roles?.assignee === f.key) expect(keys, `${d.key}/${t.key}/${f.key}`).not.toContain(f.key);
        }
        // Chaque champ proposé accepte une valeur d'exemple sans problème de contrôle.
        for (const f of starterExampleFields(d, t.key).filter((x) => x.type === 'text' || x.type === 'longtext')) {
          const probe: StarterItemDef = { key: 'sonde', typeKey: t.key, title: 'Sonde', fields: { [f.key]: 'Exemple' } };
          const withProbe = { ...d, modules: { ...d.modules, [STARTER_MODULE_ID]: { items: [probe] } } };
          const msgs = starterBlockIssues(withProbe).map((i) => i.message).join(' | ');
          expect(msgs, `${d.key}/${t.key}/${f.key}`).not.toMatch(/désigne une personne|est une date|désigne un autre élément|est calculé/);
        }
      }
    }
  });
});
