/**
 * UC-41, tranche ap-T4 : écran de l'accord, une case par assistant (D6). Aucune case cochée d'avance ; activer sans case
 * est refusé en français clair ; « Projet » seul donne un accord sans « Réunion — actions » ; « Renouveler l'accord »
 * n'apparaît que si un genre manque ; le renouvellement garde les assistants déjà accordés et retirer l'un d'eux demande
 * une confirmation ; une connexion de transcription n'a aucune case d'assistant. Rendu statique, sans importer le
 * serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import providersPageSource from '../../src/renderer/features/providers/ProvidersPage.tsx?raw';
import type { ProviderConfig, ProvidersCatalog } from '../../src/core/contracts/api/providers';
import { ASK_ASSISTANTS } from '../../src/core/providers/ask';
import { ASSISTANTS } from '../../src/core/providers/assistants';
import { assistantConsentKinds } from '../../src/core/providers/consent';
import {
  addedAssistants,
  AssistantConsentChoices,
  AssistantConsentModify,
  AssistantConsentRenewal,
  canModifyConsent,
  consentChoices,
  enableArguments,
  enableRefusal,
  modificationStep,
  modifyDefault,
  needsRenewal,
  removedAssistants,
  renewalDefault,
  usesAssistantChoices,
} from '../../src/renderer/features/providers/AssistantConsentChoices';

const catalog = { assistants: [...ASSISTANTS], askAssistants: ASK_ASSISTANTS.map((a) => ({ ...a, tasks: a.tasks.map((t) => ({ ...t, kinds: [...t.kinds] })) })) } as unknown as ProvidersCatalog;
const allKinds = (a: string) => [...assistantConsentKinds(a)!];

const config = (over: Partial<ProviderConfig> = {}): ProviderConfig =>
  ({
    id: 'cfg1',
    rev: 3,
    label: 'Ollama (local)',
    capability: 'assistant',
    enabled: true,
    embedded: false,
    destination: 'ce poste',
    consent: { by: 'Alix', at: '2026-10-27T10:00:00Z', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions'], kinds: allKinds('meeting-actions') },
    ...over,
  }) as unknown as ProviderConfig;

describe('accord par assistant : les cases (ap-T4)', () => {
  it('une case par assistant dont le moteur est intégré : « Réunion — actions », Projet, Administration (tranche T7), « Réunion — résumé » (C1) et « Tous les projets » (D-354)', () => {
    const choices = consentChoices(catalog);
    expect(choices.map((c) => c.kind)).toEqual(['meeting-actions', 'project', 'administration', 'meeting-summary', 'portfolio']);
    expect(choices.map((c) => c.label)).toEqual(['Réunion — actions', 'Projet — questions et point', 'Administration — configuration', 'Réunion — résumé', 'Tous les projets — questions']);
  });

  it('aucune case cochée d’avance ; chaque case a son étiquette et sa description reliée (aria-describedby)', () => {
    const html = renderToStaticMarkup(createElement(AssistantConsentChoices, { choices: consentChoices(catalog), checked: new Set<string>(), onToggle: () => undefined, idPrefix: 'acc' }));
    expect(html).not.toMatch(/checked/);
    const inputs = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]);
    expect(inputs).toHaveLength(5);
    for (const input of inputs) {
      expect(input).toContain('type="checkbox"');
      const id = /id="([^"]+)"/.exec(input)![1]!;
      expect(html).toContain(`for="${id}"`);
      const described = /aria-describedby="([^"]+)"/.exec(input)![1]!;
      for (const ref of described.split(' ')) expect(html).toContain(`id="${ref}"`);
    }
    expect(html).toContain('Réunion — actions');
    expect(html).toContain('Projet — questions et point');
    expect(html).toContain('Administration — configuration');
    expect(html).toContain('le texte que vous saisissez, collez ou reprenez d’un fichier (compte rendu, courriel, document)');
  });

  it('renouvellement : les assistants déjà accordés sont cochés par défaut, les autres non', () => {
    const c = config();
    const checked = renewalDefault(c);
    expect([...checked]).toEqual(['meeting-actions']);
    const html = renderToStaticMarkup(createElement(AssistantConsentChoices, { choices: consentChoices(catalog), checked, onToggle: () => undefined, idPrefix: 'acc' }));
    expect(html.match(/checked/g)).toHaveLength(1);
  });

  it('activer sans aucune case est refusé en français clair, sans appel', () => {
    const msg = enableRefusal(new Set());
    expect(msg).toBe('Cochez au moins un assistant : l’accord doit nommer ce que vous autorisez à envoyer.');
    expect(enableRefusal(new Set(['project']))).toBeNull();
  });

  it('« Projet » seul : l’accord envoyé nomme Projet et pas « Réunion — actions »', () => {
    const args = enableArguments(config({ enabled: false }), new Set(['project']));
    expect(args).toEqual({ id: 'cfg1', rev: 3, consent: true, assistants: ['project'] });
    expect(args.assistants).not.toContain('meeting-actions');
    expect(enableArguments(config(), new Set(['project', 'meeting-actions'])).assistants).toEqual(['meeting-actions', 'project']);
  });

  it('connexion de transcription : aucune case d’assistant (ancien dialogue gardé)', () => {
    expect(usesAssistantChoices(config({ capability: 'transcription' }))).toBe(false);
    expect(usesAssistantChoices(config({ capability: 'assistant' }))).toBe(true);
  });
});

describe('« Renouveler l’accord » (ap-T4)', () => {
  it('absent quand l’accord couvre tous les genres de ses assistants ; présent pour un accord ancien, qui ne nomme pas la date de la réunion', () => {
    expect(needsRenewal(config())).toBe(false);
    const legacy = config({
      consent: {
        by: 'Alix',
        at: '2026-09-01T10:00:00Z',
        destination: 'ce poste',
        dataSent: ['le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez', 'des consignes fixes (ci-dessous), sans aucune autre donnée du projet'],
      },
    });
    // Genre ajouté depuis (`meeting.date`) : la demande part toujours sans lui, et l'accord se renouvelle pour le joindre.
    expect(needsRenewal(legacy)).toBe(true);
    expect(renderToStaticMarkup(createElement(AssistantConsentRenewal, { config: config(), onDone: () => undefined }))).toBe('');
  });

  it('présent quand un genre manque après l’ajout d’un genre', () => {
    const old = config({ consent: { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions', 'project'], kinds: allKinds('meeting-actions').concat(['project.summary']) } });
    expect(needsRenewal(old)).toBe(true);
    const html = renderToStaticMarkup(createElement(AssistantConsentRenewal, { config: old, onDone: () => undefined }));
    expect(html).toContain('Renouveler l’accord');
  });

  it('absent pour une connexion désactivée, sans accord ou de transcription', () => {
    const missing = { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['project'], kinds: [] as string[] };
    expect(needsRenewal(config({ enabled: false, consent: missing }))).toBe(false);
    expect(needsRenewal(config({ consent: null }))).toBe(false);
    expect(needsRenewal(config({ capability: 'transcription', consent: missing }))).toBe(false);
  });

  it('un assistant accordé qui n’a pas (encore) de case n’est jamais retiré en silence par le renouvellement', () => {
    const c = config({ consent: { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['administration', 'project'], kinds: [] } });
    const checked = renewalDefault(c);
    expect([...checked].sort()).toEqual(['administration', 'project']);
    expect(enableArguments(c, checked).assistants).toEqual(['project', 'administration']);
    expect(removedAssistants(c, new Set(['project', 'administration']))).toEqual([]);
    expect(removedAssistants(c, new Set(['administration']))).toEqual(['project']);
  });

  it('décocher « Réunion — actions » demande une confirmation ; ajouter Projet n’en demande pas', () => {
    const c = config();
    expect(removedAssistants(c, new Set(['project']))).toEqual(['meeting-actions']);
    expect(removedAssistants(c, new Set(['meeting-actions', 'project']))).toEqual([]);
    expect(removedAssistants(c, new Set(['meeting-actions']))).toEqual([]);
  });
});

/**
 * AP-FIN-E (Q3 (1), D6) : « Modifier l'accord » rouvre les mêmes cases, cochées comme l'accord en cours ; tout ajout
 * redemande l'accord (étape de confirmation nommant l'ajout et ses données) avant tout appel ; un retrait seul s'applique
 * tout de suite, sans étape ; aucune case : refus ; rien de changé : aucun appel.
 */
