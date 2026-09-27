# Registre des décisions — version 0.1

Ce registre évite de transformer une ancienne proposition en exigence confirmée. Les décisions ci-dessous proviennent des arbitrages exprimés dans la conversation ; les choix d'implémentation restent à instruire.

## Décisions de produit confirmées

| ID | Décision | Conséquence |
|---|---|---|
| D-01 | Véritable logiciel desktop utilisable sur un PC | Pas de serveur obligatoire au démarrage. |
| D-02 | Usage local autonome et données maîtrisées | Sauvegarde, export et restauration font partie du socle. |
| D-03 | Méthodologies fournies mais totalement personnalisables sur le plan métier | Studio pour données, formulaires, workflow, règles et modèles. |
| D-04 | Un seul espace pour tous les usages du projet | Une même action ou décision alimente plusieurs vues. |
| D-05 | Extensions, connecteurs et fournisseurs remplaçables | Le noyau expose des contrats stables. |
| D-06 | Composants open source privilégiés | Vérifier licences et intégrabilité avant sélection. |
| D-07 | IA facultative, de préférence locale lorsque possible | Le produit essentiel reste utilisable sans IA. |
| D-08 | Toute proposition IA qui modifie l'état officiel exige validation humaine | Source, auteur de validation et historique conservés. |
| D-09 | La méthodologie Exempleville est une configuration possible du produit | Aucune phase ou règle Exempleville codée en dur dans le noyau. |
| D-10 | Possibilité future de collaboration | Prévoir la séparation des responsabilités sans imposer un serveur en V1. *Révisée le 2026-09-27 par D-12 et D-13 : la collaboration fait partie de la version diffusée ; aucun hébergement n'est imposé.* |
| D-11 | Nouveau dépôt de conception pour Project OS | Le code de l'application actuelle n'est pas importé automatiquement. |
| D-12 | Version diffusée = application finie, avec droits d'équipe ; le pilote individuel n'est pas la cible (R-01, 2026-09-27) | Jalon de sortie revu (`DELIVERY_PLAN.md`) ; versions de travail non diffusées. |
| D-13 | Comptes et rôles ; un même espace depuis plusieurs ordinateurs ; hébergement au choix, local de l'équipe ou cloud, aucun obligatoire ; hors ligne conservé (R-03, 2026-09-27) | Conception `docs/conception/COLLABORATION.md` ; D-10 révisée : la collaboration fait partie de la version diffusée. |
| D-14 | Tous les formats des suites Microsoft et LibreOffice : importer, prévisualiser, générer, exporter ; pas d'édition directe ; aucun format couvert sans test (R-02, 2026-09-27) | Matrice `docs/conception/FORMATS.md`. |
| D-15 | Stack Electron, TypeScript, React, SQLite (R-08, 2026-09-27) | H-01 et H-02 deviennent des décisions ; ADR-0001 et ADR-0002 confirmés. |
| D-16 | Licence propriétaire du produit, aucune licence open source appliquée ; commercialisation ou distribution gratuite possibles (R-09, 2026-09-27) | Composants tiers à licences compatibles ; texte juridique avant diffusion. D-06 reste une règle de choix des composants. |
| D-17 | Audio et transcription engagés, fournisseur non figé (R-04) ; connecteurs par fichiers et vers des outils (R-18) ; assistants facultatifs, fournisseur au choix (R-19) ; extensions exécutant du code, isolées, permissions explicites (R-17) — 2026-09-27 | `docs/conception/FOURNISSEURS.md`, `docs/conception/EXTENSIONS_CODE.md`. |
| D-18 | Aucun seuil ni cycle imposé (R-06, R-07) ; dates de jalons facultatives, suggérables, tracées (R-11) ; capacités par projet et partagée indiquées (R-12) ; types de réunion génériques personnalisables (R-13) ; restauration comme copie, aucune purge automatique (R-14) ; packs d'utilisateurs sans appartenance obligatoire (R-15) — 2026-09-27 | Écarts EC-35 à EC-39. |

## Faits historiques utiles, sans portée universelle

- Dans la méthodologie Exempleville, le livrable autonome `Expression_Besoin` a été retiré et son contenu pertinent fusionné dans la Note de cadrage. Une ancienne référence à ce fichier ne rétablit pas le livrable.
- Les statuts documentaires historiques de l'application actuelle sont `Brouillon`, `À valider`, `Validé`, `Validé sous réserve`, `Refusé`. Ils ne deviennent pas des statuts universels du nouveau noyau.
- Les dossiers historiques `04_Lancement` et `06_REALISATION` appartiennent au corpus Exempleville. Leur nommage ne doit pas être changé au cours d'une éventuelle migration sans décision explicite.

## Pistes étudiées, non retenues comme décisions définitives

- SQLite pour la persistance locale. *Confirmé le 2026-09-27 (D-15).*
- Tauri, .NET, Electron ou autre framework desktop. *Electron confirmé le 2026-09-27 (D-15).*
- Bibliothèques précises pour Gantt, Office, audio, transcription ou IA.
- Format exact des packs de méthode, plugins et espaces de travail.
- Fournisseurs de modèles IA et leur mode de distribution.

## Hypothèses de travail adoptées pour avancer (non validées, 2026-09-26)

Pour construire la première tranche sans attendre, la coordination a retenu des hypothèses **réversibles**, prototypées
et documentées. Elles ne sont pas des décisions de l'utilisateur tant qu'elles ne figurent pas dans le tableau des
décisions confirmées ci-dessus.

| ID | Hypothèse | Référence | Réversibilité |
|---|---|---|---|
| H-01 | Stack Electron + TypeScript + React *(confirmée : D-15)* | ADR-0001 | Noyau et interface réutilisables ; backend Node à réécrire si Tauri, tout à réécrire si .NET |
| H-02 | SQLite intégré (`node:sqlite`), un dossier par espace *(SQLite confirmé : D-15 ; « un dossier par espace » à revoir avec la synchronisation, D-13)* | ADR-0002, ADR-0008 | Port `Db` : bascule `better-sqlite3` en un fichier |
| H-03 | Métamodèle : types configurables, traits, rôles, conditions déclaratives | ADR-0003 | Structurant : à valider avec le Studio (chantier B) |
| H-04 | API interne unique validée ; historique en ajout seul ; propositions validées par un humain | ADR-0004, ADR-0005 | Structurant, conforme à D-04, D-05, D-08 |
| H-05 | Installateur NSIS par utilisateur, non signé, sans mise à jour automatique *(nom provisoire et mises à jour manuelles confirmés, R-05 ; signature à préciser, R-24)* | ADR-0009 | Paramétrage de packaging |
| H-06 | Vérification Windows sur le poste de l'utilisateur (pas de GitHub Actions, confirmé le 2026-09-26) *(confirmée à nouveau, R-10)* | `VERIFICATION_WINDOWS.md` | Procédure |

Les méthodes fournies « simple », « par phases » et « vierge » sont des exemples génériques de produit, modifiables par
copie ; elles ne contiennent aucune règle Exempleville.

## Arbitrages à documenter avant la tranche concernée

Voir [Questions ouvertes](OPEN_QUESTIONS.md). Toute nouvelle décision doit préciser sa date, sa motivation, ses conséquences et les alternatives examinées. Une proposition technique n'est pas validée par sa simple présence dans ce dépôt.

