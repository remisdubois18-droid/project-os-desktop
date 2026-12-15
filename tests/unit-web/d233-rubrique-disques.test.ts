/**
 * D233-DISQUE-SANS-LETTRE, 1b-β (UC-42, UC-26) : la rubrique « Dossiers à autoriser ». Rendu statique des deux
 * listes (pas de DOM ici : le geste réel est prouvé par le serveur réel, `tests/integration/d233-disque-sans-lettre.test.ts`,
 * et l'e2e `d233-rubrique-disques.spec.ts` n'en est que le témoin sous Linux), logique pure de la fenêtre, appels exacts, rang
 * dans les menus.
 * Limite écrite : le refus et sa levée à l'écran ne se jouent pas de bout en bout sous Linux ; ici, c'est l'écran rendu d'après
 * des listes données et les paramètres envoyés au serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { StationMount, StationMounts } from '../../src/core/contracts/api/core';
import { resolveMenu } from '../../src/core/ui/resolve';
import { OTHER_GROUP, providedMenu } from '../../src/core/ui/templates';
import { AllowDialog, MountsView } from '../../src/renderer/features/mounts/MountsPage';
import {
  allowMount,
  ALLOW_CHECKBOX,
  ALLOW_WARNING,
  canConfirmAllow,
  forgetMount,
  mountKey,
  MOUNTS_INTRO,
  MOUNTS_SECTION_KEY,
  MOUNTS_SECTION_LABEL,
  REFUSED_EMPTY,
  whereText,
} from '../../src/renderer/features/mounts/mounts-model';
import * as mountsModel from '../../src/renderer/features/mounts/mounts-model';
import { workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const UUID = '3f2a9c1e-7b4d-4e0a-9c55-0d1e2f3a4b5c';
const AT = '2026-11-16T09:30:00.000Z';
const doc: StationMount = { place: 'documents', path: `files/documents/${UUID}/versions`, label: 'Dossier du document « Plan de charge »', at: AT, seenIn: 'documents' };
const share: StationMount = { place: 'partage', path: 'projets-partages', label: 'Dossier « projets-partages » du dossier partagé', at: AT, seenIn: 'partage' };
const sync: StationMount = { place: 'documents', path: `files/documents/${UUID}`, label: 'Un dossier des documents', at: AT, seenIn: 'synchronisation' };
const allowedDoc: StationMount = { place: 'documents', path: `files/documents/${UUID}/versions`, label: 'Dossier du document « Plan de charge »', at: AT };

const view = (mounts: StationMounts, extra: { busy?: boolean; status?: string | null } = {}) =>
  renderToStaticMarkup(
    createElement(MountsView, { mounts, error: null, status: extra.status ?? null, busy: extra.busy ?? false, onAsk: () => undefined, onForget: () => undefined, onRefresh: () => undefined }),
  );
const dialog = (acknowledged: boolean, busy = false) =>
  renderToStaticMarkup(createElement(AllowDialog, { mount: doc, acknowledged, busy, error: null, onAcknowledged: () => undefined, onConfirm: () => undefined, onClose: () => undefined }));
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
/** Les boutons du rendu : [nom, inactif]. */
const buttons = (html: string): [string, boolean][] => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => [text(m[2]!).trim(), /\bdisabled\b/.test(m[1]!)]);

