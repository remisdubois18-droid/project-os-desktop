# Revue adverse du diff de D-226 — correctifs de la recette Windows unique (2026-11-15)

Diff revu : arbre `integ-g48` sur `949d7f71`, 73 fichiers (sans la sonde temporaire de `src/main/main.ts`, jamais versée).
Méthode : quatre relecteurs indépendants (sécurité et correction du produit, affaiblissement des essais, aides e2e, flux et
cohérence), puis deux contradicteurs par constat chargés de le réfuter dans le code. Un constat est retenu s’il n’est pas
réfuté par les deux. Les correctifs sont d’ORCH, chacun rejoué (essai rouge d’abord quand c’est possible).

| # | Constat | Gravité | Réfuté | Traitement |
|---|---|---|---|---|
| 0, 12 | La sonde du trousseau (`POS_SONDE_TROUSSEAU`) est dans l’arbre de travail, sans garde « empaquetée » | bloquant | 0/2 | Prévu : sonde de diagnostic locale, retirée avant tout commit (`src/main/main.ts` identique à `949d7f71`, aucune trace dans `src`, `dist`, `tests`, `.github`) |
| 1 | Les essais du lien ne tuent pas les mutations du recoupement (taille, date, fermeture du descripteur) | mineur | 0/2 | Corrigé : 5 essais ajoutés (même taille autre date, autre taille même date, réécriture passagère, drapeau de la plate-forme, descripteurs) ; 6 mutations observées, toutes rouges |
| 2 | Le risque résiduel (même taille, même date) serait fermé par le numéro de nœud | mineur | 0/2 | Écrit en limite, à ratifier par le propriétaire (DECISIONS_OUVERTES, D-226, point 4) |
| 3 | `projectfile/list.ts` relève puis lit l’en-tête sans recoupement | mineur | 1/2 | Préexistant, non corrigé ici ; tranche proposée au propriétaire (point 5) |
| 4 | Le recoupement par chemin puis par descripteur peut refuser un fichier sain sur un partage réseau (cache des métadonnées) | mineur | 0/2 | Corrigé : avec `O_NOFOLLOW` (Linux, macOS) aucun recoupement par chemin (comportement d’avant) ; sans lui (Windows), second relevé avant le refus ; essais « réécriture passagère » et « drapeau de la plate-forme » |
| 5 | `code-defaut-rattrapage` sauté en entier en empaqueté alors qu’une seule étape dépend du coffre verrouillé | majeur | 0/2 | Corrigé : seule l’étape « coffre verrouillé » est sautée en empaqueté ; joué sous Linux, sous sonde et en empaqueté simulé |
| 6 | `a2` : parcours complet sauté sans LibreOffice | majeur | 1/2 | Corrigé : convention du même fichier (pages avec LibreOffice, aide sans lui) aux deux « Voir » du Word généré ; joué avec LibreOffice et sans (soffice factice) |
| 7 | `t5-choisir-cartes` : l’attente « le tableau ne déborde pas » devient relative | majeur | 1/2 | Gardé : à 1280×813 elle équivaut à l’ancienne ; à 1008×663 le tableau déborde avant le mode, ce qui n’est pas l’effet du mode |
| 8 | Sur un poste à coffre, `passerEnEquipe` passe par le pont : W3-1 ne prouve plus « tout à l’écran » sous Windows | majeur | 0/2 | Annotation au rapport de l’essai ; écrit dans D-226 et au propriétaire (point 6) |
| 9 | `extensions-panels-droit` : la dérogation insérée ne le rend pas jouable sous Windows (installation refusée avant) | mineur | 0/2 | Corrigé : saut par la règle du produit (`codeExtensionsDisabledMessage`), comme les autres essais d’extensions |
| 10 | `coffreUtilisable` ne suit pas la règle du produit en « risque accepté » | mineur | 2/2 | Réfuté |
| 11 | `dragColumn`, repli : le défilement vertical qui masquait l’en-tête est rétabli | mineur | 0/2 | Corrigé : seul le défilement horizontal est rétabli |
| 13 | `--reporter=line` efface le sort de chaque parcours | majeur | 0/2 | Corrigé : reporter `list` gardé, arrêt propre de Playwright à 140 min (`--global-timeout`) sous le plafond de 150 min |
| 14 | La demande de recette reste armée après l’exécution unique | majeur | 2/2 | Réfuté (un push qui ne la modifie pas ne lance rien) ; écrit dans D-226 : toute nouvelle exécution exige un nouvel accord et une nouvelle demande |
| 15 | `vitest_files` écarte une entrée invalide sans le dire et lance toute la suite | mineur | 0/2 | Corrigé : une entrée hors du motif refuse la demande |

Constat de la vérification complète trouvé en plus de la revue : `w3-5-equipe-deux-postes:301` lisait parfois la notification
« Point joint » d’une étape précédente au lieu du bilan de « Synchroniser maintenant » (course, observée sous sonde et fenêtre
1008×663) ; corrigé, rejoué trois fois vert sous ces conditions et une fois sous Linux.
