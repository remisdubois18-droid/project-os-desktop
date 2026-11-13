/**
 * CH-68 — tranche A « saisie fiable » : fonctions pures et rendu statique des parties vérifiables sans DOM actif.
 * UI-01 (aides et erreurs associées), UI-02 (diff effectif, cible de focus, confirmation composée), UI-03 (pile de
 * dialogues : le plus haut répond), UI-04 (déplacement entre onglets). Les parcours complets (piège de focus, Échap,
 * dialogue de sortie) sont couverts par `tests/e2e/ux-garde-sortie.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Expression, FieldDef } from '../../src/core/contracts/method';
import { FieldInput } from '../../src/renderer/components/FieldInput';
import { confirmLeaveGuards, dirtyGuards, fieldDiffers, fieldsDiffer, issueTargetId, LEAVE_FORM_MESSAGE, registerDirtyGuard } from '../../src/renderer/components/leave-guard';
import { ConfirmClose, FormField, Modal, nextTabKey, Tabs, TabGroups } from '../../src/renderer/components/ui';

// La confirmation de sortie est la fenêtre de l'application (W5-1) : remplacée ici par une réponse scriptée.
const askConfirm = vi.hoisted(() => vi.fn<(r: unknown) => Promise<boolean>>());
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm }));

const def = (over: Partial<FieldDef>): FieldDef => ({ key: 'k', label: 'Champ', type: 'text', ...over }) as FieldDef;
const formula: Expression = { value: 0 };

describe('UI-01 — champ saisi : aides et erreurs associées', () => {
  it('diffusion des identifiants : le groupe multi-valeurs est nommé par le libellé visible', () => {
    const html = renderToStaticMarkup(
      createElement(FormField, {
        label: 'Domaines',
        htmlFor: 'dom',
        hint: 'Plusieurs choix possibles.',
        children: createElement(FieldInput, {
          def: def({ key: 'dom', label: 'Domaines', type: 'multienum', options: [{ key: 'a', label: 'Alpha' }, { key: 'b', label: 'Bêta' }] }),
          id: 'dom',
          value: ['a'],
          onChange: () => {},
        }),
      }),
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('id="dom"');
    expect(html).toContain('aria-labelledby="dom-label"');
    expect(html).toContain('aria-describedby="dom-hint"');
    expect(html).toContain('id="dom-hint"');
    // Aucun identifiant inventé : pas de `dom-desc` fantôme, le nom du groupe pointe sur le libellé rendu.
    expect(html).not.toContain('dom-desc');
    expect(html).toContain('id="dom-label"');
  });

  it('sortie calculée : nommée et décrite comme les autres champs', () => {
    const html = renderToStaticMarkup(
      createElement(FormField, {
        label: 'Total',
        htmlFor: 'total',
        error: 'Valeur impossible.',
        children: createElement(FieldInput, { def: def({ key: 'total', label: 'Total', formula }), id: 'total', value: 3, onChange: () => {} }),
      }),
    );
    expect(html).toContain('<output');
    expect(html).toContain('aria-labelledby="total-label"');
    expect(html).toContain('aria-describedby="total-error"');
    expect(html).toContain('calculé');
  });

  it('pas de double identifiant : un seul libellé, une seule aide, une seule erreur', () => {
    const html = renderToStaticMarkup(
      createElement(FormField, {
        label: 'Nom',
        htmlFor: 'n1',
        hint: 'Court.',
        error: 'Requis.',
        children: createElement('input', { id: 'n1' }),
      }),
    );
    expect(html.match(/id="n1-label"/g)).toHaveLength(1);
    expect(html.match(/id="n1-hint"/g)).toHaveLength(1);
    expect(html.match(/id="n1-error"/g)).toHaveLength(1);
  });
});

describe('UI-02 — diff effectif et cible de focus', () => {
  const defs = [def({ key: 'a', type: 'number' }), def({ key: 'b' }), def({ key: 'calc', formula })];

  it('revenir aux valeurs initiales n’est plus une modification ; null et absent équivalent', () => {
    expect(fieldDiffers(undefined, undefined)).toBe(false);
    expect(fieldDiffers(undefined, null)).toBe(false);
    expect(fieldDiffers('x', 'x')).toBe(false);
    expect(fieldDiffers('x', 'y')).toBe(true);
    expect(fieldDiffers(undefined, '')).toBe(true);
    expect(fieldsDiffer(defs, { a: 1 }, { a: 1 })).toBe(false);
    expect(fieldsDiffer(defs, { a: 1 }, { a: 2 })).toBe(true);
  });

  it('un champ calculé seul n’est jamais une modification', () => {
    expect(fieldsDiffer(defs, { a: 1, calc: 2 }, { a: 1, calc: 4 })).toBe(false);
    expect(fieldsDiffer(defs, { a: 1 }, { a: 1, calc: 9 })).toBe(false);
    expect(fieldsDiffer(defs, { a: 1 }, { a: 1, b: 'x' })).toBe(true);
  });

  it('cible de focus : champ racine connu, champ `fields.<clé>`, rien sans correspondance', () => {
    expect(issueTargetId('title', { title: 'item-title' }, 'item-f-')).toBe('item-title');
    expect(issueTargetId('name', { name: 'np-name', code: 'np-code' }, 'np-f-')).toBe('np-name');
    expect(issueTargetId('code', { name: 'np-name', code: 'np-code' }, 'np-f-')).toBe('np-code');
    expect(issueTargetId('fields.echeance', { title: 'item-title' }, 'item-f-')).toBe('item-f-echeance');
    expect(issueTargetId('fields.code', { name: 'ps-name' }, 'ps-f-')).toBe('ps-f-code');
    expect(issueTargetId('autre', { title: 'item-title' }, 'item-f-')).toBeNull();
    expect(issueTargetId(undefined, { title: 'item-title' }, 'item-f-')).toBeNull();
  });
});

describe('UI-02 — confirmation composée des gardes', () => {
  afterEach(() => askConfirm.mockReset());

  it('aucune garde sale : départ direct, sans dialogue', async () => {
    expect(dirtyGuards()).toHaveLength(0);
    expect(await confirmLeaveGuards()).toBe(true);
  });

  it('une garde sale : une confirmation dans l’application ; propre puis sale : la composition voit les deux', async () => {
    askConfirm.mockResolvedValue(true);
    let clean = false;
    const releaseA = registerDirtyGuard({ dirty: () => clean });
    expect(dirtyGuards()).toHaveLength(0);
    expect(await confirmLeaveGuards()).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
    clean = true;
    const releaseB = registerDirtyGuard({ dirty: () => true });
    expect(dirtyGuards()).toHaveLength(2);
    expect(await confirmLeaveGuards()).toBe(true);
    expect(askConfirm).toHaveBeenCalledWith(expect.objectContaining({ message: LEAVE_FORM_MESSAGE }));
    // Refus : on reste.
    askConfirm.mockResolvedValue(false);
    expect(await confirmLeaveGuards()).toBe(false);
    releaseB();
    releaseA();
    expect(dirtyGuards()).toHaveLength(0);
  });
});

describe('UI-03 — dialogue de sortie et pile de dialogues', () => {
  it('« Continuer la saisie » désigné pour le focus ; « Abandonner » présent ; « Enregistrer » seulement si proposé', () => {
    const full = renderToStaticMarkup(
      createElement(ConfirmClose, { onContinue: () => {}, onDiscard: () => {}, onSave: () => {} }),
    );
    expect(full).toContain('Quitter sans enregistrer ?');
    expect(full).toContain('Continuer la saisie');
    expect(full).toContain('data-autofocus');
    expect(full).toContain('Abandonner les modifications');
    expect(full).toContain('Enregistrer et fermer');
    const withoutSave = renderToStaticMarkup(createElement(ConfirmClose, { onContinue: () => {}, onDiscard: () => {} }));
    expect(withoutSave).not.toContain('Enregistrer et fermer');
    expect(withoutSave).toContain('Abandonner les modifications');
  });

  it('dialogue modal : titre relié, croix nommée, pile gérée au montage', () => {
    const html = renderToStaticMarkup(
      createElement(Modal, { title: 'Fiche', onClose: () => {}, children: createElement('p', null, 'Corps') }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain('aria-label="Fermer"');
    expect(html).toContain('tabindex="-1"');
  });
});

describe('UI-04 — onglets au clavier', () => {
  const tabs = [
    { key: 'a' as const, label: 'Alpha' },
    { key: 'b' as const, label: 'Bêta' },
    { key: 'c' as const, label: 'Gamma' },
  ];

  it('nextTabKey : flèches bouclent, Début/Fin aux bornes, onglet disparu replie sur le premier', () => {
    const keys = ['a', 'b', 'c'] as const;
    expect(nextTabKey(keys, 'a', 'ArrowRight')).toBe('b');
    expect(nextTabKey(keys, 'c', 'ArrowRight')).toBe('a');
    expect(nextTabKey(keys, 'a', 'ArrowLeft')).toBe('c');
    expect(nextTabKey(keys, 'b', 'Home')).toBe('a');
    expect(nextTabKey(keys, 'a', 'End')).toBe('c');
    expect(nextTabKey(keys, null, 'ArrowRight')).toBe('a');
    expect(nextTabKey(keys, 'z' as 'a', 'ArrowRight')).toBe('a');
    expect(nextTabKey([], 'a' as never, 'ArrowRight')).toBeNull();
  });

  it('rôles et relations : un seul onglet dans la séquence Tab, panneau relié', () => {
    const html = renderToStaticMarkup(
      createElement(Tabs, {
        label: 'Vues',
        tabs,
        active: 'b',
        onChange: () => {},
        children: createElement('p', null, 'Panneau B'),
      }),
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Vues"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toContain('role="tabpanel"');
    // Onglet actif dans la séquence, les autres en -1 ; actif sélectionné, relié au panneau.
    expect(html).toMatch(/role="tab"[^>]*tabindex="-1"[^>]*aria-selected="false"[^>]*>Alpha/);
    expect(html).toMatch(/role="tab"[^>]*tabindex="0"[^>]*aria-selected="true"[^>]*aria-controls="[^"]*-panel"[^>]*>Bêta/);
    const panel = html.match(/<div role="tabpanel" id="([^"]+)" aria-labelledby="([^"]+)"/);
    expect(panel).not.toBeNull();
    expect(html).toContain(`aria-controls="${panel![1]}"`);
    expect(html).toContain(`id="${panel![2]}"`);
  });

  it('groupes : intitulés hors séquence (aria-hidden), onglets d’un seul tablist', () => {
    const html = renderToStaticMarkup(
      createElement(TabGroups, {
        label: 'Rubriques',
        groups: [
          { key: 'g1', label: 'Groupe un', tabs: tabs.slice(0, 2) },
          { key: 'g2', label: 'Groupe deux', tabs: tabs.slice(2) },
        ],
        active: 'a',
        onChange: () => {},
        children: createElement('p', null, 'Panneau'),
      }),
    );
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/class="tab-group-label" data-group="g1" aria-hidden="true"/);
    expect(html).toContain('Groupe un');
    expect(html).toContain('role="tabpanel"');
  });
});
