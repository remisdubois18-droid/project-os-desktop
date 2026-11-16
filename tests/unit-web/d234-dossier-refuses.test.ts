/**
 * D234-CHANGEMENT-DOSSIER, étape a (UC-02, UC-42) — écran « Dossier des documents » : liste des éléments refusés (libellé, côté,
 * quoi faire ; textes du serveur), case « Je comprends… » et « Changer quand même », qui rappelle `documents.setFolder` avec le
 * même dossier et `acceptRefused: true`. Rendu par `react-dom/server` (environnement `node`, sans jsdom) ; les gestes sont joués
 * sur l'arbre rendu par les composants sans état (`RefusedChoice`), le rappel passe par le pont simulé `window.projectOs`.
 * Le parcours complet dans l'application assemblée est l'e2e de l'étape b (`tests/e2e/d234-changement-dossier.spec.ts`).
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DocumentsFolderChange, DocumentsFolderRefusal } from '../../src/core/contracts/api/documents';
import { ApiError } from '../../src/renderer/api/client';
import { CHANGE_ANYWAY, ChangeDone, REFUSED_FIND_AGAIN, REFUSED_KEPT, REFUSED_UNDERSTAND, RefusedChoice, changeAnyway, choiceOf, refusalsOf, type FolderRefusals } from '../../src/renderer/features/documents/FolderSettings';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

const lien: DocumentsFolderRefusal = {
  side: 'old',
  label: 'Dossier du document « Note de cadrage »',
  cause: 'link',
  advice: 'Ce dossier est un lien : Project OS ne le suit pas et ne l’a pas copié. Remettez à sa place le dossier d’origine, puis recommencez.',
  holdsRecorded: true,
};
const nouveau: DocumentsFolderRefusal = {
  side: 'new',
  label: 'Dossier du document « Budget », une version',
  cause: 'otherName',
  advice: 'Ce fichier a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a pas copié. Retirez l’autre nom, puis recommencez.',
  holdsRecorded: false,
};
/** Élément du nouveau dossier tel que le serveur l'écrit : son texte commence déjà par « Dans le nouveau dossier, ». */
const nouveauPrefixe: DocumentsFolderRefusal = {
  side: 'new',
  label: 'Dossier du document « Budget »',
  cause: 'link',
  advice: 'Dans le nouveau dossier, dossier du document « Budget » est un lien : Project OS ne le suit pas et n’y a rien écrit. Retirez ce lien et remettez à sa place un dossier ordinaire, puis recommencez.',
  holdsRecorded: true,
};
const refusals = (list: DocumentsFolderRefusal[], refusedCount = list.length): FolderRefusals => ({ refused: list, refusedCount, copied: 3 });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

