# Captures du guide : état et marche à suivre

**État au 24 décembre 2026.** Les 108 captures ont été refaites d’un coup avec l’apparence « Frise », par les parcours
d’écran, sous Linux, puis ouvertes une par une par la coordination : écran et légende d’accord, noms d’exemple neutres, messages
de passage masqués. Une personne peut encore les relire ; un écart se signale avec le nom du fichier.

## Les refaire

```bash
npm ci
node scripts/build.mjs
node scripts/run-e2e.mjs <parcours> --trace off   # ceux qui prennent les images citées : chercher leur nom dans tests/e2e
CHROMIUM=<navigateur> node docs/guide/reduire-captures.mjs 900 0.5   # test-results/screens vers docs/guide/images (WebP)
node scripts/check-captures.mjs                   # format, dimensions, citations
node docs/guide/verifier-guide.mjs                # liens, images, états
```

Les trois images `d348-02-*` viennent de `d348-cinq-parties.spec.ts`, qui compose leur nom. `shot()` masque les messages de
passage ; `hideNotifications: false` les montre quand l’un d’eux est le sujet de l’image.

## Écrans du guide encore sans image

| Écran | Chapitre | À montrer |
|---|---|---|
| Console de séance | `09-reunions-enregistrements.md`, « Le point courant et le minuteur » | « Point n sur N », « Suivant : … », minuteur |
| Saisie d’un élément en séance | idem | La fenêtre ouverte depuis un point |
| Bandeau de clôture | idem, « Avant de tenir la réunion » | Les noms de ce qui reste à faire |
| Export d’une version de compte rendu | idem, « Exporter un compte rendu publié » | Choix du format |
| Assistant « Créer ma méthode » | `studio/01-creer-une-methode.md` | Page « Nom de la méthode » |
| Frise des étapes | `studio/02-ajouter-une-etape.md` | Une étape ouverte |
| Documents d’une étape | `studio/03-ajouter-un-document.md` | « Documents à fournir » |
| Règles de la méthode | `studio/04-creer-une-regle.md` | La ligne « En clair » |
| « Essayer ma méthode » | `studio/05-essayer-sa-methode.md` | Deux exemples |
