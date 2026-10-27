/**
 * UC-41, tranche ap-T7 : écran de l'assistant Administration. Rendu statique des pièces pures du panneau (aucune base,
 * aucun réseau, rien de `src/backend`) : connexions accordées, aperçu exact (versions publiées, mention fixe des textes
 * de configuration, blocs non envoyés, coûts), réponse sourcée par clés de méthode, échec sans message du fournisseur,
 * limite « par poste », réponses gardées de l'Administration seules.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AskPreview, ProviderAnswer, ProviderConfig } from '../../src/core/contracts/api/providers';
import { AnswerView } from '../../src/renderer/features/providers/AnswerView';
import {
  ADMIN_DEVICE_LIMIT_TEXT,
  ADMIN_SOURCES_NOTE,
  AdminPreviewView,
  adminConnections,
  adminKeptAnswers,
  adminPanelBlock,
} from '../../src/renderer/features/providers/AdminAssistantPanel';
import { failureText } from '../../src/renderer/features/providers/ProjectAssistantPanel';

const config = (over: Record<string, unknown>) => ({ id: 'c1', label: 'Ollama', capability: 'assistant', enabled: true, consent: { assistants: ['administration'] }, ...over }) as unknown as ProviderConfig;

const preview = (over: Partial<AskPreview> = {}): AskPreview => ({
  config: { id: 'c1', label: 'Ollama (local)', providerLabel: 'Ollama', model: 'modele-a', destination: 'ce poste', sendsOutside: false },
  assistant: { kind: 'administration', label: 'Administration — configuration' },
  task: { key: 'admin.question', label: 'Question sur la configuration' },
  projectId: null,
  dataKinds: [{ key: 'methods.published', label: 'Méthodes publiées' }],
  sent: [{ label: 'builtin.simple 1.0.0', count: 1 }],
  notSent: [],
  notices: ['Les textes de configuration des méthodes sont envoyés tels que saisis : un texte peut nommer un projet.', 'Blocs de configuration de modules non reconnus par cette version : non envoyés.'],
  request: { method: 'POST', url: 'http://127.0.0.1:1/v1/chat/completions', headers: {}, body: '{"x":1}' },
  size: 1234,
  costs: '',
  fingerprint: 'f',
  ...over,
}) as unknown as AskPreview;

const html = (p: AskPreview) => renderToStaticMarkup(createElement(AdminPreviewView, { preview: p }));

describe('assistant Administration : connexions et blocages', () => {
  it('seule une connexion activée, d’assistant, accordée à « administration » ouvre le panneau', () => {
    const list = [
      config({ id: 'a' }),
      config({ id: 'b', enabled: false }),
      config({ id: 'c', consent: { assistants: ['project'] } }),
      config({ id: 'd', capability: 'transcription' }),
      config({ id: 'e', consent: null }),
    ];
    expect(adminConnections(list).map((c) => c.id)).toEqual(['a']);
    expect(adminConnections([])).toEqual([]);
  });

  it('en équipe sans compte choisi : message à la place du formulaire ; sinon aucun blocage', () => {
    expect(adminPanelBlock({ team: true, hasAccount: false })).toContain('Choisissez votre compte');
    expect(adminPanelBlock({ team: true, hasAccount: true })).toBeNull();
    expect(adminPanelBlock({ team: false, hasAccount: false })).toBeNull();
  });

  it('la limite « réglages et clés par poste » est écrite, sans le mot « vérifié »', () => {
    expect(ADMIN_DEVICE_LIMIT_TEXT).toContain('Réglages et clés par poste');
    expect(ADMIN_DEVICE_LIMIT_TEXT).not.toContain('vérifié');
  });
});

describe('assistant Administration : aperçu exact', () => {
  it('montre destination, classes, versions publiées envoyées, mentions fixes, requête, coûts « inconnu »', () => {
    const out = html(preview());
    expect(out).toContain('ce poste');
    expect(out).toContain('Méthodes publiées');
    expect(out).toContain('builtin.simple 1.0.0');
    expect(out).toContain('envoyés tels que saisis');
    expect(out).toContain('non reconnus par cette version : non envoyés');
    expect(out).toContain('POST');
    expect(out).toContain('1234 caractères');
    expect(out).toContain('inconnu');
    expect(out).not.toContain('du projet');
    expect(out).not.toContain('vérifié');
  });

  it('rappelle que les textes de configuration partent tels quels si le serveur ne le dit pas, sans le répéter sinon', () => {
    expect(html(preview({ notices: [] }))).toContain('textes de configuration des méthodes partent tels que saisis');
    expect(html(preview()).match(/tels que saisis/g)).toHaveLength(1);
  });

  it('sans version publiée : dit qu’aucune méthode ne part', () => {
    expect(html(preview({ sent: [] }))).toContain('Aucune version publiée ne part');
  });

  it('le corps de la requête est du texte (pas de balisage interprété)', () => {
    const out = html(preview({ request: { method: 'POST', url: 'u', headers: {}, body: '<img src=x onerror=1>' } }));
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
});

describe('assistant Administration : réponse sourcée par clés de méthode', () => {
  const view = (over: Partial<Parameters<typeof AnswerView>[0]> = {}) =>
    renderToStaticMarkup(createElement(AnswerView, { text: 'Voir builtin.simple.', sources: [], notices: [], warnings: [], knownItemIds: [], onOpenItem: () => undefined, ...over }));

  it('une clé de méthode vérifiée est montrée vérifiée, sans bouton (aucun objet à ouvrir)', () => {
    const out = view({ sources: [{ ref: 'builtin.simple', verified: true, itemId: null }] });
    expect(out).toContain('builtin.simple — vérifiée');
    expect(out).not.toContain('<button');
    expect(out).not.toContain('Aucune source vérifiée');
  });

  it('une réponse en prose sans source se montre « Aucune source vérifiée »', () => {
    expect(view()).toContain('Aucune source vérifiée');
  });

  it('une clé non vérifiée reste « non vérifiée »', () => {
    const out = view({ sources: [{ ref: 'inconnue', verified: false, itemId: null }] });
    expect(out).toContain('inconnue — non vérifiée');
    expect(out).toContain('Aucune source vérifiée');
  });

  it('la note sur les sources dit qu’il s’agit de clés de méthode', () => {
    expect(ADMIN_SOURCES_NOTE).toContain('clés de méthode');
  });
});

describe('assistant Administration : échec et réponses gardées', () => {
  it('le texte d’échec est fixe et ne reprend jamais le message du fournisseur', () => {
    expect(failureText('server')).not.toContain('Panne simulée');
    expect(failureText(null)).toContain('Rien n’a été gardé');
  });

  it('seules les réponses de l’Administration sont listées', () => {
    const a = (id: string, assistant: string) => ({ id, assistant, projectId: assistant === 'project' ? 'p' : null }) as unknown as ProviderAnswer;
    expect(adminKeptAnswers([a('1', 'project'), a('2', 'administration')]).map((x) => x.id)).toEqual(['2']);
  });
});
