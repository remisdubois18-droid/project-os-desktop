/**
 * Compte rendu (UC-30, UC-32, SCR-F3) : le « Motif de la correction » n'apparaît que s'il y a une différence
 * à publier. Première publication : pas de motif. Version publiée sans différence : pas de motif, bouton
 * désactivé. Brouillon différent de la version publiée : motif affiché, obligatoire. Rendu statique (SSR).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MeetingDetail, MinutesDraft, MinutesSection, MinutesVersion } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { ToastProvider } from '../../src/renderer/components/toast';
import { afterSave, MinutesPanel } from '../../src/renderer/features/meetings/MinutesPanel';

(globalThis as unknown as { window: object }).window = {};

const meeting = {
  id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Copil', state: 'tenue', fields: {}, phase: null,
  origin: { kind: 'manual' }, createdAt: '2026-10-09T08:00:00Z', createdBy: 'Camille', updatedAt: '2026-10-09T08:00:00Z',
  updatedBy: 'Camille', rev: 1, deletedAt: null,
} as unknown as Item;

const section = (body: string): MinutesSection => ({ key: 'decisions', kind: 'free', title: 'Décisions', body });

function version(sections: MinutesSection[]): MinutesVersion {
  return { id: 'v1', meetingId: 'm1', version: 1, meetingType: 'copil', sections, publishedAt: '2026-10-09T10:00:00Z', publishedBy: 'Camille', reason: null, checksum: 'a'.repeat(64) };
}

function render(draftBody: string, versions: MinutesVersion[]): string {
  const draft: MinutesDraft = { meetingId: 'm1', meetingType: 'copil', sections: [section(draftBody)], generatedAt: '2026-10-09T09:00:00Z', updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille', rev: 1 };
  const detail = {
    meeting, meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] }, date: '2026-10-09', category: 'done',
    generalNotes: '', editable: { agenda: true, content: true }, agenda: [], participants: [], attachments: [], proposals: [], produced: [],
    minutesDraft: draft, minutesVersions: versions,
  } as unknown as MeetingDetail;
  return renderToStaticMarkup(createElement(ToastProvider, null, createElement(MinutesPanel, { detail })));
}

const publishButton = (html: string, label: string) => new RegExp(`<button[^>]*>\\s*${label}`).exec(html)?.[0] ?? '';

describe('motif de la correction (SCR-F3)', () => {
  it('première publication : aucun motif demandé', () => {
    const html = render('A', []);
    expect(html).not.toContain('Motif de la correction');
    expect(publishButton(html, 'Valider le compte rendu')).not.toContain('disabled');
  });

  it('version publiée sans différence : pas de motif, rien à publier, bouton désactivé', () => {
    const html = render('A', [version([section('A')])]);
    expect(html).toContain('Aucune différence avec la version 1 : rien à publier.');
    expect(html).not.toContain('Motif de la correction');
    expect(publishButton(html, 'Valider la version 2')).toContain('disabled');
  });

  it('brouillon différent de la version publiée : motif affiché et obligatoire, bouton désactivé tant qu’il est vide', () => {
    const html = render('B', [version([section('A')])]);
    expect(html).toContain('Motif de la correction');
    expect(html).toContain('class="required"');
    expect(publishButton(html, 'Valider la version 2')).toContain('disabled');
  });
});

describe('textes gardés à l’écran après un enregistrement (recette Windows du 22/12/2026)', () => {
  const shown = (key: string) => ({ faits: 'Un', suites: 'Deux' })[key] ?? '';

  it('ce qui a été tapé pendant l’envoi reste à l’écran, espace finale comprise', () => {
    expect(afterSave({ faits: 'Un et la suite', suites: 'Deux ' }, shown, [section('Un'), section('Deux')].map((s, i) => ({ ...s, key: ['faits', 'suites'][i]! })))).toEqual({
      kept: { faits: 'Un et la suite', suites: 'Deux ' },
      aside: {},
    });
  });

  it('section réunie avec une autre écriture : le texte réuni s’affiche, la frappe de l’envoi est mise à part', () => {
    const stored = [{ key: 'faits', body: 'Un et ailleurs' }, { key: 'suites', body: 'Deux et ailleurs' }];
    expect(afterSave({ faits: 'Un et la suite', suites: 'Deux' }, shown, stored)).toEqual({ kept: {}, aside: { faits: 'Un et la suite' } });
  });

  it('section disparue du brouillon : rien n’est repris sauf ce qui vient d’être tapé', () => {
    expect(afterSave({ faits: 'Un', suites: 'Deux bis' }, shown, [])).toEqual({ kept: {}, aside: { suites: 'Deux bis' } });
  });
});
