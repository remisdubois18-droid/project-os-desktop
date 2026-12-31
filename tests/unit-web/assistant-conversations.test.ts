/**
 * Conversations avec l'assistant IA, écrans réels joués sans navigateur (`ecran-vivant`) contre un service d'essai :
 * - quitter l'écran pendant ou après une réponse, y revenir : échanges, « Arrêter », aperçu accepté et réponses gardées sont là ;
 * - l'aperçu revient quand les données jointes changent ; rien ne reste d'un autre Espace de travail ni d'une réponse effacée ;
 * - une question trop longue n'est jamais coupée ; une question sans réponse revient dans le champ.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AskInput, AskPreview, AskResult, ProviderAnswer, ProviderConfig } from '../../src/core/contracts/api/providers';
import type { Item, MethodVersionRecord, Project, Proposal } from '../../src/core/contracts/entities';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { ToastProvider } from '../../src/renderer/components/toast';
import { AssistantConversation, STARTERS } from '../../src/renderer/features/providers/AssistantConversation';
import { AskChooser } from '../../src/renderer/features/providers/AssistantPage';
import { PORTFOLIO_REFUSAL, PortfolioConversation } from '../../src/renderer/features/providers/PortfolioConversation';
import { NavigationContext, type NavigationApi } from '../../src/renderer/shell/navigation';
import { requestAssistantQuestion, takeAssistantQuestion } from '../../src/renderer/shell/menu/assistant-request';
import { Ecran, ecran, plusTard, PontEssai } from './ecran-vivant';

const CHAMP = 'Votre question';
const connexion = (id: string, label: string, sendsOutside = false) => ({ id, label, model: 'modele-a', destination: sendsOutside ? 'service.exemple' : 'ce poste', sendsOutside, enabled: true }) as unknown as ProviderConfig;
const LOCALE = connexion('c-local', 'IA du poste');
const EN_LIGNE = connexion('c-ligne', 'Service en ligne', true);

const proposition = (id: string, title: string): Proposal =>
  ({ id, projectId: 'p1', sourceKind: 'ai', sourceId: null, sourceExcerpt: null, targetTypeKey: 'action', payload: { title, fields: {} }, status: 'pending', createdAt: '2026-12-24T09:00:00.000Z', createdBy: 'Camille', kind: 'create', targetItemId: null, stale: false }) as unknown as Proposal;

type Demande = AskInput & { fingerprint: string; question: string; history?: { question: string; answer: string; sources?: { ref: string; label: string }[] }[] };
const apercu = (p: Demande, classes: string[]): AskPreview =>
  ({
    config: { id: p.configId, label: p.configId === EN_LIGNE.id ? EN_LIGNE.label : LOCALE.label, providerLabel: 'Essai', model: 'modele-a', destination: 'ce poste', sendsOutside: false },
    assistant: { kind: p.assistant, label: 'Projet' },
    task: { key: p.task, label: 'Question' },
    projectId: null,
    dataKinds: [{ key: 'project.items', label: 'Éléments du projet' }],
    classes,
    sent: [],
    notSent: [],
    notices: [],
    request: { method: 'POST', url: 'http://127.0.0.1', headers: {}, body: JSON.stringify({ messages: [{ role: 'user', content: `${JSON.stringify(p.history ?? [])} ${p.question}` }] }) },
    size: 10,
    costs: 'inconnu',
    masked: service.masques,
    mustShow: service.toujours,
    fingerprint: `empreinte ${p.question}`,
  }) as unknown as AskPreview;
const reponse = (runId: string, texte: string, over: Partial<AskResult> = {}): AskResult =>
  ({ run: { id: runId, errorKind: null }, answer: { text: texte, sources: [{ ref: 'A-1', verified: true, itemId: 'i1', label: 'A-1 Relancer le fournisseur' }, { ref: 'A-9', verified: false }], notices: [] }, error: null, warnings: [], proposals: [], ...over }) as unknown as AskResult;
const echec = (errorKind: string): AskResult => ({ run: { id: 'r-echec', errorKind }, answer: null, error: 'x', warnings: [], proposals: [] }) as unknown as AskResult;
const gardee = (id: string, over: Partial<ProviderAnswer> = {}): ProviderAnswer =>
  ({ id, runId: `run-${id}`, projectId: 'p1', assistant: 'project', task: 'project.question', at: '2026-12-24T09:00:00.000Z', masked: false, maskedReason: null, question: `Question ${id}`, answer: { text: `Réponse gardée ${id}`, sources: [{ ref: 'A-1', verified: true, itemId: 'i1' }], notices: [] }, warnings: [], proposalIds: [], ...over }) as ProviderAnswer;

/** Service d'essai : réglage des données, réponses gardées et réponse à la demande, changés par chaque essai. */
const service = {
  classes: [] as string[],
  masques: null as AskPreview['masked'],
  toujours: false,
  interdit: false,
  gardees: [] as ProviderAnswer[],
  propositions: [] as Proposal[],
  effacementRefuse: false,
  /** Texte déjà arrivé d'une réponse en cours. */
  arrive: null as string | null,
  repond: (_p: Demande): AskResult | Promise<AskResult> => reponse('r1', 'Une action reste ouverte.'),
};
const pont = new PontEssai((method, params) => {
  const p = params as Demande & { id: string };
  if (method === 'providers.askPreview') return apercu(p, service.classes);
  if (method === 'providers.ask') return service.repond(p);
  if (method === 'providers.answers') return service.gardees;
  if (method === 'providers.deleteAnswer') {
    if (service.effacementRefuse) throw new Error('Effacement impossible.');
    service.gardees = service.gardees.filter((a) => a.id !== p.id);
    return { id: p.id };
  }
  if (method === 'providers.askPartial') return { text: service.arrive };
  if (method === 'providers.cancelAsk') return { cancelled: true };
  if (method === 'assistantSettings.dataClasses') return { classes: [], setAt: null, setBy: null, accords: [] };
  if (method === 'assistantSettings.projectRules') return { projectId: 'p1', onlineForbidden: service.interdit, alwaysPreview: false, words: [], locked: null };
  if (method === 'projects.list') return [];
  if (method === 'proposals.list') return service.propositions;
  if (method === 'workspace.current') return { id: 'e1', directory: '/e1', name: 'E1' };
  throw new Error(`Méthode non servie par l’essai : ${method}`);
});

