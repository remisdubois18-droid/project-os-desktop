/**
 * W4-4 (D-222) — les confirmations de gestes sont la fenêtre de l'application, jamais la boîte du système (`window.confirm` :
 * titre, boutons et langue du système). Preuve par le code (chaque geste appelle `askConfirm` avec son titre et ses deux boutons
 * nommés par le geste, plus aucun `window.confirm`) et par le rendu de la fenêtre (rôle `dialog`, boutons en français, bouton
 * sûr au focus, bouton dangereux en style « danger »). Le comportement de bout en bout (refuser ne fait rien) est prouvé par
 * l'essai e2e `w4-4-confirmations`.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from '../../src/renderer/components/confirm-dialog';

// Lecture des sources (le projet web n'a pas les types de Node : import par nom variable, comme les autres essais).
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as {
  readFileSync(p: string, e: string): string;
  readdirSync(p: string): string[];
  statSync(p: string): { isDirectory(): boolean };
};
const RENDERER = decodeURIComponent(new URL('../../src/renderer', import.meta.url).pathname).replace(/\/$/, '');
const readFileSync = fs.readFileSync;
const src = (rel: string): string => readFileSync(`${RENDERER}/${rel}`, 'utf8');

function sources(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((n: string) => {
    const p = `${dir}/${n}`;
    return fs.statSync(p).isDirectory() ? sources(p) : /\.(tsx?|jsx?)$/.test(n) ? [p] : [];
  });
}

/** Un geste : son fichier, le titre de la fenêtre, le bouton du geste et le bouton qui ne fait rien. */
const GESTES: { geste: string; fichier: string; titre: string; confirmer: string; garder: string }[] = [
  { geste: 'revenir sur une migration', fichier: 'features/projects/MigrationPanel.tsx', titre: 'Annuler la migration ?', confirmer: 'Annuler la migration', garder: 'Garder' },
  { geste: 'supprimer un élément', fichier: 'features/projects/ItemEditor.tsx', titre: 'Supprimer cet élément ?', confirmer: 'Supprimer l’élément', garder: 'Garder l’élément' },
  { geste: 'quitter l’étape des éléments de départ', fichier: 'features/projects/NewProjectWizard.tsx', titre: 'Quitter sans créer les éléments de départ ?', confirmer: 'Quitter sans créer', garder: 'Rester ici' },
  { geste: 'changer de méthode à la création', fichier: 'features/projects/NewProjectWizard.tsx', titre: 'Changer de méthode ?', confirmer: 'Changer de méthode', garder: 'Garder la méthode' },
  { geste: 'réinscrire un poste', fichier: 'features/sync/SyncPage.tsx', titre: 'Réinscrire ce poste ?', confirmer: 'Réinscrire ce poste', garder: 'Ne pas réinscrire' },
  { geste: 'abandonner ou effacer un travail gardé', fichier: 'features/sync/RecoveryFolder.tsx', titre: 'Effacer ce travail gardé ?', confirmer: 'Effacer définitivement', garder: 'Garder' },
  { geste: 'effacer tout le travail gardé', fichier: 'features/sync/RecoveryFolder.tsx', titre: 'Effacer tout le travail gardé ?', confirmer: 'Tout effacer', garder: 'Garder' },
  { geste: 'démarrer le point', fichier: 'features/hosting/HostingPage.tsx', titre: 'Démarrer le point ?', confirmer: 'Démarrer le point', garder: 'Ne pas démarrer' },
  { geste: 'renouveler le jeton d’amorçage', fichier: 'features/hosting/HostingPage.tsx', titre: 'Remplacer le jeton d’amorçage ?', confirmer: 'Remplacer le jeton', garder: 'Garder l’ancien jeton' },
  { geste: 'oublier le point', fichier: 'features/hosting/HostingPage.tsx', titre: 'Oublier ce point ?', confirmer: 'Oublier ce point', garder: 'Garder ce point' },
  { geste: 'retirer la configuration d’un module', fichier: 'features/studio/ModulesEditor.tsx', titre: 'Retirer la configuration du module ?', confirmer: 'Retirer la configuration', garder: 'Garder la configuration' },
  { geste: 'retirer un type', fichier: 'features/studio/TypesEditor.tsx', titre: 'Retirer ce type ?', confirmer: 'Retirer ce type', garder: 'Garder ce type' },
  { geste: 'retirer des statuts', fichier: 'features/studio/WorkflowsEditor.tsx', titre: 'Retirer ces statuts ?', confirmer: 'Retirer ces statuts', garder: 'Garder ces statuts' },
  { geste: 'archiver un brouillon depuis le catalogue', fichier: 'features/studio/StudioPage.tsx', titre: 'Archiver ce brouillon ?', confirmer: 'Archiver le brouillon', garder: 'Garder le brouillon' },
  { geste: 'archiver un brouillon depuis l’essai', fichier: 'features/studio/TrialPanel.tsx', titre: 'Archiver ce brouillon ?', confirmer: 'Archiver le brouillon', garder: 'Garder le brouillon' },
  { geste: 'quitter l’éditeur par « Retour aux méthodes »', fichier: 'features/studio/DraftEditor.tsx', titre: 'Quitter l’éditeur sans enregistrer ?', confirmer: 'Quitter sans enregistrer', garder: 'Continuer à modifier' },
];

