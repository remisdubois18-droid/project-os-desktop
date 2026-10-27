/**
 * UC-41, tranche ap-T5 : écran de l'assistant Projet. Rendu statique des pièces pures du panneau (aucune base, aucun
 * réseau, rien de `src/backend`) : réponse en texte brut, sources vérifiées qui ouvrent la fiche (jamais une source
 * forgée), réponse sans source vérifiée affichée comme telle, aperçu exact, blocages avant le formulaire, échec sans le
 * message du fournisseur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AskPreview } from '../../src/core/contracts/api/providers';
import { AnswerView } from '../../src/renderer/features/providers/AnswerView';
import {
  DEVICE_LIMIT_TEXT,
  PICK_ACCOUNT_TEXT,
  PROJECT_WHOLE_TEXT,
  PreviewView,
  failureText,
  projectPanelBlock,
} from '../../src/renderer/features/providers/ProjectAssistantPanel';

const noop = () => undefined;
const view = (over: Partial<Parameters<typeof AnswerView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(AnswerView, {
      text: 'Réponse simple.',
      sources: [],
      notices: ['Une source citée montre d’où vient l’information, pas qu’elle est exacte.'],
      warnings: [],
      knownItemIds: ['i1'],
      onOpenItem: noop,
      ...over,
    }),
  );

describe('AnswerView : texte brut', () => {
  it('rend le balisage, le lien markdown et une image piégée comme du texte, jamais comme éléments', () => {
    const html = view({ text: '<img src=x onerror="alert(1)"> et [clic](https://exemple.invalid) <script>boom()</script> **gras**' });
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<a ');
    expect(html).toContain('&lt;img src=x onerror=');
    expect(html).toContain('[clic](https://exemple.invalid)');
    expect(html).toContain('**gras**');
  });

  it('garde les retours à la ligne (affichage préformaté), sans interpréter le texte', () => {
    const html = view({ text: 'a\n\nb' });
    expect(html).toContain('white-space');
  });
});

describe('AnswerView : sources', () => {
  it('une source vérifiée dont l’objet est connu propose d’ouvrir la fiche', () => {
    const html = view({ sources: [{ ref: 'A-1', verified: true, itemId: 'i1' }] });
    expect(html).toContain('Voir A-1');
    expect(html).toContain('data-source="A-1"');
    expect(html).not.toContain('Aucune source vérifiée');
  });

  it('une source vérifiée dont l’objet n’est pas dans le projet affiché n’ouvre rien (source forgée)', () => {
    const html = view({ sources: [{ ref: 'A-1', verified: true, itemId: 'inconnu-9' }] });
    expect(html).not.toContain('Voir A-1');
    expect(html).toContain('A-1');
    expect(html).toContain('Aucune source vérifiée');
  });

  it('une source non vérifiée est dite telle, sans bouton, même avec un identifiant', () => {
    const html = view({ sources: [{ ref: 'Z-99', verified: false, itemId: 'i1' }] });
    expect(html).toContain('non vérifiée');
    expect(html).not.toContain('Voir Z-99');
  });

  it('une réponse sans source est affichée comme telle, avec les mentions fixes reçues', () => {
    const html = view({ notices: ['Une source citée montre d’où vient l’information, pas qu’elle est exacte.', 'Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.'] });
    expect(html).toContain('data-no-verified-source="oui"');
    expect(html).toContain('Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.');
    expect(html).toContain('pas qu’elle est exacte');
  });

  it('les avertissements (dont « non gardée ») sont montrés', () => {
    const html = view({ warnings: ['Réponse non gardée : son enregistrement sur ce poste a échoué.'] });
    expect(html).toContain('Réponse non gardée');
  });
});

const preview = (over: Partial<AskPreview> = {}): AskPreview => ({
  config: { id: 'c1', label: 'Ollama (local)', providerLabel: 'Ollama', model: 'modele-simule-a', destination: 'http://127.0.0.1:1', sendsOutside: false },
  assistant: { kind: 'project', label: 'Projet — questions et point' },
  task: { key: 'project.question', label: 'Question sur le projet' },
  projectId: 'p1',
  dataKinds: [
    { key: 'project.summary', label: 'Résumé du projet' },
    { key: 'project.items', label: 'Objets du projet' },
  ],
  sent: [{ label: 'Action', count: 2 }],
  notSent: [
    { label: 'Décision', reason: 'unreadable', count: null },
    { label: 'Risque', reason: 'limit', count: 7 },
  ],
  notices: ['Seuls les éléments listés partent ; la réponse n’est pas officielle.'],
  request: { method: 'POST', url: 'http://127.0.0.1:1/v1/chat/completions', headers: {}, body: '{"corps":"exact <b>x</b>"}' },
  size: 1234,
  costs: 'inconnu',
  fingerprint: 'f'.repeat(64),
  ...over,
});

describe('PreviewView : aperçu exact avant envoi', () => {
  const html = renderToStaticMarkup(createElement(PreviewView, { preview: preview() }));

  it('montre éléments envoyés, types non lisibles en entier nommés, limite, mention fixe, classes, coûts, requête exacte', () => {
    expect(html).toContain('Action');
    expect(html).toContain('Décision');
    expect(html).toContain('non lisible en entier');
    expect(html).toContain('Risque');
    expect(html).toContain('7');
    expect(html).toContain('Seuls les éléments listés partent');
    expect(html).toContain('Résumé du projet');
    expect(html).toContain('Objets du projet');
    expect(html).toContain('inconnu');
    expect(html).toContain('POST');
    expect(html).toContain('http://127.0.0.1:1/v1/chat/completions');
    expect(html).toContain('1234');
    // Le corps exact est montré en texte, jamais interprété.
    expect(html).toContain('&quot;corps&quot;');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('un type non lisible n’est jamais montré avec un nombre', () => {
    const only = renderToStaticMarkup(createElement(PreviewView, { preview: preview({ sent: [], notSent: [{ label: 'Décision', reason: 'unreadable', count: null }] }) }));
    expect(only).toMatch(/Décision — non lisible en entier/);
    expect(only).not.toMatch(/Décision[^<]*\d/);
  });

  it('coûts saisis montrés tels quels', () => {
    expect(renderToStaticMarkup(createElement(PreviewView, { preview: preview({ costs: '0,50 € par million de jetons' }) }))).toContain('0,50 € par million de jetons');
  });
});

describe('projectPanelBlock : rien n’est demandé au fournisseur', () => {
  const ok = { team: false, hasAccount: true, copy: false, readable: true };
  it('formulaire seulement quand tout est en ordre', () => {
    expect(projectPanelBlock(ok)).toBeNull();
    expect(projectPanelBlock({ ...ok, team: true })).toBeNull();
  });
  it('équipe sans compte choisi', () => {
    expect(projectPanelBlock({ ...ok, team: true, hasAccount: false })).toBe(PICK_ACCOUNT_TEXT);
    expect(PICK_ACCOUNT_TEXT).toBe('Choisissez votre compte pour utiliser l’assistant.');
  });
  it('projet non lisible en entier ou copie partielle', () => {
    expect(projectPanelBlock({ ...ok, readable: false })).toBe(PROJECT_WHOLE_TEXT);
    expect(projectPanelBlock({ ...ok, copy: true })).toBe(PROJECT_WHOLE_TEXT);
    expect(PROJECT_WHOLE_TEXT).toBe('L’assistant Projet demande la lecture du projet entier.');
  });
  it('le compte à choisir passe avant', () => {
    expect(projectPanelBlock({ team: true, hasAccount: false, copy: true, readable: false })).toBe(PICK_ACCOUNT_TEXT);
  });
});

describe('failureText : jamais le message du fournisseur', () => {
  it('chaque nature d’échec a un texte fixe en français', () => {
    for (const kind of ['auth', 'rate_limit', 'not_found', 'bad_request', 'server', 'invalid_response', 'network', 'timeout', 'too_large', 'redirect', null] as const) {
      const text = failureText(kind);
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/sk-|Bearer|undefined/);
    }
  });
});

describe('limites affichées', () => {
  it('la limite « réglages et clés par poste » est écrite, sans le mot « vérifié » pour le fournisseur', () => {
    expect(DEVICE_LIMIT_TEXT).toContain('par poste');
    expect(DEVICE_LIMIT_TEXT).toContain('testé sur serveur simulé');
    expect(DEVICE_LIMIT_TEXT).not.toMatch(/vérifié/);
  });
});
