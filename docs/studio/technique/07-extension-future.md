# 07 — Extension future

- **Objet** : dire ce que le plan prévoit après la version courante du Studio, où le code est déjà prêt à recevoir une extension, et les contraintes à respecter. **Rien ici n’est une promesse** : une ligne du plan est une intention, pas un engagement de livraison.
- **Public** : responsables de produit et d’architecture ; développeuses et développeurs qui préparent un lot.
- **Fichiers de code concernés** : `src/core/contracts/method.ts`, `src/core/contracts/method-v2.ts`, `src/core/domain/method-reader.ts`, `src/core/studio/pack.ts`, `src/core/studio/pack-import.ts`, `src/backend/modules/types.ts`, `src/backend/modules/projectfile/signature.ts`.
- **Source du plan** : `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md` (version 2 du 2026-11-04, lue le 2026-11-12). Base du code : tête `e7a4045c5`. Légende : `README.md`.

## 1. Ce que le plan prévoit (citations du plan, sans promesse)

| Sujet | Ce que dit le plan | Repère |
|---|---|---|
| Format 3 de la définition | Aucun format 3 n’est écrit ni décidé. Le format 2 reste « révisable » jusqu’à SM-34 ; SM-28 est le lot qui reporterait un manque dans le contrat v2 (**conditionnel** : « pas fait si inutile »). | `STUDIO_IMPLEMENTATION_PLAN.md:166-168` ; ADR-0019 (`docs/ARCHITECTURE_DECISIONS.md:258`) ; ARB-R-11 |
| Format 3 du fichier du projet | « Il reste au format 2 (pas de format 3, ARB-I-24 corrigé) » ; entre postes de versions différentes, il est refusé. | `STUDIO_IMPLEMENTATION_PLAN.md:49` |
| SM-35 — signature du fichier de méthode | **Facultatif**. But : signature facultative ; un fichier non signé reste importable. Critères : signé, vérifié ; non signé, importable ; signature cassée, refus en français. Dépend de SM-34. Fichiers : `project-signature.ts` (son responsable), `pack.ts`. | `STUDIO_IMPLEMENTATION_PLAN.md:196-198` ; contrat de fichiers `:56` |
| SM-28 — révision du contrat v2 | **Conditionnel**. Critères : parité verte, ADR à jour, aucune version du format 2 publiée dans un espace réel avant SM-34. | `STUDIO_IMPLEMENTATION_PLAN.md:166-168` |
| SM-37 — étude programme et portefeuille (MSP, MoP) | **Étude seule, aucun code** : dire si une méthode de niveau programme ou portefeuille se porte par le mécanisme actuel (une `MethodDefinition` décrit un projet) ou demande un objet « programme » ou « portefeuille ». | `STUDIO_IMPLEMENTATION_PLAN.md:187-189` |
| SM-38 — méthodes de référence MSP et MoP | **Conditionnel**, « selon les conclusions de SM-37, jamais avant » ; si un objet « programme » ou « portefeuille » est nécessaire : lot dédié. | `STUDIO_IMPLEMENTATION_PLAN.md:190-191` |

- **[Fait vérifié]** L’étude du lot SM-37 existe : `docs/studio/references/ETUDE_PROGRAMME_PORTEFEUILLE.md` (119 lignes). Elle pose que la forme (méthode de niveau projet ou nouveau niveau) **n’est pas décidée** (section 0 de l’étude) et que « SM-38 (construction) reste conditionnel ». Ses conclusions détaillées ne sont pas reprises ici : **non vérifié** (étude non relue en entier).
- **[Fait vérifié]** Le noyau n’a aucun niveau « programme » : un seul portefeuille, tous les projets de l’espace, sans regroupement (`docs/studio/STUDIO_IMPLEMENTATION_PLAN.md:187`, relevé du plan ; code `src/backend/modules/portfolio/index.ts`, non relu ici).
- **[Décision]** Les méthodes de référence MSP et MoP font partie de la liste du propriétaire (D-139, cité dans l’étude, section 0) ; leur forme n’est pas décidée.

## 2. Où le code est déjà extensible