describe('W4-4 — chaque geste confirme dans la fenêtre de l’application', () => {
  for (const g of GESTES) {
    it(`${g.geste} : titre, bouton du geste et bouton « ${g.garder} » en français, par askConfirm`, () => {
      const code = src(g.fichier);
      expect(code, g.fichier).toMatch(/askConfirm\(/);
      for (const mot of [g.titre, g.confirmer, g.garder]) expect(code, `${g.fichier} : « ${mot} »`).toContain(`'${mot}'`);
    });
  }

  it('aucune boîte du système dans l’interface, sauf la garde de sortie de la navigation (contrat synchrone)', () => {
    // Deux gardes seulement répondent par une valeur immédiate à la navigation du cadre (`LeaveGuard = () => boolean`,
    // shell/navigation.tsx, hors lot) : la confirmation y reste native tant que ce contrat n'est pas asynchrone (Demande W4-4-D1).
    const tolerees = new Set(['components/leave-guard.ts', 'features/studio/DraftEditor.tsx']);
    const trouvees: string[] = [];
    for (const f of sources(RENDERER)) {
      const rel = f.slice(RENDERER.length + 1).replace(/\\/g, '/');
      const natives = (readFileSync(f, 'utf8').match(/window\.confirm\(/g) ?? []).length;
      if (natives > 0 && !tolerees.has(rel)) trouvees.push(`${rel} (${natives})`);
    }
    expect(trouvees).toEqual([]);
    // Chaque tolérance reste une seule ligne, justifiée par la garde synchrone.
    for (const rel of tolerees) expect((src(rel).match(/window\.confirm\(/g) ?? []).length, rel).toBe(1);
  });
});

describe('W4-4 — la fenêtre de confirmation', () => {
  const html = renderToStaticMarkup(
    ConfirmDialog({ request: { title: 'Annuler la migration ?', message: 'Revenir à la version 1 ?', confirmLabel: 'Annuler la migration', cancelLabel: 'Garder' }, onConfirm: () => undefined, onCancel: () => undefined }),
  );
  it('est un dialogue modal nommé par son titre, avec deux boutons en français', () => {
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('>Annuler la migration ?</h2>');
    expect(html).toMatch(/<button[^>]*btn-danger[^>]*>Annuler la migration<\/button>/);
    expect(html).toMatch(/<button[^>]*data-autofocus[^>]*>Garder<\/button>/);
    expect(html).not.toMatch(/\b(OK|Cancel)\b/);
  });
  it('un geste qui ne détruit rien (danger faux) n’a pas le style « danger »', () => {
    const doux = renderToStaticMarkup(ConfirmDialog({ request: { title: 'Démarrer le point ?', message: 'x', confirmLabel: 'Démarrer le point', cancelLabel: 'Ne pas démarrer', danger: false }, onConfirm: () => undefined, onCancel: () => undefined }));
    expect(doux).not.toContain('btn-danger');
  });
});