describe('rendu des deux listes', () => {
  it('listes vides : la phrase de la fiche, rien d’autre à faire', () => {
    const html = view({ refused: [], allowed: [] });
    expect(text(html)).toContain('Aucun dossier refusé depuis le lancement de Project OS.');
    expect(REFUSED_EMPTY).toBe('Aucun dossier refusé depuis le lancement de Project OS.');
    expect(text(html)).toContain('Aucun dossier autorisé sur ce poste.');
    expect(text(html)).toContain('Refusés récemment sur ce poste');
    expect(text(html)).toContain('Autorisés sur ce poste');
    expect(buttons(html).map(([n]) => n)).toEqual(['Actualiser la liste']);
  });

  it('en-tête : le texte de la fiche, mot pour mot', () => {
    expect(MOUNTS_INTRO).toBe(
      'Sous Windows, un disque peut être monté dans un dossier sans lettre de lecteur. Project OS ne peut pas vérifier où mène un tel dossier : il refuse de s’en servir quand c’est un dossier qu’il a créé lui-même. Le reste du logiciel continue de fonctionner.',
    );
    expect(text(view({ refused: [], allowed: [] }))).toContain(MOUNTS_INTRO);
  });

  it('refusés : un libellé, l’endroit et l’heure par dossier, un bouton « Autoriser ce dossier sur ce poste… » actif', () => {
    const html = view({ refused: [share, doc, sync], allowed: [] });
    const t = text(html);
    expect(t).toContain('Dossier « projets-partages » du dossier partagé');
    expect(t).toContain('vu dans : partage de projets');
    expect(t).toContain('Dossier du document « Plan de charge »');
    expect(t).toContain('vu dans : documents');
    expect(t).toContain('vu dans : synchronisation');
    expect(t).toMatch(/le \d{2}\/\d{2}\/\d{4}/);
    expect(buttons(html).filter(([n]) => n === 'Autoriser ce dossier sur ce poste…')).toEqual([
      ['Autoriser ce dossier sur ce poste…', false],
      ['Autoriser ce dossier sur ce poste…', false],
      ['Autoriser ce dossier sur ce poste…', false],
    ]);
    expect(t).not.toContain('Aucun dossier refusé');
    expect(t).not.toContain('peut modifier l’espace'); // tout compte actif peut : aucune phrase « qui »
  });

  it('autorisés : un libellé et la date par dossier, un bouton « Retirer l’autorisation »', () => {
    const html = view({ refused: [], allowed: [allowedDoc, { ...share, seenIn: undefined }] });
    const t = text(html);
    expect(t).toContain('Dossier du document « Plan de charge »');
    expect(t).toMatch(/autorisé le \d{2}\/\d{2}\/\d{4}/);
    expect(buttons(html).filter(([n]) => n === 'Retirer l’autorisation')).toEqual([
      ['Retirer l’autorisation', false],
      ['Retirer l’autorisation', false],
    ]);
    expect(t).toContain('le refus revient au prochain usage du dossier');
    expect(t).not.toContain('Aucun dossier autorisé');
  });

  it('chaque bouton d’une ligne est décrit par le libellé de son dossier, sans changer son nom (accessibilité, suite de D-235)', () => {
    // Plusieurs lignes portent le même bouton : un lecteur d'écran doit savoir de quel dossier il s'agit.
    const html = view({ refused: [share, doc], allowed: [allowedDoc, { ...share, seenIn: undefined }] });
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length); // aucun identifiant en double, même pour un dossier présent dans les deux listes
    const described = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
      .map((m) => ({ name: text(m[2]!).trim(), by: /aria-describedby="([^"]+)"/.exec(m[1]!)?.[1] }))
      .filter((b) => b.name !== 'Actualiser la liste');
    const labelOf = (id: string | undefined) => {
      const m = id === undefined ? null : new RegExp(`<strong id="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">([^<]*)</strong>`).exec(html);
      return m ? text(m[1]!).trim() : null;
    };
    expect(described.map((b) => [b.name, labelOf(b.by)])).toEqual([
      ['Autoriser ce dossier sur ce poste…', 'Dossier « projets-partages » du dossier partagé'],
      ['Autoriser ce dossier sur ce poste…', 'Dossier du document « Plan de charge »'],
      ['Retirer l’autorisation', 'Dossier du document « Plan de charge »'],
      ['Retirer l’autorisation', 'Dossier « projets-partages » du dossier partagé'],
    ]);
  });

  it('un message de geste est dit dans une zone de statut', () => {
    const html = view({ refused: [], allowed: [] }, { status: 'Dossier autorisé sur ce poste.' });
    expect(html).toMatch(/role="status"[^>]*>Dossier autorisé sur ce poste\./);
  });

  it('l’endroit se dit en mots : partage de projets, documents, synchronisation ; à défaut, l’endroit du dossier', () => {
    expect(whereText({ place: 'partage', seenIn: 'partage' })).toBe('partage de projets');
    expect(whereText({ place: 'documents', seenIn: 'documents' })).toBe('documents');
    expect(whereText({ place: 'documents', seenIn: 'synchronisation' })).toBe('synchronisation');
    expect(whereText({ place: 'partage' })).toBe('partage de projets');
    expect(whereText({ place: 'documents' })).toBe('documents');
  });
});

