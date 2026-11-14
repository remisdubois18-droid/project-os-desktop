# W4-7-CONTROLES-ECRAN — Contrôles d’écran des parcours de la vague 3 rendus exigeants

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w4-7-controles-ecran`.

Points pris : voir `docs/DECISIONS.md` D-222 et `docs/chantiers/revue-2026-11-13-g47-vague3.md` (colonne « Lot »).

## Fichiers attribués

`tests/e2e/helpers/w3-1-ecran.ts`, `tests/e2e/w3-6-aide.ts`, `tests/e2e/w3-3-reunion-assistee.spec.ts`, `tests/e2e/w3-6-*.spec.ts` ; et `tests/e2e/w3-1-parcours-sans-ia.spec.ts` sauf les blocs « Demande 1 » (W4-6) et « Demande 2 » (W4-1) ; aucun fichier de `src`.

## Journal

Essais purs (sans Electron) : `tests/e2e/w3-6-controles-ecran.spec.ts` (fichier neuf du lot, 21 essais), qui appelle `entorseDeTexte` (helper W3-1) et `entorsesDeTexte` (aide W3-6), extraites des contrôles pour être essayées sur des textes fabriqués.

| Point | Constat | Preuve rouge / mutation | Commits |
|---|---|---|---|
| 1 | `essais-e2e-123-1` : règle « identifiant » (UUID, `agenda.<identifiant>.notes`) ajoutée | essai rouge `identifiants` (2 rouges avant correctif) ; le commit rouge précède le correctif | 02247f3, 422af16 |
| 2 | `essais-e2e-123-2` : toutes les occurrences examinées ; une tolérance n’excuse que le mot entier qu’elle désigne (même si elle est écrite sans ancre) | essais rouges « occurrence tolérée n’excuse pas les suivantes », « mot entier » | idem |
| 3 | `essais-e2e-123-3` : `a_faire`, `a_instruire`, `currentPhase`, `methodKey`, `projectId`… vus. La bosse doit être un mot technique (Key, Id, Phase, Kind, Type, Status, State, Ref, At, By, Date, Name, Url, Count, Rev, Index) : une règle « une bosse quelconque » donnait un faux positif réel sur l’écran (« lettresRenommerOuvrir », libellés de boutons collés par `innerText`), constaté puis couvert par un essai | essais rouges (6 clés brutes) ; faux positif français constaté sur « Réunion préparée » puis essayé | idem + 5470b39 |
| 4 | `essais-e2e-456-8` : aide W3-6 en classes Unicode (`\p{L}`, drapeau `u`, lookarounds), `[object` sans `\b`, codes en majuscules (VAULT_LOCKED, NOT_FOUND, FORBIDDEN) | 4 essais rouges avant correctif | commits « W4-7 : … aide W3-6 » |
| 5 | `journal-4` + `essais-e2e-123-10` : tolérance `/produced_by/` retirée (écran Journal et détails) | **pas de rouge possible** : défaut dormant (le Journal dit « issu de la réunion », `src` inchangé) ; nettoyage seulement. Sa sémantique « première occurrence » est le seul danger (point 2). | 5470b39 |
| 6 | `essais-e2e-123-5` : témoin sous Camille (« Sortir des archives » visible, aucune note) puis, sous Lou Lecture (rôle du décor), attente de la note « Vous n’avez pas le droit de sortir le projet des archives. » (elle n’apparaît qu’une fois les droits lus) ; commentaire disant que les boutons « + » tiennent au statut archivé ; « Rouvrir » gardé (jamais offert sur archivé) | essai vert sur le produit ; mutation non jouée (il faudrait modifier `src`) | 5470b39 |
| 7 | `essais-e2e-123-4` : Sam « Non renseignée », « Tenue » refusée, texte exact du service lu, écran contrôlé, puis qualification et « Tenue » acceptée | **mutation constatée** : message du service passé en anglais (`src/core/meetings/closure.ts`, annulée) → essai rouge ligne 406 | 5470b39 |
| 8 | `essais-e2e-123-7` : `test.skip` déplacé dans le seul premier essai (faux moteur) ; l’essai D2 se joue aussi en application empaquetée | non jouable ici (pas d’application empaquetée) ; lecture du code | 5470b39 |
| 9 | `essais-e2e-456-7` : `data-remote-test="échec"` exigé ; « adresse fermée » jouée (WebDAV `http://127.0.0.1:1/…`, échec en français, pas de ECONN) | **mutation constatée** : `failNext` retiré → rouge ligne 45 | 5470b39 |
| 10 | `essais-e2e-456-11` : réfutation partielle du réfutateur confirmée (l’extension fabriquée apporte « Suivi léger » par défaut) : méthode proposée (assistant) et désactivation jouées (assistant sans la méthode après), avant la désinstallation | vert ; mutation non jouée (il faudrait casser `src`) | 5470b39 |

Tolérances explicites ajoutées, parce que le contrôle durci a révélé des défauts du produit hors lot (jamais une catégorie entière) :
- Détail du Journal, ligne « Identifiant de l’élément : … · Événement … » : ignorée par son sélecteur (`.history-audit-detail-body > p.muted.small:last-child`), détail technique voulu à confirmer par le propriétaire (W3-4 Demande D3).
- Détail du Journal, `agenda.<identifiant>.notes` : tolérance du mot exact, lot W4-1 (Journal lisible).
- Tolérances de valeurs du détail du Journal (`status`, `closed`, `archived`, `a_faire`, `a_instruire`, `currentPhase`…) : conservées, devenues réellement actives (elles ne servaient à rien avant le point 3), pour la Demande 2 de W3-1 (lot W4-1) ; tolérance `builtin.` de « Méthodes » conservée (colonne Clé).
- Ajout : `expect(n > 0)` avant la lecture des détails du Journal.

## Demandes

- **À ORCH** : `tests/e2e/helpers/w3-4-controles.ts` (lot W4-3) a les mêmes trous de mots (`\w`, `(s)`, apostrophe devant lettre accentuée) : même correction à y faire (la fonction `entorsesDeTexte` de l’aide W3-6 en donne le modèle).
- **À ORCH / W4-1** : les identifiants dans le détail du Journal (ligne « Identifiant de l’élément » ; champ `agenda.<identifiant>.notes`) restent visibles : le propriétaire tranche D3, W4-1 retire `agenda.<id>.notes` ; ils pourront alors retirer ces deux tolérances.
- **À ORCH** : `docs/chantiers/W3-1-PARCOURS-SANS-IA.md`, Demande 2 : « (produced_by) » est corrigé (W3-3), la fiche W3-1 n’est pas dans mon lot.

## Restitution

UC : aucun UC neuf ; durcissement de gardes de non-régression (parcours W3-1, W3-3, W3-6).
Fichiers modifiés : `tests/e2e/helpers/w3-1-ecran.ts`, `tests/e2e/w3-6-aide.ts`, `tests/e2e/w3-1-parcours-sans-ia.spec.ts` (hors blocs Demandes 1 et 2), `tests/e2e/w3-3-reunion-assistee.spec.ts`, `tests/e2e/w3-6-connecteurs-reseau.spec.ts`, `tests/e2e/w3-6-extensions.spec.ts`, fichier neuf `tests/e2e/w3-6-controles-ecran.spec.ts` ; aucun fichier de `src`.
Vérifications : voir « Résultats » ci-dessous. Limites : rien n’est vu par une personne ni sous Windows ; points 6, 8 et 10 sans mutation constatée (raison dans le tableau) ; point 5 sans rouge possible.

### Résultats
Sur la tête `0518e03` (Linux, conteneur sans Windows, rien vu par une personne) :
- `npm run typecheck` : 0.
- `npx vitest run` : 15 651 passés, 19 échoués, 147 ignorés. Les 19 échecs sont tous dans les fichiers connus faute d’outils : `documents-one`, `formats-pieces` (intégration et unité), `formats-matrix`, `one-wasm-*`.
- `node scripts/build.mjs` puis `node scripts/run-e2e.mjs` complet : 632 passés, 5 échoués, 12 ignorés, 1 non joué (42,6 min). Échecs : `documents-one` et `f1b-signature-fichier` (connus) ; `fin-b1-cout-references`, `sauvegarde-programmee`, `w3-4-a2-restauration-refus` : fichiers que je ne touche pas, **instables sous charge** — rejoués seuls deux fois : une fois 2 passés et 1 échoué (délai de clic de 30 s dépassé), la seconde fois 3 passés. Non attribués à ce lot (aucun `src`, aucun de ces essais modifiés) mais je ne prouve pas leur cause : point ouvert pour ORCH.
- Les 8 essais de mon lot (W3-1 ×3 + 2 « Demande » ignorés par `test.fixme`, W3-3 ×2, W3-6 réseau ×2, extensions ×1) et les 21 essais purs passent.
