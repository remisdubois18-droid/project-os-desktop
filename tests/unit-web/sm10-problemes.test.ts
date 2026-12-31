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
import { MethodDefinitionSchema } from '../../src/core/contracts/method';
import preloadSource from '../../src/preload/preload.ts?raw';
import besideSource from '../../src/preload/preload-beside.ts?raw';
import bridgeSource from '../../src/preload/bridge.ts?raw';
import draftEditorSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ProblemSummary } = await import('../../src/renderer/features/studio/ProblemSummary');
const { PublishDialog } = await import('../../src/renderer/features/studio/PublishDialog');
const { FindingsList } = await import('../../src/renderer/features/studio/SimulationPanel');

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
  it('l’icône est un élément masqué aux lecteurs d’écran, jamais dans le texte', () => {
    expect((html.match(/<svg[^>]*sign-no[^>]*aria-hidden="true"/g) ?? []).length).toBe(1);
    expect((html.match(/<svg[^>]*sign-warning[^>]*aria-hidden="true"/g) ?? []).length).toBe(5);
    expect(withoutTags(html)).not.toMatch(/⛔|⚠/);
  });
  it('chaque problème a un bouton qui mène à l’élément, au nom accessible unique', () => {
    const calls: Problem[] = [];
    const tree = ProblemSummary({ problems: E09, onGo: (p) => calls.push(p) });
    const buttons = clickablesOf(tree);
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
  it('« Retour aux méthodes » dans l’éditeur', () => {
    expect(draftEditorSource).toContain('Retour aux méthodes');
    expect(draftEditorSource).not.toContain('Retour au catalogue');
  });
});

