/**
 * SCHEMAS relance 1 — ouverture d'un schéma dont la dernière version n'est pas un schéma valide (copie de travail modifiée hors de
 * l'application, version venue d'un autre poste) : l'éditeur ouvre la **dernière version valide**, dit lesquelles ont été
 * écartées, et l'enregistrement repartira de la dernière version rangée. `call` injecté ; seules deux lectures existantes.
 */
import { describe, expect, it } from 'vitest';
import { openLatestValid, type OpenCall } from '../../src/renderer/features/diagrams/open-latest-valid';
import { sampleMindmap } from '../fixtures/schemas/models';

const refusal = (code: string, message: string) => Object.assign(new Error(message), { code });
const reading = (version: number, latestVersion: number) => ({ documentId: 'doc-1', versionId: `v${version}`, version, latestVersion, latestVersionId: `v${latestVersion}`, title: 'Carte', content: sampleMindmap(), outline: '' });
const detail = (n: number) => ({ versions: Array.from({ length: n }, (_, k) => ({ id: `v${k + 1}`, version: k + 1 })) });

function recorder(answer: (method: string, params: { versionId?: string }) => unknown): { call: OpenCall; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    call: async (method, params) => {
      const p = params as { versionId?: string };
      calls.push(`${method}${p.versionId ? ` ${p.versionId}` : ''}`);
      const a = answer(method, p);
      if (a instanceof Error) throw a;
      return a;
    },
  };
}

describe('SCHEMAS relance 1 — dernière version valide', () => {
  it('dernière version valide : une seule lecture, rien d’écarté', async () => {
    const { call, calls } = recorder(() => reading(3, 3));
    const r = await openLatestValid(call, 'doc-1');
    expect(r.read.version).toBe(3);
    expect(r.skipped).toEqual([]);
    expect(calls).toEqual(['documents.readDiagram']);
  });

  it('dernière version non valide : la précédente valide est ouverte, la version écartée est dite', async () => {
    const { call, calls } = recorder((method, p) => {
      if (method === 'documents.get') return detail(4);
      if (!p.versionId || p.versionId === 'v4' || p.versionId === 'v3') return refusal('VALIDATION', 'Schéma refusé : Nœud : champ inconnu « onload ».');
      return reading(Number(p.versionId.slice(1)), 4);
    });
    const r = await openLatestValid(call, 'doc-1');
    expect(r.read.version).toBe(2);
    expect(r.read.latestVersion).toBe(4);
    expect(r.skipped).toEqual([4, 3]);
    expect(calls).toEqual(['documents.readDiagram', 'documents.get', 'documents.readDiagram v3', 'documents.readDiagram v2']);
  });

  it('aucune version valide : le refus d’origine est rendu tel quel', async () => {
    const first = refusal('VALIDATION', 'Schéma refusé : premier refus.');
    const { call } = recorder((method, p) => (method === 'documents.get' ? detail(2) : p.versionId ? refusal('VALIDATION', 'autre') : first));
    await expect(openLatestValid(call, 'doc-1')).rejects.toBe(first);
  });

  it('un refus autre que « contenu non valide » (droit, fichier altéré) n’est jamais contourné', async () => {
    for (const code of ['FORBIDDEN', 'WORKSPACE_INVALID', 'NOT_FOUND']) {
      const { call, calls } = recorder(() => refusal(code, 'non'));
      await expect(openLatestValid(call, 'doc-1')).rejects.toMatchObject({ code });
      expect(calls).toEqual(['documents.readDiagram']);
    }
  });

  it('une version plus ancienne refusée pour une autre raison arrête la recherche (rien n’est ouvert « au mieux »)', async () => {
    const { call, calls } = recorder((method, p) => (method === 'documents.get' ? detail(3) : !p.versionId ? refusal('VALIDATION', 'non valide') : refusal('WORKSPACE_INVALID', 'altéré')));
    await expect(openLatestValid(call, 'doc-1')).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(calls).toEqual(['documents.readDiagram', 'documents.get', 'documents.readDiagram v2']);
  });

  it('recherche bornée : au plus 20 versions plus anciennes relues', async () => {
    const { call, calls } = recorder((method) => (method === 'documents.get' ? detail(60) : refusal('VALIDATION', 'non valide')));
    await expect(openLatestValid(call, 'doc-1')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(calls.filter((c) => c.startsWith('documents.readDiagram v'))).toHaveLength(20);
  });
});
