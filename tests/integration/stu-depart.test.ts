/**
 * stu-T7 — Éléments de départ créés après le projet, dans un espace réel (Q-STU-4) : chaque méthode prête à l'emploi crée
 * tous ses éléments de départ (phase, valeurs d'exemple, réunion typée), avec les valeurs demandées à la création ; un échec
 * n'annule ni le projet ni les éléments déjà créés ; une méthode sans éléments de départ est inchangée.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { starterFieldsToAsk, starterItems, starterRequest, type StarterRequest } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

/** Même aiguillage que l'assistant de création (`NewProjectWizard.tsx`). */
async function send(app: BackendApp, req: StarterRequest): Promise<{ id: string }> {
  if (req.method === 'meetings.schedule') {
    const created = (await app.call('meetings.schedule', req.params as never)).meeting;
    if (req.thenPhase !== undefined && created.phase !== req.thenPhase) return app.call('items.update', { id: created.id, rev: created.rev, phase: req.thenPhase });
    return created;
  }
  return app.call('items.create', req.params as never);
}

describe('stu-T7 : éléments de départ dans un projet réel', () => {
  for (const entry of METHOD_LIBRARY) {
    it(`${entry.definition.name} : tous les éléments de départ se créent, à leur phase, avec les valeurs demandées`, async () => {
      const app = await workspace();
      const def = entry.definition;
      await app.call('methods.importDefinition', { definition: def });
      const project = await app.call('projects.create', { name: 'Départ', methodKey: def.key, fields: { enveloppe_budgetaire: 1000 } as never });
      const items = starterItems(def);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        const asked = Object.fromEntries(starterFieldsToAsk(def, item).map((f) => [f.key, f.type === 'date' ? '2026-11-04' : 'Alex Durand']));
        const created = await send(app, starterRequest(def, item, project.id, asked));
        const got = await app.call('items.get', { id: created.id });
        expect(got.typeKey).toBe(item.typeKey);
        expect(got.title).toBe(item.title);
        if (typeof item.phase === 'string') expect(got.phase).toBe(item.phase);
        for (const [k, v] of Object.entries(item.fields ?? {})) expect(got.fields[k], `${item.key}.${k}`).toEqual(v);
      }
      const list = await app.call('items.list', { projectId: project.id });
      expect(list.length).toBe(items.length);
    });
  }

  it('échec partiel : une réunion sans sa date obligatoire est refusée ; projet et autres éléments gardés', async () => {
    const app = await workspace();
    const def: MethodDefinition = {
      ...structuredClone(phasesMethod_1_0_0),
      key: 'user.depart',
      version: '1.0.0',
      name: 'Départ',
      modules: {
        ...(phasesMethod_1_0_0.modules ?? {}),
        [STARTER_MODULE_ID]: {
          items: [
            { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
            { key: 'lancement', typeKey: 'reunion', title: 'Lancement' },
            { key: 'choix', typeKey: 'decision', title: 'Choisir le pilotage' },
            { key: 'revue', typeKey: 'reunion', title: 'Revue de réalisation', phase: 'realisation' },
          ],
        },
      },
    };
    await app.call('methods.importDefinition', { definition: def });
    const project = await app.call('projects.create', { name: 'Partiel', methodKey: 'user.depart' });
    const outcomes: Record<string, string> = {};
    for (const item of starterItems(def)) {
      try {
        await send(app, starterRequest(def, item, project.id)); // aucune valeur demandée : la date de la réunion manque
        outcomes[item.key] = 'créé';
      } catch (e) {
        outcomes[item.key] = (e as Error).message;
      }
    }
    expect(outcomes.note).toBe('créé');
    expect(outcomes.choix).toBe('créé');
    expect(outcomes.lancement).not.toBe('créé');
    expect(outcomes.revue).not.toBe('créé'); // date manquante aussi
    // Réunion avec sa date et sa phase : rattachée à la phase demandée, pas à la phase courante.
    const revue = starterItems(def).find((i) => i.key === 'revue')!;
    const dateKey = def.objectTypes.find((t) => t.key === 'reunion')!.roles!.date!;
    const created = await send(app, starterRequest(def, revue, project.id, { [dateKey]: '2026-11-20' }));
    expect((await app.call('items.get', { id: created.id })).phase).toBe('realisation');
    await app.call('items.delete', { id: created.id, rev: (await app.call('items.get', { id: created.id })).rev });
    expect((await app.call('projects.get', { id: project.id })).project.name).toBe('Partiel');
    expect((await app.call('items.list', { projectId: project.id })).map((i) => i.title).sort()).toEqual(['Choisir le pilotage', 'Note de cadrage']);
  });

  it('stu-T7-b : le noyau contrôle le bloc — problème au Studio, refus à l’import (SM-04, ARB-R-21) et à la publication', async () => {
    const app = await workspace();
    const bad = { items: [{ key: 'action', typeKey: 'action', title: 'Recenser', fields: { responsable: 'Jean Dupont' } }] };
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.depart', name: 'Départ' });
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), [STARTER_MODULE_ID]: bad } };
    const issues = (await app.call('methods.validate', { definition })).issues;
    expect(issues.map((i) => i.path)).toEqual(['modules.starter.items[0].fields.responsable']);
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
    await expect(app.call('methods.publish', { key: draft.key, version: draft.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Import d'un fichier de méthode : refusé, rien d'écrit (seul le relais du fichier du projet reprend avec avertissement : sm04-relais).
    const refused = app.call('methods.importDefinition', { definition: { ...definition, key: 'venue.depart' } });
    await expect(refused).rejects.toMatchObject({ code: 'VALIDATION', details: [expect.objectContaining({ path: 'modules.starter.items[0].fields.responsable' })] });
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === 'venue.depart')).toBe(false);
  });

  it('stu-T7-b : élément illisible (version plus récente) ignoré et conservé ; il ne masque pas les problèmes des autres', async () => {
    const app = await workspace();
    const block = {
      items: [
        { key: 'futur', typeKey: 'action', title: 'Venu d’une version plus récente', checked: 'selon_profil' },
        { key: 'action', typeKey: 'action', title: 'Recenser', fields: { responsable: 'Jean Dupont' } },
      ],
    };
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.futur', name: 'Futur' });
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), [STARTER_MODULE_ID]: block } };
    // Le problème de l'élément lisible est rendu, avec son indice d'origine ; l'élément illisible n'en produit pas.
    expect((await app.call('methods.validate', { definition })).issues.map((i) => i.path)).toEqual(['modules.starter.items[1].fields.responsable']);
    // Corrigé : publiable, l'élément illisible conservé.
    const fixed = { ...definition, modules: { ...definition.modules, [STARTER_MODULE_ID]: { items: [block.items[0], { ...block.items[1], fields: {} }] } } };
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: fixed });
    const published = await app.call('methods.publish', { key: draft.key, version: draft.version });
    expect((published.definition.modules?.[STARTER_MODULE_ID] as { items: unknown[] }).items[0]).toEqual(block.items[0]);
  });

  it('méthode sans éléments de départ : rien à proposer', () => {
    expect(starterItems(phasesMethod_1_0_0)).toEqual([]);
  });
});