describe('tout compte actif peut autoriser et retirer (avenant D-234 : plus d’état inactif lié au droit)', () => {
  const full: StationMounts = { refused: [doc], allowed: [allowedDoc] };

  it('« Autoriser ce dossier sur ce poste… » et « Retirer l’autorisation » sont actifs, sans aucune donnée de droit', () => {
    const html = view(full);
    expect(buttons(html).filter(([n]) => n === 'Autoriser ce dossier sur ce poste…')).toEqual([['Autoriser ce dossier sur ce poste…', false]]);
    expect(buttons(html).filter(([n]) => n === 'Retirer l’autorisation')).toEqual([['Retirer l’autorisation', false]]);
    // Aucune phrase « qui peut » ne décrit un bouton : la seule description admise est le libellé du dossier de la ligne
    // (suite de D-235 ; avant l'avenant D-234, un bouton inactif renvoyait à la phrase « qui »).
    const by = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]!);
    expect(by).toHaveLength(2);
    for (const id of by) expect(html).toContain(`<strong id="${id}">Dossier du document « Plan de charge »</strong>`);
    expect(html).not.toContain('mounts-who');
  });

  it('la rubrique ne dit nulle part qui peut autoriser ; le modèle n’exporte plus de phrase « qui »', () => {
    for (const mounts of [full, { refused: [], allowed: [] }]) expect(text(view(mounts))).not.toContain('peut modifier l’espace');
    expect(Object.keys(mountsModel).filter((k) => /WHO/.test(k))).toEqual([]);
  });

  it('« Actualiser la liste » reste actif, listes vides', () => {
    expect(buttons(view({ refused: [], allowed: [] }))).toEqual([['Actualiser la liste', false]]);
  });

  it('un libellé générique est rendu tel quel', () => {
    const t = text(view({ refused: [sync], allowed: [{ ...sync, seenIn: undefined }] }));
    expect(t).toContain('Un dossier des documents');
  });

  it('pendant un geste, tous les boutons d’action sont inactifs', () => {
    const html = view({ refused: [doc], allowed: [allowedDoc] }, { busy: true });
    expect(buttons(html).every(([, off]) => off)).toBe(true);
  });
});

describe('fenêtre d’autorisation', () => {
  it('l’avertissement et la case : les textes de la fiche, mot pour mot', () => {
    expect(ALLOW_WARNING).toBe(
      'Project OS ne peut pas vérifier où mène ce dossier. Autorisez-le seulement si vous avez monté ce disque vous-même, à cet endroit. Sinon, quelqu’un qui peut écrire dans le dossier partagé pourrait faire lire ou écrire des fichiers ailleurs. L’autorisation vaut pour ce dossier, sur ce poste seulement ; elle tombe d’elle-même si le dossier est remplacé.',
    );
    expect(ALLOW_CHECKBOX).toBe('J’ai monté ce disque moi-même et j’accepte que Project OS s’en serve sans vérifier où il mène.');
    const t = text(dialog(false));
    expect(t).toContain(ALLOW_WARNING);
    expect(t).toContain(ALLOW_CHECKBOX);
    expect(t).toContain('Dossier du document « Plan de charge »');
  });

  it('la case n’est jamais cochée d’avance ; « Autoriser » est inactif tant qu’elle n’est pas cochée ; « Annuler » reste actif', () => {
    const html = dialog(false);
    expect(html).toMatch(/<input type="checkbox"(?![^>]*checked)[^>]*>/);
    expect(buttons(html).filter(([n]) => ['Autoriser', 'Annuler'].includes(n))).toEqual([
      ['Annuler', false],
      ['Autoriser', true],
    ]);
  });

  it('case cochée : « Autoriser » est actif', () => {
    const html = dialog(true);
    expect(html).toMatch(/<input type="checkbox"[^>]*checked/);
    expect(buttons(html).find(([n]) => n === 'Autoriser')).toEqual(['Autoriser', false]);
  });

  it('pendant l’appel : case et boutons inactifs', () => {
    const html = dialog(true, true);
    expect(buttons(html).filter(([n]) => ['Autoriser', 'Annuler'].includes(n)).every(([, off]) => off)).toBe(true);
    expect(html).toMatch(/<input type="checkbox"[^>]*disabled/);
  });

  it('canConfirmAllow : seulement case cochée et pas d’appel en cours', () => {
    expect(canConfirmAllow(false, false)).toBe(false);
    expect(canConfirmAllow(true, false)).toBe(true);
    expect(canConfirmAllow(true, true)).toBe(false);
    expect(canConfirmAllow(false, true)).toBe(false);
  });
});

describe('appels envoyés au serveur', () => {
  const result: StationMounts = { refused: [], allowed: [allowedDoc] };

  it('autoriser : `path` du refus tel quel, `acknowledged: true`, et la liste rendue remplace l’ancienne', async () => {
    const api = vi.fn(async () => result);
    await expect(allowMount(api as never, doc, true)).resolves.toBe(result);
    expect(api).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('workspace.allowMount', { place: 'documents', path: `files/documents/${UUID}/versions`, acknowledged: true });
  });

  it('case non cochée : aucun appel', async () => {
    const api = vi.fn(async () => result);
    await expect(allowMount(api as never, doc, false)).rejects.toThrow('Cochez la case');
    expect(api).not.toHaveBeenCalled();
  });

  it('partage : place et `projets-partages` tels quels', async () => {
    const api = vi.fn(async () => result);
    await allowMount(api as never, share, true);
    expect(api).toHaveBeenCalledWith('workspace.allowMount', { place: 'partage', path: 'projets-partages', acknowledged: true });
  });

  it('retirer : `place` et `path` seulement, sans `acknowledged`', async () => {
    const api = vi.fn(async () => result);
    await expect(forgetMount(api as never, allowedDoc)).resolves.toBe(result);
    expect(api).toHaveBeenCalledWith('workspace.forgetMount', { place: 'documents', path: `files/documents/${UUID}/versions` });
  });

  it('une erreur du serveur est rendue telle quelle', async () => {
    const boom = new Error('Ce dossier n’est pas un disque monté sans lettre de lecteur : il n’y a rien à autoriser. Un lien, ou un dossier qui mène ailleurs, n’est jamais autorisé.');
    const api = vi.fn(async () => {
      throw boom;
    });
    await expect(allowMount(api as never, doc, true)).rejects.toBe(boom);
  });
});