/** Éléments de l'arbre rendu par un composant sans état (sans développer les autres composants). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  const out: ReactElement<Record<string, unknown>>[] = [];
  const walk = (n: ReactNode) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isValidElement(n)) return;
    const el = n as ReactElement<Record<string, unknown>>;
    out.push(el);
    walk(el.props.children as ReactNode);
  };
  walk(node);
  return out;
}
const choice = (r: FolderRefusals, checked: boolean, onCheck = vi.fn(), onAccept = vi.fn()) => ({ tree: RefusedChoice({ refusals: r, checked, busy: false, onCheck, onAccept }), onCheck, onAccept });
const button = (tree: ReactNode) => elements(tree).find((e) => e.props.children === CHANGE_ANYWAY);
const checkbox = (tree: ReactNode) => elements(tree).find((e) => e.type === 'input' && e.props.type === 'checkbox');

afterEach(() => {
  (globalThis as unknown as { window: object }).window = {};
});

describe('D234 — liste des éléments refusés', () => {
  it('libellé, côté et quoi faire ; fichiers déjà copiés ; réglage gardé ; aucun identifiant ni mot proscrit', () => {
    const html = renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals([lien, nouveau]), checked: false, busy: false, onCheck: () => undefined, onAccept: () => undefined }));
    const t = text(html);
    // Décision d'ORCH (D-235) : « côté : texte du serveur » ; le texte nomme déjà l'élément, le libellé n'est pas répété devant.
    expect(t).toContain(`Dans l’ancien dossier : ${lien.advice}`);
    // Côté nouveau : le texte du serveur seul (il dit déjà « Dans le nouveau dossier, »), jamais le côté écrit deux fois.
    expect(t).toContain(nouveau.advice);
    expect(t).not.toContain('Dans le nouveau dossier :');
    expect(t).not.toContain(lien.label);
    expect(t).not.toContain(nouveau.label);
    expect(t).not.toContain('(dans l’ancien dossier)');
    expect(t).toContain('3 fichiers ont déjà été copiés dans le nouveau dossier.');
    expect(t).toContain(REFUSED_KEPT);
    expect(REFUSED_KEPT).toBe('Le dossier des documents n’a pas été changé : les documents restent lus depuis l’ancien dossier, qui n’a pas été vidé.');
    expect(html).not.toMatch(UUID);
    expect(motsInterdits(t).map(([nom]) => nom)).toEqual([]);
  });

  it('côté nouveau : « Dans le nouveau dossier » n’est écrit qu’une fois (le texte du serveur le dit déjà) ; côté ancien : préfixe « Dans l’ancien dossier : »', () => {
    const t = text(renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals([lien, nouveauPrefixe]), checked: false, busy: false, onCheck: () => undefined, onAccept: () => undefined })));
    expect(t).toContain(nouveauPrefixe.advice);
    expect(t.match(/Dans le nouveau dossier/g)).toHaveLength(1);
    expect(t).toContain(`Dans l’ancien dossier : ${lien.advice}`);
    expect(t.match(/Dans l’ancien dossier/g)).toHaveLength(1);
  });

  it('au-delà des éléments décrits, le nombre restant est dit', () => {
    const t = text(renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals([lien], 4), checked: false, busy: false, onCheck: () => undefined, onAccept: () => undefined })));
    expect(t).toContain('4 éléments n’ont pas été lus ni copiés');
    expect(t).toContain('Et 3 autres éléments refusés, non détaillés ici.');
  });

  it('refus lu dans details d’une erreur de documents.setFolder ; une autre erreur n’en porte pas', () => {
    const err = new ApiError('CONFLICT', 'Des éléments ont été refusés.', { refused: [lien], refusedCount: 1, copied: 2, alreadyThere: 0 });
    expect(refusalsOf(err)).toEqual({ refused: [lien], refusedCount: 1, copied: 2 });
    expect(refusalsOf(new ApiError('CONFLICT', 'Conflit.', { conflicts: ['x'] }))).toBeNull();
    expect(refusalsOf(null)).toBeNull();
  });
});

describe('D234 — « Changer quand même »', () => {
  it('avec un élément qui retient un document enregistré : case, rappel « revenez à l’ancien dossier », bouton inactif tant que la case n’est pas cochée', () => {
    const html = renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals([lien]), checked: false, busy: false, onCheck: () => undefined, onAccept: () => undefined }));
    expect(text(html)).toContain(REFUSED_UNDERSTAND);
    expect(text(html)).toContain(REFUSED_FIND_AGAIN);
    expect(REFUSED_FIND_AGAIN.startsWith('Pour les retrouver ensuite, revenez à l’ancien dossier')).toBe(true);
    const off = choice(refusals([lien]), false);
    expect(button(off.tree)?.props.disabled).toBe(true);
    const on = choice(refusals([lien]), true);
    expect(button(on.tree)?.props.disabled).toBe(false);
  });

  it('la case commande le bouton ; le bouton demande le changement', () => {
    const c = choice(refusals([lien]), false);
    (checkbox(c.tree)!.props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: true } });
    expect(c.onCheck).toHaveBeenCalledWith(true);
    const on = choice(refusals([lien]), true);
    (button(on.tree)!.props.onClick as () => void)();
    expect(on.onAccept).toHaveBeenCalledTimes(1);
  });

  it('le rappel envoie documents.setFolder avec le même dossier et acceptRefused: true', async () => {
    const sent: Array<{ method: string; params: unknown }> = [];
    const change: DocumentsFolderChange = { folder: '/partage/B', status: 'reachable', message: null, notInBackups: 0, copied: 1, alreadyThere: 0, missing: 1, refused: [lien], refusedCount: 1 };
    const invoke = vi.fn(async (method: string, params: unknown) => (sent.push({ method, params }), { ok: true, data: change }));
    (globalThis as unknown as { window: object }).window = { projectOs: { invoke, on: () => () => undefined } };
    await expect(changeAnyway('/partage/B')).resolves.toEqual(change);
    expect(sent).toEqual([{ method: 'documents.setFolder', params: { folderPath: '/partage/B', acceptRefused: true } }]);
  });

  it('retour dans l’espace : le rappel envoie folderPath null et acceptRefused: true', async () => {
    const sent: Array<{ method: string; params: unknown }> = [];
    const change: DocumentsFolderChange = { folder: null, status: 'none', message: null, notInBackups: 0, copied: 1, alreadyThere: 1, missing: 0, refused: [lien], refusedCount: 1 };
    const invoke = vi.fn(async (method: string, params: unknown) => (sent.push({ method, params }), { ok: true, data: change }));
    (globalThis as unknown as { window: object }).window = { projectOs: { invoke, on: () => () => undefined } };
    await expect(changeAnyway(null)).resolves.toEqual(change);
    expect(sent).toEqual([{ method: 'documents.setFolder', params: { folderPath: null, acceptRefused: true } }]);
  });

  it('le choix n’est laissé que pour un refus CONFLICT qui porte la liste ; un refus VALIDATION avec la liste montre la liste seule', () => {
    const details = { refused: [lien], refusedCount: 1, copied: 2, alreadyThere: 0 };
    expect(choiceOf(new ApiError('CONFLICT', 'Un élément n’a été ni lu ni copié.', details))).toEqual({ refused: [lien], refusedCount: 1, copied: 2 });
    const strict = new ApiError('VALIDATION', '1 fichier de document est introuvable.', { missing: 1, ...details });
    expect(choiceOf(strict)).toBeNull();
    expect(refusalsOf(strict)).toEqual({ refused: [lien], refusedCount: 1, copied: 2 });
    expect(choiceOf(new ApiError('CONFLICT', 'Conflit.', { conflicts: ['x'] }))).toBeNull();
    expect(choiceOf(null)).toBeNull();
  });

  it('sans élément qui retient un document enregistré : ni case ni bouton', () => {
    const c = choice(refusals([nouveau]), true);
    expect(button(c.tree)).toBeUndefined();
    expect(checkbox(c.tree)).toBeUndefined();
    const html = renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals([nouveau]), checked: true, busy: false, onCheck: () => undefined, onAccept: () => undefined }));
    expect(html).not.toContain(CHANGE_ANYWAY);
    expect(html).not.toContain('type="checkbox"');
  });
});

describe('D234 — accessibilité du refus (suite de la relecture de l’étape a)', () => {
  const render = (list: DocumentsFolderRefusal[]) =>
    renderToStaticMarkup(createElement(RefusedChoice, { refusals: refusals(list), checked: false, busy: false, onCheck: () => undefined, onAccept: () => undefined }));

  it('la zone d’état ne porte ni case ni bouton ; la case et le bouton sont dans un groupe à part, nommé par le bouton', () => {
    const html = render([lien]);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html.match(/role="group"/g)).toHaveLength(1);
    const status = html.slice(html.indexOf('role="status"'), html.indexOf('role="group"'));
    const group = html.slice(html.indexOf('role="group"'));
    expect(text(status)).toContain(REFUSED_KEPT);
    expect(text(status)).toContain(lien.advice);
    expect(status).not.toContain('<input');
    expect(status).not.toContain('<button');
    expect(group).toContain('type="checkbox"');
    expect(text(group)).toContain(REFUSED_FIND_AGAIN);
    const name = /role="group" aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(name).toBeTruthy();
    expect(new RegExp(`<button[^>]* id="${name}"[^>]*>${CHANGE_ANYWAY}</button>`).test(group)).toBe(true);
  });

  it('sans élément qui retient un document : la zone d’état seule, aucun groupe', () => {
    const html = render([nouveau]);
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).not.toContain('role="group"');
  });
});

describe('D234 — après un changement qui a laissé des éléments refusés', () => {
  it('« Réglage enregistré : … » (texte d’avant) suivi de la liste', () => {
    const done: DocumentsFolderChange = { folder: '/partage/B', status: 'reachable', message: null, notInBackups: 2, copied: 2, alreadyThere: 1, missing: 1, refused: [lien], refusedCount: 1 };
    const t = text(renderToStaticMarkup(createElement(ChangeDone, { done })));
    const status = t.indexOf('Réglage enregistré : 2 fichiers copiés (empreinte vérifiée), 1 déjà présent à l’identique, 1 fichier enregistré manquant. Rien n’a été écrasé ni supprimé');
    expect(status).toBeGreaterThan(-1);
    expect(t.indexOf(`Dans l’ancien dossier : ${lien.advice}`)).toBeGreaterThan(status);
    expect(t).not.toMatch(UUID);
  });

  it('sans refus : le texte seul, sans liste', () => {
    const done: DocumentsFolderChange = { folder: '/partage/B', status: 'reachable', message: null, notInBackups: 0, copied: 1, alreadyThere: 0, missing: 0 };
    const html = renderToStaticMarkup(createElement(ChangeDone, { done }));
    expect(html).toContain('Réglage enregistré : 1 fichier copié');
    expect(html).not.toContain('<ul>');
  });
});
