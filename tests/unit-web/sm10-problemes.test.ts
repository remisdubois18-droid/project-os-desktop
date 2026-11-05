/**
 * SM-10 — écrans : la liste des problèmes (icône masquée aux lecteurs d'écran et hors du texte comparé, un bouton par
 * problème), la fenêtre de publication (bouton d'ARB-I-11, bloquant, absence sans droit) et la garde de fermeture
 * (préchargement minimal). Rendu réel par `react-dom/server` ; le geste complet est prouvé à l'e2e.
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';
import type { Problem } from '../../src/core/studio/issue-text';
import mainSource from '../../src/main/main.ts?raw';
import preloadSource from '../../src/preload/preload.ts?raw';
import draftEditorSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ProblemSummary } = await import('../../src/renderer/features/studio/ProblemSummary');
const { PublishDialog } = await import('../../src/renderer/features/studio/PublishDialog');

const E09: Problem[] = [
  { severity: 'blocking', target: 'document', path: 'documents[2]', message: 'le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus.' },
  { severity: 'check', target: 'step', path: 'phases[0]', message: 'l’étape « Demande » n’a aucun point de validation.' },
  { severity: 'check', target: 'step', path: 'phases[3]', message: 'l’étape « Bilan » n’a aucun point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[0]', message: 'le document obligatoire « Fiche de demande » est dans une étape sans point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[4]', message: 'le document obligatoire « Bilan du projet » est dans une étape sans point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[1]', message: 'le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode.' },
];

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
/** Texte lu par un lecteur d'écran ou comparé par un essai : les balises retirées, les éléments `aria-hidden` ôtés avant. */
const spoken = (html: string) => decode(html.replace(/<span[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

/** Parcourt un arbre d'éléments React (composant sans crochet appelé comme fonction) et rend les boutons. */
function buttonsOf(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode; 'aria-label'?: string }>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => buttonsOf(n, out));
  else if (isValidElement(node)) {
    const el = node as ReactElement<{ onClick?: () => void; children?: ReactNode }>;
    if (el.type === 'button') out.push(el as never);
    buttonsOf(el.props.children, out);
  }
  return out;
}

describe('liste des problèmes (ProblemSummary)', () => {
  const html = renderToStaticMarkup(createElement(ProblemSummary, { problems: E09, onGo: () => undefined }));
  it('la phrase de comptage est annoncée et exacte', () => {
    expect(spoken(html)).toContain('6 problèmes détectés : 1 bloquant, 5 à vérifier');
    expect(html).toMatch(/role="status"/);
  });
  it('les six lignes d’ARB-I-28, le mot avant le message, sans icône dans le texte lu', () => {
    const text = spoken(html);
    expect(text).toContain('Bloquant : le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus.');
    expect(text).toContain('À vérifier : l’étape « Demande » n’a aucun point de validation.');
    expect(text).toContain('À vérifier : l’étape « Bilan » n’a aucun point de validation.');
    expect(text).toContain('À vérifier : le document obligatoire « Fiche de demande » est dans une étape sans point de validation.');
    expect(text).toContain('À vérifier : le document obligatoire « Bilan du projet » est dans une étape sans point de validation.');
    expect(text).toContain('À vérifier : le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode.');
    expect(text).not.toMatch(/⛔|⚠/);
  });
  it('l’icône est un élément masqué aux lecteurs d’écran, vide dans le DOM (affichée par le style)', () => {
    expect((html.match(/<span[^>]*aria-hidden="true"[^>]*data-icon="⛔"[^>]*><\/span>/g) ?? []).length).toBe(1);
    expect((html.match(/<span[^>]*aria-hidden="true"[^>]*data-icon="⚠"[^>]*><\/span>/g) ?? []).length).toBe(5);
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/⛔|⚠/);
  });
  it('chaque problème a un bouton qui mène à l’élément, au nom accessible unique', () => {
    const calls: Problem[] = [];
    const tree = ProblemSummary({ problems: E09, onGo: (p) => calls.push(p) });
    const buttons = buttonsOf(tree);
    expect(buttons).toHaveLength(6);
    buttons.forEach((b) => b.props.onClick?.());
    expect(calls).toEqual(E09);
    const names = buttons.map((b) => String(b.props['aria-label']));
    expect(new Set(names).size).toBe(6);
    expect(names[0]).toContain('Aller au document');
    expect(names[1]).toContain('Aller à l’étape');
    for (const n of names) expect(n).not.toMatch(/documents\[|phases\[|\(s\)/);
  });
  it('aucun chemin ni clé en vue simple', () => {
    expect(spoken(html)).not.toMatch(/documents\[|phases\[|\.columns|objectTypes/);
  });
  it('sans problème, une phrase et pas de liste', () => {
    const h = renderToStaticMarkup(createElement(ProblemSummary, { problems: [], onGo: () => undefined }));
    expect(spoken(h)).toContain('Aucun problème détecté.');
    expect(h).not.toContain('<ul');
  });
});

describe('fenêtre de publication (ARB-I-11)', () => {
  const def = structuredClone(simpleMethod_1_6_0);
  const warn = { rule: 'unusable_view' as const, severity: 'warning' as const, path: 'views[0].columns', message: 'La vue liste « Liste » n’affiche aucune colonne.' };
  const base = { def, issues: [], impact: [], impactError: null, busy: false, error: null, reminder: false, onCancel: () => undefined, onConfirm: () => undefined, onTryFirst: () => undefined };
  const render = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(PublishDialog, { ...base, report: simulateMethod(def), ...extra } as never));
  it('avec des points à vérifier : le bouton les dit et remplace la case', () => {
    const h = render({ report: { findings: [warn, { ...warn, path: 'views[1].columns' }], warnings: 2 } });
    expect(spoken(h)).toContain('Publier définitivement la version 1.6.0 malgré 2 points à vérifier');
    expect(spoken(h)).not.toContain('J’ai pris connaissance');
    expect(h).not.toContain('type="checkbox"');
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Publier définitivement/);
  });
  it('au singulier', () => {
    expect(spoken(render({ report: { findings: [warn], warnings: 1 } }))).toContain('Publier définitivement la version 1.6.0 malgré 1 point à vérifier');
  });
  it('sans point : le texte actuel', () => {
    const h = spoken(render({}));
    expect(h).toContain('Publier définitivement la version 1.6.0');
    expect(h).not.toContain('malgré');
  });
  it('un bloquant : bouton désactivé, phrase, renvoi au problème', () => {
    const h = render({ issues: [{ path: 'name', message: 'Libellé obligatoire.' }], onGoToProblem: () => undefined });
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Publier définitivement la version 1\.6\.0/);
    expect(spoken(h)).toContain('Corrigez le problème bloquant avant de publier.');
    expect(spoken(h)).toContain('Voir le problème');
  });
  it('sans droit de publier : ni bouton Publier définitivement, ni « Publier… » dans l’éditeur', () => {
    const h = render({ canPublish: false });
    expect(spoken(h)).not.toContain('Publier définitivement');
    expect(draftEditorSource).toMatch(/canPublish[\s\S]{0,200}Publier…/);
    expect(draftEditorSource).toContain("decisionFor('methods.publish')");
  });
  it('« Retour aux méthodes » dans l’éditeur', () => {
    expect(draftEditorSource).toContain('Retour aux méthodes');
    expect(draftEditorSource).not.toContain('Retour au catalogue');
  });
});

describe('garde de fermeture : rien d’autre qu’une notification et une réponse', () => {
  const CHANNEL_REQUEST = 'pos:window-close-request';
  const CHANNEL_ANSWER = 'pos:window-close-answer';
  it('mêmes noms de canaux des deux côtés', () => {
    for (const src of [mainSource, preloadSource]) {
      expect(src).toContain(CHANNEL_REQUEST);
      expect(src).toContain(CHANNEL_ANSWER);
    }
  });
  it('le préchargement n’ajoute qu’un envoi booléen et une écoute sans donnée', () => {
    expect(preloadSource.match(/ipcRenderer\.send\(/g)?.length).toBe(1);
    expect(preloadSource).toMatch(/exposeInMainWorld\('projectOsClose'/);
    expect(preloadSource.match(/exposeInMainWorld\(/g)?.length).toBe(2);
    // L'objet d'événement d'Electron n'est jamais transmis à l'écran.
    expect(preloadSource).toMatch(/ipcRenderer\.on\(CLOSE_REQUEST_CHANNEL, \(\) =>/);
    expect(preloadSource).toMatch(/send\(CLOSE_ANSWER_CHANNEL, close === true\)/);
  });
  it('la croix et « Fichier > Quitter » passent par la garde ; un arrêt de l’application (app.quit) ferme sans question', () => {
    expect(mainSource).toMatch(/click: \(\) => \(mainWindow && !mainWindow\.isDestroyed\(\) \? mainWindow\.close\(\) : app\.quit\(\)\)/);
    expect(mainSource).not.toMatch(/role: 'quit'/);
    expect(mainSource).toMatch(/app\.on\('before-quit', \(\) => \{\s*appQuitting = true;/);
    expect(mainSource).toMatch(/if \(closeConfirmed \|\| appQuitting\) return;/);
  });
  it('le processus principal ne retient que la réponse d’un expéditeur de confiance et booléenne', () => {
    expect(mainSource).toMatch(/ipcMain\.on\(CLOSE_ANSWER_CHANNEL/);
    expect(mainSource).toMatch(/typeof answer !== 'boolean'/);
    expect(mainSource).toMatch(/isTrustedSender\(event\.senderFrame\.url\)/);
  });
});

describe('SM-10 relance — constats 2, 3, 6, 7', () => {
  it('constat 7 : deux problèmes de même message ont deux boutons de noms différents, situés sans chemin', () => {
    const twin = (i: number): Problem => ({ severity: 'blocking', target: 'step', path: `phases[${i}].label`, message: 'Libellé obligatoire.' });
    const h = renderToStaticMarkup(createElement(ProblemSummary, { problems: [twin(0), twin(1)], onGo: () => undefined }));
    const names = buttonsOf(ProblemSummary({ problems: [twin(0), twin(1)], onGo: () => undefined })).map((b) => String(b.props['aria-label']));
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toContain('Aller à l’étape 1 — Libellé obligatoire.');
    expect(names[1]).toContain('Aller à l’étape 2 — Libellé obligatoire.');
    expect(spoken(h)).not.toMatch(/phases\[|\.label/);
    // Sans chemin exploitable : numérotés.
    const bare: Problem = { severity: 'check', message: 'Même message.' };
    const n2 = buttonsOf(ProblemSummary({ problems: [bare, { ...bare }], onGo: () => undefined })).map((b) => String(b.props['aria-label']));
    expect(new Set(n2).size).toBe(2);
  });

  it('constat 6 : closure et projectRoles mènent à l’onglet Étapes (phases), repli sur l’onglet', async () => {
    const { targetOf } = await import('../../src/renderer/features/studio/paths');
    expect(targetOf('closure.checks[0]').tab).toBe('phases');
    expect(targetOf('projectRoles[0].label').tab).toBe('phases');
    expect(targetOf('closure.checks[0]').ids).toContain('studio-closure-card');
    expect(draftEditorSource).toMatch(/studio-tab-\$\{t\.tab\}/);
  });

  it('constat 3 : aucun raccourci Ctrl+Q sous Windows', () => {
    expect(mainSource).toMatch(/accelerator: process\.platform === 'win32' \? undefined : 'CmdOrCtrl\+Q'/);
  });

  it('constat 5 : la phrase « aucune erreur bloquante » suit le comptage unique', () => {
    expect(draftEditorSource).toMatch(/countProblems\(problems\)\.blocking;[\s\S]*blockingCount === 0/);
  });

  it('constat 2 : la saisie en cours (champ actif) est validée avant de lire « modifié »', async () => {
    const { handleCloseRequest, registerClosePresenter } = await import('../../src/renderer/components/leave-guard');
    const answers: boolean[] = [];
    (globalThis as unknown as { projectOsClose: object }).projectOsClose = { onRequest: () => () => undefined, answer: (b: boolean) => answers.push(b) };
    let committed = false;
    (globalThis as unknown as { document: object }).document = { activeElement: { blur: () => { committed = true; } } };
    let asked = false;
    registerClosePresenter({ dirty: () => committed, ask: () => { asked = true; } });
    handleCloseRequest();
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toBe(true);
    expect(answers).toEqual([false]);
  });
});
