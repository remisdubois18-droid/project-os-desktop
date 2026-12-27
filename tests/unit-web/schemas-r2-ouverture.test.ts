/**
 * SCHEMAS relance 2 — écran, parties sans React.
 * 1. Ouverture d'une version ancienne : `openLatestValid` dit si une version écartée vient d'un format **plus récent**
 *    (`newerFormat`) ; la phrase le dit (« écrit par une version plus récente de l’application ») et n'annonce aucun
 *    enregistrement. Pour une version simplement non valide, la phrase renvoie au geste explicite « Repartir de cette version ».
 * 2. PNG : la phrase « trop grand… SVG ou PDF » n'est ajoutée qu'à un refus de taille ou de dimensions ; la phrase de réduction
 *    cite aussi la borne de surface.
 * 3. T2b : la branche reliée à l'écran seulement (enregistrement échoué) est appliquée **avec sa base** (pile d'annulation juste).
 */
import { describe, expect, it } from 'vitest';
import { PNG_MAX_PIXELS } from '../../src/core/diagrams';
import { olderOpenSentence, openLatestValid, type OpenCall } from '../../src/renderer/features/diagrams/open-latest-valid';
import { PNG_REDUCED, PNG_TOO_LARGE, pngRefusalSentence } from '../../src/renderer/components/diagram/png-export';
import { unsavedLink, type TaskFromBranchResult } from '../../src/renderer/features/diagrams/task-from-branch-run';
import { sampleMindmap } from '../fixtures/schemas/models';

const refusal = (code: string, message: string, details?: unknown) => Object.assign(new Error(message), { code, details });
const reading = (version: number, latestVersion: number) => ({ documentId: 'doc-1', versionId: `v${version}`, version, latestVersion, latestVersionId: `v${latestVersion}`, title: 'Carte', content: sampleMindmap(), outline: '' });
const detail = (n: number) => ({ versions: Array.from({ length: n }, (_, k) => ({ id: `v${k + 1}`, version: k + 1 })) });

describe('SCHEMAS relance 2 — version ancienne ouverte', () => {
  it('dernière version d’un format plus récent : la précédente est ouverte, le format plus récent est dit', async () => {
    const call: OpenCall = async (method, params) => {
      if (method === 'documents.get') return detail(3);
      const p = params as { versionId?: string };
      if (!p.versionId) throw refusal('VALIDATION', 'Schéma refusé : écrit par une version plus récente de l’application.', { newerFormat: 2 });
      return reading(Number(p.versionId.slice(1)), 3);
    };
    const r = await openLatestValid(call, 'doc-1');
    expect(r.read.version).toBe(2);
    expect(r.skipped).toEqual([3]);
    expect(r.newerFormat).toBe(2);
  });

  it('version simplement non valide : pas de format plus récent', async () => {
    const call: OpenCall = async (method, params) => {
      if (method === 'documents.get') return detail(3);
      if (!(params as { versionId?: string }).versionId) throw refusal('VALIDATION', 'Schéma refusé : champ inconnu.', { issues: [] });
      return reading(2, 3);
    };
    expect((await openLatestValid(call, 'doc-1')).newerFormat).toBeNull();
    expect((await openLatestValid(async () => reading(3, 3), 'doc-1')).newerFormat).toBeNull();
  });

  it('phrase d’un format plus récent : lecture seule, rien n’est enregistré, aucune version suivante promise', () => {
    const s = olderOpenSentence(2, [3], 3, 2);
    expect(s).toContain('écrit par une version plus récente de l’application');
    expect(s).toContain('lecture seule');
    expect(s).not.toContain('pas un schéma valide');
    expect(s).not.toContain('version 4');
    expect(s).not.toContain('Repartir');
  });

  it('phrase d’une version non valide : lecture seule jusqu’au geste « Repartir de cette version »', () => {
    const s = olderOpenSentence(2, [3], 3, null);
    expect(s).toContain('La version 3 n’est pas un schéma valide');
    expect(s).toContain('« Repartir de cette version »');
    expect(s).toContain('version 4');
    expect(s).not.toContain('plus récente');
  });
});

describe('SCHEMAS relance 2 — phrases du PNG', () => {
  it('« trop grand… SVG ou PDF » seulement pour un refus de taille ou de dimensions', () => {
    expect(pngRefusalSentence({ message: 'Image refusée : l’image dépasse 16 Mio. Rien n’a été écrit.', details: { reason: 'png_too_large' } })).toContain(PNG_TOO_LARGE);
    expect(pngRefusalSentence({ message: 'Image refusée : PNG altéré (somme de contrôle fausse). Rien n’a été écrit.', details: undefined })).not.toContain(PNG_TOO_LARGE);
    expect(pngRefusalSentence({ message: 'Image refusée : ses dimensions (1 × 1) ne sont pas celles du dessin.', details: undefined })).not.toContain(PNG_TOO_LARGE);
    expect(pngRefusalSentence({ message: PNG_TOO_LARGE, details: undefined })).toBe(PNG_TOO_LARGE);
  });

  it('la phrase de réduction cite la borne de côté et la borne de surface', () => {
    expect(PNG_REDUCED).toContain((16_384).toLocaleString('fr-FR'));
    expect(PNG_REDUCED.replace(/\s/g, ' ')).toContain(PNG_MAX_PIXELS.toLocaleString('fr-FR').replace(/\s/g, ' '));
  });
});

describe('SCHEMAS relance 2 — T2b, lien gardé à l’écran', () => {
  it('l’opération est appliquée sur la base fondue, qui part seule dans la pile d’annulation', () => {
    const base = sampleMindmap();
    const free = base.nodes.find((n) => n.itemId === undefined && n.parent !== undefined)!;
    const result: TaskFromBranchResult = { item: { id: '0123456789abcdef0123456789abcdef', ref: 'T-1', title: 'x' }, linked: false, version: null, versionId: null, model: null, failures: [{ stage: 'save', message: 'non', code: 'CONFLICT' }] };
    const link = unsavedLink(result, base, free.id)!;
    expect(link.base).toBe(base);
    expect(link.op.ok).toBe(true);
    if (link.op.ok) expect(link.op.model.nodes.find((n) => n.id === free.id)!.itemId).toBe(result.item!.id);
    expect(unsavedLink({ ...result, item: null }, base, free.id)).toBeNull();
    expect(unsavedLink({ ...result, linked: true, version: 3 }, base, free.id)).toBeNull();
  });
});