const item = { id: 'i1', ref: 'A-1', title: 'Relancer le prestataire', typeKey: 'action' } as unknown as Item;
const projet = (projectId = 'p1', connections = [LOCALE]) =>
  createElement(
    ToastProvider,
    null,
    createElement(AssistantConversation, {
      projectId,
      typeKeys: ['action'],
      items: [item],
      project: { id: projectId, status: 'active' } as unknown as Project,
      method: { definition: simpleMethod_1_6_0 } as unknown as MethodVersionRecord,
      onOpenItem: () => undefined,
      connections,
    }),
  );
const tous = (connections = [LOCALE]) => createElement(ToastProvider, null, createElement(PortfolioConversation, { connections, onOpenSource: () => undefined }));

const ouverts: Ecran[] = [];
const ouvrir = async (element: Parameters<typeof ecran>[0]) => {
  const e = await ecran(element);
  ouverts.push(e);
  return e;
};
const tours = (e: Ecran) => e.avec('data-turn').length;
const apercuMontre = (e: Ecran) => e.avec('data-pending-preview').length === 1;
/** Pose une question ; l'aperçu, s'il est montré, est accepté. */
async function poser(e: Ecran, question: string): Promise<void> {
  await e.ecrire(CHAMP, question);
  await e.clic('Envoyer');
  if (apercuMontre(e)) await e.clic(e.balises((b) => b.type === 'button' && e.texte(b).startsWith('Envoyer à'))[0]!);
}

beforeEach(() => {
  service.classes = [];
  service.masques = null;
  service.toujours = false;
  service.interdit = false;
  service.gardees = [];
  service.propositions = [];
  service.effacementRefuse = false;
  service.arrive = null;
  service.repond = () => reponse('r1', 'Une action reste ouverte.');
  pont.appels.length = 0;
  takeAssistantQuestion();
});
afterEach(() => {
  for (const e of ouverts.splice(0)) e.quitter();
  pont.emettre('workspace.changed', null);
});

