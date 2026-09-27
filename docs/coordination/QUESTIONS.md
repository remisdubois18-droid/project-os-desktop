# Boîte de réception des questions

Tenue par la coordination (session `session_01DicSTsgHcvBZyier39WbgU`, branche de référence
`claude/cool-curie-c6snmd`). Format, statuts et règles : `README.md`. Dernière mise à jour : 2026-09-27T00:20Z.

- **Posée par … commit** : pour les questions de la coordination (`R-…`), le commit est celui qui a ajouté ce fichier
  (`git log --diff-filter=A -- docs/coordination/QUESTIONS.md`).
- **Session destinataire** : session Cloud qui doit recevoir la réponse. Pour un chantier clos, c'est la coordination.
- Les réponses antérieures au protocole (2026-09-26) ont des ID réservés, calculés sur l'heure de leur commit. Leurs
  rapports complets seront reconstitués dans `reponses/` ; en attendant, la réponse fait foi dans
  `docs/chantiers/README.md` au commit indiqué. Voir le tableau d'historique en fin de fichier.

## Synthèse au 2026-09-27T00:20Z

| Statut | Nombre | ID |
|---|---|---|
| `en attente d'une réponse` — propriétaire | 15 | R-01 à R-15 |
| `en attente d'une réponse` — coordination (prise en charge) | 14 | G-1, G-2, G-3, H-1 à H-6, D-Q6, D-Q7, D-B1, D-B3, E-6 |
| `répondue` | 12 | R-16 (décision du propriétaire), D-Q10 et 10 questions de l'historique |
| `traitée` | 24 | historique, dont F-7 (révisée) |
| `rattachée` | 19 | 15 questions de l'historique, D-Q4, D-Q5, D-Q8, D-Q9 |
| `sans objet` | 1 | D-Q3 |

## Questions en attente d'une réponse — propriétaire

Options, recommandation, conséquences et retour arrière : `REGISTRE_DECISIONS.md`, à l'entrée de même ID. Aucune
recommandation n'est une décision. Les chantiers poursuivent leurs tâches indépendantes.

### R-01 — Périmètre de la première version Windows
- Statut : en attente d'une réponse
- Répondant attendu : propriétaire
- Pris en charge par : aucune
- Posée par : coordination — session session_01DicSTsgHcvBZyier39WbgU — branche claude/cool-curie-c6snmd — commit : ajout de ce fichier — 2026-09-27T00:20Z
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : « Quel périmètre pour la première version Windows : (a) pilote individuel et local complet, (b) sans le Studio, (c) attendre l'import et les droits ? »
- Bloqué : la diffusion d'une version, pas le développement
- Peut continuer : tout le développement ; la recette Windows
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-02 — Format documentaire prioritaire et sources des modèles officiels
- Statut : en attente d'une réponse
- Répondant attendu : propriétaire
- Pris en charge par : aucune
- Posée par : coordination — session session_01DicSTsgHcvBZyier39WbgU — branche claude/cool-curie-c6snmd — commit : ajout de ce fichier — 2026-09-27T00:20Z (reprend D-Q1, D-Q4, D-Q8)
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : « Confirmez-vous DOCX comme premier format ? Qui fournit les modèles officiels de votre organisation, pour quels documents et quand ? »
- Bloqué : tout pack de modèles officiels
- Peut continuer : modèles génériques (R-16), autres formats par adaptateur
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-03 — Usage individuel ou collaboration ; identité et droits
- Statut : en attente d'une réponse
- Répondant attendu : propriétaire
- Pris en charge par : aucune
- Posée par : coordination — session session_01DicSTsgHcvBZyier39WbgU — branche claude/cool-curie-c6snmd — commit : ajout de ce fichier — 2026-09-27T00:20Z (reprend A-Q3, C-Q3, E-5, E-Q2)
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : « V1 individuelle (un utilisateur par espace), espace partagé en réseau, comptes et rôles locaux, ou serveur ? Qui peut consulter le journal, publier un compte rendu, valider un document ? »
- Bloqué : UC-36 (droits) et tout usage d'équipe
- Peut continuer : usage individuel ; préparation technique (identifiants, journal, révisions)
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-04 — Audio et transcription ; confidentialité et conservation
- Statut : en attente d'une réponse
- Répondant attendu : propriétaire
- Pris en charge par : aucune
- Posée par : coordination — session session_01DicSTsgHcvBZyier39WbgU — branche claude/cool-curie-c6snmd — commit : ajout de ce fichier — 2026-09-27T00:20Z (reprend C-Q1)
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : « Faut-il un enregistrement audio et une transcription ? Si oui : local ou externe, consentement, durée de conservation ? »
- Bloqué : UC-31 et la partie audio d'UC-30 (voir `ECARTS.md`)
- Peut continuer : comptes rendus saisis
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-05 — Nom, signature du code, mise à jour
- Statut : en attente d'une réponse
- Répondant attendu : propriétaire
- Pris en charge par : aucune
- Posée par : coordination — session session_01DicSTsgHcvBZyier39WbgU — branche claude/cool-curie-c6snmd — commit : ajout de ce fichier — 2026-09-27T00:20Z
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : « Quel nom commercial ? Faut-il signer l'installateur (certificat) ? Mise à jour manuelle ou automatique ? »
- Bloqué : une diffusion au-delà de quelques pilotes
- Peut continuer : pilote sous le nom provisoire, non signé
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### R-06 à R-15 — Autres sujets
Une ligne par ID. Pour toutes : `Répondant attendu : propriétaire`, `Pris en charge par : aucune`,
`Réponse en vigueur : aucune`, posées par la coordination (même session, branche et commit que R-01). Options et
recommandation au registre.

