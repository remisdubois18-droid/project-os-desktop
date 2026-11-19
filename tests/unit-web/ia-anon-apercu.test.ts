/**
 * IA-ANON, étape 1 (UC-41) — l'aperçu montre le texte exact qui part (étiquettes comprises), décodé du corps rendu par
 * le serveur, et dit honnêtement quand rien n'est masqué (connexion du poste, assistant Administration).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AskPreview } from '../../src/core/contracts/api/providers';
import { chatBody } from '../../src/core/providers/protocols';
import { AnonymizedPreview } from '../../src/renderer/features/providers/AnonymizedPreview';
import { ADMIN_INTRO, LOCAL_INTRO, MASKED_CHECK, MASKED_INTRO, MASKED_TITLE, sentTextOf } from '../../src/renderer/features/providers/anonymize-texts';

const TEXT = 'Projet : Refonte\n<donnees-abcdef0123>\n[A-1] Action | Relancer Personne 1 pour Montant A\n</donnees-abcdef0123>\nQuestion : Que fait Personne 1 ?';
const request = { system: 'Consigne fixe.', messages: [{ role: 'user' as const, content: TEXT }], maxTokens: 100 };
const preview = (over: { sendsOutside: boolean; kind?: string; body?: string }) =>
  ({
    config: { id: 'c', label: 'C', providerLabel: 'P', model: 'm', destination: 'd', sendsOutside: over.sendsOutside },
    assistant: { kind: over.kind ?? 'project', label: 'Projet' },
    request: { method: 'POST', url: 'https://ia.example/v1', headers: {}, body: over.body ?? JSON.stringify(chatBody('openai', { baseUrl: 'https://ia.example/v1', model: 'm' }, request)) },
  }) as unknown as AskPreview;
const html = (p: AskPreview) => renderToStaticMarkup(createElement(AnonymizedPreview, { preview: p }));
/** Texte d'un rendu HTML statique, entités décodées. */
const textOf = (markup: string) => markup.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');

describe('texte exact qui part', () => {
  it.each(['openai', 'azure-openai', 'anthropic', 'gemini'] as const)('protocole %s : le message de l’utilisateur est décodé du corps, sans changement', (protocol) => {
    const body = JSON.stringify(chatBody(protocol, { baseUrl: 'https://ia.example', model: 'm', apiVersion: 'v' }, request));
    expect(sentTextOf(body)).toBe(TEXT);
  });

  it('corps de forme inconnue : rien d’inventé, le corps entier est montré', () => {
    expect(sentTextOf('pas du JSON')).toBeNull();
    expect(sentTextOf('{"autre":1}')).toBeNull();
    expect(textOf(html(preview({ sendsOutside: true, body: '{"autre":1}' })))).toContain('{"autre":1}');
  });
});

describe('aperçu', () => {
  it('connexion en ligne : titre, explication, texte exact avec ses étiquettes, consigne de relecture', () => {
    const markup = html(preview({ sendsOutside: true }));
    expect(markup).toContain('data-anonymized-preview="masque"');
    const text = textOf(markup);
    expect(text).toContain(MASKED_TITLE);
    expect(text).toContain(MASKED_INTRO);
    expect(text).toContain(TEXT);
    expect(text).toContain(MASKED_CHECK);
  });

  it('connexion de ce poste : dit que rien n’est remplacé, sans consigne de relecture des étiquettes', () => {
    const markup = html(preview({ sendsOutside: false }));
    expect(markup).toContain('data-anonymized-preview="local"');
    expect(textOf(markup)).toContain(LOCAL_INTRO);
    expect(textOf(markup)).not.toContain(MASKED_CHECK);
  });

  it('assistant Administration en ligne (relance 1, I3) : la question est masquée, l’écran le dit et demande de relire', () => {
    const markup = html(preview({ sendsOutside: true, kind: 'administration' }));
    expect(markup).toContain('data-anonymized-preview="masque"');
    expect(textOf(markup)).toContain(ADMIN_INTRO);
    expect(textOf(markup)).toContain(MASKED_CHECK);
    expect(ADMIN_INTRO).toContain('votre question');
    expect(ADMIN_INTRO).not.toContain('rien n’est remplacé');
  });

  it('assistant Administration sur ce poste : rien n’est remplacé', () => {
    const markup = html(preview({ sendsOutside: false, kind: 'administration' }));
    expect(markup).toContain('data-anonymized-preview="local"');
    expect(textOf(markup)).toContain(LOCAL_INTRO);
  });

  it('aucune promesse : l’écran ne dit jamais que tout est masqué ni que rien n’est gardé', () => {
    const text = textOf(html(preview({ sendsOutside: true })));
    for (const promise of ['garanti', 'anonyme', 'aucune donnée personnelle', 'tous les noms']) expect(text.toLowerCase()).not.toContain(promise);
  });
});
