/**
 * W4-4 (D-222) — les confirmations de gestes sont la fenêtre de l'application, jamais la boîte du système (`window.confirm` :
 * titre, boutons et langue du système). Preuve par le code (chaque geste ouvre `askConfirm` ou `ConfirmDialog`, avec son titre et ses deux boutons
 * nommés par le geste, plus aucun `window.confirm`) et par le rendu de la fenêtre (rôle `dialog`, boutons en français, bouton
 * sûr au focus, bouton dangereux en style « danger »). Le comportement de bout en bout (refuser ne fait rien) est prouvé par
 * l'essai e2e `w4-4-confirmations`.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from '../../src/renderer/components/confirm-dialog';
import { LEAVE_TITLE } from '../../src/renderer/components/window-typing';

// Lecture des sources (le projet web n'a pas les types de Node : import par nom variable, comme les autres essais).
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as {
  readFileSync(p: string, e: string): string;
  readdirSync(p: string): string[];
  statSync(p: string): { isDirectory(): boolean };
};
// `fileURLToPath` (comme t12-sans-methode-cachee) : sous Windows, `pathname` d'une URL `file:` rend « /D:/… », qui n'est pas un chemin
// du système (lecteur, dossier partagé `\\serveur\…`, caractères encodés) ; sous Linux, même chaîne que `decodeURIComponent(pathname)`.
const nodeUrl = 'node:url';
const { fileURLToPath } = (await import(nodeUrl)) as { fileURLToPath(u: URL): string };
const RENDERER = fileURLToPath(new URL('../../src/renderer', import.meta.url)).replace(/[\\/]$/, '');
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
  { geste: 'revenir sur une migration', fichier: 'features/projects/MigrationPanel.tsx', titre: 'Annuler le changement de version ?', confirmer: 'Annuler le changement de version', garder: 'Garder' },
  { geste: 'supprimer un élément', fichier: 'features/projects/ItemEditor.tsx', titre: 'Supprimer cet élément ?', confirmer: 'Supprimer l’élément', garder: 'Garder l’élément' },
  { geste: 'quitter l’étape des éléments de départ', fichier: 'features/projects/NewProjectWizard.tsx', titre: 'Quitter sans créer les éléments de départ ?', confirmer: 'Quitter sans créer', garder: 'Rester ici' },
  { geste: 'changer de méthode à la création', fichier: 'features/projects/NewProjectWizard.tsx', titre: 'Changer de méthode ?', confirmer: 'Changer de méthode', garder: 'Garder la méthode' },
  { geste: 'retirer la configuration d’un module', fichier: 'features/studio/ModulesEditor.tsx', titre: 'Retirer la configuration du module ?', confirmer: 'Retirer la configuration', garder: 'Garder la configuration' },
  { geste: 'retirer un type', fichier: 'features/studio/TypesEditor.tsx', titre: 'Retirer ce type ?', confirmer: 'Retirer ce type', garder: 'Garder ce type' },
  { geste: 'retirer des statuts', fichier: 'features/studio/WorkflowsEditor.tsx', titre: 'Retirer ces statuts ?', confirmer: 'Retirer ces statuts', garder: 'Garder ces statuts' },
  { geste: 'archiver un brouillon depuis le catalogue', fichier: 'features/studio/StudioPage.tsx', titre: 'Archiver ce brouillon ?', confirmer: 'Archiver le brouillon', garder: 'Garder le brouillon' },
  { geste: 'archiver un brouillon depuis l’essai', fichier: 'features/studio/TrialPanel.tsx', titre: 'Archiver ce brouillon ?', confirmer: 'Archiver le brouillon', garder: 'Garder le brouillon' },
  // RCI-05 (audit du 21/12/2026) : « Retour aux méthodes » passe par le registre commun des saisies non enregistrées ; la fenêtre
  // est celle de `leave-guard.ts` (la même que pour tous les formulaires). Le passage de l'éditeur par ce registre : essai plus bas.
  { geste: 'quitter l’éditeur par « Retour aux méthodes »', fichier: 'components/leave-guard.ts', titre: 'Quitter sans enregistrer ?', confirmer: 'Quitter sans enregistrer', garder: 'Continuer la saisie' },
];

describe('W4-4 — chaque geste confirme dans la fenêtre de l’application', () => {
  for (const g of GESTES) {
    it(`${g.geste} : titre, bouton du geste et bouton « ${g.garder} » en français, dans la fenêtre commune`, () => {
      // Titre commun de la question de sortie : une seule constante, la fenêtre commune la reconnaît (`window-typing.ts`).
      const code = src(g.fichier).replace('title: LEAVE_TITLE', `title: '${LEAVE_TITLE}'`);
      expect(code, g.fichier).toMatch(/askConfirm\(|<ConfirmDialog /);
      for (const mot of [g.titre, g.confirmer, g.garder]) expect(code, `${g.fichier} : « ${mot} »`).toContain(`'${mot}'`);
    });
  }

  it('l’éditeur de méthode confirme sa sortie par le registre commun (useDirtyGuard, afterLeaveGuards), sans fenêtre propre', () => {
    const code = src('features/studio/DraftEditor.tsx');
    expect(code).toMatch(/useDirtyGuard\(\(\) => dirtyRef\.current\)/);
    expect(code).toMatch(/afterLeaveGuards\(\(\) => \{\s*copy\.drop\(\);\s*onBack\(\);/);
    expect(code).toMatch(/<Button onClick=\{back\}>Retour aux méthodes<\/Button>/);
    expect(code).not.toMatch(/askConfirm\(/);
    expect(code).not.toContain('Quitter l’éditeur sans enregistrer');
  });

  it('aucune boîte du système dans l’interface : zéro window.confirm (W5-1, gardes de sortie asynchrones)', () => {
    const trouvees: string[] = [];
    for (const f of sources(RENDERER)) {
      const rel = f.slice(RENDERER.length + 1).replace(/\\/g, '/');
      const natives = (readFileSync(f, 'utf8').match(/window\.confirm\(/g) ?? []).length;
      if (natives > 0) trouvees.push(`${rel} (${natives})`);
    }
    expect(trouvees).toEqual([]);
  });
});

describe('W4-4 — la fenêtre de confirmation', () => {
  const html = renderToStaticMarkup(
    ConfirmDialog({ request: { title: 'Annuler le changement de version ?', message: 'Revenir à la version 1 ?', confirmLabel: 'Annuler le changement de version', cancelLabel: 'Garder' }, onConfirm: () => undefined, onCancel: () => undefined }),
  );
  it('est un dialogue modal nommé par son titre, avec deux boutons en français', () => {
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('>Annuler le changement de version ?</h2>');
    expect(html).toMatch(/<button[^>]*btn-danger[^>]*>Annuler le changement de version<\/button>/);
    expect(html).toMatch(/<button[^>]*data-autofocus[^>]*>Garder<\/button>/);
    expect(html).not.toMatch(/\b(OK|Cancel)\b/);
  });
  it('un geste qui ne détruit rien (danger faux) n’a pas le style « danger »', () => {
    const doux = renderToStaticMarkup(ConfirmDialog({ request: { title: 'Démarrer le point ?', message: 'x', confirmLabel: 'Démarrer le point', cancelLabel: 'Ne pas démarrer', danger: false }, onConfirm: () => undefined, onCancel: () => undefined }));
    expect(doux).not.toContain('btn-danger');
  });
});
