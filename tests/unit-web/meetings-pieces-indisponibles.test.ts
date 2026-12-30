/**
 * Interface des pièces jointes indisponibles (REP-20261009-2130) — rendu statique (`react-dom/server`,
 * harnais `tests/unit-web/`) : état par ligne (`data-file-state`), badge et message exacts, « Ouvrir »
 * jamais actif sans fichier, « Rétablir le fichier » / « Réessayer » selon l'état, titre de section.
 * Copie remise : nom et taille des pièces, jamais un bouton (le fichier n'est pas sur ce poste).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Attachment, AttachmentFile, AttachmentFileState, GuestMeetingDocument, MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import type { ProjectContext } from '../../src/renderer/features/types';
import { simpleMethod } from '../../src/core/methods/builtin';
import { ToastProvider } from '../../src/renderer/components/toast';
import { GuestAttachments } from '../../src/renderer/features/meetings/GuestCopyPanel';
import { SessionPanel } from '../../src/renderer/features/meetings/SessionPanel';

// Harnais SSR : `window` sans pont (hasBridge() → false ; localStorage et événements absents par défaut).
(globalThis as unknown as { window: object }).window = {};

const meeting: Item = {
  id: 'm1',
  projectId: 'p1',
  typeKey: 'reunion',
  ref: 'R-1',
  title: 'Copil',
  state: 'en_preparation',
  fields: {},
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-10-09T08:00:00Z',
  createdBy: 'Camille',
  updatedAt: '2026-10-09T08:00:00Z',
  updatedBy: 'Camille',
  rev: 1,
  deletedAt: null,
};

// Mandat D-288, atelier-exigence : la séance nomme ses boutons « Proposer … » d'après la méthode du projet (`ctx.method`).
const ctx = { placement: 'project', projectId: 'p1', method: { definition: simpleMethod }, openItem: () => undefined } as unknown as ProjectContext;

function att(id: string, fileName: string, state: AttachmentFileState, file: Partial<AttachmentFile> = {}): Attachment {
  return {
    id,
    meetingId: 'm1',
    fileName,
    relativePath: `files/meetings/m1/${id}-${fileName}`,
    absolutePath: `C:/esp/files/meetings/m1/${id}-${fileName}`,
    size: 10,
    sha256: 'a'.repeat(64),
    addedAt: '2026-10-09T10:00:00Z',
    addedBy: 'Camille',
    file: { state, restorable: false, detail: null, ...file },
  };
}

function detail(attachments: Attachment[], editable = true): MeetingDetail {
  return {
    meeting,
    meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] },
    date: '2026-10-09',
    category: 'todo',
    generalNotes: '',
    editable: { agenda: editable, content: editable },
    agenda: [],
    participants: [],
    attachments,
    proposals: [],
    produced: [],
    minutesDraft: null,
    minutesVersions: [],
  };
}

/** Rendu de la section « Tenue » avec les pièces données (fournisseur de toasts exigé par `useRunner`). */
function render(attachments: Attachment[], editable = true): string {
  const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionPanel, { detail: detail(attachments, editable), ctx, onRefresh: () => undefined })));
  // La section des pièces seule : le champ de notes a ses propres boutons « Annuler » et « Rétablir » (D-1261).
  const from = html.indexOf('aria-labelledby="meetings-att-h"');
  expect(from).toBeGreaterThan(-1);
  return html.slice(from, html.indexOf('</section>', from));
}