describe.each([
  { nom: 'un projet', assistant: 'project' as const, montrer: (c?: ProviderConfig[]) => projet('p1', c) },
  { nom: '« Tous mes projets »', assistant: 'portfolio' as const, montrer: (c?: ProviderConfig[]) => tous(c) },
])('conversation sur $nom', ({ assistant, montrer }) => {
  it('question suivante : elle part directement ; des données jointes en plus : l’aperçu revient d’abord', async () => {
    const e = await ouvrir(montrer());
    await poser(e, 'Où en est-on ?');
    await e.ecrire(CHAMP, 'Et ensuite ?');
    await e.clic('Envoyer');
    expect(apercuMontre(e)).toBe(false);
    expect(pont.de('providers.ask')).toHaveLength(2);

    service.classes = ['project.amounts'];
    await e.ecrire(CHAMP, 'Et le budget ?');
    await e.clic('Envoyer');
    expect(apercuMontre(e)).toBe(true);
    expect(pont.de('providers.ask')).toHaveLength(2);
    // Le texte dit pourquoi l'aperçu revient ; ce n'est plus « la première question ».
    expect(e.texte(e.avec('data-pending-preview')[0]!)).toContain('a changé');
    expect(e.texte(e.avec('data-pending-preview')[0]!)).not.toContain('Avant la première question');
  });

  it('aperçu demandé à chaque question (D-1011) : la suivante attend aussi l’accord, et les valeurs masquées sont comptées', async () => {
    service.toujours = true;
    service.masques = [{ label: 'personnes', count: 2 }, { label: 'mot de votre liste', count: 1 }];
    const e = await ouvrir(montrer());
    await poser(e, 'Où en est-on ?');
    expect(e.texte(e.avec('data-turn')[0]!)).toContain('3 valeurs masquées : 2 personnes, 1 mot de votre liste.');
    await e.ecrire(CHAMP, 'Et ensuite ?');
    await e.clic('Envoyer');
    expect(apercuMontre(e)).toBe(true);
    expect(pont.de('providers.ask')).toHaveLength(1);
    const texte = e.texte(e.avec('data-pending-preview')[0]!);
    expect(texte).toContain('Avant chaque question');
    expect(texte).not.toContain('partiront directement');
    expect(texte).not.toContain('a changé');
  });

  it('écran quitté pendant une réponse lente : au retour, l’échange et « Arrêter » sont là, puis la réponse et la réponse gardée', async () => {
    const lente = plusTard<AskResult>();
    service.repond = () => lente.promesse;
    const e = await ouvrir(montrer());
    await poser(e, 'Où en est-on ?');
    expect(e.boutons('Arrêter')).toHaveLength(1);
    e.quitter();

    const retour = await ouvrir(montrer());
    expect(tours(retour)).toBe(1);
    expect(retour.texte()).toContain('L’assistant réfléchit…');
    await retour.clic('Arrêter');
    expect(pont.de('providers.cancelAsk')).toEqual([{ configId: LOCALE.id }]);
    // Une seconde question attend la fin de la première.
    await retour.ecrire(CHAMP, 'Et ensuite ?');
    expect(retour.boutons('Envoi en cours…')[0]!.props.disabled).toBe(true);

    service.gardees = [gardee('g1', { assistant })];
    const lectures = pont.de('providers.answers').length;
    lente.rendre(reponse('run-g1', 'Une action reste ouverte.'));
    await retour.calme();
    expect(retour.texte(retour.avec('data-turn')[0]!)).toContain('Une action reste ouverte.');
    expect(retour.boutons('Arrêter')).toHaveLength(0);
    expect(pont.de('providers.answers').length).toBeGreaterThan(lectures);
    expect(retour.avec('data-kept-answer')).toHaveLength(1);
    // Ce qui était tapé pendant l'attente est resté dans le champ.
    expect(retour.champ(CHAMP).props.value).toBe('Et ensuite ?');
  });

  it('réponse écrite au fur et à mesure (D-1395) : le début se lit, dit « pas encore vérifiée », sans annonce ; la réponse vérifiée le remplace', async () => {
    const lente = plusTard<AskResult>();
    service.repond = () => lente.promesse;
    service.arrive = 'Une action re';
    const e = await ouvrir(montrer());
    await poser(e, 'Où en est-on ?');
    await e.calme();
    const [debut] = e.avec('data-arriving-answer');
    expect(e.texte(debut!)).toBe('Une action re');
    expect(debut!.props['aria-live']).toBe('off');
    expect(e.texte(e.avec('data-turn')[0]!)).toContain('pas encore vérifiée');
    expect(e.boutons('Arrêter')).toHaveLength(1);
    expect(pont.de('providers.askPartial')[0]).toEqual({ configId: LOCALE.id, fingerprint: 'empreinte Où en est-on ?' });

    lente.rendre(reponse('r1', 'Une action reste ouverte.'));
    await e.calme();
    expect(e.avec('data-arriving-answer')).toHaveLength(0);
    const lectures = pont.de('providers.askPartial').length;
    await new Promise((r) => setTimeout(r, 900));
    expect(pont.de('providers.askPartial')).toHaveLength(lectures);
  });

  it('réponse arrivée pendant l’absence : elle est affichée au retour, sans prendre le focus ; la suite part avec l’échange, sans nouvel aperçu', async () => {
    const lente = plusTard<AskResult>();
    service.repond = () => lente.promesse;
    const e = await ouvrir(montrer());
    await poser(e, 'Où en est-on ?');
    e.quitter();
    lente.rendre(reponse('r1', 'Une action reste ouverte.'));
    await new Promise((r) => setTimeout(r, 5));
    const retour = await ouvrir(montrer());
    expect(retour.texte(retour.avec('data-turn')[0]!)).toContain('Une action reste ouverte.');
    expect(retour.focus).toHaveLength(0);

    service.repond = () => reponse('r2', 'Ensuite, la relance.');
    await retour.ecrire(CHAMP, 'Et ensuite ?');
    await retour.clic('Envoyer');
    expect(apercuMontre(retour)).toBe(false);
    expect(tours(retour)).toBe(2);
    expect((pont.de('providers.ask')[1] as Demande).history).toEqual([{ question: 'Où en est-on ?', answer: 'Une action reste ouverte.', sources: [{ ref: 'A-1', label: 'A-1 Relancer le fournisseur' }] }]);
    expect(retour.focus).toHaveLength(1);
  });

  it('aperçu montré, écran quitté : l’aperçu attend toujours l’accord au retour, et rien n’est parti', async () => {
    const e = await ouvrir(montrer());
    await e.ecrire(CHAMP, 'Où en est-on ?');
    await e.clic('Envoyer');
    e.quitter();
    const retour = await ouvrir(montrer());
    expect(apercuMontre(retour)).toBe(true);
    expect(pont.de('providers.ask')).toHaveLength(0);
  });

  it('réglage de l’IA changé pendant qu’un aperçu attend : l’aperçu périmé s’en va, sa question revient dans le champ', async () => {
    const e = await ouvrir(montrer());
    await e.ecrire(CHAMP, 'Et le budget ?');
    await e.clic('Envoyer');
    e.quitter();
    pont.emettre('data.changed', [{ entityKind: 'item', entityId: 'i1', projectId: 'p1' }]);
    pont.emettre('data.changed', [{ entityKind: 'provider', entityId: 'data-classes', projectId: null }]);
    const retour = await ouvrir(montrer());
    expect(apercuMontre(retour)).toBe(false);
    expect(retour.champ(CHAMP).props.value).toBe('Et le budget ?');
    // Une question proposée d'un clic n'était pas dans le champ : elle y vient aussi.
    await retour.ecrire(CHAMP, '');
    await retour.clic(retour.balises((b) => b.type === 'button' && b.props.disabled !== true && retour.texte(b).startsWith('Faire le point'))[0]!);
    expect(apercuMontre(retour)).toBe(true);
    pont.emettre('data.changed', [{ entityKind: 'provider', entityId: LOCALE.id, projectId: null }]);
    await retour.calme();
    expect(apercuMontre(retour)).toBe(false);
    expect(retour.champ(CHAMP).props.value).not.toBe('');
    expect(pont.de('providers.ask')).toHaveLength(0);
  });

  it('une conversation par connexion : chacune se retrouve, avec son propre accord', async () => {
    const deux = [LOCALE, EN_LIGNE];
    const e = await ouvrir(montrer(deux));
    await poser(e, 'Où en est-on ?');
    await e.ecrire('Connexion de l’assistant', EN_LIGNE.id);
    expect(tours(e)).toBe(0);
    await e.ecrire(CHAMP, 'Et ici ?');
    await e.clic('Envoyer');
    expect(apercuMontre(e)).toBe(true);
    await e.clic(e.balises((b) => b.type === 'button' && e.texte(b).startsWith('Envoyer à'))[0]!);
    e.quitter();
    // Au retour, la connexion choisie et sa conversation ; l'autre est restée intacte.
    const retour = await ouvrir(montrer(deux));
    expect(retour.champ('Connexion de l’assistant').props.value).toBe(EN_LIGNE.id);
    expect(retour.texte(retour.avec('data-turn')[0]!)).toContain('Et ici ?');
    await retour.ecrire('Connexion de l’assistant', LOCALE.id);
    expect(retour.texte(retour.avec('data-turn')[0]!)).toContain('Où en est-on ?');
  });

  it('Espace de travail changé ou verrouillé : tout est oublié, et une réponse en retard n’apparaît nulle part', async () => {
    const lente = plusTard<AskResult>();
    service.repond = () => lente.promesse;
    const e = await ouvrir(montrer());
    await poser(e, 'Question de l’espace A');
    await e.ecrire(CHAMP, 'Brouillon de l’espace A');
    e.quitter();
    pont.emettre('workspace.changed', null);
    pont.emettre('workspace.changed', { id: 'e2', directory: '/e2', name: 'E2' });
    const autre = await ouvrir(montrer());
    expect(tours(autre)).toBe(0);
    expect(autre.champ(CHAMP).props.value).toBe('');
    lente.rendre(echec('cancelled'));
    await autre.calme();
    expect(tours(autre)).toBe(0);
    expect(autre.champ(CHAMP).props.value).toBe('');
    expect(autre.boutons('Envoyer')).toHaveLength(1);
  });

  it('réponse effacée : la conversation qui la montre est fermée, aussi après un retour à l’écran', async () => {
    const e = await ouvrir(montrer());
    service.gardees = [gardee('g1', { runId: 'r1', assistant }), gardee('g2', { assistant })];
    await poser(e, 'Question secrète');
    expect(tours(e)).toBe(1);
    // Une autre réponse, absente de la conversation : la conversation reste.
    await e.clic('Effacer cette réponse', e.avec('data-kept-answer', 'g2')[0]!);
    await e.clic('Confirmer l’effacement');
    expect(tours(e)).toBe(1);
    await e.clic('Effacer cette réponse', e.avec('data-kept-answer', 'g1')[0]!);
    expect(e.texte(e.avec('data-kept-answer', 'g1')[0]!)).toContain('conversation affichée');
    await e.clic('Confirmer l’effacement');
    expect(tours(e)).toBe(0);
    e.quitter();
    const retour = await ouvrir(montrer());
    expect(retour.texte()).not.toContain('Question secrète');
  });

  it('ce qui part nomme la bonne demande et la bonne portée, pour une question proposée comme pour une question libre', async () => {
    const commun = assistant === 'project' ? { assistant, projectId: 'p1', perimeter: { typeKeys: ['action'] } } : { assistant };
    const e = await ouvrir(montrer());
    await e.clic(assistant === 'project' ? 'Faire le point sur le projet' : 'Faire le point sur tous les projets');
    await e.clic('Annuler');
    await poser(e, 'Question libre');
    const [proposee, libre] = pont.de('providers.askPreview') as Demande[];
    expect(proposee).toMatchObject({ ...commun, task: assistant === 'project' ? 'project.status' : 'portfolio.question' });
    expect(libre).toMatchObject({ ...commun, task: `${assistant}.question`, question: 'Question libre' });
    if (assistant === 'portfolio') expect(libre).not.toHaveProperty('projectId');
  });

  it('réponse sans source vérifiée : refusée dans la conversation, relue telle quelle parmi les réponses gardées', async () => {
    const sansSource = { text: 'Réponse sans appui.', sources: [], notices: [] };
    service.repond = () => reponse('r1', '', { answer: sansSource } as unknown as Partial<AskResult>);
    const e = await ouvrir(montrer());
    service.gardees = [gardee('g1', { runId: 'r1', assistant, answer: sansSource } as Partial<ProviderAnswer>)];
    await poser(e, 'Et ensuite ?');
    const refus = e.avec('data-unsourced-refusal');
    expect(refus).toHaveLength(1);
    expect(e.texte(refus[0]!) === PORTFOLIO_REFUSAL).toBe(assistant === 'portfolio');
    const relue = e.avec('data-kept-answer', 'g1')[0]!;
    expect(e.texte(relue)).toContain('Réponse sans appui.');
    expect(e.avec('data-unsourced-refusal', undefined, relue)).toHaveLength(0);
  });

  it('réponse gardée qui n’est plus lisible : la raison est dite, et elle s’efface', async () => {
    service.gardees = [gardee('g1', { assistant, masked: true, maskedReason: 'Un élément cité a été supprimé.', question: null, answer: null })];
    const e = await ouvrir(montrer());
    expect(e.texte(e.avec('data-kept-answer', 'g1')[0]!)).toContain('Un élément cité a été supprimé.');
    expect(e.boutons('Reprendre la conversation')).toHaveLength(0);
    await e.clic('Effacer cette réponse');
    await e.clic('Confirmer l’effacement');
    expect(e.avec('data-kept-answer')).toHaveLength(0);
  });

  it('effacement refusé : l’écran le dit, la réponse reste ; un second essai réussi retire le message', async () => {
    service.gardees = [gardee('g1', { assistant }), gardee('g2', { assistant })];
    const e = await ouvrir(montrer());
    service.effacementRefuse = true;
    await e.clic('Effacer cette réponse', e.avec('data-kept-answer', 'g1')[0]!);
    await e.clic('Confirmer l’effacement');
    expect(e.texte()).toContain('Effacement impossible.');
    expect(e.avec('data-kept-answer')).toHaveLength(2);
    service.effacementRefuse = false;
    await e.clic('Confirmer l’effacement');
    expect(e.texte()).not.toContain('Effacement impossible.');
    expect(e.avec('data-kept-answer')).toHaveLength(1);
  });

  it('question de plus de 4 000 signes : rien n’est coupé, le compte est dit, rien ne part (Ctrl + Entrée compris)', async () => {
    const e = await ouvrir(montrer());
    const longue = `${'a'.repeat(4_950)} QUESTION : que répondre ?`;
    expect(e.champ(CHAMP).props.maxLength).toBeUndefined();
    await e.ecrire(CHAMP, longue);
    expect(e.champ(CHAMP).props.value).toBe(longue);
    const dit = e.texte().replace(/\s/g, ' ');
    expect(dit).toContain(`${longue.length.toLocaleString('fr-FR').replace(/\s/g, ' ')} signes sur 4 000`);
    expect(e.bouton('Envoyer').props.disabled).toBe(true);
    await e.touche(CHAMP, 'Enter', { ctrlKey: true });
    expect(pont.de('providers.askPreview')).toHaveLength(0);
    await e.ecrire(CHAMP, 'a'.repeat(4_000));
    expect(e.texte()).not.toContain('signes sur');
    await e.touche(CHAMP, 'Enter', { ctrlKey: true });
    expect(pont.de('providers.askPreview')).toHaveLength(1);
  });

  it('échec ou arrêt : la question revient dans le champ, sans écraser ce qui a été tapé entre-temps', async () => {
    const e = await ouvrir(montrer());
    service.repond = () => echec('server');
    await poser(e, 'Une longue question');
    expect(e.avec('data-answer-failed')).toHaveLength(1);
    expect(e.champ(CHAMP).props.value).toBe('Une longue question');

    const lente = plusTard<AskResult>();
    service.repond = () => lente.promesse;
    await e.clic('Envoyer');
    expect(e.champ(CHAMP).props.value).toBe('');
    await e.ecrire(CHAMP, 'Autre chose');
    lente.rendre(echec('cancelled'));
    await e.calme();
    expect(e.champ(CHAMP).props.value).toBe('Autre chose');

    // Refus avant l'envoi : l'échange disparaît, donc rien de ce qui était écrit ne doit se perdre.
    const refusee = plusTard<AskResult>();
    service.repond = () => refusee.promesse;
    await e.clic('Envoyer');
    await e.ecrire(CHAMP, 'Tapé pendant l’attente');
    refusee.refuser(Object.assign(new Error('Le réglage a changé.'), { code: 'CONFLICT' }));
    await e.calme();
    expect(e.champ(CHAMP).props.value).toContain('Autre chose');
    expect(e.champ(CHAMP).props.value).toContain('Tapé pendant l’attente');
    expect(e.texte()).toContain('Le réglage a changé.');
  });
});

