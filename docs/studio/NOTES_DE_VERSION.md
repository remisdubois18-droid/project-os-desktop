# Notes de version — Studio de méthodes (SM-34, §43)

**Statut** : brouillon d’ORCH, écrit le 2026-11-12 d’après `docs/DECISIONS.md` (D-190 à D-211), les fiches des lots SM-01 à SM-36 et les essais exécutés. **Rien n’est validé par une personne ; rien n’est essayé sous Windows.** Les résultats chiffrés sont dans `docs/studio/RECETTE_FINALE.md`.

**Numéro de version** : `package.json` dit `0.9.0` ; **0.10.0 est proposé** (une fonction majeure, pas encore « 1.0 ») ; non appliqué, c’est une décision d’ORCH et du propriétaire (`docs/QUESTIONS_PROPRIETAIRE_STUDIO.md`, Q7).

## 1. À lire avant de mettre à jour

- **Cinq migrations de base sont à sens unique** (quatre du module `core`, une du module Documents ; liste ci-dessous) : un espace ouvert par cette version **ne se rouvre plus avec l’ancienne** (« Cet espace a été créé ou modifié par une version plus récente du logiciel »). Gardez l’ancien installateur et une sauvegarde manuelle : `docs/exploitation/RETOUR_ARRIERE_STUDIO.md`.
- Une copie de sécurité chiffrée est faite par l’application **avant** la mise à jour de la base (motif « before-migration ») ; elle ne remplace pas la vôtre.
- Une mise à jour échouée laisse l’espace utilisable (migration défaite, copie présente) : prouvé par essai, sous Linux.

## 2. Migrations à sens unique

| Migration | Ce qu’elle ajoute | Reprise de l’existant |
|---|---|---|
| `core.0014_method_draft_archive` (SM-11) | Table des brouillons archivés ; colonnes facultatives de la note de version, du public visé et de la filiation d’une version | Colonnes vides pour tout l’existant ; rien n’est supprimé |
| `core.0015_decision_point_key` (SM-14) | Colonne facultative `milestone_decisions.point_key` (point d’étape décidé) | Nulle pour toute décision d’avant |
| `core.0016_item_method_element` (SM-17) | Colonne facultative `items.method_element` (document attendu que porte un élément) | Nulle pour tout élément d’avant |
| `core.0017_migration_resolutions` (SM-26) | Table `migration_resolutions` en ajout seul (déclencheurs contre la modification et la suppression) : ce qui a été tranché au changement de version d’un projet | Table vide |
| `documents.0005_modele_document_attendu` (SM-19) | Lien d’un modèle de document à un document attendu d’une méthode (le lien n’entre jamais dans la définition d’une méthode) | Aucun lien |

Preuves : `tests/integration/sm21-mise-a-jour.test.ts` (espace « avant Studio » : chaque ligne d’avant retrouvée à l’identique, colonnes neuves vides), `tests/integration/sm34-retour-arriere.test.ts`, `tests/unit/sm11-migration-0014.test.ts`. La table des migrations n’a pas de retour : `sm34-retour-arriere` (« sens unique »).

## 3. Changements annoncés (ce que verra une personne)

- **Page « Méthodes » en cartes** : l’ancien tableau est sous « Plus d’options » ; quatre boutons renommés ; six méthodes de référence montrées d’office sous leurs noms actuels (D-192).
- **Mots** : « Étape » remplace « Phase » à l’écran ; l’état d’une carte se dit « Statut » ; une version se dit « État » (D-207, D-208). Les anciennes lignes du Journal ne changent pas (ARB-R-07). Les textes des méthodes fournies figées disent encore « phase » : tolérance écrite, empreintes gelées (D-208 D2).
- **Créer une méthode** : quatre chemins ; assistant « Créer ma méthode » en sept pages (SM-25).
- **Points de validation** : plusieurs par étape, « pour information » ou « obligatoire », avec exception justifiée par point (SM-14).
- **Documents et réunions attendus** : documents nommés et catégories, « fourni » ; réunions « tenue » avec contrôle des présences en option (SM-17, SM-20).
- **Criticité du projet** et durées en **jours de travail** au choix de la méthode (SM-15, SM-33, D-145).
- **Règles de la méthode « Si… alors… »** : obligatoire, facultatif, ajouté, retiré ; jamais une règle qui en déclenche une autre ; obligation née après coup datée (« devenu obligatoire le … ») sans rouvrir une étape validée (SM-22).
- **Essayer ma méthode** (scénarios, comparaison) ; **contrôles avant publication** en une liste unique (SM-23, SM-24).
- **Versions** : note de version, archivage d’une version ou d’un brouillon sans rien supprimer, « Ce qui change » (SM-11, SM-16).
- **Changer la version d’un projet** : éléments nouveaux « restés derrière » à trancher (« À compléter » ou « Non applicable »), impacts dits en clair ; phrase d’un document nouveau et facultatif : « … est ajouté (facultatif) pour ce projet » (SM-26, SM-34).
- **Fichier de méthode au format 2** (enveloppe complète, aperçu avant import) ; un espace « avant Studio » refuse un fichier v2, une v1 exportée s’y importe (SM-13, SM-18).
- **Bibliothèque de méthodes** : 2.0.0 des six méthodes de référence, AgilePM et SAFe, **ajoutables** depuis « Méthodes prêtes à l’emploi », **non montrées d’office** (voir §5). Dans le dialogue, le bouton d’ajout dit la version (SM-34).
- **Accessibilité et petit écran** : relevés de contraste, de focus et de débordement sur les écrans du Studio (SM-29).

