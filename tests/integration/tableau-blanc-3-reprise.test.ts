/**
 * TABLEAU-BLANC TB-3 — un poste **d'avant le tableau blanc** qui reçoit un appel portant un tableau blanc (appel repris et
 * rejoué : `documents.createDiagram`, `documents.saveDiagramVersion`), ou un fichier de tableau blanc venu d'un autre poste.
 *
 * Le poste ancien est joué par le produit lui-même, monté avec le **lecteur v1 figé** à la place de `model.ts`
 * (`tests/fixtures/tableau-blanc/lecteur-v1.ts`, copie de `git show 2c7fedad:src/core/diagrams/model.ts`) : son contrat des
 * documents et son service valident alors comme avant TB-3. Le contenu présenté est celui qu'écrit le code d'aujourd'hui
 * (`encodeWhiteboard`).
 * - Appel rejoué : refusé par le contrat, « Version de format inconnue », **sans** marque de format plus récent ; aucun
 *   document créé, aucune version ajoutée.
 * - Fichier reçu : lu comme « écrit par une version plus récente », `newerFormat: 2` ; rien n'est écrasé.
 * Limite : la mécanique de reprise elle-même (file des appels, rejeu) n'est pas rejouée ici ; elle appelle les mêmes
 * méthodes par le même contrat (`recovery-fields.ts`), et ses propres essais la gardent.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { DocumentService } from '../../src/backend/modules/documents/service';
import { encodeWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { sampleMindmap } from '../fixtures/schemas/models';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';
import { testEnv, type TestEnv } from '../helpers/backend';

// Le plan écrit d'un schéma demande maintenant `isTreeKind` au modèle : pour les deux sortes d'alors, la carte d'idées est la seule en arbre.
vi.mock('../../src/core/diagrams/model', async () => ({ ...(await import('../fixtures/tableau-blanc/lecteur-v1')), isTreeKind: (kind: string) => kind === 'mindmap' }));

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Poste ancien', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

/** Contenu d'un appel émis par un poste à jour : ce que le code d'aujourd'hui écrit, relu comme une valeur JSON. */
const sent = (): unknown => JSON.parse(new TextDecoder().decode(encodeWhiteboard(sampleWhiteboard()).bytes));
const counts = () => {
  const db = app.requireSession().db;
  return {
    items: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n),
    details: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_details')!.n),
    versions: Number(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n),
  };
};
const refusal = async (call: Promise<unknown>): Promise<{ code: string; message: string; details: unknown; text: string }> => {
  try {
    await call;
  } catch (e) {
    const err = e as { code: string; message: string; details?: unknown };
    return { code: err.code, message: err.message, details: err.details, text: `${err.message} ${JSON.stringify(err.details ?? '')}` };
  }
  throw new Error('Un refus était attendu.');
};

describe('TB-3 — poste d’avant le tableau blanc (lecteur v1 figé)', () => {
  it('le montage joue bien un poste ancien : une carte s’y range, la sorte « tableau blanc » y est inconnue', async () => {
    const model = await import('../../src/core/diagrams');
    expect(() => model.checkDiagram({ ...sampleMindmap(), kind: 'whiteboard' })).toThrowError(/Sorte de schéma inconnue \(carte d’idées ou procédure attendue\)/);
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte', content: sampleMindmap() });
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(sampleMindmap());
  });

  it('appel rejoué `documents.createDiagram` portant un tableau blanc : refus nommé, aucun document créé', async () => {
    const before = counts();
    const r = await refusal(app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Tableau repris', content: sent() as never }));
    expect(r.code).toBe('VALIDATION');
    expect(r.text).toMatch(/Version de format inconnue/);
    expect(r.text).not.toMatch(/newerFormat/);
    expect(counts()).toEqual(before);
    expect(await app.call('documents.listDiagrams', { projectId })).toEqual([]);
  });

  it('appel rejoué `documents.saveDiagramVersion` portant un tableau blanc : refus nommé, aucune version ajoutée', async () => {
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte', content: sampleMindmap() });
    const before = counts();
    const r = await refusal(app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: sent() as never }));
    expect(r.code).toBe('VALIDATION');
    expect(r.text).toMatch(/Version de format inconnue/);
    expect(counts()).toEqual(before);
    expect((await app.call('documents.readDiagram', { documentId: d.item.id })).content).toEqual(sampleMindmap());
  });

  it('le service du poste ancien, sans le contrat : refus « plus récent » avec `newerFormat: 2`, rien n’est écrit', async () => {
    const before = counts();
    const service = app.requireSession().service('documents', (s) => new DocumentService(s));
    try {
      service.createDiagram({ projectId, typeKey: 'document', title: 'Tableau repris', content: sent() });
      throw new Error('Un refus était attendu.');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('VALIDATION');
      expect((e as Error).message).toMatch(/écrit par une version plus récente de l’application \(format 2 ; ce poste lit le format 1\)/);
      expect((e as { details?: unknown }).details).toEqual({ newerFormat: 2 });
    }
    expect(counts()).toEqual(before);
  });

  it('fichier de tableau blanc venu d’ailleurs (copie de travail remplacée) : lu comme « plus récent », la carte d’avant reste lisible', async () => {
    const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Carte', content: sampleMindmap() });
    expect(d.workingPath && existsSync(d.workingPath)).toBe(true);
    writeFileSync(d.workingPath!, encodeWhiteboard(sampleWhiteboard()).bytes);
    expect(await app.call('documents.syncExternal', { documentId: d.item.id })).toHaveLength(1);
    const r = await refusal(app.call('documents.readDiagram', { documentId: d.item.id }));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(/écrit par une version plus récente de l’application/);
    expect(r.details).toMatchObject({ newerFormat: 2 });
    expect((await app.call('documents.readDiagram', { documentId: d.item.id, versionId: d.versions[0]!.id })).content).toEqual(sampleMindmap());
  });
});
