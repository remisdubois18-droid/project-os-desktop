/**
 * Revue d'écrans V11c, défaut 17 (UC-03) : restauration sur un poste neuf, dossier des documents introuvable. L'alerte
 * (« … injoignable … Rien n'a été créé ») était rendue sous le formulaire, sous la ligne de flottaison de la fenêtre à
 * 1280×800 : la capture montrait « Restaurer » actif et aucun message. L'alerte suit désormais le champ fautif, et
 * le bas de la fenêtre ne la répète pas.
 *
 * Rendu par `react-dom/server` (environnement `node`) ; le défilement jusqu'à l'alerte et la visibilité à 1280×800 se
 * constatent par `docs/revue/captures-v11/scripts/pilote-40-dossier.ts` (capture `uc03-03-dossier-introuvable`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DocumentsFolderField, showsAlertAtBottom } from '../../src/renderer/features/backup/RestoreBackupDialog';

const error = { message: 'Le dossier des documents est injoignable. Rien n’a été créé.' } as never;
const field = (e: unknown) => renderToStaticMarkup(createElement(DocumentsFolderField, { id: 'docs', value: '/absent', busy: false, error: e as never, onChange: () => undefined, onChoose: () => undefined }));

describe('V11c (17) — alerte du dossier des documents à la restauration', () => {
  it('l’alerte suit immédiatement le champ du dossier, dans le même bloc', () => {
    const html = field(error);
    const input = html.indexOf('<input id="docs"');
    const alert = html.indexOf('role="alert"');
    expect(input).toBeGreaterThan(-1);
    expect(alert).toBeGreaterThan(input);
    expect(html).toContain('Rien n’a été créé');
    expect(html.slice(input, alert)).not.toContain('<label');
  });

  it('sans erreur : aucune alerte', () => {
    expect(field(null)).not.toContain('role="alert"');
  });

  it('une erreur déjà montrée au champ n’est pas répétée en bas de la fenêtre', () => {
    expect(showsAlertAtBottom(true)).toBe(false);
    expect(showsAlertAtBottom(false)).toBe(true);
  });
});