describe('propre à la conversation d’un projet', () => {
  it('réponse gardée reprise : ses changements proposés sont relus et restent à valider', async () => {
    service.propositions = [proposition('pr1', 'Action proposée alpha'), proposition('pr2', 'Autre proposition')];
    service.gardees = [gardee('g1', { proposalIds: ['pr1', 'pr-disparue'] })];
    const e = await ouvrir(projet());
    await e.clic('Reprendre la conversation');
    const bloc = e.avec('data-turn-proposals');
    expect(bloc).toHaveLength(1);
    expect(e.texte(bloc[0]!)).toContain('Action proposée alpha');
    expect(e.texte(bloc[0]!)).not.toContain('Autre proposition');
    // Rien de la proposition disparue ; l'aperçu revient à la question suivante.
    await e.ecrire(CHAMP, 'Et après ?');
    await e.clic('Envoyer');
    expect(apercuMontre(e)).toBe(true);
  });

  it('chaque projet a sa conversation', async () => {
    const e = await ouvrir(projet('p1'));
    await poser(e, 'Question du projet 1');
    e.quitter();
    const autre = await ouvrir(projet('p2'));
    expect(tours(autre)).toBe(0);
    autre.quitter();
    expect(tours(await ouvrir(projet('p1')))).toBe(1);
  });

  it('textes de l’écran : « statut », comme sur la fiche', async () => {
    const e = await ouvrir(projet());
    expect(e.texte()).toContain('changer un statut ou une échéance');
    expect(`${e.texte()} ${STARTERS.map((s) => s.question).join(' ')}`).not.toMatch(/\bétats?\b/);
  });
});

