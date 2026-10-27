/**
 * DOC-1b-réduit, points 5 et 6 — écrans : message « votre copie part de la version N ; la version M est arrivée » de la
 * copie de travail modifiée, et entrée « version de document non retenue » du dossier de récupération avec ses trois actions
 * (« Enregistrer comme version suivante », « Exporter le fichier… », « Abandonner… »). Rendu sans appel.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncRecoveryItem } from '../../src/core/contracts/api/sync';

vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: vi.fn() }));

const AT = '2026-10-27T10:00:00.000Z';
const entry: SyncRecoveryItem = {
  id: 'entree-doc',
  kind: 'document',
  kindLabel: 'version de document non retenue',
  label: 'v2-Rapport.docx',
  method: 'documents.recordVersion',
  reason: 'refused',
  reasonLabel: 'refusée par le point',
  at: AT,
  createdAt: AT,
  size: 1024,
  sha256: 'a'.repeat(64),
  hasFile: true,
  entityKind: 'item',
  entityId: 'doc-1',
  originProjectId: 'projet-alpha',
  projectName: 'Alpha',
  objectTitle: 'Rapport A',
  outcome: null,
  outcomeAt: null,
  groupKey: ['document', 'documents.recordVersion', 'projet-alpha', AT.slice(0, 10)].join('|'),
};

describe('copie de travail modifiée (point 6)', () => {
  it('dit d’où elle part quand une version est arrivée ; sinon le message habituel', async () => {
    const { workingCopyNotice } = await import('../../src/renderer/features/documents/DocumentView');
    expect(workingCopyNotice({ currentVersion: 3, workingCopyBase: { version: 1, latestVersion: 3 } })).toBe('Votre copie part de la version 1 ; la version 3 est arrivée.');
    expect(workingCopyNotice({ currentVersion: 3 })).toBe('Le fichier a été modifié hors de l’application depuis la version 3.');
  });
});

describe('dossier de récupération : version de document cédée (point 5)', () => {
  it('trois actions : enregistrer comme version suivante, exporter le fichier, abandonner (pas « Effacer »)', async () => {
    const { RecoveryGroups } = await import('../../src/renderer/features/sync/RecoveryFolder');
    const html = renderToStaticMarkup(createElement(RecoveryGroups, { items: [entry], busy: false, onOpen: () => undefined, onExport: () => undefined, onErase: () => undefined, onSaveAsVersion: () => undefined }));
    expect(html).toContain('Enregistrer comme version suivante');
    expect(html).toContain('Exporter le fichier…');
    expect(html).toContain('Abandonner…');
    expect(html).not.toContain('Effacer…');
    expect(html).toContain('Rapport A');
  });

  it('une entrée d’une autre sorte garde « Exporter… » et « Effacer… », sans action de version', async () => {
    const { RecoveryGroups } = await import('../../src/renderer/features/sync/RecoveryFolder');
    const other = { ...entry, kind: 'refused-value' as const, kindLabel: 'valeur saisie', groupKey: 'autre' };
    const html = renderToStaticMarkup(createElement(RecoveryGroups, { items: [other], busy: false, onOpen: () => undefined, onExport: () => undefined, onErase: () => undefined, onSaveAsVersion: () => undefined }));
    expect(html).toContain('Exporter…');
    expect(html).toContain('Effacer…');
    expect(html).not.toContain('Enregistrer comme version suivante');
  });
});
