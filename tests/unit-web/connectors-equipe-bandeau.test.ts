/**
 * Tranche CF-E0 (fiche `connecteurs-familles` v11) — bandeau d'équipe des connecteurs : condition `teamNotice` sur ses
 * treize cas (cinq états de `SyncNode`, `sync.status` illisible, lu avec un point, lu sans point) et rendu statique des
 * cinq textes ; la phrase du tableur n'apparaît que pour un tableur, jamais pour un agenda ni pour la messagerie.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SyncNode, SyncStatus } from '../../src/core/contracts/api/sync';
import { TeamNoticeView } from '../../src/renderer/features/connectors/TeamNotice';
import { TEAM_NOTICE_TEXTS, teamNotice, teamNoticeParagraphs, type TeamNoticeGenre, type TeamNoticeKind } from '../../src/renderer/features/connectors/team-notice';

const node = (state: SyncNode['state']): Pick<SyncNode, 'state'> => ({ state });
const withPoint: Pick<SyncStatus, 'point'> = {
  point: { url: 'https://point.exemple.test', profile: 'poste', destination: 'hors du poste', updatedAt: '2026-10-19T08:00:00Z', updatedBy: 'Camille' },
};
const withoutPoint: Pick<SyncStatus, 'point'> = { point: null };

/** Rendu sans balises ni entités : texte lu par la personne. */
const text = (kind: TeamNoticeKind, genre: TeamNoticeGenre) =>
  renderToStaticMarkup(createElement(TeamNoticeView, { kind, genre, place: genre === 'mail' ? 'mail' : 'sync' }))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

describe('teamNotice : treize cas', () => {
  it.each([
    // espace individuel : jamais de bandeau
    ['individual', null, null],
    ['individual', withPoint, null],
    // poste inscrit
    ['registered', null, 'point'],
    ['registered', withPoint, 'point'],
    // autres états : sans `status` (rôle sans le groupe sync), avec point, sans point
    ['not-registered', null, 'equipe'],
    ['not-registered', withPoint, 'equipe'],
    ['not-registered', withoutPoint, null],
    ['unavailable', null, 'equipe'],
    ['unavailable', withPoint, 'equipe'],
    ['unavailable', withoutPoint, null],
    ['unreadable', null, 'equipe'],
    ['unreadable', withPoint, 'equipe'],
    ['unreadable', withoutPoint, null],
  ] as const)('%s, status %#', (state, status, expected) => {
    expect(teamNotice(node(state), status)).toBe(expected);
  });
});

describe('textes du bandeau', () => {
  it('tableur : texte de synchronisation et phrase du tableur, pour « point » et « équipe »', () => {
    for (const kind of ['point', 'equipe'] as const) {
      expect(teamNoticeParagraphs(kind, 'spreadsheet')).toEqual([TEAM_NOTICE_TEXTS.sync[kind], TEAM_NOTICE_TEXTS.spreadsheet]);
      const t = text(kind, 'spreadsheet');
      expect(t).toContain(TEAM_NOTICE_TEXTS.sync[kind]);
      expect(t).toContain('Un fichier relié depuis plusieurs postes peut porter des références écrites ailleurs.');
    }
    expect(text('point', 'spreadsheet')).toContain('Ce poste se synchronise avec un point. Ce que cette synchronisation crée ou modifie reste sur ce poste : rien n’est envoyé au point.');
    expect(text('equipe', 'spreadsheet')).toContain('Espace d’équipe. Ce que cette synchronisation crée ou modifie reste sur ce poste : rien n’est envoyé au point de l’équipe.');
  });

  it('agenda : texte de synchronisation sans la phrase du tableur', () => {
    for (const kind of ['point', 'equipe'] as const) {
      expect(teamNoticeParagraphs(kind, 'calendar')).toEqual([TEAM_NOTICE_TEXTS.sync[kind]]);
      const t = text(kind, 'calendar');
      expect(t).toContain(TEAM_NOTICE_TEXTS.sync[kind]);
      expect(t).not.toContain('Un fichier relié depuis plusieurs postes');
    }
  });

  it('messagerie : textes propres, sans la phrase du tableur ni le texte de synchronisation', () => {
    expect(text('point', 'mail')).toBe(
      'Ce poste se synchronise avec un point. Les comptes de messagerie et les propositions créés ici restent sur ce poste : rien n’est envoyé au point. Un réalignement de ce poste peut les retirer.',
    );
    expect(text('equipe', 'mail')).toBe(
      'Espace d’équipe. Les comptes de messagerie et les propositions créés ici restent sur ce poste : rien n’est envoyé au point de l’équipe. Si ce poste se synchronise avec un point, un réalignement peut les retirer.',
    );
    for (const kind of ['point', 'equipe'] as const) {
      expect(text(kind, 'mail')).not.toContain('Un fichier relié depuis plusieurs postes');
      expect(text(kind, 'mail')).not.toContain('Ce que cette synchronisation');
    }
  });

  it('cinq textes distincts ; repères d’accessibilité et d’essai', () => {
    const all = [TEAM_NOTICE_TEXTS.sync.point, TEAM_NOTICE_TEXTS.sync.equipe, TEAM_NOTICE_TEXTS.spreadsheet, TEAM_NOTICE_TEXTS.mail.point, TEAM_NOTICE_TEXTS.mail.equipe];
    expect(new Set(all).size).toBe(5);
    const html = renderToStaticMarkup(createElement(TeamNoticeView, { kind: 'point', genre: 'spreadsheet', place: 'policy' }));
    expect(html).toContain('role="note"');
    expect(html).toContain('data-team-notice="point"');
    expect(html).toContain('data-team-notice-place="policy"');
  });
});
