/**
 * E1-METHODE-GUIDEE, étape 3b — l'écran « Essayer ma méthode » (essai à l'écran d'UC-12). Preuves **unitaires** : rendu statique
 * (`renderToStaticMarkup`) d'états donnés, fonctions pures de `trial-view.ts`, lecture du source. « Aucun appel d'API pendant l'essai,
 * y compris à la fermeture » ne se prouve **qu'à l'e2e** (`tests/e2e/e-methode-essai.spec.ts`) : un rendu statique n'exécute ni effet
 * ni gestionnaire.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { boardMethod_1_0_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { addTrialCard, addTrialColumns, moveTrialCard, newTrialProject, trialBoards, type TrialMoveResult, type TrialProject } from '../../src/core/studio/trial';
import trialPanelSource from '../../src/renderer/features/studio/TrialPanel.tsx?raw';
import trialViewSource from '../../src/renderer/features/studio/trial-view.ts?raw';
import trialCoreSource from '../../src/core/studio/trial.ts?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const view = await import('../../src/renderer/features/studio/trial-view');
const { TrialBody, TrialPanel } = await import('../../src/renderer/features/studio/TrialPanel');

const TODAY = '2026-10-28';
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const noop = () => undefined;
const actions = { addCard: noop, move: noop, place: noop, addColumns: noop };

const add = (p: TrialProject, typeKey: string, title: string, fields: Record<string, unknown> = {}): { project: TrialProject; id: string } => {
  const r = addTrialCard(p, { typeKey, title, fields });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return { project: r.project, id: r.card.id };
};
const render = (project: TrialProject, refusals: Record<string, Extract<TrialMoveResult, { ok: false }>> = {}) =>
  renderToStaticMarkup(createElement(TrialBody, { project, today: TODAY, refusals, actions }));

describe('ce que l’écran dit : ce qu’il joue, ce qu’il ne joue pas', () => {
  const html = render(newTrialProject(simpleMethod_1_6_0));
  it('la phrase de départ, exacte', () => {
    expect(plain(html)).toContain('Ceci est un projet d’essai : il n’existe qu’à l’écran. Rien n’est enregistré et aucun projet n’est créé.');
    expect(view.TRIAL_INTRO).toBe('Ceci est un projet d’essai : il n’existe qu’à l’écran. Rien n’est enregistré et aucun projet n’est créé.');
  });
  it('« Ce que cet essai ne montre pas », chaque limite, et le renvoi vers l’onglet « Simulation »', () => {
    expect(plain(html)).toContain('Ce que cet essai ne montre pas');
    for (const line of view.NOT_SHOWN) expect(plain(html)).toContain(line);
    expect(view.NOT_SHOWN.join(' ')).toMatch(/étapes/);
    expect(view.NOT_SHOWN.join(' ')).toMatch(/modules/);
    expect(view.NOT_SHOWN.join(' ')).toMatch(/droits/);
    expect(view.NOT_SHOWN.join(' ')).toMatch(/crochets|clôture/);
    expect(view.NOT_SHOWN.join(' ')).toMatch(/colonnes/);
    expect(plain(html)).toContain('Pour les alertes de la méthode, voyez l’onglet « Simulation ».');
  });
  it('le tableau de l’essai n’est pas le vrai tableau, la fenêtre le dit', () => {
    expect(plain(html)).toContain('Le tableau de l’essai n’est pas le vrai tableau : pas de glisser, pas d’ordre manuel.');
    // K-LIBRE : l'essai range les cartes par étape pour montrer les passages ; un vrai projet a des colonnes libres qui ne changent jamais l'étape.
    expect(plain(html)).toContain('Il range les cartes par statut pour montrer les passages ; dans un vrai projet, les colonnes sont libres et ne changent jamais le statut d’une carte.');
  });
  it('rien n’est dit « vérifié » ni garanti au-delà de la parité prouvée', () => {
    expect(plain(html)).toMatch(/mêmes règles que le logiciel pour les passages, les champs, les contrôles du type et les colonnes libres/);
    expect(plain(html)).not.toMatch(/tout fonctionnera|garanti/i);
  });
});

describe('cartes, passages et raisons de refus', () => {
  const base = add(newTrialProject(simpleMethod_1_6_0), 'decision', 'Choisir le prestataire');
  it('la raison rendue par le moteur est affichée telle quelle : aucun mot ajouté ni retiré', () => {
    const refused = moveTrialCard(base.project, base.id, 'prise');
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    const html = render(base.project, { [base.id]: refused });
    const shown = [...html.matchAll(/<li data-reason="true">([^<]*)<\/li>/g)].map((m) => decode(m[1]!));
    expect(shown).toEqual(refused.reasons);
    expect(shown.length).toBeGreaterThan(0);
  });
  it('commentaire obligatoire : le champ de commentaire est proposé avec le passage', () => {
    const html = plain(render(base.project));
    expect(html).toContain('D-1');
    expect(html).toContain('Choisir le prestataire');
    expect(html).toContain('À instruire');
    expect(html).toContain('Abandonner');
  });
  it('une carte et son état sont montrés dans la colonne de son étape ; une sorte d’élément hors de tout tableau est sous « Autres cartes »', () => {
    const action = add(newTrialProject(simpleMethod_1_6_0), 'action', 'Écrire').project;
    expect(render(action)).toMatch(/data-column="a_faire"[\s\S]*data-card="A-1"/);
    const html = plain(render(base.project));
    expect(html).toContain('Autres cartes');
    expect(html).toContain('D-1');
  });
  it('condition « objets liés » : dite non essayée', () => {
    const def: MethodDefinition = structuredClone(simpleMethod_1_6_0);
    def.workflows.find((w) => w.key === 'decision')!.transitions!.find((t) => t.to === 'prise')!.conditions!.push({ op: 'linked', typeKey: 'action', via: { link: 'produced_by' }, require: 'none' });
    const d = add(newTrialProject(def), 'decision', 'Liée', { decideur: 'Alex', date_decision: '2026-10-01' });
    const html = plain(render(d.project));
    expect(html).toContain('Cette condition sur les éléments liés n’est pas essayée ici : elle ne s’évalue qu’avec de vrais éléments.');
  });
});

describe('tableau libre', () => {
  it('sans colonne : la colonne provisoire, l’ajout de colonnes ; aucun passage proposé', () => {
    const p = add(newTrialProject(boardMethod_1_0_0), 'carte', 'Idée').project;
    const html = render(p);
    expect(plain(html)).toContain('Cartes');
    expect(plain(html)).toContain('Ajouter des colonnes');
    expect(plain(html)).toContain('Idée');
    expect(html).not.toContain('data-passage');
  });
  it('colonnes créées : leurs noms, et « Placer dans la colonne » pour chaque carte', () => {
    const p0 = add(newTrialProject(boardMethod_1_0_0), 'carte', 'Idée').project;
    const r = addTrialColumns(p0, trialBoards(p0.def)[0]!.key, ['À voir', 'En cours']);
    if (!r.ok) throw new Error(r.message);
    const html = render(r.project);
    expect(plain(html)).toContain('À voir');
    expect(plain(html)).toContain('En cours');
    expect(plain(html)).toContain('Placer dans la colonne');
  });
  it('compteurs : seulement le nombre de cartes par colonne, aucun avancement ni retard', () => {
    const p = add(newTrialProject(boardMethod_1_0_0), 'carte', 'Idée').project;
    const lines = view.summaryLines(p, TODAY);
    expect(lines).toEqual(['Kanban — Cartes : 1 carte']);
    const html = plain(render(p));
    expect(html).not.toMatch(/en retard|bloquée|terminée/);
  });
});

describe('compteurs (fonction pure)', () => {
  it('étapes : avancement, retards, blocages et cartes par colonne, accord du nombre', () => {
    let p = newTrialProject(simpleMethod_1_6_0);
    for (const [title, fields] of [['A', { echeance: '2020-01-01' }], ['B', {}]] as const) p = add(p, 'action', title, fields).project;
    const moved = moveTrialCard(p, 'essai-2', 'bloquee');
    if (!moved.ok) throw new Error(moved.message);
    const lines = view.summaryLines(moved.project, TODAY);
    expect(lines).toContain('Actions : 0 carte terminée, 0 carte abandonnée, 2 cartes ouvertes');
    expect(lines).toContain('1 carte en retard');
    expect(lines).toContain('1 carte bloquée');
    expect(lines).toContain('Kanban — À faire : 1 carte');
    expect(lines).toContain('Kanban — Bloquée : 1 carte');
    for (const l of lines) expect(l).not.toMatch(/\(s\)/);
  });
});

describe('fenêtre : pied de page', () => {
  it('« Fermer », « Continuer à modifier », « Publier… » et « Archiver ce brouillon… » ; « Archiver » absent sans le droit (REV-ST-3 (b))', () => {
    const props = { def: simpleMethod_1_6_0, onClose: noop, onPublish: noop, onAbandon: noop };
    const withRight = plain(renderToStaticMarkup(createElement(TrialPanel, { ...props, canAbandon: true })));
    for (const label of ['Essayer ma méthode', 'Fermer', 'Continuer à modifier', 'Publier…', 'Archiver ce brouillon…']) expect(withRight).toContain(label);
    const without = plain(renderToStaticMarkup(createElement(TrialPanel, { ...props, canAbandon: false })));
    // Absence réécrite avec le nouveau libellé (SM-11) : l'ancien nom serait toujours absent, la preuve serait vide.
    expect(without).not.toContain('Archiver ce brouillon');
    expect(without).not.toContain('Abandonner ce brouillon');
    expect(without).toContain('Fermer');
  });
});

describe('l’essai n’écrit nulle part (lecture du source)', () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it('trial.ts, trial-view.ts et TrialPanel.tsx n’importent ni `call`, ni le client d’API, ni `window.projectOs`, ni `localStorage`', () => {
    for (const [file, source] of [['trial.ts', trialCoreSource], ['trial-view.ts', trialViewSource], ['TrialPanel.tsx', trialPanelSource]] as const) {
      const code = strip(source);
      expect(code, file).not.toMatch(/api\/client|\bcall\(|projectOs|localStorage|sessionStorage|indexedDB/);
      expect(code, file).not.toMatch(/from '[^']*\/(backend|main)\//);
      expect(code, file).not.toMatch(/newId|randomUUID/);
    }
  });
  it('aucun mot du glossaire dans les textes écrits par E (constantes et source de l’écran)', () => {
    const GLOSSARY = /workflow|\btraits?\b|clé technique|opérande|dérogation|empreinte|portée|\bpack\b|\bStudio\b/i;
    for (const [file, source] of [['trial-view.ts', trialViewSource], ['TrialPanel.tsx', trialPanelSource]] as const) {
      const code = strip(source).replace(/^\s*(import .*|\} from .*)$/gm, '');
      const literals = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').join('\n');
      expect(literals, file).not.toMatch(GLOSSARY);
      expect(literals, file).not.toMatch(/\(s\)/);
    }
  });
});
