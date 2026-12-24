/** Fiche d'un document reçu d'un collègue (D-538) : l'écran dit où en est son fichier, et n'offre que ce qui peut marcher. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const S = vi.hoisted(() => ({ data: undefined as unknown, reads: 0 }));
vi.mock('../../src/renderer/api/hooks', async (original) => ({
  ...(await original<typeof import('../../src/renderer/api/hooks')>()),
  useQuery: () => ({ data: S.reads++ === 0 ? S.data : undefined, error: null, loading: false, failed: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/features/documents/NativeEditor', () => ({ NativeEditor: () => null }));
vi.mock('../../src/renderer/features/documents/NativeReviewSection', () => ({ NativeReviewSection: () => null }));
vi.mock('../../src/renderer/features/documents/RelatedDocuments', () => ({ RelatedDocuments: () => null }));
vi.mock('../../src/renderer/features/projects/CardComments', async (original) => ({ ...(await original<object>()), CardComments: () => null }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { DocumentView } = await import('../../src/renderer/features/documents/DocumentView');

const version = (n: number, plus: object = {}) => ({ id: `v${n}`, documentId: 'd', version: n, source: 'imported', fileName: `v${n}-Note.docx`, relativePath: '', absolutePath: '', size: 10, sha256: 'a'.repeat(64), templateVersionId: null, report: null, stateAtCreation: null, note: null, createdAt: '2026-12-24T10:00:00.000Z', createdBy: n === 1 ? 'Ana' : 'Bo', intact: true, ...plus });
const EN_CHEMIN = { intact: false, awaited: 'coming' };
const JAMAIS_ARRIVE = { intact: false, awaited: 'stopped' };
const ctx = { project: { id: 'p', status: 'active' }, method: { name: 'M', definition: { objectTypes: [{ key: 'document', traits: ['document'], fields: [] }], workflows: [] } }, openItem: () => undefined, showTab: () => undefined };
const rendu = (versions: { version: number }[], plus: object = {}) => {
  S.data = {
    item: { id: 'd', ref: 'DOC-1', title: 'Note', typeKey: 'document', state: 'draft', projectId: 'p', deletedAt: null, fields: {} },
    typeLabel: 'Document', stateLabel: 'Brouillon', category: 'todo', templateId: null, templateName: null, currentVersion: versions.at(-1)!.version, archived: false, workingCopy: 'unchanged', awaitingReview: false,
    updatedAt: '', archivedAt: null, archivedBy: null, workingPath: null, versions, lastValidatedVersion: null, lastValidatedStateLabel: null, ...plus,
  };
  S.reads = 0;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentView, { documentId: 'd', ctx } as never)));
};
const bouton = (html: string, nom: string) => {
  const found = [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].find((m) => m[2]!.split(/<[^>]+>/).join('') === nom);
  if (!found) throw new Error(`Bouton absent : ${nom}`);
  return { inactif: /\sdisabled=/.test(found[1]!), raison: /title="([^"]*)"/.exec(found[1]!)?.[1] ?? '' };
};

describe('copie de travail', () => {
  it('jamais faite ici : l’écran le dit, sans parler de suppression, et le document s’ouvre', () => {
    const html = rendu([version(1)], { workingCopy: 'missing', workingCopyNeverMade: true });
    expect(html).not.toContain('supprimée du disque');
    expect(html).toContain('La copie de travail n’est pas encore sur cet ordinateur');
    expect(bouton(html, 'Ouvrir pour modifier').inactif).toBe(false);
  });
  it('supprimée du disque : l’écran le dit comme avant', () => {
    expect(rendu([version(1)], { workingCopy: 'missing' })).toContain('La copie de travail a été supprimée du disque');
  });
});

describe('le fichier de la dernière version n’est pas là', () => {
  it('en chemin : aucune recréation promise ; « Ouvrir pour modifier » attend, avec sa raison', () => {
    for (const plus of [{ workingCopy: 'missing', workingCopyNeverMade: true }, { workingCopy: 'missing' }, {}]) {
      const html = rendu([version(1), version(2, EN_CHEMIN)], plus);
      expect(html).not.toMatch(/supprimée du disque|prochaine ouverture|à l’ouverture/);
      expect(html).toContain('Le fichier de la version 2 n’est pas encore arrivé sur cet ordinateur.');
      expect(html).toContain('fichier en chemin');
      expect(bouton(html, 'Ouvrir pour modifier')).toEqual({ inactif: true, raison: expect.stringContaining('pas encore arrivé') });
    }
  });
  it('jamais arrivé, le partage s’étant arrêté : l’écran dit à qui le demander', () => {
    const html = rendu([version(1, JAMAIS_ARRIVE)], { workingCopy: 'missing', workingCopyNeverMade: true });
    expect(html).toContain('Demandez-le à un collègue.');
    expect(html).toContain('fichier jamais arrivé');
    expect(bouton(html, 'Ouvrir pour modifier').inactif).toBe(true);
  });
  it('une copie modifiée ici s’ouvre toujours', () => {
    const html = rendu([version(1), version(2, EN_CHEMIN)], { workingCopy: 'modified', workingCopyBase: { version: 1, latestVersion: 2 } });
    expect(bouton(html, 'Ouvrir pour modifier').inactif).toBe(false);
  });
  it('effacé du dossier du projet : « Le recréer » attend aussi', () => {
    const html = rendu([version(1), version(2, EN_CHEMIN)], { workingCopy: 'missing', inProjectFolder: true });
    expect(bouton(html, 'Le recréer depuis la version 2').inactif).toBe(true);
    expect(bouton(html, 'Retrouver le fichier…').inactif).toBe(false);
  });
});

describe('versions faites en même temps', () => {
  const apart = [{ versionId: 'v2', version: 2, createdBy: 'Bo', createdAt: '', common: 1 }];
  it('« Garder » attend que tous les fichiers soient arrivés, et le dit', () => {
    for (const versions of [[version(1), version(2, EN_CHEMIN), version(3)], [version(1), version(2), version(3, EN_CHEMIN)]]) {
      const html = rendu(versions, { apart });
      expect(bouton(html, 'Garder la version 3').inactif).toBe(true);
      expect(html).toMatch(/Le fichier de la version [23] est en chemin : vous pourrez choisir quand il sera arrivé sur cet ordinateur\./);
    }
  });
  it('tous arrivés, ou l’un n’arrivera plus : la question peut se régler', () => {
    expect(bouton(rendu([version(1), version(2), version(3)], { apart }), 'Garder la version 3').inactif).toBe(false);
    expect(bouton(rendu([version(1), version(2, JAMAIS_ARRIVE), version(3)], { apart }), 'Garder la version 3').inactif).toBe(false);
  });
});
