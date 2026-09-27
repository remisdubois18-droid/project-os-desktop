# Écarts — besoins non encore couverts

Principe directeur : « l'outil ne doit pas être une limite pour l'utilisateur ». Un écart consigne un besoin que la
technique actuelle ne couvre pas encore, et le travail à faire. Il ne réduit jamais le cas d'usage. Un écart se ferme
par un commit et une vérification, jamais par une redéfinition du besoin. Tenu par la coordination ; état au
2026-09-27T01:50Z. Un écart qui a un responsable a sa ligne au registre des responsabilités
(`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`), avec le même responsable.

| ID | Besoin | État actuel | Travail à faire | Dépend de | Responsable |
|---|---|---|---|---|---|
| EC-01 | Installateur vérifié sous Windows | Construit dans le Cloud (0.2.0), jamais exécuté sous Windows | Recette `docs/VERIFICATION_WINDOWS.md` sur votre poste | R-10 | propriétaire, puis coordination |
| EC-02 | Documents ouverts et modifiés dans Word | Vérifié sous Linux par relecture du fichier ; Word jamais ouvert | Étapes 8 à 15 de la recette | R-10 | propriétaire |
| EC-03 | Droits, comptes et rôles (UC-36) | Un utilisateur par espace, nom saisi pour l'historique | Comptes et rôles locaux, puis rattachement des ressources et des capacités | R-03 | non attribué |
| EC-04 | Audio et transcription (UC-30 audio, UC-31) | Comptes rendus saisis à la main | Enregistrement, consentement, conservation, transcription | R-04 | non attribué |
| EC-05 | Formats documentaires autres que DOCX | DOCX seulement | Adaptateurs `DocumentFormatAdapter` (ODT…), vérifiés dans l'outil réel | R-02 | non attribué |
| EC-06 | Modèles génériques, anonymes et sans rattachement ; aucun retrait automatique (UC-23, UC-24) | Modèle rattaché obligatoirement à une méthode et à un type ; pas de copie ; métadonnées du fichier conservées | Contrat, persistance, interface et tests | R-16 (confirmée) | chantier D |
| EC-07 | Import d'un projet déjà commencé (UC-06) | En cours : CSV et XLSX sur la branche H | Intégration après compte rendu final | — | chantier H |
| EC-08 | Extensions, fournisseurs, connecteurs, IA facultative (UC-38 à UC-41) | Non commencé | Chantiers à définir, sans dépendance obligatoire | — | non attribué |
| EC-09 | Niveau de risque visible dans les vues génériques | Visible seulement dans l'onglet « Risques » | Colonne « calculée par module » dans le contrat des vues, ou champ calculé | E-6 | coordination |
| EC-10 | Sections de la fiche projet | Sections disponibles pour les types d'objet seulement | `projectForm` dans le contrat de méthode | D-B1 | coordination |
| EC-11 | Transition propre à certains types d'un workflow partagé | Acceptée, signalée par la simulation | `TransitionDef.typeKeys` (additif) | D-B3 | coordination |
| EC-12 | Risques, budget et documents dans les méthodes fournies | Exemples applicables explicitement, non validés | Selon vos échelles et cycles | R-06, R-07 | propriétaire |
| EC-13 | Tableaux de bord configurables | Tableau de bord fixe, complété par des encarts de modules | Configuration par méthode ou par utilisateur | — | non attribué |
| EC-14 | Trace d'une dépendance dans l'historique du projet amont | Visible dans l'onglet « Dépendances » du projet amont ; création **et suppression** tracées dans le projet aval avec `toProjectId` (F-9, 2026-09-27) ; pas d'événement miroir (REP-20260927-0150-F-9) | Si le besoin est confirmé : liens entrants affichés en lecture seule dans l'historique du projet amont (`history.list` avec `includeIncomingLinks`), sans stockage en double | F-6, F-9 | coordination |
| EC-15 | Blocs de modules contrôlés hors du Studio | Contrôlés seulement dans l'écran de publication du Studio | Crochet de validation à la publication et à l'import | G-1 | coordination |
| EC-16 | Signal « version à examiner » hors du module Documents | Signal dans l'onglet et la fiche du document | Vues génériques et tableau de bord | D-Q7 | coordination |
| EC-17 | Travail à plusieurs sur un même espace, synchronisation (UC-42) | Hors V1 | Conception sans serveur obligatoire | R-03 | non attribué |
| EC-18 | Installateur signé, mises à jour | Non signé, mise à jour manuelle | Certificat et canal de diffusion | R-05 | propriétaire |
| EC-19 | Portefeuille sur de gros espaces | Mesurée par F sous Linux (banc `tests/integration/portfolio-perf.test.ts`, `PORTFOLIO_BENCH=1`, jusqu'à 60 projets × 500 objets ; note de décision de la fiche F § 4) ; correction du 2026-09-27 : l'écart disait « non mesurée » ; seuil retenu (REP-20260927-0150-F-11) : optimiser quand `portfolio.overview` dépasse 200 ms en médiane sur des données réelles | Refaire la mesure dans Electron puis sous Windows ; pistes de F dans l'ordre proposé, seulement au seuil | F-11 | coordination |
| EC-20 | Messages neutres de l'utilitaire ZIP | Messages de « sauvegarde », reformulés par le module Documents | Paramètre de libellé ; à revoir avec l'import XLSX | D-6, H | coordination |
| EC-21 | Onglet d'un module visible dès que le projet a des données de ce module | L'onglet dépend seulement de la méthode (ex. documents d'un type qui a perdu le trait `document`) | Indicateur « le module a des données pour ce projet » dans le `ProjectContext` | D-8 | coordination |
| EC-22 | Migration : type qui perd un trait alors que des objets l'utilisent | Non signalé (un type supprimé l'est) | Signalement dans le plan de migration, sans blocage | D-9 | coordination |
| EC-23 | Continuité des versions d'un modèle publié qui change d'association | Copie proposée (choix provisoire) | Nouvelle version du modèle avec une autre association, documents gardant leur version | D-Q14 | à décider plus tard |
| EC-24 | Espace sur un lecteur réseau : usage sûr | Verrou consultatif ; aucun avertissement sur un chemin réseau ; formulation « une seule personne à la fois » adoptée (REP-20260927-0150-A-6) | Reprise guidée du verrou d'un autre poste (poste, date, confirmation explicite, trace), avertissement à l'ouverture d'un espace sur un chemin réseau | A-6, R-03 (le travail à plusieurs reste une décision du propriétaire) | coordination |
| EC-25 | Ouverture après mise à jour d'un gros espace | Sauvegarde de sécurité à mémoire bornée mais synchrone, sans progression | Crochet `beforeMigrate` asynchrone et écran de progression « Sauvegarde de sécurité avant mise à jour… » | A-9 | coordination |
| EC-26 | Capacité relue dans une autre unité | `finance_capacities` ne mémorise ni l'unité ni la période : si une nouvelle version de méthode change « j / semaine » en « h / mois », la capacité est relue sans avertissement | Nouvelle migration `finance.0002` (unité et période mémorisées, reprises de la méthode du projet pour les capacités existantes) ; capacité ignorée et signalée si elles ne correspondent plus | E-8 (la source de vérité reste R-12) | coordination |
| EC-27 | Dates prévues des jalons dans les références | Les références (UC-19) capturent les objets, pas les dates prévues des jalons de phase | Capturer les dates prévues dans une référence et les comparer | F-10 | coordination |
| EC-28 | Export lisible complet | L'export JSON contient méthodes, projets, objets, liens, propositions, historique et inventaire des fichiers ; l'état des phases, les décisions de jalon, les dates prévues, les références et les données des modules (réunions, documents, capacités, lots d'import) n'y figurent que par l'historique | Section de chaque module dans l'export (crochet de module), phases, jalons et références du noyau | F-10, D-02 | coordination |