| ID | Statut | Session destinataire | Question exacte | Reprend | Bloqué | Peut continuer |
|---|---|---|---|---|---|---|
| R-06 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Quelles échelles et quels seuils pour les risques, le budget et la charge, ou aucune valeur par défaut ? » | E-1, E-Q1 | risques et budget dans les méthodes fournies | exemple applicable explicitement |
| R-07 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Faut-il un cycle documentaire par défaut ? Que faire d'une nouvelle version d'un document validé ? » | D-1, D-Q2, D-Q5 | type Document dans les méthodes fournies | signal « à examiner », sans changement de statut |
| R-08 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Confirmez-vous la stack Electron, TypeScript, React, SQLite intégré ? » | A1 | diffusion | tout |
| R-09 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Sous quelle licence diffuser le produit ? » | A3 | diffusion hors de votre organisation | tout |
| R-10 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « La vérification Windows se fait-elle par une recette sur votre poste à chaque version candidate ? » | A2, D-Q9 | l'annonce « vérifié sous Windows » | construction dans le Cloud |
| R-11 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Garder la date prévue facultative des jalons de phase ? » | F-3 | rien | fonction en place, retirable |
| R-12 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Capacité par projet ou partagée : laquelle fait foi ? » | F-4 | unification des capacités | les deux coexistent |
| R-13 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Quels types de réunion par défaut ? » | C-Q2 | types plus riches | types génériques du module |
| R-14 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Restaurer comme copie ? Purger des sauvegardes automatiques, au-delà de combien ? » | A-Q1, A-Q2 | toute purge | sauvegardes toutes conservées |
| R-15 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | « Quelles méthodes et quels modèles d'organisation fournir en pack, à partir de quelles sources officielles ? » | A7 | tout pack d'organisation | méthodes génériques |

## Questions en attente d'une réponse — coordination (prises en charge)

La coordination y répond elle-même. Tant que la prise en charge a moins de 2 heures, la veille horaire vérifie sans
répondre.

