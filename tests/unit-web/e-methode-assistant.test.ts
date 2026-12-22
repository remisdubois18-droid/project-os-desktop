/**
 * E1-METHODE-GUIDEE, étape 2 — l'assistant « Créer ma méthode ». Preuves **unitaires** : fonctions pures de `guided-flow.ts`
 * (navigation, validité d'une page, réponses modifiées), rendu statique de chaque page (`renderToStaticMarkup` : textes rendus pour
 * un état donné, jamais d'effet ni de geste), orchestration de la création avec un faux client, lecture du source. Les gestes
 * (droits lus sans trace, double clic, relance de l'application) se prouvent à l'e2e (`tests/e2e/e-methode-assistant.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { GuidedApi } from '../../src/renderer/features/studio/guided-flow';
import type { Issue } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildGuidedDraft, emptyAnswers, FREE_BOARD_DASHBOARD_NOTE, validateAnswers, type GuidedAnswers } from '../../src/core/studio/guided';
import { FREE_BOARD_MESSAGE, simulateMethod } from '../../src/core/studio/simulation';
import wizardSource from '../../src/renderer/features/studio/CreateMethodWizard.tsx?raw';
import flowSource from '../../src/renderer/features/studio/guided-flow.ts?raw';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const flow = await import('../../src/renderer/features/studio/guided-flow');
const { WizardBody, WizardButtons, WizardContent } = await import('../../src/renderer/features/studio/CreateMethodWizard');
const { uniqueMethodKey } = await import('../../src/renderer/features/studio/CreateDialogs');
const { ViewsEditor } = await import('../../src/renderer/features/studio/ViewsPhasesEditor');
const { FindingsList } = await import('../../src/renderer/features/studio/SimulationPanel');

const answers = (partial: Partial<GuidedAnswers> = {}): GuidedAnswers => ({ ...emptyAnswers(), name: 'Ma méthode', genres: ['action'], views: ['list', 'kanban'], ...partial });
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
const render = (a: GuidedAnswers, page: string, sub = 0) =>
  renderToStaticMarkup(createElement(WizardBody, { answers: a, position: { page: page as never, sub }, onChange: () => undefined }));

describe('navigation : pages, retour sans perte, fil d’étapes', () => {
  const full = answers({ genres: ['action', 'decision', 'document'] });
  it('les sept pages, dans l’ordre, avec « Étape 2 sur 7 »', () => {
    expect(flow.wizardPages(full)).toEqual(['nom', 'genres', 'etapes', 'infos', 'documents', 'vues', 'recap']);
    expect(flow.positionLabel(full, { page: 'genres', sub: 0 })).toBe('Étape 2 sur 7');
    expect(flow.positionLabel(full, { page: 'recap', sub: 0 })).toBe('Étape 7 sur 7');
  });
  it('page des documents seulement si « documents » est coché ; page des vues seulement avec un genre principal ; pas de page 3 ni 4 pour les seuls risques', () => {
    expect(flow.wizardPages(answers({ genres: ['action'] }))).toEqual(['nom', 'genres', 'etapes', 'infos', 'vues', 'recap']);
    expect(flow.wizardPages(answers({ genres: ['reunion', 'document'] }))).toEqual(['nom', 'genres', 'etapes', 'infos', 'documents', 'recap']);
    expect(flow.wizardPages(answers({ genres: ['risque'] }))).toEqual(['nom', 'genres', 'recap']);
    expect(flow.wizardPages(answers({ genres: [] }))).toEqual(['nom', 'genres', 'recap']);
  });
  it('la page des informations passe par chaque genre, un à la fois, aller et retour', () => {
    expect(flow.infoKinds(full)).toEqual(['action', 'decision', 'document']);
    let pos = flow.startPosition();
    const seen: string[] = [];
    for (let i = 0; i < 12 && !(pos.page === 'recap'); i++) {
      seen.push(`${pos.page}${pos.page === 'infos' ? `:${pos.sub}` : ''}`);
      pos = flow.nextPosition(full, pos);
    }
    expect(seen).toEqual(['nom', 'genres', 'etapes', 'infos:0', 'infos:1', 'infos:2', 'documents', 'vues']);
    const back: string[] = [];
    for (let i = 0; i < 12 && pos.page !== 'nom'; i++) {
      pos = flow.previousPosition(full, pos);
      back.push(`${pos.page}${pos.page === 'infos' ? `:${pos.sub}` : ''}`);
    }
    expect(back).toEqual(['vues', 'documents', 'infos:2', 'infos:1', 'infos:0', 'etapes', 'genres', 'nom']);
  });
  it('aller puis revenir ne perd aucune réponse (la navigation ne touche jamais aux réponses)', () => {
    const a = answers({ genres: ['action', 'document'], documentNames: ['Rapport'], description: 'Pour la structure', kinds: { action: { infos: ['description'] } } });
    const before = JSON.stringify(a);
    let pos = flow.startPosition();
    for (let i = 0; i < 4; i++) pos = flow.nextPosition(a, pos);
    for (let i = 0; i < 4; i++) pos = flow.previousPosition(a, pos);
    expect(pos).toEqual(flow.startPosition());
    expect(JSON.stringify(a)).toBe(before);
    // Le retour depuis la première page reste sur la première page ; l’avance depuis la dernière aussi.
    expect(flow.previousPosition(a, flow.startPosition())).toEqual(flow.startPosition());
    expect(flow.nextPosition(a, { page: 'recap', sub: 0 })).toEqual({ page: 'recap', sub: 0 });
  });
  it('une position devenue impossible (genre décoché) revient à une page qui existe', () => {
    const a = answers({ genres: ['risque'] });
    expect(flow.normalizePosition(a, { page: 'vues', sub: 0 })).toEqual({ page: 'genres', sub: 0 });
    expect(flow.normalizePosition(answers({ genres: ['action'] }), { page: 'infos', sub: 5 })).toEqual({ page: 'infos', sub: 0 });
  });
});

describe('« Suivant » désactivé avec la raison', () => {
  it('chaque page donne sa raison tant que ses réponses sont invalides', () => {
    expect(flow.pageProblem(answers({ name: ' ' }), { page: 'nom', sub: 0 })).toBe('Donnez un nom à votre méthode.');
    expect(flow.pageProblem(answers({ genres: [] }), { page: 'genres', sub: 0 })).toBe('Choisissez au moins une chose à suivre.');
    expect(flow.pageProblem(answers({ genres: ['autre'], otherNames: [''] }), { page: 'genres', sub: 0 })).toBe('Un des noms de « autre chose » est vide.');
    expect(flow.pageProblem(answers({ kinds: { action: { stages: { kind: 'custom', ordered: true, stages: [{ name: 'A', kind: 'todo' }] } } } }), { page: 'etapes', sub: 0 })).toBe('Écrivez au moins deux statuts.');
    expect(flow.pageProblem(answers({ kinds: { action: { extra: [{ name: ' ', kind: 'text', required: false, choices: [] }] } } }), { page: 'infos', sub: 0 })).toBe('Une information de « Action » n’a pas de nom.');
    expect(flow.pageProblem(answers({ genres: ['document'], documentNames: ['Rapport', ' '] }), { page: 'documents', sub: 0 })).toBe('Un nom de document est vide.');
    expect(flow.pageProblem(answers({ views: [] }), { page: 'vues', sub: 0 })).toBe('Choisissez au moins une façon de voir vos actions.');
  });
  it('une page valide n’a pas de raison, et une erreur d’une autre page ne bloque pas celle-ci', () => {
    expect(flow.pageProblem(answers({ views: [] }), { page: 'nom', sub: 0 })).toBeNull();
    expect(flow.pageProblem(answers(), { page: 'recap', sub: 0 })).toBeNull();
    expect(flow.pageProblem(answers({ views: [] }), { page: 'recap', sub: 0 })).toBe('Choisissez au moins une façon de voir vos actions.');
  });
});

describe('réponses modifiées par les gestes de l’écran (fonctions pures)', () => {
  it('cocher « tableau libre » retire le calendrier et le planning, et décoche Échéance et Début', () => {
    const a = flow.withStages(answers({ views: ['list', 'calendar', 'timeline'] }), 'action', { kind: 'free' });
    expect(a.views).toEqual(['list']);
    expect(flow.withStages(a, 'action', { kind: 'default' }).kinds.action?.stages).toEqual({ kind: 'default' });
    expect(validateAnswers(a)).toEqual([]);
  });
  it('cocher ou décocher un genre garde les choix des autres', () => {
    let a = answers({ genres: ['action'], kinds: { action: { infos: ['description'] } } });
    a = flow.withGenre(a, 'decision', true);
    expect(a.genres).toEqual(['action', 'decision']);
    expect(a.kinds.action?.infos).toEqual(['description']);
    a = flow.withGenre(a, 'action', false);
    expect(a.genres).toEqual(['decision']);
    expect(flow.withGenre(a, 'autre', true).otherNames).toEqual(['']);
  });
  it('cocher une information la met dans l’ordre proposé', () => {
    const a = flow.withInfo(answers({ kinds: { action: { infos: ['echeance'] } } }), 'action', 'description', true);
    expect(a.kinds.action?.infos).toEqual(['description', 'echeance']);
    expect(flow.withInfo(a, 'action', 'echeance', false).kinds.action?.infos).toEqual(['description']);
  });
});

describe('pages rendues (rendu statique)', () => {
  it('page 1 : le nom et « À quoi sert-elle ? »', () => {
    const html = render(answers({ name: '' }), 'nom');
    expect(plain(html)).toContain('Comment s’appelle votre méthode ?');
    expect(html).toContain('Nom de la méthode');
    expect(plain(html)).toContain('À quoi sert-elle ? (facultatif)');
  });
  it('page 2 : six choix et jusqu’à trois noms pour « autre chose »', () => {
    const html = render(answers({ genres: ['autre'], otherNames: ['Contrat'] }), 'genres');
    for (const label of ['Des actions', 'Des décisions', 'Des risques', 'Des documents', 'Des réunions', 'Autre chose']) expect(plain(html)).toContain(label);
    expect(html).toContain('value="Contrat"');
    expect(plain(html)).toContain('Ajouter un autre nom');
    expect(plain(html)).toContain('Risques : valeurs d’exemple à relire');
  });
  it('page 3 : étapes fixes ou tableau libre ; le tableau libre dit sa remarque unique', () => {
    const fixed = plain(render(answers(), 'etapes'));
    expect(fixed).toContain('Comment avancent vos actions ?');
    expect(fixed).toContain('Des statuts fixes');
    expect(fixed).toContain('Un tableau libre : je crée mes colonnes dans chaque projet');
    expect(fixed).toContain('Suivi avec blocage et abandon');
    expect(fixed).not.toContain(FREE_BOARD_MESSAGE);
    const free = plain(render(answers({ kinds: { action: { stages: { kind: 'free' } } } }), 'etapes'));
    expect(free).toContain(FREE_BOARD_MESSAGE);
    expect(free).toContain(FREE_BOARD_DASHBOARD_NOTE);
    expect(free.indexOf(FREE_BOARD_MESSAGE)).toBeLessThan(free.indexOf(FREE_BOARD_DASHBOARD_NOTE));
  });
  it('page 3 : étapes écrites, avec les quatre sortes d’étape', () => {
    const html = plain(render(answers({ kinds: { action: { stages: { kind: 'custom', ordered: true, stages: [{ name: 'Idée', kind: 'todo' }, { name: 'Fini', kind: 'done' }] } } } }), 'etapes'));
    for (const label of ['Pas commencée', 'En cours', 'Bloquée', 'Terminée', 'Abandonnée', 'Dans l’ordre', 'Librement', 'Ajouter un statut']) expect(html).toContain(label);
  });
  it('page 4 : les informations du genre ; un tableau libre ne propose ni Échéance ni Début ; « obligatoire » absent pour un document', () => {
    const html = plain(render(answers(), 'infos'));
    expect(html).toContain('Quelles informations voulez-vous remplir pour chaque action ?');
    for (const label of ['Description', 'Responsable', 'Échéance', 'Début', 'Priorité', 'Ajouter une information']) expect(html).toContain(label);
    const free = plain(render(answers({ kinds: { action: { stages: { kind: 'free' } } } }), 'infos'));
    expect(free).toContain('Description');
    expect(free).not.toContain('Échéance');
    expect(free).not.toContain('Début');
    const doc = answers({ genres: ['document'], views: ['list'] });
    const docPage = render(doc, 'infos');
    expect(plain(docPage)).toContain('Quelles informations voulez-vous remplir pour chaque document ?');
    expect(plain(docPage)).not.toContain('Obligatoire');
    expect(plain(render(answers(), 'infos'))).toContain('Obligatoire');
  });
  it('page 4 : une décision montre ses informations toujours présentes, sans case à décocher', () => {
    const html = plain(render(answers({ genres: ['decision'] }), 'infos'));
    expect(html).toContain('Décideur');
    expect(html).toContain('Date de décision');
    expect(html).toContain('toujours demandé');
  });
  it('page 5 : les noms des sortes de documents et le rappel des modèles', () => {
    const html = plain(render(answers({ genres: ['document'], documentNames: ['Compte rendu'] }), 'documents'));
    expect(html).toContain('Quelles sortes de documents voulez-vous produire ?');
    expect(html).toContain('Ajouter une sorte de document');
    expect(html).toContain('Modèles de documents');
  });
  it('page 6 : le calendrier et le planning grisés avec la raison pour un tableau libre', () => {
    const free = render(answers({ views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } }), 'vues');
    expect(plain(free)).toContain('Comment voulez-vous voir vos actions ?');
    expect(plain(free)).toContain('Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.');
    expect(free.match(/disabled=""/g)?.length).toBeGreaterThanOrEqual(2);
    const open = render(answers({ kinds: { action: { infos: ['echeance'] } } }), 'vues');
    expect(plain(open)).not.toContain('Choisissez d’abord une information de date');
    const noDate = plain(render(answers({ kinds: { action: { infos: ['description'] } } }), 'vues'));
    expect(noDate).toContain('Choisissez d’abord une information de date (échéance ou début).');
  });
  it('page 7 : « Voici votre méthode » en phrases, la remarque du tableau libre', () => {
    const html = plain(render(answers({ views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } }), 'recap'));
    expect(html).toContain('Voici votre méthode');
    expect(html).toContain('Votre méthode s’appelle « Ma méthode ».');
    expect(html).toContain(FREE_BOARD_MESSAGE);
    expect(html).toContain('vous obtenez un brouillon');
  });
});

describe('fenêtre : « Suivant » désactivé avec la raison, « Créer le brouillon » au récapitulatif', () => {
  const buttons = (a: GuidedAnswers, page: string, busy = false) =>
    renderToStaticMarkup(createElement(WizardButtons, { answers: a, position: { page: page as never, sub: 0 }, busy, onCancel: () => undefined, onBack: () => undefined, onNext: () => undefined, onCreate: () => undefined }));
  const content = (a: GuidedAnswers, page: string) =>
    renderToStaticMarkup(createElement(WizardContent, { answers: a, position: { page: page as never, sub: 0 }, error: null, onChange: () => undefined }));
  const disabled = (html: string, name: string) => new RegExp(`<button[^>]*disabled=""[^>]*>${name}</button>`).test(html);

  it('nom vide : « Suivant » désactivé, la raison est dite dans la fenêtre', () => {
    const a = answers({ name: '' });
    expect(disabled(buttons(a, 'nom'), 'Suivant')).toBe(true);
    expect(plain(content(a, 'nom'))).toContain('Donnez un nom à votre méthode.');
    expect(plain(content(a, 'nom'))).toContain('Étape 1 sur 6 — Le nom de votre méthode');
  });
  it('nom donné : « Suivant » disponible et aucune raison affichée ; « Retour » indisponible sur la première page', () => {
    const a = answers();
    expect(disabled(buttons(a, 'nom'), 'Suivant')).toBe(false);
    expect(disabled(buttons(a, 'nom'), 'Retour')).toBe(true);
    expect(disabled(buttons(a, 'genres'), 'Retour')).toBe(false);
    expect(content(a, 'nom')).not.toContain('wizard-reason');
  });
  it('au récapitulatif : « Créer le brouillon » remplace « Suivant » ; occupé : tout est désactivé', () => {
    const html = buttons(answers(), 'recap');
    expect(html).toContain('Créer le brouillon');
    expect(html).not.toContain('Suivant');
    expect(disabled(html, 'Créer le brouillon')).toBe(false);
    const busy = buttons(answers(), 'recap', true);
    for (const name of ['Annuler', 'Retour', 'Créer le brouillon']) expect(disabled(busy, name)).toBe(true);
    expect(disabled(buttons(answers({ views: [] }), 'recap'), 'Créer le brouillon')).toBe(true);
  });
});

describe('tableau libre dans l’éditeur (étape 4) : l’affichage de la remarque', () => {
  const free = (): MethodDefinition => buildGuidedDraft({ ...emptyAnswers(), name: 'Libre', genres: ['action'], views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } });
  const fixed = (): MethodDefinition => buildGuidedDraft({ ...emptyAnswers(), name: 'Fixe', genres: ['action'], views: ['kanban'] });
  it('l’onglet « Simulation » nomme la règle « Tableau libre » avec le même texte', () => {
    const findings = simulateMethod(free()).findings.filter((f) => f.rule === 'free_board');
    const html = plain(renderToStaticMarkup(createElement(FindingsList, { findings })));
    expect(html).toContain('Information');
    expect(html).toContain('Tableau libre');
    expect(html).toContain(FREE_BOARD_MESSAGE);
  });
  it('l’onglet des vues porte la même remarque pour une vue Kanban sans étapes, et pas ailleurs', () => {
    const render = (def: MethodDefinition) => plain(renderToStaticMarkup(createElement(ViewsEditor, { def, onChange: () => undefined })));
    expect(render(free())).toContain(FREE_BOARD_MESSAGE);
    expect(render(fixed())).not.toContain(FREE_BOARD_MESSAGE);
  });
});

describe('aucun mot du glossaire dans les textes visibles de l’assistant', () => {
  const GLOSSARY = /workflow|\btraits?\b|clé technique|opérande|dérogation|empreinte|portée|\bpack\b|\bStudio\b/i;
  it('pages rendues, tous cas confondus', () => {
    const cases = [answers(), answers({ genres: ['action', 'autre', 'decision', 'reunion', 'document', 'risque'], otherNames: ['Contrat'], documentNames: ['Rapport'] }), answers({ kinds: { action: { stages: { kind: 'free' } } } })];
    for (const a of cases) for (const page of flow.wizardPages(a)) expect(plain(render(a, page)), `${page}`).not.toMatch(GLOSSARY);
  });
  it('source : les chaînes de caractères des deux fichiers (commentaires exclus)', () => {
    for (const [file, source] of [['CreateMethodWizard.tsx', wizardSource], ['guided-flow.ts', flowSource]] as const) {
      const visible = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/^\s*(import .*|\} from .*)$/gm, '');
      const literals = [...visible.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').join('\n');
      expect(literals, file).not.toMatch(GLOSSARY);
      expect(literals, file).not.toMatch(/\(s\)/);
    }
  });
});

describe('création : orchestration avec un faux client', () => {
  type Fn<A extends unknown[], R> = ReturnType<typeof vi.fn<(...args: A) => Promise<R>>>;
  interface FakeApi extends GuidedApi {
    validate: Fn<[MethodDefinition], Issue[]>;
    createDraft: Fn<[{ key: string; version: string; name: string; definition: MethodDefinition }], { key: string; version: string }>;
    listKeys: Fn<[], string[]>;
  }
  const makeApi = (over: Partial<FakeApi> = {}): FakeApi => ({
    validate: vi.fn(async () => [] as Issue[]),
    createDraft: vi.fn(async (p: { key: string; version: string }) => ({ key: p.key, version: p.version })),
    listKeys: vi.fn(async () => [] as string[]),
    ...over,
  });
  const keyOf = (name: string, keys: readonly string[]) => uniqueMethodKey(name, keys.map((key) => ({ key })));

  it('valide, puis crée en UN appel avec la clé et la version calculées ET la définition construite (SM-11)', async () => {
    const api = makeApi({ listKeys: vi.fn(async () => ['user.ma_methode']) });
    const a = answers();
    const out = await flow.createGuidedMethod(api, a, keyOf);
    expect(out).toEqual({ key: 'user.ma_methode_2', version: '1.0.0' });
    expect(api.validate).toHaveBeenCalledTimes(1);
    expect(api.createDraft).toHaveBeenCalledTimes(1);
    expect(api.createDraft).toHaveBeenCalledWith({ key: 'user.ma_methode_2', version: '1.0.0', name: 'Ma méthode', definition: { ...buildGuidedDraft(a), key: 'user.ma_methode_2', version: '1.0.0' } });
  });
  it('« À quels projets » (V-12) : le texte saisi dans l’assistant part avec le brouillon ; rien quand il est vide', async () => {
    const api = makeApi();
    await flow.createGuidedMethod(api, answers(), keyOf, '  Projets de moins de six mois  ');
    expect(api.createDraft).toHaveBeenCalledWith(expect.objectContaining({ appliesTo: 'Projets de moins de six mois' }));
    const vide = makeApi();
    await flow.createGuidedMethod(vide, answers(), keyOf, '   ');
    expect(vide.createDraft.mock.calls[0]![0]).not.toHaveProperty('appliesTo');
  });
  it('réponses invalides ou méthode refusée par la validation : aucun brouillon créé', async () => {
    const api = makeApi();
    await expect(flow.createGuidedMethod(api, answers({ name: '' }), keyOf)).rejects.toMatchObject({ message: 'Donnez un nom à votre méthode.' });
    expect(api.createDraft).not.toHaveBeenCalled();
    const refused = makeApi({ validate: vi.fn(async () => [{ message: 'Colonne inconnue : x.' }]) });
    await expect(flow.createGuidedMethod(refused, answers(), keyOf)).rejects.toMatchObject({ message: expect.stringContaining('Colonne inconnue : x.') });
    expect(refused.createDraft).not.toHaveBeenCalled();
  });
  it('clé déjà prise à l’origine (CONFLICT) : une seule nouvelle tentative, sur la liste relue', async () => {
    let calls = 0;
    const api = makeApi({
      listKeys: vi.fn(async () => (calls++ === 0 ? [] : ['user.ma_methode'])),
      createDraft: vi.fn(async (p: { key: string; version: string }) => {
        if (p.key === 'user.ma_methode') throw Object.assign(new Error('Une méthode utilise déjà la clé user.ma_methode.'), { code: 'CONFLICT' });
        return { key: p.key, version: p.version };
      }),
    });
    const out = await flow.createGuidedMethod(api, answers(), keyOf);
    expect(out.key).toBe('user.ma_methode_2');
    expect(api.createDraft).toHaveBeenCalledTimes(2);
    const stubborn = makeApi({ createDraft: vi.fn(async () => { throw Object.assign(new Error('déjà'), { code: 'CONFLICT' }); }) });
    await expect(flow.createGuidedMethod(stubborn, answers(), keyOf)).rejects.toMatchObject({ message: expect.stringContaining('Une méthode du même nom existe déjà') });
    expect(stubborn.createDraft).toHaveBeenCalledTimes(2);
  });
  it('échec de la création : un seul appel, rien d’écrit, aucun retrait à faire, la phrase est claire et les réponses sont gardées', async () => {
    const api = makeApi({ createDraft: vi.fn(async () => { throw new Error('écriture impossible'); }) });
    await expect(flow.createGuidedMethod(api, answers(), keyOf)).rejects.toMatchObject({ message: expect.stringContaining('Votre méthode n’a pas pu être créée') });
    await expect(flow.createGuidedMethod(api, answers(), keyOf)).rejects.toMatchObject({ message: expect.stringContaining('Vos réponses sont gardées') });
    expect(api.createDraft).toHaveBeenCalledTimes(2);
    expect(Object.keys(api)).not.toContain('deleteDraft');
  });
});
