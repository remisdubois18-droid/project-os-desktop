# AUD-8 — Audit avant diffusion : coque et interface commune

**Statut :** actif. **Décision :** D-216. **Branche :** `claude/aud-8-interface` (depuis la tête `1404b236`).

## Étape 0 — Périmètre

Fichiers que ce lot peut corriger : `src/renderer/shell/**`, `src/renderer/components/**` (hors `permissions.ts` et
`pilot-rights.tsx`), `src/renderer/App.tsx`, `main.tsx`, `public.tsx`, `index.html`, `public.html`, `styles.css`,
`src/renderer/api/**`, `features/registry.ts`, `features/types.ts`, `src/backend/modules/ui/**`, `src/core/ui/**`,
`src/renderer/features/packs/**`, `src/core/journal/**`, essais `tests/**/aud-8-*`.

Hors périmètre : grille des droits, équipe complète (SD), connecteurs par familles (CF) — en pause (propriétaire, 2026-11-12) ;
méthodes fournies figées ; fichiers des autres lots AUD (un défaut chez eux = Demande).

## Parcours à éprouver

1. Accueil et ouverture d’un espace (écran d’accueil, ouverture, reprise d’un verrou).
2. Navigation et menus (personnaliser, modèle de menu d’équipe).
3. Tableau de bord personnel (ordre, masquage, mise à jour de méthode).
4. Composants communs (champs, choix d’une personne, menus, messages éphémères, garde de sortie sans enregistrer,
   visionneuse, export du projet, restaurer depuis la fiche).
5. Bibliothèque des méthodes.
6. Libellés du Journal.
7. Clavier seul (Tab, Entrée, Échap, focus visible et rendu), petite fenêtre 1366 × 768 sans défilement horizontal,
   textes d’erreur communs.

## Angles (D-216)

(1) lecture du code et cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos ou
archivé, compte en lecture, coffre verrouillé, espace rouvert, relance) ; (2) essais existants et mutations ;
(3) parcours à l’écran en e2e (Electron réel) ; (4) incohérences de mots, erreurs muettes, refus seulement à l’écran,
données perdues. Arrêt : deux passes de suite sans nouveauté.

## Journal

| N° | Défaut | Preuve | Essai | Commit | Mutation |
|----|--------|--------|-------|--------|----------|

## Demandes

(aucune pour l’instant)

## Restitution

(à compléter en fin de lot)
