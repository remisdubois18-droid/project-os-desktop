# Lot U1 — gains rapides (R-50 Q0) : captures avant et après

- Chantier U — Ergonomie, branche `claude/chantier-u-ergonomie`, 2026-10-05.
- **Avant** : captures de l'audit publié (`../2026-10-05-audit/captures/`, tête `5b3ee88`, Linux, xvfb, 1280 × 800).
- **Après** : `captures/u1-*.png`, produites par l'essai `tests/e2e/ux-gains-rapides.spec.ts` sur l'application
  construite (Linux, xvfb, police de substitution DejaVu Sans). **Non vérifié sous Windows.**
- Données fictives seulement (« Projet de démonstration », « Alex Durand »).

| Proposition | Constat de l'audit | Avant | Après | Ce qui change |
|---|---|---|---|---|
| R1 retard visible | 5 | `61-parcours-trois-actions-liste.png`, `62-parcours-kanban.png` | `u1-r1-liste.png`, `u1-r1-kanban.png`, `u1-r1-carte-projet.png` | pastille « En retard » dans la liste (à côté du statut), le Kanban, le planning ; mot « en retard » dans le calendrier ; « n éléments en retard » sur la carte du projet, seulement si le droit de lire le portefeuille est acquis (lecture sans trace, MC69-U-2). Règle : `computeCockpit` du noyau (liste, Kanban, planning, calendrier) et `portfolio.overview` (carte du projet) ; aucun calcul nouveau |
| R2 décision | 6 | `57-fiche-decision-champs-remplis.png` | `u1-r2-decision-saisie.png`, `u1-r2-decision-prise.png` | avec une saisie non enregistrée, le bouton de statut est actif : il enregistre, relit les conditions du noyau, puis change le statut, sans fermer la fiche ; les raisons restent affichées pendant la saisie, précédées de « Selon la version enregistrée : » (MC69-U-4) ; un compte sans droit d'enregistrer change le statut de la version enregistrée sans tentative refusée. Libellé « Enregistrer la décision » (méthode figée) inchangé |
| R3 réunion tenue | 11, 12 | `71-parcours-compte-rendu-publie.png`, `98-reunion-fiche-et-statut.png` | `u1-r3-proposer-tenue.png`, `u1-r3-fiche-participants.png` | après publication du compte rendu, « Marquer la réunion comme tenue » (transition ordinaire `items.transition`, mêmes conditions et même historique) ; commentaire exigé, refus ou plusieurs états terminés : renvoi à « Fiche et statut ». La fiche de la réunion **affiche** les participants de la tenue sans écrire le champ « Participants » |
| R4 nouveau projet | 15, 16 | `05-nouveau-projet-choix-methode.png` | `u1-r4-choix-methode.png`, `u1-r4-informations.png` | « Méthode simple » présélectionnée ; Description et champs de la fiche (Objectif, Responsable, dates) visibles ; « Paramètres avancés » ne garde que Code et Version |
| R6 portefeuille | 24 | `41-section-portefeuille.png` | (capture à refaire avec le lot Portefeuille, U5) | tableau des projets avant les synthèses ; règle de chaque synthèse repliée sous « Comment est-ce calculé ? » ; textes des règles inchangés (reformulation demandée à R, U-6) |
| R8 menu « ▾ » | 19 | `33-menu-autre-type-element.png` | (vérifié par l'essai, sans capture) | bouton « Autre… ▾ » ; fermeture par Échap (focus rendu au bouton), clic ailleurs ou choix ; flèches haut et bas ; nom accessible inchangé |
| R9 notifications | 14 | `71-parcours-compte-rendu-publie.png` | (essai unitaire) | erreurs conservées jusqu'à leur fermeture, trois affichées au plus (« n erreurs plus anciennes ») ; trois notifications passagères au plus ; « Tout fermer » |
| R10 lisibilité | 37, 38, 44, 45 | `11-projet-tableau-de-bord-vide.png` | `u1-r11-tableau-de-bord-vide.png` | « Méthode Méthode simple » → « Méthode : Méthode simple, version 1.3.0 » ; pluriels accordés dans les fichiers de U (fonction unique `plural()`) ; texte jamais sous 12 px dans `styles.css` ; contour de focus clair sur la barre sombre |
| R11 tableau de bord vide | 18 | `11-projet-tableau-de-bord-vide.png` | `u1-r11-tableau-de-bord-vide.png` | « Commencez par » : ajouter un élément du type d'action de la méthode, planifier une réunion, compléter la fiche du projet |
| R12 méthodes | 20 | (capture 86 de l'audit, non versionnée) | (vérifié par l'essai) | **corrigé après MC69-U-1** : le cadre de l'espace ne recharge jamais une rubrique (la saisie non enregistrée est gardée) ; il signale seulement un nouveau clic (`reselected`). Le retour au catalogue du Studio, avec sa confirmation, est demandé à la coordination (U-11) : **non fait** |

## Hors de ce lot (demandes au coordinateur)

- R5 (identifiants techniques chez K, L, M, N, O, coordination) : U-4.
- R6 (texte des règles, R) : U-6. R7 (accueil, P) : U-5.
- R4 règle partagée (`method-choices.ts`) : U-7. Copie de `plural()` de la coordination et du noyau : U-8.

## Limites

- Couleurs et tailles vérifiées à l'écran sous Linux seulement ; contraste du nouveau contour de focus (#9cc0ff sur
  #1d2533) calculé, non mesuré sous Windows.
- Les textes « (s) » venus du noyau (règles du budget, du portefeuille) ou des fichiers d'autres chantiers restent
  inchangés.
