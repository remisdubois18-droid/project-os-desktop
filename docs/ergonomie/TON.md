# Guide du ton — textes de l'interface

- Chantier U — Ergonomie, version 2, 2026-10-05 (corrections MC69-UA-17).
- Statut : **règles d'écriture appliquées par U dans ses fichiers** (décision R-50 Q6 du propriétaire : « Vouvoiement,
  phrases courtes, exemples neutres »). Pour les écrans des autres chantiers, ces règles sont transmises par la
  coordination ; chaque responsable les applique dans ses fichiers.
- Vocabulaire : `GLOSSAIRE.md`.

## 1. Règles

1. **Vouvoiement** partout : « Choisissez une méthode », jamais « Choisis ».
2. **Phrases courtes** : une idée par phrase ; 20 mots au plus, de préférence 12. Deux lignes d'explication au plus à
   l'écran ; le reste dans un bloc repliable « En savoir plus » ou « Comment est-ce calculé ? ».
3. **Dire quoi faire** : un état vide propose la prochaine action (« Commencez par ajouter une action. »).
4. **Exemples neutres** : « Projet de démonstration », « Alex Durand », « Service informatique ». Aucun nom
   d'organisation réelle, aucune règle propre à une organisation (la méthodologie Exempleville reste un pack facultatif).
5. **Aucun identifiant technique à l'écran** : ni `builtin.*`, ni code de lot (« FMT-1 », « C3 »), ni « chantier X »,
   ni numéro de décision (« R-31 »), ni nom de trait (« trait « milestone » »). Ils vont dans un bloc replié
   « Détails techniques » ou dans Aide › État de vérification (R-50 Q4).
6. **États de vérification** : à l'écran, un badge court là où la fonction s'active (R-26), avec **trois états
   distincts, jamais confondus** : « Conçu » (rien n'est fonctionnel), « Testé sur serveur simulé », « Non vérifié sous
   Windows » ; le détail (recette, conditions) dans Aide › État de vérification. Rien de « conçu » n'est affiché comme
   fonctionnel.
7. **Pluriels accordés** : « 1 élément », « 3 éléments », « aucun élément » ; jamais « élément(s) ». Fonction unique
   `plural()` de `src/renderer/components/text.ts`.
8. **Un mot par notion** (glossaire). Un même bouton garde le même mot partout.
9. **Boutons** : verbe à l'infinitif + objet (« Enregistrer les modifications », « Planifier une réunion ») ; création :
   « Nouveau … » / « Nouvelle … » pour les nouveaux libellés de U. Les libellés venus des **méthodes figées**
   (« Enregistrer la décision », « Registre des réunions », vues) ne sont **jamais** renommés par l'interface : une
   nouvelle version de méthode relève de la coordination.
10. **Un seul bouton principal** (bleu) par zone d'écran.
11. **Erreurs** : dire ce qui s'est passé, puis quoi faire (« Le fichier est introuvable. Vérifiez qu'il n'a pas été
    déplacé. ») ; garder les messages du noyau tels quels quand ils sont déjà clairs.
12. **Irréversible** : le dire avant (« Cette action est définitive. »), jamais seulement après.
13. **Typographie française** : guillemets « », espace insécable avant « : ; ! ? » si l'outil le permet, apostrophe
    typographique ’ dans les textes nouveaux (l'apostrophe droite reste acceptée dans le code existant).
14. **Dates** : « 5 octobre 2026 » ou « 05/10/2026 » ; heures « 14 h 30 » en texte libre, « 14:30 » dans les tableaux.

## 2. Exemples

| À éviter | Préférer |
|---|---|
| « 0 élément(s) » | « Aucun élément » |
| « Méthode Méthode simple v1.3.0 » | « Méthode simple » partout ; la version n'apparaît qu'aux endroits où elle sert : fiche du projet (« Méthode : Méthode simple, version 1.3.0 »), migration, Méthodes |
| « Non applicable : la méthode ne définit ni phases ni type de jalon (trait « milestone »). » | « Sans objet : la méthode n'a pas de jalons. » |
| « testé sur serveur simulé ; recette (non faite) » au milieu du texte | badge « Testé sur serveur simulé » là où la fonction s'active, et le détail (recette, conditions) dans Aide › État de vérification (règle 6 : trois états distincts, MC71-UC-14) |
| « Enregistrer » à côté de « Enregistrer la décision » | « Enregistrer les modifications » à côté de « Enregistrer la décision » |
| « Échéance dépassée » sans marque | « En retard » (texte, couleur et mot, jamais la couleur seule) |

## 3. Contrôle

- Relecture des écrans de U à chaque lot (captures avant et après dans `docs/ergonomie/`).
- Un essai unitaire de U (`tests/unit-web/ux-*.test.ts`) vérifie la fonction `plural()` et l'absence de « (s) » dans
  les textes que U a repris.
