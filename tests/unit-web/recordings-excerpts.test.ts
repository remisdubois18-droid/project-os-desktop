/**
 * Rendu de la citation chez l'auteur (MC30-M-4) : liste des citations sous la transcription ; rien pour une transcription
 * supprimée par la conservation (MC30-M-2) ni sans citation.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TranscriptExcerpts } from '../../src/renderer/features/recordings/TranscriptExcerpts';

const excerpts = [{ proposalId: 'p1', excerpt: 'Alice enverra le compte rendu <b>avant</b> vendredi', createdAt: '2026-10-02T09:00:00.000Z' }];

describe('citations des actions extraites (MC30-M-4)', () => {
  it('rend chaque citation en texte seul, avec la mention « gardées sur ce poste »', () => {
    const html = renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts, deletedAt: null } }));
    expect(html).toContain('Citations des actions extraites (1) — gardées sur ce poste, jamais dans les propositions');
    expect(html).toContain('« Alice enverra le compte rendu &lt;b&gt;avant&lt;/b&gt; vendredi »');
    expect(html).not.toContain('<b>avant</b>');
  });

  it('ne rend rien pour une transcription supprimée par la conservation, ni sans citation', () => {
    expect(renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts, deletedAt: '2026-10-03T09:00:00.000Z' } }))).toBe('');
    expect(renderToStaticMarkup(createElement(TranscriptExcerpts, { transcript: { excerpts: [], deletedAt: null } }))).toBe('');
  });
});