describe('« Modifier l’accord » (AP-FIN-E)', () => {
  it('bouton présent pour une connexion d’assistant activée dont l’accord est à jour', () => {
    expect(canModifyConsent(config())).toBe(true);
    const html = renderToStaticMarkup(createElement(AssistantConsentModify, { config: config(), onDone: () => undefined }));
    expect(html).toContain('Modifier l’accord');
  });

  it('absent pour une connexion désactivée, sans accord, de transcription, ou dont l’accord est à renouveler', () => {
    const old = config({ consent: { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions', 'project'], kinds: allKinds('meeting-actions').concat(['project.summary']) } });
    for (const c of [config({ enabled: false }), config({ consent: null }), config({ capability: 'transcription' }), old]) {
      expect(canModifyConsent(c)).toBe(false);
      expect(renderToStaticMarkup(createElement(AssistantConsentModify, { config: c, onDone: () => undefined }))).toBe('');
    }
  });

  it('les mêmes cases rouvertes, cochées comme l’accord en cours', () => {
    const c = config();
    expect([...modifyDefault(c)]).toEqual(['meeting-actions']);
  });

  it('ajouter « Projet » à « Réunion — actions » redemande l’accord (D6) : étape de confirmation, pas d’appel direct', () => {
    const c = config();
    const checked = new Set(['meeting-actions', 'project']);
    expect(addedAssistants(c, checked)).toEqual(['project']);
    expect(modificationStep(c, checked)).toBe('confirm-addition');
    expect(enableArguments(c, checked).assistants).toEqual(['meeting-actions', 'project']);
  });

  it('un ajout accompagné d’un retrait redemande aussi l’accord', () => {
    expect(modificationStep(config(), new Set(['project']))).toBe('confirm-addition');
  });

  it('un retrait seul est immédiat : aucune étape de confirmation', () => {
    const c = config({ consent: { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions', 'project'], kinds: [...allKinds('meeting-actions'), ...allKinds('project')] } });
    const checked = new Set(['project']);
    expect(addedAssistants(c, checked)).toEqual([]);
    expect(modificationStep(c, checked)).toBe('remove-now');
    expect(enableArguments(c, checked).assistants).toEqual(['project']);
  });

  it('aucune case : refus (désactiver reste le geste pour tout retirer) ; rien de changé : aucun appel', () => {
    expect(modificationStep(config(), new Set())).toBe('refused');
    expect(modificationStep(config(), new Set(['meeting-actions']))).toBe('unchanged');
  });

  it('un assistant accordé sans case ici n’est jamais retiré ni compté comme ajout', () => {
    const c = config({ consent: { by: 'Alix', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions', 'futur-assistant'], kinds: [] } });
    const checked = modifyDefault(c);
    expect(modificationStep(c, checked)).toBe('unchanged');
    checked.delete('meeting-actions');
    checked.add('project');
    expect(enableArguments(c, checked).assistants).toContain('futur-assistant');
  });

  it('la page des fournisseurs monte le bouton à côté de « Renouveler l’accord »', () => {
    expect(providersPageSource).toMatch(/<AssistantConsentModify config=\{c\} onDone=\{\(\) => configs\.reload\(\)\} \/>/);
  });
});
