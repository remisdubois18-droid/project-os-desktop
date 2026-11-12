# Publier

[Retour au sommaire du Studio](README.md)

**À quoi ça sert** : rendre une version utilisable par les projets ; une version publiée ne se modifie plus.

## Étapes

1. Cliquez sur **Enregistrer le brouillon**, puis lisez la zone **Validation de la méthode** : chaque ligne est **Bloquant** ou **À vérifier**.
2. Pour un problème, cliquez sur le bouton de sa ligne (par exemple **Aller à l’étape** ou **Aller au document**) et corrigez-le.
3. Cliquez sur **Publier…** (le bouton est absent sans le droit de publier : demandez à un administrateur).
4. Lisez la fenêtre : elle dit que la publication est irréversible et que les projets existants restent sur leur version.
5. Si un rappel le propose, cliquez sur **Essayer d’abord**. Écrivez au besoin la **Note de version (facultatif)**.
6. Cliquez sur **Publier définitivement la version 1.0.0** (« … malgré 5 points à vérifier » s’il en reste).

## Capture

![Fenêtre de publication, ancien écran (le bouton affiche aujourd’hui « malgré … » s’il reste des points à vérifier)](../images/studio2-04-impact.webp)

## Si ça ne marche pas

> « Corrigez le problème bloquant avant de publier. » : le bouton est grisé ; **Voir le problème** mène à l’élément.
> **Brouillon modifié ailleurs** : choisissez **Garder la mienne**, **Prendre l’autre version**, **Copier la mienne dans un nouveau brouillon** ou **Décider plus tard**.

## Où c’est prouvé

- `tests/e2e/sm30-recette-principale.spec.ts` : étapes 8, 9 et 13 (bloquant corrigé, publication « malgré … points à vérifier »).
- `tests/e2e/sm17-documents-attendus.spec.ts` : publication de la version 1.0.0.

État : Vérifié sous Linux. Windows non vérifié ; rien vu par une personne.
