# Fournisseurs remplaçables — connecteurs vers des outils, audio et transcription, assistants IA (R-04, R-18, R-19)

Tenu par la coordination. Créé le 2026-09-27. Sources : `docs/coordination/reponses/REP-20260927-2150-R-04.md`,
`REP-20260927-2150-R-18.md`, `REP-20260927-2150-R-19.md`. **Rien de ce document n'est implémenté** au-delà de l'état
décrit en section 2. Aucun fournisseur n'est choisi.

## 1. Besoins confirmés par le propriétaire

- **R-18** : connecteurs **par fichiers et** connexions à des **outils** ; architecture extensible. **À préciser**
  (R-26) : outils prioritaires, comptes, données échangées.
- **R-04** : engager l'**audio et la transcription**. **À préciser** (R-23) : moteur, local ou externe, consentement,
  conservation, confidentialité. Ne pas figer un fournisseur.
- **R-19** : application **complète sans IA obligatoire** ; assistants **facultatifs**, intégration « prête à
  brancher », **fournisseur choisi par l'utilisateur**. **À préciser** (R-27) : fournisseurs et conditions
  d'intégration.
- Principes conservés : aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou une IA pour les
  fonctions essentielles (D-07, D-08) ; toute proposition qui modifie l'état officiel exige une validation humaine.

## 2. État actuel du code (vérifié le 2026-09-27)

- Connecteurs par fichiers (UC-39) : tableur d'échange CSV ou XLSX bidirectionnel, agenda ICS sortant ; système
  maître par champ, conflits tranchés, analyse sans écriture. Aucun connecteur réseau.
- Réunions (UC-29 à UC-35) : comptes rendus saisis, propositions validées par un humain. Aucun enregistrement audio,
  aucune transcription.
- Aucun assistant IA, aucun fournisseur de modèle.
- Extensions déclaratives seulement (voir `EXTENSIONS_CODE.md`).

## 3. Architecture commune proposée : un contrat par capacité, des fournisseurs interchangeables

- **Capacités** : « connecteur d'outil », « enregistrement audio », « transcription », « assistant ». Chaque capacité a
  un contrat stable dans le noyau (entrées, sorties, erreurs, consentements requis), comme `DocumentFormatAdapter`
  pour les documents.
- **Fournisseurs** : implémentations interchangeables d'une capacité, fournies avec l'application ou par une extension
  (exécution isolée et permissions explicites : `EXTENSIONS_CODE.md`). L'utilisateur choisit le fournisseur, peut le
  remplacer ou le désactiver sans perdre les données de base (UC-40, parcours « Extension » de `USE_CASES.md`).
- **Local ou externe** : chaque fournisseur déclare s'il envoie des données hors du poste, lesquelles et où ;
  l'écran le dit avant activation ; rien n'est envoyé sans consentement.
- **Comptes et secrets** : identifiants des services externes gardés dans le coffre du système (jamais dans l'espace
  ni dans le dépôt), par utilisateur.
- **Validation humaine** : un fournisseur produit des propositions (actions, décisions, comptes rendus, valeurs), jamais
  des écritures directes dans l'état officiel.

## 4. Par capacité

**Connecteurs d'outils (R-18)** : même moteur que les connecteurs par fichiers (correspondances, maître par champ,
conflits, reprise), avec un transport réseau par outil. Familles envisagées, à prioriser par R-26 : agendas et
messageries, outils de gestion de tâches et de projets, stockage de documents, annuaires.

**Audio et transcription (R-04)** : enregistrement local facultatif et visible (UC-30), consentement des participants
recueilli et tracé, durée de conservation réglable (aucune purge sans choix explicite, cohérent avec R-14),
transcription par un fournisseur choisi : moteur local (sans envoi) ou service externe (avec envoi annoncé).
Candidats à évaluer (licences, taille des modèles, qualité en français) sans en figer aucun.

**Assistants IA (R-19)** : assistants Projet, Réunion, Administration (UC-41), désactivés par défaut, réponses
sourcées quand c'est possible, fournisseur local ou externe choisi par l'utilisateur ; propositions soumises à
validation (D-08).

## 5. Plan de livraison proposé (sans date)

| Lot | Contenu | Précondition |
|---|---|---|
| P1 | Contrats de capacités et registre de fournisseurs ; coffre des secrets ; écran de choix et de consentement | ce document |
| P2 | Connecteurs d'outils : transport réseau, premier outil désigné | P1 ; R-26 |
| P3 | Audio : enregistrement local, consentement, conservation | P1 ; R-23 pour le consentement et la conservation |
| P4 | Transcription : un fournisseur local et un fournisseur externe, interchangeables | P3 ; R-23 |
| P5 | Assistants : contrat, un fournisseur local et un externe, propositions validées | P1 ; R-27 |

**Relance nécessaire** : un chantier « Fournisseurs » (P1), puis un chantier par capacité selon les précisions reçues.
Aucun de ces lots n'est commencé au 2026-09-27.