- **[Fait vérifié]** Membres facultatifs : tout membre neuf du format 2 est facultatif et le schéma est strict (`method-v2.ts:213-224`) ; une clé inconnue donne la phrase unique « version plus récente » (`method-reader.ts:187-189`).
- **[Fait vérifié]** Blocs de modules : `modules` est un dictionnaire libre (`method.ts:530`) ; chaque module contrôle son bloc par `validateMethodBlock` (`src/backend/modules/types.ts:764`). Une extension de contenu propre à un module n’a donc pas besoin d’un nouveau format de méthode (**hypothèse** : lecture du contrat, non éprouvée par un essai ici).
- **[Fait vérifié]** Enveloppe de fichier : `requires.methodFormat` et `requires.modules` sont déjà portés ; des modules inconnus sont signalés « à vérifier » (`pack.ts:63`, `pack-import.ts:127-134`). Le type de dépendance n’admet aujourd’hui que `document_template` (`pack.ts:55`).
- **[Fait vérifié]** Identifiants opaques par genre (`doc_`, `reu_`, `pt_`, `regle_`, `cat_`, `pre_`) : un nouveau genre d’élément s’ajoute dans `src/core/studio/ids.ts` (`METHOD_ELEMENT_KINDS` `:12-14`, `METHOD_ELEMENT_PREFIXES` `:16-23` ; ADR-0019, « Identifiants »).
- **[Fait vérifié]** Une signature d’en-tête existe déjà pour le **fichier du projet** : clé Ed25519 gardée dans le coffre du poste, créée « au premier geste qui signe » ; la signature « atteste d’où vient le fichier et qu’il n’a pas changé ; elle n’autorise rien et ne chiffre rien » (`src/backend/modules/projectfile/signature.ts:2-8`). Le plan SM-35 parle d’un fichier **de méthode** : c’est un autre objet, non construit (aucune occurrence de « signature » dans `src/core/studio/pack.ts`, section 5).

## 3. Contraintes à respecter par tout lot d’extension

- **[Décision]** Un seul responsable modifie un contrat à la fois ; les inventaires à tenir sont énumérés par ADR-0019 « Ajouts réservés » (`docs/ARCHITECTURE_DECISIONS.md:310-320`) et par le plan, § « Un seul détenteur par contrat » (`STUDIO_IMPLEMENTATION_PLAN.md:56`).
- **[Décision]** R-ANCIEN : mettre à jour le point d’abord, puis tous les postes ; un poste sans le lot refuse toute opération qui porte une définition du format 2 (ADR-0019). Un format 3 ajouterait la même contrainte.
- **[Décision]** Une migration d’espace est à sens unique (page 05) ; toute extension qui en demande une doit être annoncée comme telle (`docs/exploitation/RETOUR_ARRIERE_STUDIO.md`).
- **[Décision]** Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle d’IA pour les fonctions essentielles (`CLAUDE.md`, « Construction »).
- **[Décision]** La méthodologie d’une organisation est un pack facultatif, jamais une règle codée dans le noyau (`CLAUDE.md`, « Vérité et traçabilité »).
- **[Décision]** Rien d’un format n’est annoncé « terminé » sans preuve sur le produit assemblé (`CLAUDE.md`, « Restitution »).

## 4. Chemin conseillé pour une extension de contrat (lecture, non règle écrite)

1. **[Hypothèse]** Vérifier le registre des responsabilités et lancer `npm run lint:overlaps` avant d’élargir un chantier (`CLAUDE.md`, CTRL-5).
2. **[Hypothèse]** Écrire d’abord l’essai qui échoue (méthode du plan, `STUDIO_IMPLEMENTATION_PLAN.md:36`) ; vérifier la parité des deux juges (`tests/unit/sm13-lecteur.test.ts`, `sm13-un-seul-lecteur.test.ts`).
3. **[Hypothèse]** Étendre le schéma par `.extend`, jamais par recopie, comme `method-v2.ts` (ADR-0019).

## 5. Vérifications faites pour cette page

- **[Fait vérifié]** Plan relu aux lignes citées ; la ligne 49 du plan est la seule mention d’un « format 3 ». Recherche du mot « signature » dans `src/core/studio/pack.ts` : aucune occurrence (commande exécutée le 2026-11-12).

## 6. Éléments déjà « reportés » par le journal de développement

- **[Proposition]** `docs/studio/STUDIO_DEVELOPMENT_STATUS.md:46` liste, comme reportés et non comme prévus : « Rétablir l’étape » (ARB-I-12), conditions d’entrée (ARB-R-15), mode graphique (§20 de la mission), méthode par défaut réglable (ARB-R-19, `builtin.simple` reste), import depuis un document (§14 de la mission).
- **[Point ouvert]** Cette liste date de la version 2 du journal (2026-11-04) ; son état actuel n’a pas été revérifié lot par lot pour cette page.
- **[Hypothèse]** Aucune de ces fonctions n’a été cherchée dans le code ni dans les branches non intégrées pour cette page ; avant d’affirmer qu’une fonction manque, appliquer la consigne de `CLAUDE.md` (chercher aussi dans les branches non intégrées).

## Limites et points ouverts

- **[Point ouvert]** Si SM-28 est lancé, le format 2 change (ADR-0019 le dit révisable) : cette page et la page 06 devront être relues.
- **[Point ouvert]** La forme de MSP et MoP (niveau projet ou nouveau niveau) n’est pas décidée ; SM-38 est conditionnel.
- **[Point ouvert]** SM-35 est facultatif : il n’est ni planifié ni construit ; la forme d’une signature de fichier de méthode (clé, emplacement du membre dans l’enveloppe) n’est pas décidée.
- **[Non vérifié]** `src/backend/modules/portfolio/index.ts` et les contrats de portefeuille n’ont pas été relus pour cette page ; le relevé repris est celui du plan.
