/**
 * Chantier U3 de l'audit du 18/12/2026 (GES-03, TRV-02) : `search.run` sur l'API réelle trouve un élément par son **genre** (nom
 * du type au singulier ou au pluriel : « risque », « risques », « décision ») et par son **état** (libellé de l'état : « bloquée »,
 * « à faire » ; « en retard » : élément ouvert dont l'échéance est passée, comme le tableau de bord). Le genre ne donne aucun
 * extrait (il est déjà écrit à l'écran). Dates éloignées : aucun essai ne dépend du jour.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const run = (app: BackendApp, query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, ...more });
const titles = (r: SearchResult) => r.hits.map((h) => h.title).sort();

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte de l’intranet', methodKey: 'builtin.simple' });
  const db = app.requireSession().db;
  const item = async (typeKey: string, title: string, fields: Record<string, string> = {}, state?: string) => {
    const i = await app.call('items.create', { projectId: p.id, typeKey, title, fields });
    if (state) db.run('UPDATE items SET state = ? WHERE id = ?', state, i.id);
    return i;
  };
  await item('risque', 'Les services ne libèrent pas de temps');
  await item('risque', 'Perte de documents lors de la migration', {}, 'clos');
  await item('decision', 'Choix de l’hébergeur');
  await item('action', 'Former les agents', { echeance: '2000-01-15', responsable: 'Thomas' });
  await item('action', 'Rédiger la charte', { echeance: '2999-12-31', responsable: 'Thomas' });
  await item('action', 'Ancienne action finie', { echeance: '2000-01-15' }, 'terminee');
  await item('action', 'Attendre le prestataire', { echeance: '2999-12-31' }, 'bloquee');
  return { app, p };
}

describe('U3 — recherche par genre', () => {
  it('« risque » et « risques » trouvent les risques du projet, sans extrait', async () => {
    const { app } = await monde();
    for (const q of ['risque', 'risques', 'Risques']) {
      const r = await run(app, q);
      expect(titles(r), q).toEqual(['Les services ne libèrent pas de temps', 'Perte de documents lors de la migration']);
      expect(r.hits.every((h) => h.kind === 'card' && h.typeLabel === 'Risque' && h.snippet === ''), q).toBe(true);
    }
    expect(titles(await run(app, 'décision'))).toEqual(['Choix de l’hébergeur']);
    expect(titles(await run(app, 'actions de Thomas'))).toEqual(['Former les agents', 'Rédiger la charte']);
  });

  it('le genre ne fait pas disparaître l’extrait d’une description trouvée', async () => {
    const { app, p } = await monde();
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Préparer la formation', fields: { description: 'Lister les actions de formation des agents' } });
    const hit = (await run(app, 'actions')).hits.find((h) => h.title === 'Préparer la formation');
    expect(hit?.snippet).toContain('actions de formation');
  });

  it('genre et mot du titre ensemble ; un mot du titre seul trouve comme avant', async () => {
    const { app } = await monde();
    expect(titles(await run(app, 'risque migration'))).toEqual(['Perte de documents lors de la migration']);
    expect(titles(await run(app, 'migration'))).toEqual(['Perte de documents lors de la migration']);
  });
});

describe('U3 — recherche par état', () => {
  it('« en retard » : éléments ouverts dont l’échéance est passée, jamais ceux terminés ni à venir', async () => {
    const { app } = await monde();
    expect(titles(await run(app, 'en retard'))).toEqual(['Former les agents']);
    expect(titles(await run(app, 'actions en retard'))).toEqual(['Former les agents']);
    expect(titles(await run(app, 'retard'))).toEqual(['Former les agents']);
  });

  it('libellé de l’état : « bloquée », « clos »', async () => {
    const { app } = await monde();
    expect(titles(await run(app, 'bloquée'))).toEqual(['Attendre le prestataire']);
    expect(titles(await run(app, 'risque clos'))).toEqual(['Perte de documents lors de la migration']);
  });

  it('même réponse sans l’index en mémoire (lecture directe)', async () => {
    const { app } = await monde();
    const avec = titles(await run(app, 'en retard'));
    const db = app.requireSession().db;
    // Écriture d'une autre « connexion » simulée : un élément devenu terminé n'est plus en retard.
    db.run("UPDATE items SET state = 'terminee' WHERE title = 'Former les agents'");
    expect(avec).toEqual(['Former les agents']);
    expect(titles(await run(app, 'en retard'))).toEqual([]);
  });
});