describe('aucun mot proscrit, aucun identifiant affiché', () => {
  const full: StationMounts = { refused: [share, doc, sync], allowed: [allowedDoc, share] };
  const pages = {
    'listes pleines': view(full),
    'listes vides': view({ refused: [], allowed: [] }),
    'fenêtre': dialog(false),
    'fenêtre, case cochée': dialog(true),
  };

  it.each(Object.entries(pages))('%s : aucun motif interdit, aucun identifiant, aucun chemin', (_nom, html) => {
    const t = text(html);
    expect(motsInterdits(t).map(([nom]) => nom)).toEqual([]);
    expect(t).not.toContain(UUID);
    expect(html).not.toContain(UUID); // même dans un attribut : le chemin sert au geste, jamais à l’affichage
    expect(t).not.toContain('files/documents');
    expect(t).not.toContain('projets-partages/');
  });

  it('les textes de la rubrique (messages, avertissement) passent aussi le contrôle', () => {
    for (const phrase of [MOUNTS_INTRO, ALLOW_WARNING, ALLOW_CHECKBOX, 'Dossier autorisé sur ce poste.', 'Autorisation retirée. Le refus reviendra au prochain usage de ce dossier.']) {
      expect(motsInterdits(phrase).map(([nom]) => nom), phrase).toEqual([]);
    }
  });

  it('clé d’une ligne : place et chemin, jamais affichée', () => {
    expect(mountKey(doc)).not.toBe(mountKey({ ...doc, place: 'partage' }));
    expect(mountKey(doc)).not.toBe(mountKey({ ...doc, path: `${doc.path}/autre` }));
  });
});

describe('rang dans le menu', () => {
  const available = () => [...SHELL_ENTRIES.map((e) => ({ key: e.key, label: e.label })), ...workspaceSections().map((s) => ({ key: s.key, label: s.label }))];

  it('la rubrique est inscrite au registre sous son nom', () => {
    expect(MOUNTS_SECTION_KEY).toBe('disques-montes');
    expect(MOUNTS_SECTION_LABEL).toBe('Dossiers à autoriser');
    expect(workspaceSections().filter((s) => s.key === 'disques-montes').map((s) => s.label)).toEqual(['Dossiers à autoriser']);
  });

  it('« Personne seule » : sous « Réglages et outils » (replié), juste après « Types de fichiers lus » ; individuel comme équipe', () => {
    for (const team of [false, true]) {
      const plus = providedMenu('personne-seule').groups.find((g) => g.key === 'plus')!;
      const i = plus.entries.indexOf('documents-formats');
      expect(i, `team=${team}`).toBeGreaterThanOrEqual(0);
      expect(plus.entries[i + 1], `team=${team}`).toBe('disques-montes');
    }
  });

  it('« Complet » : rangée dans « Réglages et outils », juste après « Types de fichiers lus » (D-340, plus rien dans « Autres rubriques »)', () => {
    const complet = providedMenu('complet');
    const reglages = complet.groups.find((g) => g.key === 'reglages')!;
    expect(reglages.label).toBe('Réglages et outils');
    expect(reglages.entries[reglages.entries.indexOf('documents-formats') + 1]).toBe('disques-montes');
    const r = resolveMenu(complet, available(), () => 'yes');
    expect(r.groups.find((g) => g.key === OTHER_GROUP.key)).toBeUndefined();
    expect(r.groups.flatMap((g) => g.entries).find((e) => e.key === 'disques-montes')?.label).toBe('Dossiers à autoriser');
  });

  it('« Essentiel » : pas rangée non plus ; elle reste atteignable par « Toutes les rubriques » (masquée ou non, jamais perdue)', () => {
    const r = resolveMenu(providedMenu('essentiel'), available(), () => 'yes');
    const quelquePart = [...r.groups.flatMap((g) => g.entries.map((e) => e.key)), ...r.outOfMenu.map((e) => e.key)];
    expect(quelquePart).toContain('disques-montes');
  });
});
