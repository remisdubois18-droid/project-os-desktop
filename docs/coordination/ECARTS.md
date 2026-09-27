# Écarts — besoins non encore couverts

Principe directeur : « l'outil ne doit pas être une limite pour l'utilisateur ». Un écart consigne un besoin que la
technique actuelle ne couvre pas encore, et le travail à faire. Il ne réduit jamais le cas d'usage. Un écart se ferme
par un commit et une vérification, jamais par une redéfinition du besoin. Tenu par la coordination ; état au
2026-09-27T00:20Z.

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
| EC-14 | Trace d'une dépendance dans l'historique du projet amont | Visible dans l'onglet « Dépendances » du projet amont | Événement miroir, ou liens entrants dans l'historique | F-6 | coordination |
| EC-15 | Blocs de modules contrôlés hors du Studio | Contrôlés seulement dans l'écran de publication du Studio | Crochet de validation à la publication et à l'import | G-1 | coordination |
| EC-16 | Signal « version à examiner » hors du module Documents | Signal dans l'onglet et la fiche du document | Vues génériques et tableau de bord | D-Q7 | coordination |
| EC-17 | Travail à plusieurs sur un même espace, synchronisation (UC-42) | Hors V1 | Conception sans serveur obligatoire | R-03 | non attribué |
| EC-18 | Installateur signé, mises à jour | Non signé, mise à jour manuelle | Certificat et canal de diffusion | R-05 | propriétaire |
| EC-19 | Portefeuille sur de gros espaces | Mesurée par F sous Linux (banc `tests/integration/portfolio-perf.test.ts`, `PORTFOLIO_BENCH=1`, jusqu'à 60 projets × 500 objets ; note de décision de la fiche F § 4) ; correction du 2026-09-27 : l'écart disait « non mesurée » | Refaire la mesure sous Windows et dans Electron ; n'optimiser qu'au seuil proposé par F | F-11 | coordination |
| EC-20 | Messages neutres de l'utilitaire ZIP | Messages de « sauvegarde », reformulés par le module Documents | Paramètre de libellé ; à revoir avec l'import XLSX | D-6, H | coordination |
| EC-21 | Onglet d'un module visible dès que le projet a des données de ce module | L'onglet dépend seulement de la méthode (ex. documents d'un type qui a perdu le trait `document`) | Indicateur « le module a des données pour ce projet » dans le `ProjectContext` | D-8 | coordination |
| EC-22 | Migration : type qui perd un trait alors que des objets l'utilisent | Non signalé (un type supprimé l'est) | Signalement dans le plan de migration, sans blocage | D-9 | coordination |
| EC-23 | Continuité des versions d'un modèle publié qui change d'association | Copie proposée (choix provisoire) | Nouvelle version du modèle avec une autre association, documents gardant leur version | D-Q14 | à décider plus tard |
| EC-24 | Espace sur un lecteur réseau : usage sûr | Verrou consultatif ; aucun avertissement sur un chemin réseau | Formulation « une seule personne à la fois », reprise guidée du verrou d'un autre poste, avertissement à l'ouverture | A-6, R-03 | coordination |
| EC-25 | Ouverture après mise à jour d'un gros espace | Sauvegarde de sécurité synchrone, sans progression | Crochet `beforeMigrate` asynchrone et écran de progression | A-9 | coordination |
