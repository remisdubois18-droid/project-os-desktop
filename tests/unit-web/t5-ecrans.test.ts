/**
 * T5a, étape 2 (UC-16, UC-37) — la section « Réutiliser cette carte » de la fiche, rendu statique (modèle : `t4-ecrans.test.ts`) :
 * ses états (copier, à enregistrer d'abord, archivée, en cours, message de résultat) et son nom accessible. Le comportement (clic,
 * clavier, focus, rangement sous l'original) est prouvé par `tests/e2e/t5-copier-carte.spec.ts` et `t5-copie`. Aucun import d'un
 * `.tsx` dans un essai du projet node : ce fichier est du projet web. Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CardReuse, CardReuseView, type CardReuseViewProps } from '../../src/renderer/features/projects/CardReuse';

const base: CardReuseViewProps = { archived: false, hasSteps: false, dirty: false, busy: false, outcome: null, onCopy: () => undefined, onSave: () => undefined, onClose: () => undefined };
const html = (props: Partial<CardReuseViewProps> = {}) => renderToStaticMarkup(createElement(CardReuseView, { ...base, ...props }));

describe('section « Réutiliser cette carte »', () => {
  it('un titre, la phrase de ce qui est copié et des dates reprises, un bouton « Copier la carte » qui cite l’aide', () => {
    const out = html();
    expect(out).toContain('aria-labelledby="card-reuse-title"');
    expect(out).toContain('>Réutiliser cet élément<');
    expect(out).toContain('Copier l’élément reprend le titre, les champs saisis, les étiquettes, la contrainte de date et la date limite. Les listes à cocher suivent avec leur titre, cases décochées, sans responsable ni échéance.');
    expect(out).toContain('Les dates sont reprises : changez-les si besoin.');
    expect(out).toContain('>Copier l’élément<');
    expect(out).toContain('aria-describedby="card-reuse-help"');
    expect(out).not.toContain('Le nouvel élément commence au statut de départ.');
    expect(out).not.toContain('disabled');
  });
  it('un type à étapes dit en plus que la nouvelle carte commence au statut de départ', () => {
    expect(html({ hasSteps: true })).toContain('Le nouvel élément commence au statut de départ.');
  });
  it('modifications non enregistrées : bouton inactif, raison écrite et reliée au bouton', () => {
    const out = html({ dirty: true });
    expect(out).toContain('disabled');
    expect(out).toContain('aria-describedby="card-reuse-why"');
    expect(out).toContain('id="card-reuse-why"');
    expect(out).toContain('Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré.');
  });
  it('carte archivée : aucun bouton « Copier la carte », la phrase dit de la restaurer d’abord', () => {
    const out = html({ archived: true });
    expect(out).not.toContain('data-testid="card-reuse-copy"');
    expect(out).toContain('Cet élément est archivé : restaurez-le d’abord pour le copier.');
  });
  it('en cours : aria-busy et bouton inactif ; la région d’état existe toujours (annoncée), même vide', () => {
    const out = html({ busy: true });
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('data-testid="card-reuse-status"');
  });
  it('message « Élément copié : C-14 » avec « Ouvrir la copie » (nom accessible) et une fermeture au clavier', () => {
    const out = html({ outcome: { text: 'Élément copié : C-14', copyId: 'x', ref: 'C-14' }, onOpenCopy: () => undefined });
    expect(out).toContain('Élément copié : C-14');
    expect(out).toContain('>Ouvrir la copie<');
    expect(out).toContain('aria-label="Ouvrir l’élément copié C-14"');
    expect(out).toContain('aria-label="Fermer ce message"');
    // Sans fiche à ouvrir (hors d'une fiche), le bouton n'est pas proposé.
    expect(html({ outcome: { text: 'Élément copié : C-14', copyId: 'x', ref: 'C-14' } })).not.toContain('Ouvrir la copie');
    // Création refusée : aucun lien vers une carte qui n'existe pas.
    expect(html({ outcome: { text: 'L’élément n’a pas été copié : refus. Rien n’a été écrit.', copyId: null, ref: '' }, onOpenCopy: () => undefined })).not.toContain('Ouvrir la copie');
  });
  it('avant la lecture des droits et du projet, la section n’affiche rien (jamais un bouton qui serait retiré ensuite)', () => {
    const out = renderToStaticMarkup(
      createElement(CardReuse, { item: { id: 'i', ref: 'A-1', typeKey: 'action', title: 'T', deletedAt: null } as never, def: { objectTypes: [{ key: 'action', fields: [], traits: [] }], views: [] } as never, projectId: 'p', items: [], dirty: false }),
    );
    expect(out).toBe('');
  });
});