### G-1 — Blocs de modules contrôlés à la publication
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : coordination — session session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z
- Posée par : chantier G — session session_01EH1Lst7xDfpzM5mu6YJLm1 — branche claude/chantier-g-studio-2 — commit c28c9ca — 2026-09-26T23:55Z
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU (chantier G clos : la coordination applique la réponse)
- Question exacte : fiche G, « Demandes au coordinateur », point 1 : « `methods.publish` ne valide pas `modules.*` … Proposition : un crochet facultatif `BackendModule.validateMethodBlock` appelé par `methods.publish` (additif). »
- Contexte : le Studio bloque déjà une publication dont un bloc est invalide ; un pack importé ou l'API ne sont pas contrôlés.
- Options : crochet à la publication seulement ; aussi à l'import ; statu quo
- Bloqué : rien
- Peut continuer : intégration de G
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### G-2 — Clé d'une section après renommage
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : coordination — session session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z
- Posée par : chantier G — session session_01EH1Lst7xDfpzM5mu6YJLm1 — branche claude/chantier-g-studio-2 — commit c28c9ca — 2026-09-26T23:55Z
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : fiche G, point 2 : « La clé d'une section est dérivée de son premier intitulé et fixée ensuite … à garder tel quel sauf avis contraire. »
- Bloqué : rien
- Peut continuer : tout
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### G-3 — Libellés des natures de section de compte rendu partagés
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : coordination — session session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z
- Posée par : chantier G — session session_01EH1Lst7xDfpzM5mu6YJLm1 — branche claude/chantier-g-studio-2 — commit c28c9ca — 2026-09-26T23:55Z
- Session destinataire : session_01DicSTsgHcvBZyier39WbgU
- Question exacte : fiche G, point 3 : « déplacer ces libellés dans `src/core/meetings` (rangement, comme F-2). »
- Bloqué : rien (copie locale dans le Studio)
- Peut continuer : tout
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### H-1 à H-6 — Demandes du chantier H (import)
Posées par : chantier H — session session_01X5Y37pc8Cgf8nDRpad6wmc — branche claude/chantier-h-import — commit 562fb94
— 2026-09-27. Texte exact : fiche H sur sa branche, section « Demandes au coordinateur ». Pour toutes :
`Répondant attendu : coordination`, `Pris en charge par : coordination — session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z`, `Réponse en vigueur : aucune`.

| ID | Statut | Session destinataire | Objet | Bloqué | Peut continuer |
|---|---|---|---|---|---|
| H-1 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | Onglet « Imports » pour tout projet (attendu de `tranche1.spec.ts:176`) | rien (onglet conditionnel en attendant) | tout |
| H-2 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | Libellés d'historique `imports` (fichiers de la coordination) | rien (libellé brut affiché) | tout |
| H-3 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | Provenance `import` pour `documents.importFile` (contrat du chantier D) | provenance précise des documents importés | lot d'import tracé |
| H-4 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | `correlationId` facultatif pour `ItemService.update` et les transitions (noyau) | corrélation des mises à jour | trace dans `import_rows` |
| H-5 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | Arbitrage : la confirmation de l'aperçu vaut-elle validation (règle 5 de `CONTRACTS.md`) ? | rien (hypothèse en place) | tout |
| H-6 | en attente d'une réponse | session_01X5Y37pc8Cgf8nDRpad6wmc | Documentation partagée (`CONTRACTS.md`, `ARCHITECTURE.md`) | rien | tout |

### D-Q6, D-Q7 — Questions de la relance du chantier D
Posées par : chantier D — session session_01VDbuTkErgLeV7o2RYRo7GQ — branche claude/chantier-d-documents — commit
a08bbba — 2026-09-26T23:47Z. Texte exact : fiche D sur sa branche, « Questions ouvertes (relance du 2026-09-26) ». ID
attribués par la coordination dans l'ordre de la liste : D-Q4 (format, rattachée à R-02), D-Q5 (nouvelle version d'un
document terminé, rattachée à R-07), D-Q6, D-Q7, D-Q8 (modèles officiels, rattachée à R-02), D-Q9 (recette Windows et
Word, rattachée à R-10), D-Q10 (impact documentaire côté Studio : répondue, livré par G, intégration en cours).
Pour D-Q6 et D-Q7 : `Répondant attendu : coordination`, `Pris en charge par : coordination — session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z`,
`Réponse en vigueur : aucune`.

| ID | Statut | Session destinataire | Question exacte | Bloqué | Peut continuer |
|---|---|---|---|---|---|
| D-Q6 | en attente d'une réponse | session_01VDbuTkErgLeV7o2RYRo7GQ | « Libellé "version validée" : il désigne la version en place lors du passage à un état de catégorie `done`, quel que soit le libellé de cet état dans la méthode ; à confirmer. » | rien | tout |
| D-Q7 | en attente d'une réponse | session_01VDbuTkErgLeV7o2RYRo7GQ | « Faut-il signaler "à examiner" aussi dans les vues génériques et le tableau de bord (fichiers de la coordination) ? » | signal hors du module | signal dans le module |

