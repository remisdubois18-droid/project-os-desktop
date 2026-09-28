# Chantier K — Collaboration : comptes, rôles et permissions (lots C1, C2)

- **Branche** : `claude/chantier-k-collaboration` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-36 (« Administrateur : gérer comptes, rôles et droits. Un utilisateur n'accède qu'aux opérations
  autorisées ; le mode local individuel n'exige pas un annuaire ») ; préparation d'UC-42 (décisions techniques de la
  synchronisation, **sans** réplication dans cette mission) ; UC-37 pour l'audit des droits (journal existant)
- **Décisions du propriétaire** (lire les rapports) : R-01 (application finie avec droits d'équipe), R-03
  (`REP-20260927-2150-R-03`, `-2200-R-03`, `-2203-R-03` : comptes et rôles, même espace depuis plusieurs ordinateurs,
  hébergement local ou cloud au choix, aucun obligatoire, hors ligne conservé), **R-21**
  (`REP-20260928-0615-R-21` : « prévoir toutes les possibilités »), R-29 (octroi des permissions d'extension,
  s'appuie sur ces rôles plus tard). Résolutions techniques RC-01 et **RC-03** (catalogue déduit, précisions tenues
  par K seul, règle par défaut ; `docs/coordination/REGISTRE_DECISIONS.md`).
- **Conception de référence** : `docs/conception/COLLABORATION.md` (§3 à §8) ; aide-mémoire OWASP sur l'autorisation
  (https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- **Dépend de** (lecture seule) : API interne et dispatcher (`src/backend/api/dispatcher.ts`), crochet de contrôle
  d'accès **`guardApi`** pré-câblé le 2026-09-28 (`src/backend/modules/types.ts`, test
  `tests/integration/api-guard.test.ts`), contrat de toutes les méthodes (`API_PARAM_SCHEMAS`,
  `src/core/contracts/api/index.ts`), session et auteur des écritures (`WorkspaceSession.actor`, profil local
  `profile.*`), historique en ajout seul (`history.*`, table `events`), coffre des secrets du poste
  (vue du module reçue dans son contexte, `ctx.secrets`, clés `access/…`, `src/backend/app/secrets.ts`) si un secret local est nécessaire.
- **Responsable** au registre : lignes `UC36.comptes-droits` et `UC42.synchronisation` (décisions techniques
  seulement dans cette mission).

## Principes (confirmés par le propriétaire, R-21)

- Rôles et permissions **personnalisables**, **aucune liste fermée de rôles imposée**.
- **Catalogue de toutes les capacités** ; portées **espace, projet, objet** ; **règles explicites**.
- **Préréglages modifiables** (administrateur, responsable de projet, contributeur, valideur, observateur),
  proposés **seulement comme aide** (copiés, puis modifiables ou supprimables).
- **Nouveau module = permissions ajoutables au catalogue**, sans modifier le cœur.
- **Refus par défaut** d'un accès non accordé ; contrôle effectif côté autorité **et** localement ; **audit** ;
  **aperçu des permissions effectives**. Ce besoin ne veut pas dire accorder tous les droits à chacun.
- **Mode individuel inchangé** : un espace sans équipe n'a ni compte ni annuaire ; son propriétaire a toutes les
  capacités. **Aucun test existant ne doit changer de comportement** tant qu'un espace n'est pas passé en équipe.
- Aucune dépendance obligatoire à un serveur, un cloud ou un abonnement ; aucune règle métier d'organisation.

## Choix techniques de départ (coordination, réversibles ; à confirmer ou corriger par ADR proposée)

- **Capacité** = une méthode d'API (`items.create`, `phases.decide`, `documents.validate`…). Le catalogue se
  **déduit automatiquement** de toutes les méthodes de `API_PARAM_SCHEMAS` : une méthode ajoutée par un autre chantier
  y apparaît sans rien modifier (RC-03). K précise dans ses propres fichiers (`src/core/access/**`, seul
  emplacement) : libellé, nature (lecture, écriture, administration), **résolution de la portée** à partir des
  paramètres (projet, objet, type d'objet), et la courte liste justifiée des méthodes **toujours permises** (ex.
  `app.info`, informations de l'espace ouvert). **Règle par défaut** d'une méthode sans précision : portée
  « espace », traitée comme une **écriture**, accordée seulement par une permission explicite — jamais permise par
  défaut en mode équipe. Les autres chantiers (L, M, N) ne déclarent rien : une portée plus fine pour leurs méthodes
  vous parvient par la coordination.
- **Portées** : la portée « objet » s'appuie sur les identifiants stables du noyau (UUID v7 des objets, projets et
  espaces) ; la portée « type d'objet » sur la clé du type dans la méthode du projet.
- **Publication des comptes rendus** (ligne `UC36.comptes-droits`, permission `minutes.publish` proposée par le
  chantier C, `docs/chantiers/C-reunions.md`, question C-6) : c'est la capacité `meetings.publishMinutes` du catalogue
  déduit, déjà soumise au contrôle du dispatcher. Le point de contrôle unique `assertCanPublish` du module Réunions
  (`src/backend/modules/meetings/service.ts`) n'est pas réécrit ; s'il doit consulter votre décision, c'est une
  demande au coordinateur. Aucune règle d'attribution par défaut (qui publie relève de l'organisation).
- **Identité des ressources** (ligne `UC36.comptes-droits` ; questions E-5 et F-4) : une ressource de la charge est
  aujourd'hui la valeur libre d'un champ `person` (capacités par projet et partagées). Le rattachement d'une
  ressource à un compte est à **proposer en ADR** ; les modules Finance et Portefeuille (fichiers de la coordination)
  ne sont pas modifiés dans cette mission.
- **Permission** = capacité (ou groupe de capacités) × portée (espace ; projet ; type d'objet ; objet) × règle
  facultative (condition sur l'objet, avec le langage de conditions des méthodes, `src/core/domain/conditions.ts`).
- **Rôle** = ensemble nommé de permissions ; **attribution** = compte × rôle × portée ; **permissions effectives** =
  union des attributions ; l'aperçu dit **pourquoi** (quelle attribution) une capacité est accordée ou refusée.
- **Point d'application** : le crochet `guardApi` du module `access` (appelé pour tout appel d'API, après la
  validation des paramètres ; une erreur `FORBIDDEN` dit quelle permission manque ; toute autre erreur d'un contrôle
  est une panne, rendue `INTERNAL`, et refuse l'appel). **Appels imbriqués** : un module qui appelle l'API
  (`ctx.app.call`, par exemple les 16 appels du module Extensions) passe par les mêmes contrôles, sans marque
  « interne » ; un module qui agit pour le compte courant n'a pas plus de droits que lui (test
  `tests/integration/api-guard.test.ts`). Si une lecture interne légitime doit échapper au contrôle, le **proposer**
  à la coordination, jamais la contourner. Les écritures qui ne passent pas par le dispatcher (application d'un
  connecteur, d'une extension, d'un import par les services du noyau) relèvent d'un second point de contrôle dans les
  services : le **proposer** à la coordination (moment B), ne pas modifier les services.
- **Courtier des extensions à code (chantier N)** : ses lectures passent par le dispatcher, donc par votre contrôle ;
  l'accord des permissions d'une extension reste à N. Publiez un **modèle de portée unique** (espace, projet, type,
  objet) dans `src/core/access/**` : N le reprendra pour l'octroi par rôles (lot X3) au lieu d'en concevoir un
  second.
- **Passage en espace d'équipe** : action explicite du propriétaire ; il devient le premier compte administrateur ;
  le refus par défaut s'applique alors. Retour au mode individuel : à concevoir (sans perte de l'historique).
- **Compte courant sur un poste** avant le point de synchronisation (C3) : choix du compte et, si retenu,
  authentification locale ; **limite à écrire en clair** : sur un seul poste, quiconque a accès aux fichiers de
  l'espace peut contourner un contrôle local ; l'autorité réelle viendra du point de synchronisation (C3). Ne jamais
  présenter le contrôle local comme une protection contre l'accès direct aux fichiers.

## Mission 1 (lots C1 puis C2)

1. **Décisions techniques proposées** (section « ADR proposées » de cette fiche ; la coordination les consigne) :
   comptes et identité (compte ↔ auteur de l'historique, passage en équipe) ; modèle et algorithme de décision des
   permissions ; protocole de synchronisation (journal d'opérations et horodatage logique hybride, ou bibliothèque de
   réplication éprouvée — licences évaluées avant adoption), **conception seulement** ; numérotation des références
   créées hors ligne ; chiffrement éventuel de la copie locale.
2. **C1 — contrats et catalogue** : contrat `access.*` (comptes, rôles, préréglages, attributions, catalogue,
   permissions effectives), logique pure dans `src/core/access/**` (catalogue déduit, résolution des portées,
   décision, préréglages), migrations `access.NNNN_nom`, audit (événements d'historique lisibles pour chaque
   changement de compte, de rôle, de permission, d'attribution, et pour les refus).
3. **C2 — droits appliqués** : `guardApi` du module `access` ; écrans de l'espace « Membres et rôles » (comptes,
   rôles personnalisables, préréglages, attributions, **aperçu des permissions effectives**), passage en espace
   d'équipe, choix du compte courant ; message clair à chaque refus.

Hors mission : point de synchronisation et réplication (C3 à C5), hébergements (C6, C7), masquage des boutons dans les
écrans des autres modules (lot « droits dans les modules », plus tard : un refus s'affiche déjà par le bandeau
d'erreur commun), octroi des permissions d'extension (chantier N, lot X3).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/access.ts` (méthodes `access.*` ; pré-câblé vide)
- `src/core/access/**` (logique pure : catalogue, portées, décision, préréglages, aperçu)
- `src/backend/modules/access/**` (migrations `access.NNNN_nom`, service, `guardApi`)
- `src/renderer/features/access/**` (section « Membres et rôles », choix du compte)
- `tests/unit/access*.test.ts`, `tests/integration/access*.test.ts`, `tests/e2e/access*.spec.ts`
- `docs/chantiers/K-collaboration.md`

Tout autre fichier est en lecture seule, en particulier le dispatcher, `src/backend/modules/types.ts`, la session, le
profil local, `docs/conception/COLLABORATION.md` et les registres de modules : les besoins vont dans « Demandes au
coordinateur ».

## Résultats attendus

1. Un espace individuel se comporte exactement comme aujourd'hui (toute la suite de tests existante passe sans
   changement).
2. Un propriétaire passe son espace en équipe, crée des comptes, crée ou copie des rôles (préréglages), attribue des
   rôles par espace ou par projet ; un compte n'accède qu'aux opérations autorisées ; tout refus est expliqué et
   tracé ; l'aperçu des permissions effectives dit pourquoi.
3. Toute méthode d'API, y compris celles ajoutées par un autre chantier, figure au catalogue sans modification du
   cœur.
4. ADR proposées rédigées (comptes, permissions, synchronisation, références hors ligne).

## Critères de validation

- Unitaires : refus par défaut ; union des attributions ; portées espace, projet, type, objet ; règle explicite ;
  préréglages copiés puis modifiés ; catalogue couvrant **toutes** les méthodes de `API_PARAM_SCHEMAS` : chaque
  méthode reçoit une règle, précisée ou par défaut (RC-03) ; le test liste pour information les méthodes sous la
  règle par défaut et **n'échoue pas** quand un autre chantier ajoute une méthode.
- Secrets : **aucun secret ni empreinte d'authentification** (mot de passe, jeton) dans un export, une sauvegarde ou
  un historique lisible ; l'export et la sauvegarde copient aujourd'hui toutes les tables des modules
  (`src/backend/modules/backup/export.ts`) : si K stocke une empreinte dans l'espace, demander à la coordination un
  crochet d'exclusion (fichier de la coordination), ne pas modifier la sauvegarde.
- Audit lisible : les libellés des événements du module `access` dans le journal (`JournalPage.tsx`,
  `history-text.ts`, fichiers de la coordination) sont pré-inscrits par la coordination ; un libellé manquant est une
  demande.
- Intégration : mode individuel inchangé ; mode équipe : chaque préréglage accepte et refuse ce qu'il doit, sur les
  API réelles ; refus tracés ; persistance après réouverture ; migration additive.
- e2e `tests/e2e/access*.spec.ts` (Electron réel) : passage en équipe → rôle personnalisé → attribution → changement
  de compte → action refusée avec message → aperçu des permissions → relance : état conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (une entrée par question, ID stable `K-<n>`, statut exact
`en attente d'une réponse`, session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

## ADR proposées

(à rédiger par le chantier)

## Journal

### 2026-09-28T07:47Z — LIV-20260928-0746-K reçu

- Session `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`, base vérifiée : `ecc747c`
  (`origin/claude/cool-curie-c6snmd`, même commit). Lu : `CLAUDE.md`, `docs/chantiers/README.md` (règles 1 à 13),
  cette fiche, `docs/coordination/README.md`, RC-01 à RC-04, revue du moment A (NOUVEAU-KLMN-1 à 14),
  `docs/conception/COLLABORATION.md`, dispatcher, `types.ts`, `api-guard.test.ts`, session, coffre du poste.
- Reste à faire : ADR proposées, lot C1 (contrat, logique pure, migrations, audit), lot C2 (garde, écrans, e2e).
