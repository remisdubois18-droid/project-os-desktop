/**
 * SM-25 — parcours de l’assistant en 7 pages (`wizard-flow.ts`, fonctions pures) : « Page ‹n› sur 7 », « Créer et essayer ma
 * méthode » dès la page 2, création du brouillon en un seul appel, jamais publié, erreur d’écriture : aucun brouillon.
 * Critères (2), (3), (5). Aucun écran n’est importé : le faux client ne connaît que `validate`, `listKeys` et `createDraft`.
 */
import { describe, expect, it } from 'vitest';
import type { Issue } from '../../src/core/contracts/errors';
import { emptyWizardAnswers, type WizardAnswers } from '../../src/core/studio/wizard-model';
import type { GuidedApi } from '../../src/renderer/features/studio/guided-flow';
import {
  createWizardMethod,
  nextPage,
  pageLabel,
  pageProblem,
  previousPage,
  removeItem,
  tryProblem,
  WIZARD_PAGE_COUNT,
  WIZARD_PAGE_TITLES,
} from '../../src/renderer/features/studio/wizard-flow';

const keyOf = (name: string, taken: readonly string[]): string => {
  let key = `user.${name.toLowerCase().replace(/[^a-z]+/g, '_')}`;
  while (taken.includes(key)) key += '_2';
  return key;
};

const ANSWERS: WizardAnswers = {
  ...emptyWizardAnswers(),
  name: 'Méthode Atelier',
  appliesTo: 'Projets de plus de 10 jours',
  stepsText: 'Demande\nÉtude\nRéalisation\nRecette\nBilan',
  validations: { 1: 'Validation de l’étude', 3: 'Recette prononcée' },
  documents: [
    { label: 'Dossier d’étude', step: 1, required: true },
    { label: 'Procès-verbal de recette', step: 3, required: true },
    { label: 'Bilan du projet', step: 4, required: true },
  ],
};

interface Calls {
  validate: number;
  createDraft: Record<string, unknown>[];
  writes: string[];
}
function fakeApi(opts: { validate?: Issue[]; createDraft?: (n: number) => Promise<{ key: string; version: string }>; taken?: string[] } = {}): { api: GuidedApi; calls: Calls } {
  const calls: Calls = { validate: 0, createDraft: [], writes: [] };
  const api: GuidedApi = {
    validate: async () => {
      calls.validate += 1;
      return opts.validate ?? [];
    },
    listKeys: async () => opts.taken ?? [],
    createDraft: async (p) => {
      calls.createDraft.push(p as unknown as Record<string, unknown>);
      calls.writes.push('createDraft');
      return opts.createDraft ? opts.createDraft(calls.createDraft.length) : { key: p.key, version: p.version };
    },
  };
  return { api, calls };
}

describe('SM-25 — 7 pages et « Page ‹n› sur 7 »', () => {
  it('sept pages, dans l’ordre du plan', () => {
    expect(WIZARD_PAGE_COUNT).toBe(7);
    expect(WIZARD_PAGE_TITLES).toEqual([
      'Nom de la méthode',
      'Les étapes',
      'Les validations',
      'Les documents attendus',
      'Les réunions attendues',
      'Les niveaux',
      'Les règles de la méthode',
    ]);
  });
  it('le libellé dit « Page n sur 7 » de la page 1 à la page 7', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(pageLabel)).toEqual(['Page 1 sur 7', 'Page 2 sur 7', 'Page 3 sur 7', 'Page 4 sur 7', 'Page 5 sur 7', 'Page 6 sur 7', 'Page 7 sur 7']);
  });
  it('suivant et retour sont bornés ; les réponses ne sont pas touchées', () => {
    expect(nextPage(0)).toBe(1);
    expect(nextPage(6)).toBe(6);
    expect(previousPage(3)).toBe(2);
    expect(previousPage(0)).toBe(0);
  });
});

describe('SM-25 — « Suivant » et « Créer et essayer ma méthode » : raisons', () => {
  it('page 1 : sans nom, « Suivant » est refusé avec la raison', () => {
    expect(pageProblem(emptyWizardAnswers(), 0)).toBe('Donnez un nom à votre méthode.');
    expect(pageProblem({ ...emptyWizardAnswers(), name: 'M' }, 0)).toBeNull();
  });
  it('page 2 : au moins une étape ; doublon et plafond dits', () => {
    const a = { ...emptyWizardAnswers(), name: 'M' };
    expect(pageProblem(a, 1)).toBe('Écrivez au moins une étape.');
    expect(pageProblem({ ...a, stepsText: 'Étude\nétude' }, 1)).toBe('Deux étapes portent le même nom : « Étude ».');
    expect(pageProblem({ ...a, stepsText: Array.from({ length: 101 }, (_, i) => `E${i}`).join('\n') }, 1)).toBe('100 étapes au plus.');
  });
  it('« Créer et essayer ma méthode » n’existe pas à la page 1, et existe dès la page 2 quand les réponses sont bonnes', () => {
    expect(tryProblem(ANSWERS, 0)).not.toBeNull();
    for (const page of [1, 2, 3, 4, 5, 6]) expect(tryProblem(ANSWERS, page), `page ${page + 1}`).toBeNull();
  });
  it('« Créer et essayer ma méthode » est refusé tant qu’une page, même plus loin, a une erreur', () => {
    const bad = { ...ANSWERS, documents: [{ label: 'D', step: 9, required: false }] };
    expect(tryProblem(bad, 1)).toMatch(/étape/);
    expect(tryProblem({ ...ANSWERS, stepsText: '' }, 1)).toBe('Écrivez au moins une étape.');
  });
});

