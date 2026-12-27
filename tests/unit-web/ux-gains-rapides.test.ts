/**
 * Chantier U, U1 (gains rapides R1, R8, R9, R10, R11) : fonctions de l'interface sans rendu dynamique.
 * - R10 : une seule `plural()` pour l'interface ;
 * - R1 : retard repris de la règle du noyau (`computeCockpit`), jamais recalculé ;
 * - R9 : erreurs conservées, au plus trois notifications passagères ;
 * - R8 : menu rendu fermé, bouton annoncé comme menu ;
 * - aide d'un champ reliée au champ (MC73-P-2) ; encart de module sans libellé : jamais sa clé (MC73-UB-8) ;
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { simpleMethod } from '../../src/core/methods/builtin';
import { MenuButton } from '../../src/renderer/components/Menu';
import { FormField } from '../../src/renderer/components/ui';
import { moduleCardLabel } from '../../src/renderer/features/projects/CockpitView';
import { OverdueTag, overdueIds } from '../../src/renderer/components/overdue';
import { plural } from '../../src/renderer/components/text';
import { addToast, MAX_SHOWN_ERRORS, ToastList, type Toast } from '../../src/renderer/components/toast';

let n = 0;
function item(typeKey: string, state: string | null, fields: Item['fields'] = {}, extra: Partial<Item> = {}): Item {
  n++;
  return {
    id: `id-${n}`,
    projectId: 'p',
    typeKey,
    ref: `X-${n}`,
    title: `${typeKey} ${n}`,
    state,
    fields,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: null,
    phase: null,
    ...extra,
  };
}

describe('plural (R10)', () => {
  it('accorde selon le nombre et accepte un texte pour zéro', () => {
    expect(plural(1, 'élément', 'éléments')).toBe('1 élément');
    expect(plural(3, 'élément', 'éléments')).toBe('3 éléments');
    expect(plural(0, 'élément', 'éléments')).toBe('0 élément');
    expect(plural(0, 'élément', 'éléments', 'Aucun élément')).toBe('Aucun élément');
  });
});

describe('retard visible (R1)', () => {
  const today = '2026-10-10';
  const items = [
    item('action', 'a_faire', { echeance: '2026-10-05' }), // en retard
    item('action', 'en_cours', { echeance: '2026-10-12' }),
    item('action', 'terminee', { echeance: '2026-10-01' }), // terminée : pas en retard
    item('action', 'annulee', { echeance: '2026-09-01' }),
    item('action', 'a_faire', { echeance: '2026-09-30' }, { deletedAt: '2026-10-02' }),
  ];

  it('reprend exactement la liste « en retard » du noyau', () => {
    const fromCore = computeCockpit(simpleMethod, items, today).overdue.map((e) => e.id);
    expect([...overdueIds(simpleMethod, items, today)]).toEqual(fromCore);
    expect(fromCore).toEqual([items[0]!.id]);
  });

  it('la pastille écrit le mot, pas seulement une couleur', () => {
    const html = renderToStaticMarkup(createElement(OverdueTag));
    expect(html).toContain('En retard');
    expect(html).toContain('data-overdue="true"');
  });
});

describe('notifications (R9)', () => {
  const t = (id: number, tone: Toast['tone']): Toast => ({ id, tone, title: `n${id}` });

  it('un succès remplace le précédent (NOV-20)', () => {
    let all: Toast[] = [];
    for (let i = 1; i <= 5; i++) all = addToast(all, t(i, 'success'));
    expect(all.map((x) => x.id)).toEqual([5]);
  });

  it('deux annonces du même geste se lisent dans une seule notification ; aucune n’est perdue', () => {
    const at = (id: number, ms: number): Toast => ({ ...t(id, 'success'), at: ms });
    const both = addToast(addToast([], at(1, 0)), at(2, 200));
    expect(both).toEqual([{ id: 2, tone: 'success', title: 'n1', lines: ['n2'], at: 0 }]);
    expect(addToast(both, at(3, 5000)).map((x) => x.title)).toEqual(['n3']);
  });

  it('ce qui propose « Annuler » n’est jamais remplacé par la suite ; trois au plus', () => {
    const gesture = (id: number): Toast => ({ ...t(id, 'success'), actions: [{ label: 'Annuler', run: () => {} }] });
    let all = addToast(addToast([], gesture(1)), t(2, 'success'));
    all = addToast(all, t(3, 'success'));
    expect(all.map((x) => x.id)).toEqual([1, 3]);
    all = addToast(all, gesture(4));
    expect(all.map((x) => x.id)).toEqual([1, 3, 4]); // les deux « Annuler » restent offerts
    expect([5, 6].reduce((l, id) => addToast(l, gesture(id)), all).map((x) => x.id)).toEqual([3, 4, 5, 6]);
  });

  it('dans un même groupe, la dernière annonce remplace la précédente, geste compris (D-605)', () => {
    const moved = (id: number): Toast => ({ ...t(id, 'success'), group: 'deplacement', actions: [{ label: 'Annuler', run: () => {} }] });
    const other: Toast = { ...t(9, 'success'), actions: [{ label: 'Annuler', run: () => {} }] };
    expect(addToast(addToast(addToast([], other), moved(1)), moved(2)).map((x) => x.id)).toEqual([9, 2]);
  });

  it('ne retire jamais une erreur', () => {
    let all: Toast[] = [t(1, 'error'), t(2, 'error')];
    for (let i = 3; i <= 8; i++) all = addToast(all, t(i, 'info'));
    expect(all.filter((x) => x.tone === 'error').map((x) => x.id)).toEqual([1, 2]);
    expect(all.filter((x) => x.tone !== 'error')).toHaveLength(1);
  });
});

describe('affichage des notifications (R9, MC69-U-7)', () => {
  const t = (id: number, tone: Toast['tone']): Toast => ({ id, tone, title: `notification ${id}` });
  const render = (toasts: Toast[]) => renderToStaticMarkup(createElement(ToastList, { toasts, onClose: () => {}, onClear: () => {} }));

  it('une seule notification : ni « Tout fermer » ni compteur', () => {
    const html = render([t(1, 'success')]);
    expect(html).toContain('notification 1');
    expect(html).not.toContain('Tout fermer');
    expect(html).not.toContain('toasts-more');
  });

  it('erreurs au-delà de la limite : les plus récentes affichées, les autres comptées, « Tout fermer »', () => {
    const errors = Array.from({ length: MAX_SHOWN_ERRORS + 2 }, (_, i) => t(i + 1, 'error'));
    const html = render(errors);
    expect(html).toContain('Tout fermer');
    expect(html).toContain('2 erreurs plus anciennes, non affichées');
    expect(html).not.toContain('notification 1<');
    expect(html).not.toContain('notification 2<');
    expect(html).toContain(`notification ${MAX_SHOWN_ERRORS + 2}`);
    expect(html.match(/role="alert"/g)).toHaveLength(MAX_SHOWN_ERRORS);
  });
});

describe('menu déroulant (R8)', () => {
  it('rendu fermé, bouton annoncé comme menu, avec un texte visible', () => {
    const html = renderToStaticMarkup(
      createElement(MenuButton, { label: 'Autre élément… ▾', ariaLabel: 'Créer un autre type d’élément', entries: [{ key: 'a', label: 'A', onSelect: () => {} }] }),
    );
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Autre élément…');
    expect(html).not.toContain('role="menu"');
  });
});

describe('champ de formulaire et libellés', () => {
  it('relie l’aide, puis l’erreur, au champ ; garde la description de l’appelant', () => {
    const field = (props: { hint?: string; error?: string; describedBy?: string }) =>
      renderToStaticMarkup(
        createElement(FormField, {
          label: 'Adresse',
          htmlFor: 'adresse',
          hint: props.hint,
          error: props.error,
          children: createElement('input', { id: 'adresse', 'aria-describedby': props.describedBy }),
        }),
      );
    const withHint = field({ hint: 'Exemple : point.example' });
    expect(withHint).toMatch(/<input id="adresse"[^>]*aria-describedby="adresse-hint"[^>]*aria-labelledby="adresse-label"\/>[\s\S]*id="adresse-hint"/);
    // Erreur affichée : l'aide reste associée (`aria-describedby`), seulement masquée visuellement (UI-01).
    const withError = field({ hint: 'Aide', error: 'Adresse invalide.' });
    expect(withError).toContain('aria-describedby="adresse-error adresse-hint"');
    expect(withError).toContain('id="adresse-hint" hidden=""');
    expect(withError).toContain('aria-invalid="true"');
    expect(field({ hint: 'Aide', describedBy: 'autre' })).toContain('aria-describedby="autre adresse-hint"');
    expect(field({})).not.toContain('aria-describedby');
  });

  it('encart de module sans libellé connu : libellé neutre, jamais la clé', () => {
    expect(moduleCardLabel('risks')).toBe('Risques principaux');
    expect(moduleCardLabel('module-inconnu')).toBe('Encart d’un module');
  });
});

describe('parcours-6 — une suite de gestes rapides ne s’entasse pas dans une notification', () => {
  const avis = (id: number, title: string, at: number): Toast => ({ id, tone: 'success', title, at });
  it('la même phrase n’est jamais répétée', () => {
    const shown = [avis(1, 'Enregistré', 0), avis(2, 'Caché', 100), avis(3, 'Créé', 200), avis(4, 'Caché', 300)].reduce(addToast, [] as Toast[]);
    expect(shown).toMatchObject([{ title: 'Enregistré', lines: ['Caché', 'Créé'] }]);
  });
  it('la seconde part de la première annonce', () => {
    const shown = [avis(1, 'Enregistré', 0), avis(2, 'Caché', 900), avis(3, 'Créé', 1500)].reduce(addToast, [] as Toast[]);
    expect(shown.map((t) => t.title)).toEqual(['Créé']);
  });
});