### D-B1, D-B3, E-6 — Questions techniques de l'historique encore ouvertes
Chantiers clos : la coordination reçoit et applique la réponse. Pour toutes : `Répondant attendu : coordination`,
`Pris en charge par : coordination — session_01DicSTsgHcvBZyier39WbgU — depuis 2026-09-27T00:20Z`, `Réponse en vigueur : aucune`.

| ID | Statut | Session destinataire | Posée par | Objet | Bloqué | Peut continuer |
|---|---|---|---|---|---|---|
| D-B1 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | reprise B · session_01Vy4z2Z4rU1sTStPciyf4ob · claude/chantier-b-studio · 447cba7 | Sections de la fiche projet (`projectForm`) ; la partie `form` des types est traitée | sections de la fiche projet | tout le reste |
| D-B3 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | reprise B · session_01Vy4z2Z4rU1sTStPciyf4ob · claude/chantier-b-studio · 447cba7 | Condition de transition sur un champ absent d'un des types du workflow (`TransitionDef.typeKeys` proposé) ; reprend B-5 | rien (la simulation le signale) | tout |
| E-6 | en attente d'une réponse | session_01DicSTsgHcvBZyier39WbgU | chantier E · session_01SPjCdKvM9NuAHk4y9qwkM8 · claude/chantier-e-risques-budget · e1981ed | Niveau de risque dans les vues génériques : réponse « non retenue » à réviser selon le principe directeur | niveau hors de l'onglet Risques | tout |

## Réponses récentes