describe('SM-25 (2)(3) — un brouillon, jamais publié ; erreur d’écriture : aucun brouillon', () => {
  it('un seul `createDraft`, avec la définition et « À quels projets » ; rien d’autre n’est écrit', async () => {
    const { api, calls } = fakeApi();
    const made = await createWizardMethod(api, ANSWERS, keyOf);
    expect(calls.createDraft).toHaveLength(1);
    expect(calls.writes).toEqual(['createDraft']);
    const sent = calls.createDraft[0] as { key: string; version: string; name: string; appliesTo: string; definition: { key: string; version: string; phases: unknown[]; deliverables: unknown[] } };
    expect(sent.name).toBe('Méthode Atelier');
    expect(sent.appliesTo).toBe('Projets de plus de 10 jours');
    expect(sent.definition.phases).toHaveLength(5);
    expect(sent.definition.deliverables).toHaveLength(3);
    expect(sent.definition.key).toBe(sent.key);
    expect(sent.definition.version).toBe(sent.version);
    expect(made).toEqual({ key: sent.key, version: sent.version });
    // L’interface du client n’offre ni publication ni suppression : rien ne peut être publié ou effacé par l’assistant.
    expect(Object.keys(api).sort()).toEqual(['createDraft', 'listKeys', 'validate']);
  });
  it('« À quels projets » vide : le paramètre n’est pas envoyé', async () => {
    const { api, calls } = fakeApi();
    await createWizardMethod(api, { ...ANSWERS, appliesTo: '  ' }, keyOf);
    expect(calls.createDraft[0]).not.toHaveProperty('appliesTo');
  });
  it('erreur d’écriture : une phrase claire, une seule tentative, aucun autre appel (donc aucun brouillon à défaire)', async () => {
    const { api, calls } = fakeApi({ createDraft: async () => Promise.reject(new Error('disque plein')) });
    await expect(createWizardMethod(api, ANSWERS, keyOf)).rejects.toThrow(/n’a pas pu être créée : disque plein\. Vos réponses sont gardées/);
    expect(calls.createDraft).toHaveLength(1);
    expect(calls.writes).toEqual(['createDraft']);
  });
  it('clé déjà prise : une seule nouvelle tentative sur la liste relue', async () => {
    const { api, calls } = fakeApi({
      createDraft: async (call) => {
        if (call === 1) throw Object.assign(new Error('pris'), { code: 'CONFLICT' });
        return { key: 'k', version: '1.0.0' };
      },
    });
    await createWizardMethod(api, ANSWERS, keyOf);
    expect(calls.createDraft).toHaveLength(2);
  });
  it('réponses invalides ou définition refusée par le contrôle : rien n’est écrit', async () => {
    const a = fakeApi();
    await expect(createWizardMethod(a.api, emptyWizardAnswers(), keyOf)).rejects.toThrow('Donnez un nom à votre méthode.');
    expect(a.calls.createDraft).toHaveLength(0);
    const b = fakeApi({ validate: [{ path: 'phases', message: 'Cassé.' }] });
    await expect(createWizardMethod(b.api, ANSWERS, keyOf)).rejects.toThrow(/ne passe pas le contrôle : Cassé\./);
    expect(b.calls.createDraft).toHaveLength(0);
  });
});

describe('SM-25 — retirer un document ou une réunion ne fait pas viser un autre élément', () => {
  const withRules: WizardAnswers = {
    ...ANSWERS,
    levelsText: 'Faible\nÉlevée',
    meetings: [{ label: 'Bilan', step: 4, required: false }],
    rules: [
      { template: 'criticite', target: 'deliverable:2', effect: 'require' },
      { template: 'point', target: 'meeting:0', effect: 'require' },
    ],
  };
  it('la règle qui visait un autre document le suit ; celle du document retiré est à rechoisir', () => {
    const next = removeItem(withRules, 'documents', 0);
    expect(next.documents.map((d) => d.label)).toEqual(['Procès-verbal de recette', 'Bilan du projet']);
    expect(next.rules.map((r) => r.target)).toEqual(['deliverable:1', 'meeting:0']);
    expect(removeItem(withRules, 'documents', 2).rules.map((r) => r.target)).toEqual(['', 'meeting:0']);
    expect(removeItem(withRules, 'meetings', 0).rules.map((r) => r.target)).toEqual(['deliverable:2', '']);
  });
  it('les réponses d’origine ne sont pas modifiées', () => {
    removeItem(withRules, 'documents', 1);
    expect(withRules.documents).toHaveLength(3);
  });
});