/** Noms que le préchargement donne à l'écran, dans leur ordre. */
const exposed = (src: string): string[] => {
  const names = [...src.matchAll(/exposeInMainWorld\('(\w+)', /g)].map((m) => m[1]!);
  expect(names, 'chaque nom est écrit en clair').toHaveLength((src.match(/exposeInMainWorld/g) ?? []).length);
  return names;
};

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
    // SAP-01 (course du 22/12/2026) : un second envoi, sans donnée, dit « écritures en attente terminées ».
    // FDP-04 (verrouillage de l'espace) : deux envois de plus, un numéro de demande et un mot, jamais une saisie.
    expect(preloadSource.match(/ipcRenderer\.send\(/g)?.length).toBe(8);
    // D-888 : le bouton « Verrouiller » envoie sa demande sans donnée.
    expect(preloadSource).toMatch(/ipcRenderer\.send\(LOCK_NOW_CHANNEL\);/);
    // D-1106 : l'écran dit qu'il peut recevoir un geste de la barre des tâches, sans donnée.
    expect(preloadSource).toMatch(/ipcRenderer\.send\(LAUNCH_READY_CHANNEL\);/);
    // D-747 (petite fenêtre d'ajout) : deux envois de plus, « écran prêt » sans donnée, et une réponse que le principal contrôle.
    expect(preloadSource).toMatch(/ipcRenderer\.send\(QUICK_READY_CHANNEL\);/);
    expect(preloadSource).toMatch(/ipcRenderer\.send\(QUICK_ANSWER_CHANNEL, message\);/);
    expect(preloadSource).toMatch(/exposeInMainWorld\('projectOsQuickAdd'/);
    expect(preloadSource).toMatch(/send\(SHELTER_ANSWER_CHANNEL, id, 'ok'\)/);
    expect(preloadSource).toMatch(/send\(SHELTER_ANSWER_CHANNEL, id, word\)/);
    expect(preloadSource).toMatch(/ipcRenderer\.send\(FLUSH_DONE_CHANNEL\)\)/);
    expect(preloadSource).toMatch(/ipcRenderer\.on\(FLUSH_REQUEST_CHANNEL, \(\) =>/);
    expect(preloadSource).toMatch(/exposeInMainWorld\('projectOsClose'/);
    expect(preloadSource).toMatch(/exposeInMainWorld\('projectOsLock'/);
    expect(exposed(preloadSource)).toEqual(['projectOs', 'projectOsLock', 'projectOsClose', 'projectOsLaunch', 'projectOsQuickAdd', 'projectOsBeside']);
    // L'objet d'événement d'Electron n'est jamais transmis à l'écran.
    expect(preloadSource).toMatch(/ipcRenderer\.on\(CLOSE_REQUEST_CHANNEL, \(\) =>/);
    expect(preloadSource).toMatch(/send\(CLOSE_ANSWER_CHANNEL, close === true\)/);
  });
  it('la fenêtre « à côté » (D-1393) n’a que son pont, son projet et un envoi', () => {
    expect(exposed(besideSource)).toEqual(['projectOs', 'projectOsBesideView']);
    // Son propre canal d'appel, jamais celui de la fenêtre principale.
    expect(besideSource).toMatch(/exposeInMainWorld\('projectOs', bridgeOver\('pos:beside-invoke'\)\)/);
    expect(besideSource).not.toMatch(/IPC_INVOKE_CHANNEL|ipcRenderer\.invoke\(/);
    expect(preloadSource).toMatch(/exposeInMainWorld\('projectOs', bridgeOver\(IPC_INVOKE_CHANNEL\)\)/);
    // Un envoi : ouvrir un projet dans la fenêtre principale ; une écoute : le projet à montrer.
    expect(besideSource.match(/ipcRenderer\.send\(/g)?.length).toBe(1);
    expect(besideSource).toMatch(/ipcRenderer\.send\(TO_MAIN_CHANNEL, /);
    expect(besideSource.match(/ipcRenderer\.on\(/g)?.length).toBe(1);
    expect(besideSource).toMatch(/ipcRenderer\.on\(SHOW_CHANNEL, /);
  });
  it('le pont commun n’expose rien de lui-même : un appel, une écoute, aucun envoi', () => {
    expect(exposed(bridgeSource)).toEqual([]);
    expect(bridgeSource.match(/ipcRenderer\.\w+\(/g)).toEqual(['ipcRenderer.on(', 'ipcRenderer.invoke(']);
    expect(bridgeSource).toMatch(/ipcRenderer\.on\(IPC_EVENT_CHANNEL, /);
    expect(bridgeSource).toMatch(/ipcRenderer\.invoke\(channel, /);
  });
  it('aucun préchargement ne transmet l’objet d’événement d’Electron, ni `ipcRenderer` lui-même', () => {
    for (const src of [preloadSource, besideSource, bridgeSource]) {
      const listened = [...src.matchAll(/ipcRenderer\.on\(\w+, \(([^)]*)\) =>/g)].map((m) => m[1]!);
      expect(listened).toHaveLength(src.match(/ipcRenderer\.on\(/g)!.length);
      const received = listened.filter((params) => params !== '');
      expect(received.filter((params) => !params.startsWith('_event, '))).toEqual([]);
      expect(src.match(/_event/g) ?? [], 'nommé, jamais employé').toHaveLength(received.length);
      expect(src.replace(/ipcRenderer\.(?:on|send|invoke)\(/g, '').match(/ipcRenderer/g)).toHaveLength(1);
    }
  });
  it('la croix et « Fichier > Quitter » passent par la garde ; un arrêt de l’application (app.quit) ferme sans question', () => {
    // EP-14 : « Quitter » passe par `requestQuit`, qui ferme vraiment la fenêtre (garde comprise) au lieu de la cacher ; sans fenêtre, l'application s'arrête.
    expect(mainSource).toMatch(/label: 'Quitter', [^\n]*click: requestQuit/);
    expect(mainSource).toMatch(/function requestQuit\(\): void \{\s*if \(!mainWindow \|\| mainWindow\.isDestroyed\(\)\) \{\s*app\.quit\(\);[\s\S]*?quitRequested = true;[\s\S]*?mainWindow\.close\(\);/);
    expect(mainSource).not.toMatch(/role: 'quit'/);
    expect(mainSource).toMatch(/app\.on\('before-quit', \(\) => \{\s*appQuitting = true;/);
    // Fermeture sans question ; seules les écritures en attente de l'écran sont attendues (SAP-01, au plus 3 s), puis `return`.
    // Retenir la fenêtre annule un arrêt en cours : la reprise redemande l'arrêt (relecture indépendante).
    expect(mainSource).toMatch(/closeFlush\.intercept\(\(\) => \(appQuitting \? app\.quit\(\) : mainWindow\?\.close\(\)\)\)/);
    expect(mainSource).toMatch(/if \(closeConfirmed \|\| appQuitting\) \{\s*(?:\/\/[^\n]*\n\s*)*if \([^\n]*closeFlush\.intercept\([^\n]*\) e\.preventDefault\(\);\s*return;\s*\}/);
  });
  it('le processus principal ne retient que la réponse d’un expéditeur de confiance et booléenne', () => {
    expect(mainSource).toMatch(/ipcMain\.on\(CLOSE_ANSWER_CHANNEL/);
    expect(mainSource).toMatch(/typeof answer !== 'boolean'/);
    expect(mainSource).toMatch(/isTrustedSender\(event\.senderFrame\.url\)/);
    // Réponse au verrouillage de l'espace : même contrôle de l'expéditeur ; la forme du mot est contrôlée par `parseShelterAnswer`.
    expect(mainSource).toMatch(/ipcMain\.on\(SHELTER_ANSWER_CHANNEL[^\n]*\n\s*if \(!event\.senderFrame \|\| !isTrustedSender\(event\.senderFrame\.url\)\) return;\n\s*if \(!isMainWindowSender\(/);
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

  it('constat 5 : la phrase « aucune erreur bloquante » ne vit que sans aucun problème (D-168) : e2e `sm10-problemes-publication`', () => {
    expect(draftEditorSource).toMatch(/problems\.length === 0 && <span className="studio-ok">Validation : aucune erreur bloquante\./);
  });

  it('constat 2 : la saisie en cours (champ actif) est validée avant de lire « modifié »', async () => {
    const { handleCloseRequest, registerClosePresenter } = await import('../../src/renderer/components/leave-guard');
    const answers: boolean[] = [];
    (globalThis as unknown as { projectOsClose: object }).projectOsClose = { onRequest: () => () => undefined, answer: (b: boolean) => answers.push(b) };
    let committed = false;
    // Comme React : la saisie quittée n'est prise en compte qu'après un tour de rendu (microtâche), jamais dans l'appel même.
    (globalThis as unknown as { document: object }).document = { addEventListener: () => undefined, activeElement: { blur: () => queueMicrotask(() => { committed = true; }) } };
    let asked = false;
    registerClosePresenter({ dirty: () => committed, ask: () => { asked = true; } });
    handleCloseRequest();
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toBe(true);
    expect(answers).toEqual([false]);
  });
});

describe('relance 2', () => {
  it('constat 1 : à la réponse « pas maintenant », la fenêtre réduite est restaurée, montrée et mise au premier plan', () => {
    const handler = /ipcMain\.on\(CLOSE_ANSWER_CHANNEL[\s\S]*?\n    \}\);/.exec(mainSource)?.[0] ?? '';
    expect(handler).toMatch(/else[\s\S]*isMinimized\(\)[\s\S]*\.restore\(\)[\s\S]*\.show\(\)[\s\S]*\.focus\(\)/);
  });

  it('constat 2 : sans écran à protéger, la fermeture ne touche pas au focus et répond tout de suite', async () => {
    const { handleCloseRequest, registerClosePresenter } = await import('../../src/renderer/components/leave-guard');
    const answers: boolean[] = [];
    let blurred = 0;
    (globalThis as unknown as { projectOsClose: object }).projectOsClose = { onRequest: () => () => undefined, answer: (b: boolean) => answers.push(b) };
    (globalThis as unknown as { document: object }).document = { addEventListener: () => undefined, activeElement: { blur: () => void blurred++ } };
    // Aucun écran déclaré (le registre est vide : on en déclare un et on le retire).
    registerClosePresenter({ dirty: () => false, ask: () => undefined })();
    handleCloseRequest();
    expect(answers).toEqual([true]);
    await new Promise((r) => setTimeout(r, 20));
    expect(blurred).toBe(0);
    expect(answers).toEqual([true]);
  });

  it('constat 3 : chaque clé de premier niveau de la définition (et la racine) mène à un onglet, projectForm à « Général » des champs du projet', async () => {
    const { targetOf } = await import('../../src/renderer/features/studio/paths');
    expect(targetOf('projectForm.sections.0.label').tab).toBe('projectFields');
    expect(targetOf('projectForm.sections[0].fields').tab).toBe('projectFields');
    const expected: Record<string, string> = {
      format: 'general', formatVersion: 'general', key: 'general', version: 'general', name: 'general', description: 'general',
      projectFields: 'projectFields', projectForm: 'projectFields', projectRules: 'projectFields', objectTypes: 'types', workflows: 'workflows',
      phases: 'phases', projectRoles: 'phases', closure: 'phases', views: 'views', dashboard: 'dashboard', modules: 'modules',
    };
    const keys = Object.keys(MethodDefinitionSchema.shape);
    for (const k of keys) {
      expect(expected[k], `clé non couverte par l'essai : ${k}`).toBeDefined();
      expect(targetOf(`${k}.0`).tab, k).toBe(expected[k]);
    }
    expect(targetOf('').tab).toBe('general');
    expect(targetOf(undefined).tab).toBe('general');
  });

  it('constat 4 : un chemin qui finit par un indice cherche d’abord le libellé, puis le message, avant tout bouton de la carte', async () => {
    const { targetOf, fid } = await import('../../src/renderer/features/studio/paths');
    for (const [path, seg] of [
      ['views[0]', ['views', '0']],
      ['projectFields[0]', ['projectFields', '0']],
      ['objectTypes[1].fields[0]', ['objectTypes', '1', 'fields', '0']],
      ['objectTypes[0].rules[2]', ['objectTypes', '0', 'rules', '2']],
      ['projectForm.sections[1]', ['projectForm', 'sections', '1']],
    ] as const) {
      const ids = targetOf(path).ids;
      expect(ids.slice(0, 2), path).toEqual([fid(...seg, 'label'), fid(...seg, 'message')]);
    }
    // Un chemin qui ne finit pas par un indice garde l'ordre du plus précis au plus général.
    expect(targetOf('views[0].columns').ids[0]).toBe('studio-views-0-columns');
  });

  it('constat 5 : les messages des blocs de modules passent par la traduction avant l’onglet Modules (essai réel : `moduleIssuesOf`, sm10-issue-text)', () => {
    expect(draftEditorSource).toMatch(/moduleIssues = useMemo\(\s*\(\) => moduleIssuesOf\(issues\)/);
  });

  it('constat 8 : l’en-tête de l’éditeur affiche « Vérifier la méthode (n problèmes) » et mène à la région des problèmes', () => {
    expect(draftEditorSource).toMatch(/reviewButtonLabel\(problems\)/);
    expect(draftEditorSource).toMatch(/Problèmes de la méthode/);
  });
});

/** Comme `buttonsOf`, mais aussi pour le composant `Button` de l'interface : tout élément qui porte un `onClick`. */
function clickablesOf(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode; 'aria-label'?: string }>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => clickablesOf(n, out));
  else if (isValidElement(node)) {
    const el = node as ReactElement<{ onClick?: () => void; children?: ReactNode }>;
    if (typeof el.props.onClick === 'function') out.push(el as never);
    clickablesOf(el.props.children, out);
  }
  return out;
}

describe('relance 3', () => {
  const asDoc = (d: object) => ((globalThis as unknown as { document: object }).document = { addEventListener: () => undefined, ...d });
  const bridge = () => ((globalThis as unknown as { projectOsClose: object }).projectOsClose = { onRequest: () => () => undefined, answer: () => undefined });

  it('constat 1 : le champ actif retrouve le focus juste avant le dialogue (le Modal le mémorise et le rend seul)', async () => {
    const { handleCloseRequest, registerClosePresenter } = await import('../../src/renderer/components/leave-guard');
    bridge();
    const events: string[] = [];
    asDoc({ activeElement: { isConnected: true, blur: () => events.push('blur'), focus: () => events.push('focus') } });
    registerClosePresenter({ dirty: () => true, ask: () => events.push('ask') });
    handleCloseRequest();
    await new Promise((r) => setTimeout(r, 30));
    expect(events).toEqual(['blur', 'focus', 'ask']);
    // Champ disparu de la page : rien à lui rendre.
    const gone: string[] = [];
    asDoc({ activeElement: { isConnected: false, blur: () => gone.push('blur'), focus: () => gone.push('focus') } });
    registerClosePresenter({ dirty: () => true, ask: () => gone.push('ask') });
    handleCloseRequest();
    await new Promise((r) => setTimeout(r, 30));
    expect(gone).toEqual(['blur', 'ask']);
  });

  it('constat 5 : FindingsList dit « Bloquant » (prérequis de jalon impossible), « À vérifier » (autre alerte), « Information », et nomme « Voir : <message> »', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const bar = { rule: 'impossible_condition' as const, severity: 'warning' as const, path: 'phases[0].exit.checks[0]', message: 'Le prérequis « Budget » ne peut jamais être rempli.' };
    const check = { rule: 'unusable_view' as const, severity: 'warning' as const, path: 'views[0].columns', message: 'La vue liste « Liste » n’affiche aucune colonne.' };
    const info = { rule: 'free_board' as const, severity: 'info' as const, path: 'views[1]', message: 'Le tableau est libre.' };
    const h = renderToStaticMarkup(createElement(FindingsList, { findings: [bar, check, info], def, onNavigate: () => undefined }));
    const items = h.split('<li').slice(1);
    expect(items).toHaveLength(3);
    expect(spoken(`<li${items[0]}`)).toContain('Bloquant');
    expect(spoken(`<li${items[1]}`)).toContain('À vérifier');
    expect(spoken(`<li${items[2]}`)).toContain('Information');
    for (const f of [bar, check, info]) expect(decode(h)).toContain(`aria-label="Voir : ${f.message}"`);
  });

  it('à juger : deux alertes de même message ont deux boutons « Voir : … » de noms différents, situés', () => {
    const twin = (i: number) => ({ rule: 'unusable_view' as const, severity: 'warning' as const, path: `views[${i}].columns`, message: 'Une vue liste n’affiche aucune colonne.' });
    const names = clickablesOf(FindingsList({ findings: [twin(0), twin(1)], onNavigate: () => undefined })).map((b) => String(b.props['aria-label']));
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toContain('Voir : Une vue liste n’affiche aucune colonne.');
    expect(names[0]).toContain('vue 1');
    expect(names[1]).toContain('vue 2');
  });

  it('constat 5 : l’impact documentaire dit « 2 modèles vérifiés » et « 2 modèles sur 3 ne correspondent plus »', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const base = { def, issues: [], report: simulateMethod(def), impactError: null, busy: false, error: null, reminder: false, onCancel: () => undefined, onConfirm: () => undefined, onTryFirst: () => undefined };
    const t = (id: string, issues: object[]) => ({ templateId: id, templateName: `Modèle ${id}`, version: 1, issues });
    const ok = spoken(renderToStaticMarkup(createElement(PublishDialog, { ...base, impact: [t('a', []), t('b', [])] } as never)));
    expect(ok).toContain('2 modèles vérifiés');
    const one = spoken(renderToStaticMarkup(createElement(PublishDialog, { ...base, impact: [t('a', [])] } as never)));
    expect(one).toContain('1 modèle vérifié,');
    const broken = { severity: 'error', message: 'Colonne perdue.' };
    const bad = spoken(renderToStaticMarkup(createElement(PublishDialog, { ...base, impact: [t('a', [broken]), t('b', [broken]), t('c', [])] } as never)));
    expect(bad).toContain('2 modèles sur 3 ne correspondent plus entièrement');
    expect(bad).not.toMatch(/\(s\)/);
  });

  it('constat 5 et à juger : le dialogue de fermeture grise ses trois boutons pendant l’enregistrement, et Échap / × / fond ne le ferment pas', async () => {
    const { CloseDialog } = await import('../../src/renderer/features/studio/CloseDialog');
    const calls: string[] = [];
    const props = { onCancel: () => calls.push('cancel'), onQuit: () => calls.push('quit'), onSave: () => calls.push('save') };
    const busy = renderToStaticMarkup(createElement(CloseDialog, { ...props, busy: true }));
    for (const name of ['Annuler', 'Quitter sans enregistrer', 'Enregistrer']) expect(busy, name).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${name}</button>`));
    const idle = renderToStaticMarkup(createElement(CloseDialog, { ...props, busy: false }));
    for (const name of ['Annuler', 'Quitter sans enregistrer', 'Enregistrer']) expect(idle, name).not.toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${name}</button>`));
    (CloseDialog({ ...props, busy: true }) as ReactElement<{ onClose: () => void }>).props.onClose();
    expect(calls).toEqual([]);
    (CloseDialog({ ...props, busy: false }) as ReactElement<{ onClose: () => void }>).props.onClose();
    expect(calls).toEqual(['cancel']);
  });

  it('à juger : la liste des bloquants de la fenêtre de publication situe chaque ligne et chaque « Voir le problème » mène à sa ligne', async () => {
    const { BlockingList } = await import('../../src/renderer/features/studio/PublishDialog');
    const twin = (i: number): Problem => ({ severity: 'blocking', target: 'step', path: `phases[${i}].label`, message: 'Libellé obligatoire.' });
    const seen: Problem[] = [];
    const tree = BlockingList({ blocking: [twin(0), twin(1)], onGo: (p: Problem) => seen.push(p) });
    expect(spoken(renderToStaticMarkup(tree))).toMatch(/Libellé obligatoire\. \(étape 1\)[\s\S]*Libellé obligatoire\. \(étape 2\)/);
    const buttons = clickablesOf(tree);
    expect(buttons).toHaveLength(2);
    expect(new Set(buttons.map((b) => String(b.props['aria-label']))).size).toBe(2);
    buttons[1]!.props.onClick?.();
    expect(seen).toEqual([twin(1)]);
  });
});
