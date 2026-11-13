/**
 * AUD-5 : pendant qu'une désactivation, une désinstallation, une installation ou une création d'extension est en cours,
 * « Annuler » est inactif (sinon la fenêtre se ferme alors que l'opération aboutit quand même : la personne croit avoir annulé).
 */
import { describe, expect, it } from 'vitest';
import createDialog from '../../src/renderer/features/extensions/CreateDialog.tsx?raw';
import extensionsPage from '../../src/renderer/features/extensions/ExtensionsPage.tsx?raw';
import installDialog from '../../src/renderer/features/extensions/InstallDialog.tsx?raw';

describe('AUD-5 : « Annuler » inactif pendant l’opération', () => {
  it.each([
    ['ExtensionsPage (désactiver, désinstaller)', extensionsPage],
    ['InstallDialog', installDialog],
    ['CreateDialog', createDialog],
  ])('%s', (_nom, source) => {
    const boutons = source.match(/<Button[^>]*>\s*Annuler\s*<\/Button>/g) ?? [];
    expect(boutons.length).toBeGreaterThan(0);
    for (const b of boutons) expect(b).toContain('disabled={busy}');
  });
});
