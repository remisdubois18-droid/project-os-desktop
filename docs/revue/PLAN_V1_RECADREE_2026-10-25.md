# Plan de la version 1 recadrée — 2026-10-25

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`) ; **statut : proposition [P], en attente de l'accord du propriétaire**.
- **Base** : `docs/revue/RECADRAGE_2026-10-25.md` (RC-1 à RC-15). Les 8 chantiers restent **arrêtés** tant que le propriétaire n'a pas dit « go ».
- **Budget** : quota hebdomadaire à 36 % le 2026-10-25 à 08:06Z ; 64 % restent jusqu'au 2026-10-31 16:00Z ; on garde **au moins 15 %** de réserve.
  Coûts en % du quota hebdomadaire : **[H] hypothèses de la coordination**, calées sur 1 % ≈ 20 à 25 $ de consommation, non mesurées.

## Ce qui est dans la v1

| # | Élément | Détail | Coût [H] |
|---|---|---|---|
| 0 | Intégrer l'existant déjà construit et relu | droits « il faut voir » (LIRE, LIRE-f), historique filtré (HIST, HIST-f), essais FF ; intégration par la coordination elle-même, sans réveiller les grosses sessions | 1 à 2 % |
| 1 | **Partage simple d'un projet** (RC-16) | tout compte crée ses projets et en est propriétaire ; il donne à d'autres comptes **Lecture** ou **Modification** sur tout le projet, et peut retirer l'accès (seul le propriétaire et l'administrateur gèrent la liste, RC-17) ; **changement de propriétaire** par le propriétaire ou, en son absence, par l'administrateur ; le PMO ou la DSI lit tout. Écran « Partage » du projet avec deux choix seulement. À contrôler par essai (hypothèses) : création de projet par un compte sans droit sur l'espace, gestion des accès par le propriétaire sans passer par l'administrateur | 4 à 7 % |
| 2 | Espace « Communications » | le chef de projet définit les siennes ; bibliothèque de communications standard la plus large possible ; format de sortie choisi à la copie (mail, Teams, Word, texte brut) ; dont relances et alertes (retards) | 8 à 12 % |
| 3 | Rappels et cases à cocher | notification de bureau au lancement (éléments en retard, décisions attendues) ; liste de cases à cocher libre sur une action | 2 à 4 % |
| 4 | Budget par fichier | essai de bout en bout : un export du système financier (CSV ou XLSX) remplit prévu, engagé, réalisé, avec correspondance de colonnes enregistrée | 1 à 3 % |
| 4b | **Documents dans un dossier partagé** (RC-18) | réglage par poste « Dossier des documents » : les fichiers générés et les modèles se rangent dans un dossier réseau de l'entreprise, vu par tous les PC ; contrôle au lancement ; limites écrites. Les lignes des documents suivent déjà le compte entre postes | 3 à 6 % |
| 5 | Premier lot de connecteurs | 2 ou 3 outils choisis par le propriétaire, par la connexion générique (voir `docs/conception/CONNECTEURS_GESTION_DE_PROJET_2026-10-25.md`) | 5 à 10 % |
| 6 | Installateur Windows et recette | exige de régler la facturation GitHub Actions, puis le test humain du propriétaire | 2 à 3 % |
| 7 | Guide utilisateur | mise à jour des chapitres touchés | 1 à 2 % |
| | **Total** | | **27 à 51 %** |

Le haut de la fourchette (51 %) dépasse les 49 % disponibles : on décide du point 5 et du reste après avoir mesuré le coût réel des premiers points.

Optionnel, hors total : sauvegarde programmée (SAV-2 à SAV-6, parties libres déjà construites et relues, à brancher), 5 à 8 %.

## Ce qui est mis de côté (conçu, rien n'est supprimé)

Grille des droits (UC08 G0 à G4b) ; modèle « Intervenant » et « seulement ce qui le concerne » ; écriture depuis une copie partielle et
documents en équipe avancés (SD) ; familles de connecteurs de CF au-delà du premier lot ; assistants IA au-delà du socle (AP) ; compte
rendu Word ou PDF dédié (PIL-CR, remplacé par « Communications ») ; sécurité fine par domaine (SEC-3r) ; finitions du Studio qui
attendent la grille. Famille « portefeuille » et famille « messagerie, agenda, équipes » **retirées** des connecteurs (RC-11, RC-12).

## Comment on dépense peu [C]

- La coordination passe sur un modèle moins cher ; les grosses sessions de domaine (contexte de 250 000 à 560 000 jetons, donc chères à
  réveiller) **restent endormies**.
- Chaque nouveauté (2, 3, 5) est confiée à **une session neuve, modèle économique, effort moyen**, une à la fois, avec une fiche courte.
- Une relecture indépendante par nouveauté, pas plus ; suite complète une fois par intégration.

## Points ouverts [O]

Noms des 2 ou 3 outils du premier lot ; kanban et Gantt gardés en passerelle de lecture ou d'import, ou retirés ; nom du logiciel
financier de l'organisation ; paiement de GitHub Actions pour la recette Windows ; essai sur deux vrais PC (« mes projets depuis
n'importe quel PC »), jamais fait faute de matériel.