### R-16 — Modèles documentaires génériques, anonymes et sans rattachement
- Statut : répondue
- Répondant attendu : propriétaire
- Pris en charge par : chantier D (travaux) — session session_01VDbuTkErgLeV7o2RYRo7GQ
- Posée par : propriétaire — message dans la session session_01DicSTsgHcvBZyier39WbgU — 2026-09-27T00:12Z, rectifié à 00:14Z
- Session destinataire : session_01VDbuTkErgLeV7o2RYRo7GQ
- Réponse en vigueur : REP-20260927-0026-R-16 (confirmé : principe, modèles anonymisés sans appartenance, aucun retrait automatique ; provisoire : trois exemples, anonymisation par défaut à l'import, changement d'association d'un modèle publié)
- Historique des réponses : REP-20260927-0012-R-16 (formulation initiale, remplacée) ; REP-20260927-0014-R-16 (décision, remplacée par la précision de portée) ; REP-20260927-0026-R-16 (en vigueur)
- Livraison : LIV-20260927-D-R16 — livrée le 2026-09-27T00:17:35Z (preuve dans `LIVRAISONS.md`)
- Travaux : livrés par le chantier D (`162ce8c`, à intégrer et vérifier sur l'assemblage) ; critères UC-23 et UC-24 complétés dans `docs/USE_CASES.md`

### F-7 — Onglet « Dépendances » pour toute méthode
- Statut : traitée
- Réponse en vigueur : REP-20260927-0020-F-7 (hypothèse technique réversible, coordination)
- Historique des réponses : REP-20260926-2327-F-7 (« non retenue », remplacée)

## Historique des questions antérieures au protocole (53)

Sources : fiches de chantier aux commits indiqués. Texte exact : fiche du chantier, section « Demandes au
coordinateur » ou « Questions ouvertes ». Réponses : `docs/chantiers/README.md` aux commits indiqués. Les ID `REP-…`
sont réservés à la reconstitution des rapports.

| ID | Objet | Chantier · session · branche | Posée (commit, UTC) | Statut | Rattachement / travaux | Réponses successives |
|---|---|---|---|---|---|---|
| A-1 | Restaurer depuis l'accueil | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-A-1 (`6d2b0ad`) |
| A-2 | Clé du cadre de l'espace | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-A-2 (`6d2b0ad`) |
| A-3 | Lecture des tables du noyau | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | répondue |  | REP-20260926-2207-A-3 (`6d2b0ad`) |
| A-4 | Documentation partagée | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-A-4 (`6d2b0ad`) |
| A-5 | Version « 0.0 » hors paquet | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-A-5 (`6d2b0ad`) |
| A-Q1 | Identité d’un espace restauré | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | rattachée | rattachée à R-14 | — |
| A-Q2 | Purge des sauvegardes automatiques | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | rattachée | rattachée à R-14 | — |
| A-Q3 | Journal réservé à un rôle | A · `session_01TRU6Auo2sqLsqeBwzjPvMs` · `claude/chantier-a-resilience` | `2a0c666` 2026-09-26 22:00 | rattachée | rattachée à R-03 | — |
| B-1 | Mise en page des formulaires | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | répondue | éditeur de sections livré par G, intégration en cours ; visibilité selon les droits : R-03 | REP-20260926-2210-B-1 (`6bb9d34`)<br>REP-20260926-2325-B-1 (`7e4f754`) |
| B-2 | Phases exécutables | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | traitée |  | REP-20260926-2210-B-2 (`6bb9d34`) |
| B-3 | `methods.deprecate` | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | traitée |  | REP-20260926-2210-B-3 (`6bb9d34`)<br>REP-20260926-2306-B-3 (`aafc888`) |
| B-4 | Éditeur de formules | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | traitée |  | REP-20260926-2210-B-4 (`6bb9d34`)<br>REP-20260926-2346-B-4 (`0f3b248`) |
| B-5 | Validation croisée des conditions | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | rattachée | rattachée à D-B3 | REP-20260926-2210-B-5 (`6bb9d34`) |
| B-6 | Glisser vers une colonne hors écran | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `a523256` 2026-09-26 22:06 | traitée |  | REP-20260926-2210-B-6 (`6bb9d34`)<br>REP-20260926-2319-B-6 (`5bfc07a`) |
| D-B1 | Sections de formulaire | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | en attente d'une réponse | partie `projectForm` seulement ; la partie `form` est traitée | REP-20260926-2346-D-B1 (`0f3b248`) |
| D-B2 | Déprécier une version | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | traitée |  | REP-20260926-2346-D-B2 (`0f3b248`) |
| D-B3 | Condition sur un champ absent d'un type | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | en attente d'une réponse |  | REP-20260926-2346-D-B3 (`0f3b248`) |
| D-B4 | Extension des packs | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | traitée |  | REP-20260926-2346-D-B4 (`0f3b248`) |
| D-B5 | Phases exécutables | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | traitée |  | REP-20260926-2346-D-B5 (`0f3b248`) |
| D-B6 | Kanban | B · `session_01Vy4z2Z4rU1sTStPciyf4ob` · `claude/chantier-b-studio` | `447cba7` 2026-09-26 22:39 | traitée |  | REP-20260926-2346-D-B6 (`0f3b248`) |
| C-1 | Doublon d'onglet « Réunions » | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-C-1 (`6d2b0ad`) |
| C-2 | Historique lisible des événements de module | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-C-2 (`6d2b0ad`) |
| C-3 | Provenance lisible | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-C-3 (`6d2b0ad`) |
| C-4 | `proposals.reject` sans contrôle | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | traitée |  | REP-20260926-2207-C-4 (`6d2b0ad`) |
| C-5 | Bouton « Marquer comme tenue » | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | répondue |  | REP-20260926-2207-C-5 (`6d2b0ad`) |
| C-Q1 | Audio et transcription (A6) | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | rattachée | rattachée à R-04 | — |
| C-Q2 | Types de réunion par défaut | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | rattachée | rattachée à R-13 | — |
| C-Q3 | Publication du compte rendu réservée à un rôle | C · `session_01RvMVEwFUVduyiTEzc4UHSM` · `claude/chantier-c-reunions` | `c17cdb3` 2026-09-26 22:00 | rattachée | rattachée à R-03 | — |
| D-1 | Type de document dans une méthode fournie | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | rattachée | rattachée à R-07 | REP-20260926-2310-D-1 (`9f2ee02`)<br>REP-20260926-2315-D-1 (`8525b8d`)<br>REP-20260926-2354-D-1 (`63c344c`) |
| D-2 | Libellé du trait dans le Studio | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | traitée |  | REP-20260926-2310-D-2 (`9f2ee02`) |
| D-3 | Impact documentaire d'une nouvelle version de méthode | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | répondue | partie Studio livrée par G, intégration en cours | REP-20260926-2310-D-3 (`9f2ee02`)<br>REP-20260926-2335-D-3 (`61b6a3c`) |
| D-4 | Documentation partagée | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | traitée |  | REP-20260926-2310-D-4 (`9f2ee02`) |
| D-5 | Libellés d'historique | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | traitée |  | REP-20260926-2310-D-5 (`9f2ee02`) |
| D-6 | Messages de l'utilitaire ZIP | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `9044731` 2026-09-26 22:46 | répondue |  | REP-20260926-2310-D-6 (`9f2ee02`) |
| D-Q1 | Format DOCX d’abord (A4) | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `5d048bb` 2026-09-26 22:49 | rattachée | rattachée à R-02 | — |
| D-Q2 | Nouvelle version d’un document validé | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `5d048bb` 2026-09-26 22:49 | rattachée | rattachée à R-07 | — |
| D-Q3 | Renvoi aux demandes D-1 à D-6 | D · `session_01VDbuTkErgLeV7o2RYRo7GQ` · `claude/chantier-d-documents` | `5d048bb` 2026-09-26 22:49 | sans objet | renvoie à D-1 … D-6, traitées une à une | — |
| E-1 | Configuration recommandée dans une méthode fournie | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | rattachée | rattachée à R-06 | REP-20260926-2239-E-1 (`16e2524`)<br>REP-20260926-2250-E-1 (`1aa8223`)<br>REP-20260926-2354-E-1 (`63c344c`) |
| E-2 | Libellés d'historique du module | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | traitée |  | REP-20260926-2239-E-2 (`16e2524`) |
| E-3 | Saisie des blocs de module dans le Studio | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | répondue | éditeurs de blocs livrés par G, intégration en cours | REP-20260926-2239-E-3 (`16e2524`) |
| E-4 | Risques critiques et dépassements au cockpit | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | traitée |  | REP-20260926-2239-E-4 (`16e2524`)<br>REP-20260926-2255-E-4 (`d341b9a`) |
| E-5 | Ressources et comptes | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | rattachée | rattachée à R-03 | REP-20260926-2239-E-5 (`16e2524`) |
| E-6 | Niveau de risque dans les vues génériques | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | en attente d'une réponse | réponse « non retenue » à réviser selon le principe directeur | REP-20260926-2239-E-6 (`16e2524`) |
| E-Q1 | Échelles et seuils d’exemple | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | rattachée | rattachée à R-06 | — |
| E-Q2 | Ressources et comptes | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | rattachée | rattachée à R-03 | — |
| E-Q3 | Risques et budget au tableau de bord | E · `session_01SPjCdKvM9NuAHk4y9qwkM8` · `claude/chantier-e-risques-budget` | `e1981ed` 2026-09-26 22:32 | répondue |  | — |
| F-1 | Documentation partagée | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | traitée |  | REP-20260926-2327-F-1 (`f2a9c51`) |
| F-2 | Libellés d'action partagés | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | répondue |  | REP-20260926-2327-F-2 (`f2a9c51`) |
| F-3 | Date d'un jalon de phase | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | répondue | confirmation du propriétaire : R-11 | REP-20260926-2327-F-3 (`f2a9c51`)<br>REP-20260926-2341-F-3 (`638b262`) |
| F-4 | Capacité par projet et capacité partagée | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | rattachée | rattachée à R-12 | REP-20260926-2327-F-4 (`f2a9c51`) |
| F-5 | Suppression d'un élément dont d'autres dépendent | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | traitée |  | REP-20260926-2327-F-5 (`f2a9c51`) |
| F-6 | Trace dans l'historique du projet amont | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `eada9b3` 2026-09-26 23:14 | répondue |  | REP-20260926-2327-F-6 (`f2a9c51`) |
| F-7 | Onglet « Dépendances » pour toute méthode | F · `session_0174ajFbPeCozgKbKr8p3Zgm` · `claude/chantier-f-portefeuille` | `909b1f6` 2026-09-26 23:15 | traitée | réponse révisée REP-20260927-0020-F-7 | REP-20260926-2327-F-7 (`f2a9c51`)<br>REP-20260927-0020-F-7 (révision) |