## 4. Choix d’ORCH (décisions D-190 à D-211, réversibles, à connaître)

| Décision | Choix d’ORCH |
|---|---|
| D-192 | Demandes de SM-13 : S5 (une version de format inconnu bloque l’export complet) à trancher avant tout format 3 ; S7 : rejouer `sm13-lecteur` à toute montée majeure de zod. |
| D-194 | SM-15 D3 : « au moins » se lit avec la première option de la liste comme niveau le plus bas. |
| D-195 | La « personne nommée » d’une étape est la personne qui tient le rôle de l’étape, sinon l’équipe ; formule en jours de travail : reportée. |
| D-196 | Provenance facultative de `methods.importDefinition` : reportée. |
| D-198 | ARB-I-08 étendu aux réunions (refusé dans l’éditeur) ; `meetings.schedule` avec élément de méthode : reportée. |
| D-200 | L’empreinte d’un modèle qui fait foi est celle de la dernière version publiée ; réplication du lien de modèle entre postes : reportée. |
| D-201 | Une condition « n’est pas » sur une réponse absente est **vraie** ; une version précédente illisible date l’obligation du changement de version (redemandée par prudence) ; l’éditeur des règles reste sous « Champs du projet ». |
| D-203, D-204 | Scénarios d’essai : plafond de trois, départ à un scénario, titre de projet saisissable, vide par défaut. |
| D-206 | Point non appliqué : contrôle à la sortie ; un élément qui devient obligatoire dans une étape déjà décidée est une obligation née après coup ; **galerie : les 2.0.0, AgilePM et SAFe ne sont pas montrées d’office avant SM-34** (ARB-R-11). |
| D-208 | Phrases d’erreur du dorsal : texte seulement, ratifié ; captures du guide à refaire par une personne. |
| D-210 | Seuils du §33 ratifiés ; « dérogation tracée » du droit de dispense du code d’un poste gardé (sécurité, pas un point de validation). |
| D-211 | Lancement de SM-34 ; SM-35 (signature facultative du fichier de méthode) suit. |

## 5. Ce qui n’est pas dans cette version / limites dites

- **Aucune personne n’a vu le Studio** ; la recette « débutant » et « expert » (§45) reste à faire. **Aucun essai sous Windows.**
- Méthodes de référence au format 2 : non montrées d’office (proposition à ORCH : fiche SM-34, étape 6 ; Q5 aux questions).
- Thème sombre : absent (Q1). Marques et éditions des méthodes de référence : non validées juridiquement (Q2).
- Question rendue obligatoire par une règle : montrée, jamais bloquante pour le passage (Q3).
- Captures du guide : plusieurs montrent encore « Phases » ; liste dans `docs/guide/CAPTURES_A_RELIRE.md`.
- Dépendances : 0 critique, 0 haute ; 9 alertes (6 moyennes, 3 basses) toutes dans l’outil de construction, rien de livré (`docs/studio/AUDIT_DEPENDANCES_SM34.md`) ; mises à jour de correctifs d’Electron (44.11.1), React et Vite non faites.
- Échecs connus du conteneur, hors Studio : `formats-matrix`, `documents-one`, `formats-pieces`, `one-wasm-*`.
- Contrôle des chevauchements avec fusion à blanc : arrêté faute de mémoire dans le conteneur (mode statique propre).