describe('propre à « Tous mes projets »', () => {
  /** La rubrique « Assistant IA », avec une connexion qui couvre un projet et tous les projets. */
  const rubrique = () =>
    ouvrir(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: { navigate: () => undefined } as unknown as NavigationApi }, createElement(AskChooser, { connections: [{ ...LOCALE, consent: { assistants: ['project', 'portfolio'] } } as unknown as ProviderConfig], onConsentChanged: () => undefined }))));

  it('question venue de la recherche : reprise en entier, même au-delà de 4 000 signes, et rien ne part seul', async () => {
    const longue = 'b'.repeat(4_500);
    requestAssistantQuestion(longue);
    const e = await rubrique();
    expect(e.champ(CHAMP).props.value).toBe(longue);
    expect(e.bouton('Envoyer').props.disabled).toBe(true);
    // Laissée telle quelle, elle est remplacée par la suivante ; un texte tapé, lui, est gardé à la suite.
    requestAssistantQuestion('Quels retards ?');
    await e.calme();
    expect(e.champ(CHAMP).props.value).toBe('Quels retards ?');
    await e.ecrire(CHAMP, 'Note tapée');
    requestAssistantQuestion('Quels risques ?');
    await e.calme();
    expect(e.champ(CHAMP).props.value).toBe('Quels risques ?\n\nNote tapée');
    expect(pont.de('providers.askPreview')).toHaveLength(0);
  });

  it('question venue de la recherche alors que la rubrique était sur « Un projet » : « Tous mes projets » s’affiche avec elle, rubrique fermée ou ouverte', async () => {
    const unProjet = (e: Ecran) => (e.champ('Un projet').props.onChange as () => void)();
    const avant = await rubrique();
    unProjet(avant);
    await avant.calme();
    expect(avant.champ('Un projet').props.checked).toBe(true);
    avant.quitter();
    requestAssistantQuestion('Quels retards ?');
    const e = await rubrique();
    await e.calme();
    expect(e.champ('Tous mes projets').props.checked).toBe(true);
    expect(e.champ(CHAMP).props.value).toBe('Quels retards ?');

    unProjet(e);
    await e.calme();
    requestAssistantQuestion('Et les risques ?');
    await e.calme();
    expect(e.champ('Tous mes projets').props.checked).toBe(true);
    expect(e.champ(CHAMP).props.value).toContain('Et les risques ?');
  });
});