describe('état du fichier d’une pièce jointe, par ligne (REP-20261009-2130)', () => {
  it('disponible : pas de badge, « Ouvrir » actif, « Retirer » si modifiable', () => {
    const html = render([att('a1', 'compte-rendu.pdf', 'available', { restorable: true })]);
    expect(html).toContain('data-file-state="available"');
    expect(html).toContain('Pièces jointes (1)');
    expect(html).not.toContain('Fichier indisponible');
    expect(html).not.toContain('aria-disabled');
    expect(html).toContain('Ouvrir');
    expect(html).toContain('Retirer');
  });

  it('manquante et rétablissable : badge « Fichier indisponible », « Ouvrir » désactivé, « Rétablir »', () => {
    const html = render([att('a2', 'annexe.pdf', 'missing', { restorable: true })]);
    expect(html).toContain('data-file-state="missing"');
    expect(html).toContain('Fichier indisponible');
    expect(html).toContain('Fichier supprimé du dossier de l’Espace de travail ; son contenu est conservé par Project OS.');
    expect(html).toContain('Rétablir le fichier');
    expect(html).toContain('aria-disabled');
    expect(html).toContain('Le fichier n’est pas disponible sur ce poste.');
    expect(html).toContain('Pièces jointes (1, dont 1 indisponible)');
  });

  it('manquante sans contenu ni point : texte « sans point », « Ouvrir » désactivé, pas de « Rétablir »', () => {
    const html = render([att('a3', 'annexe.pdf', 'missing')]);
    expect(html).toContain('Fichier introuvable : il a été supprimé du dossier de l’Espace de travail et son contenu n’est plus sur ce poste.');
    expect(html).not.toContain('Rétablir le fichier');
    expect(html).not.toContain('Réessayer');
    expect(html).toContain('aria-disabled');
  });

  it('reçue de l’équipe : en chemin, jamais arrivée ou refusée ici ; ni « supprimé » ni « Rétablir », et la suite est dite', () => {
    const cases = [
      [{ awaited: 'coming' }, 'Fichier en chemin', 'Il viendra de l’équipe lors d’un prochain échange.', 'Pièces jointes (1)'],
      [{ awaited: 'stopped' }, 'Fichier jamais arrivé', 'Demandez-le à un collègue.', 'dont 1 indisponible'],
      [{ refused: 'type' }, 'Fichier non posé ici', 'Demandez-le à la personne qui l’a joint.', 'dont 1 indisponible'],
      [{ refused: 'name' }, 'Fichier non posé ici', 'de le renommer et de le joindre de nouveau.', 'dont 1 indisponible'],
    ] as const;
    for (const [file, ...texts] of cases) {
      const html = render([att('a6', 'annexe.pdf', 'missing', file)]);
      for (const t of texts) expect(html).toContain(t);
      expect(html).not.toMatch(/supprimé|introuvable|Fichier indisponible|Rétablir/);
      expect(html).toContain('aria-disabled');
    }
  });

  it('inaccessible : badge « Fichier inaccessible », motif, « Réessayer », « Ouvrir » désactivé', () => {
    const html = render([att('a4', 'verrou.pdf', 'inaccessible', { detail: 'n’est pas un fichier ordinaire', restorable: true })]);
    expect(html).toContain('data-file-state="inaccessible"');
    expect(html).toContain('Fichier inaccessible');
    expect(html).toContain('Fichier inaccessible : n’est pas un fichier ordinaire.');
    expect(html).toContain('Réessayer');
    expect(html).toContain('aria-disabled');
    expect(html).not.toContain('Rétablir le fichier');
  });

  it('modifiée : badge « Modifié sur ce poste », explication, « Ouvrir » reste actif', () => {
    const html = render([att('a5', 'note.txt', 'modified', { restorable: true })]);
    expect(html).toContain('data-file-state="modified"');
    expect(html).toContain('Modifié sur ce poste');
    expect(html).toContain('Le fichier a été modifié depuis son ajout ; Project OS garde la version jointe.');
    expect(html).not.toContain('aria-disabled');
    expect(html).not.toContain('Rétablir le fichier');
  });

  it('plusieurs pièces : seules les lignes concernées portent l’état ; titre pluralisé', () => {
    const html = render([
      att('a1', 'ok.pdf', 'available', { restorable: true }),
      att('a2', 'partie.pdf', 'missing', { restorable: true }),
      att('a3', 'bloquee.pdf', 'inaccessible', { detail: 'accès refusé ou fichier verrouillé (EACCES)' }),
    ]);
    expect(html).toContain('Pièces jointes (3, dont 2 indisponibles)');
    // Les attributs d'état par ligne restent présents dans le markup (ordre du parcours conservé).
    for (const s of ['available', 'missing', 'inaccessible']) expect(html).toContain(`data-file-state="${s}"`);
  });

  it('non modifiable : état et rétablissement restent visibles, « Retirer » et le formulaire absents', () => {
    const html = render([att('a2', 'partie.pdf', 'missing', { restorable: true })], false);
    expect(html).toContain('Rétablir le fichier');
    expect(html).not.toContain('>Retirer<');
    expect(html).not.toContain('Joindre');
  });
});

describe('copie remise : nom et taille des pièces seulement', () => {
  const doc: GuestMeetingDocument = {
    meetingId: 'mc1',
    projectId: 'pc1',
    projectName: 'Projet ami',
    title: 'Copil invité',
    date: '2026-10-09',
    meetingTypeLabel: 'Comité de pilotage',
    category: 'done',
    generalNotes: '',
    agenda: [],
    participants: [],
    attachments: [
      { id: 'ga1', fileName: 'note-amie.pdf', size: 42, sha256: 'b'.repeat(64) },
      { id: 'ga2', fileName: 'annexe-amie.pdf', size: 7, sha256: 'c'.repeat(64) },
    ],
    produced: [],
    minutesDraft: null,
    minutesVersions: [],
    computedAt: '2026-10-09T12:00:00Z',
  };

  it('aucun bouton, phrase « pas sur ce poste », aucun chemin local exposé', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(GuestAttachments, { doc })));
    expect(html).toContain('Pièces jointes (2)');
    expect(html).toContain('note-amie.pdf');
    expect(html).toContain('Ces fichiers ne sont pas sur ce poste.');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('files/meetings');
    expect(html).not.toContain('.contents');
    // Le document invité ne porte que les métadonnées : aucune clé d'état de fichier locale.
    for (const a of doc.attachments) expect(Object.keys(a).sort()).toEqual(['fileName', 'id', 'sha256', 'size']);
  });

  it('aucune pièce : message explicite', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(GuestAttachments, { doc: { ...doc, attachments: [] } })));
    expect(html).toContain('Aucune pièce jointe dans cette copie.');
    expect(html).not.toContain('Ces fichiers ne sont pas');
  });
});
