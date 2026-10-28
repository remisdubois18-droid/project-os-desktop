# Glossaire des écrans des modèles de documents et de la génération

- Chantier B2-MODELES-CHAMPS (UC-23, UC-24, UC-25), 2026-10-28. Fichier **séparé** de `GLOSSAIRE.md` : `tests/unit-web/a1-glossaire.test.ts` lit ce dernier depuis le titre « Mots remplacés à l'écran » jusqu'à sa fin et exige quatre colonnes ; une table ajoutée après ce titre le ferait échouer.
- Statut : **proposé** (les adoptions d'ORCH du 2026-10-28 reprennent les choix de forme de la fiche ; le propriétaire n'a pas relu les mots). Un changement de mot est une ligne de `src/renderer/features/documents/mots-modeles.ts`.
- Portée : les écrans des modèles de documents (`TemplatesPage`, `TemplateView`, `AssociationFields`, `TemplateFileActions`, `FieldControlsPanel`) et la fenêtre « Générer un document » (`GenerateDialog`, `GenerationFields`), et les sections du guide qui les décrivent. **Restent avec les anciens mots** (limite écrite à la fiche) : la colonne « Emplacement », « emplacement(s) rempli(s) » et « Correspondances à revoir dans le modèle » de `DocumentView.tsx`, les messages de validation de `sources.ts` et du service, le texte de journal, `extensions/plan.ts`, `content-review.tsx`.
- Mots non remplacés, décidés : « publier / publiée / non publiée » (même mot que le compte rendu de réunion : un mot pour une notion) ; « bibliothèque générique » (mot du glossaire de U) ; le menu « Donnée pour « … » ».

## Mots remplacés à l’écran

| Mot remplacé | Mot à l’écran | Où | Statut |
|---|---|---|---|
| emplacement | champ à remplir | « Champs à remplir (version 1) », « 8 champs à remplir détectés » | proposé |
| correspondance | lien | « Enregistrer les liens », « Tous les champs sont reliés à des données de la méthode « Nom » (version 1.0.0). » | proposé |
| rattachement, association, associer, dissocier | méthode | « Sans méthode », « Choisir la méthode », « Retirer la méthode », « Même méthode (les liens sont repris) » | proposé |
| Studio | Méthodes | « Régler ces champs dans Méthodes » | validé (A1) |
| trait « document » | usage « document » | message d'un type de document absent | validé (A1) |
| libellés des sources | — | « Données d’exemple » | proposé |

## Phrases

- Publier : « Publier rend cette version utilisable pour générer des documents ; ses liens avec les données ne changent plus. »
- La méthode, jamais sa clé : « …avec la méthode « Nom de la méthode » (version 1.0.0). »
- Accord du nombre : toujours `plural` (`src/renderer/components/text.ts`), jamais « (s) ».
