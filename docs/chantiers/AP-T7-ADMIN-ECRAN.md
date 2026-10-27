# AP-T7-ADMIN-ECRAN — Assistant Administration, tranche T7 : écran de l'assistant Administration

- **Branche** : `claude/ap-t7-admin-ecran` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel : critère écran de J2)
- **État** : lancé le 2026-10-27 par ORCH (vague 43, après T2, T4 et T5 fusionnées). Décisions D-47 à D-49.
- **Estimation** [H] : 4 à 8 $ (1 point). Observé : T5 2,29 $.

## Mission

Exécute **T7** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.4, relecture §6) et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T7 l. ≈ 1069-1078). Lis les fiches des tranches fusionnées et leurs « Demandes » : `docs/chantiers/AP-T2-ADMIN.md` (**constats B et C**, mention fixe des blocs non reconnus), `AP-T5-PANNEAU.md` (`AnswerView.tsx`, **à réutiliser sans le modifier**), `AP-T4-ACCORD.md` (`AssistantConsentChoices.tsx`), `AP-T6-REPONSES.md` (réponses gardées à portée nulle).

À faire (rouge d'abord, puis vert) :
1. **`AdminAssistantPanel.tsx` (nouveau)**, monté dans `ProvidersPage.tsx` (point de montage) : onglet **absent sans accord Administration** ; question avec choix du **modèle « Essentiel »** par « Toutes les rubriques » ; **aperçu exact avant envoi** (versions publiées envoyées, requête exacte, mention fixe, classes de données, coûts saisis ou « inconnu », **mention des textes de configuration des méthodes envoyés tels quels**, blocs de modules non reconnus « non envoyés ») ; envoi ; réponse en texte brut par `AnswerView.tsx` ; **sources = clés de méthode** (une réponse en prose sans source se montre « aucune source vérifiée ») ; échec listé **sans le message du fournisseur** ; relance (réponse gardée retrouvée) ; suppression d'une réponse ; une demande à la fois.
2. **`AssistantConsentChoices.tsx`** : ajout de la case « Administration » (fichier créé par T4, passage à T7 : une tranche à la fois), non cochée d'avance ; essais d'accord adaptés (`providers-assistants-accord.spec.ts`).
3. e2e **sur l'application assemblée** : `tests/e2e/providers-assistant-administration.spec.ts` (nouveau, serveur simulé : onglet absent sans accord, accord, question, aperçu, envoi, réponse sourcée par clés de méthode, échec sans message brut, relance) ; essais web `tests/unit-web/assistant-administration*.test.ts` (**sans importer `src/backend`**) ; rejoue `providers`, `providers-assistant-projet`, `providers-assistants-accord`, `providers-meeting-source` (deux passes après `node scripts/build.mjs`). **Preuve visuelle** : ouvre l'onglet, **lis les captures** à chaque étape et dis ce qui est affiché.
4. Aucun libellé « vérifié » ; la limite « réglages et clés par poste » (D-48) rappelée ; accessibilité clavier.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*` et `unit-web` ciblés verts. **Statut maximal : « intégré (Linux), serveur simulé »**. Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : moteur serveur (T2 fusionné), `AnswerView.tsx` (T5), contrats, `service.ts`.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/AdminAssistantPanel.tsx` (nouveau), `src/renderer/features/providers/ProvidersPage.tsx` (uniquement le point de montage), `src/renderer/features/providers/AssistantConsentChoices.tsx` (uniquement la case « Administration »), `src/renderer/features/providers/providers.css`, `src/renderer/features/providers/reads.ts` (passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/e2e/providers-assistant-administration.spec.ts` (nouveau), `tests/unit-web/assistant-administration*.test.ts` (nouveaux), `tests/e2e/providers-assistants-accord.spec.ts` (uniquement la case ajoutée)
- `docs/chantiers/AP-T7-ADMIN-ECRAN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et les retours de T2, T4 et T5.
2026-10-27 — T7 démarrée sur `f81c718` (tête de `claude/scr-integration` = base de la branche, dépôt propre). Lus : fiche, plan AP (§3.4), fiche de référence (T7, §2.3), fiches T2, T5, T4, T6, `ProjectAssistantPanel.tsx`, `AnswerView.tsx`, `AssistantConsentChoices.tsx`, `ProvidersPage.tsx`, `admin-context.ts`. `npm ci --ignore-scripts` réussi ; `ensure-electron` : échec aux trois premières tentatives (réseau), réussi à la relance.
2026-10-27 — Essais écrits d'abord et constatés rouges : `assistant-administration.test.ts` (module `AdminAssistantPanel` absent : « no tests »), `assistant-administration-accord.test.ts` (3 échecs : pas de case Administration), e2e `providers-assistant-administration.spec.ts` (rouge à l'étape 1 : 2 cases au lieu de 3). Puis verts : unit-web 16 + 3 ; e2e vert deux passes.
2026-10-27 — Construit : `AdminAssistantPanel.tsx` (monté dans `ProvidersPage.tsx` seulement si une connexion activée est accordée à « Administration »), case « Administration » dans `AssistantConsentChoices.tsx`, `providers-assistants-accord.spec.ts` adapté (3 cases, Administration non cochée). `providers.css` et `reads.ts` : inchangés (rien à y ajouter).
2026-10-27 — Relecture adversariale de mon diff : un écart corrigé avant essai (la mention fixe « textes de configuration envoyés tels quels » venait en double : le serveur la dit déjà ; le panneau ne l'ajoute que si elle manque). Vérifié : texte brut (HTML non interprété), double clic (une requête), corps reçu = aperçu, clé de méthode sans bouton (aucun objet à ouvrir), réponse d'un autre compte (panneau monté sous la clé du compte), message du fournisseur jamais affiché.
2026-10-27 — Vérifié : `npm run typecheck` (deux projets) code 0 ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` « aucun chevauchement trouvé » ; `npx vitest run tests/unit-web providers` : 808 essais, 803 réussis, 5 échecs hors fichiers attribués (demandes 1 et 2) ; e2e `providers`, `providers-assistant-projet`, `providers-assistants-accord`, `providers-meeting-source`, `providers-assistant-administration` après `node scripts/build.mjs` : deux passes, 1 test sur 1 réussi chacune. Statut : « intégré (Linux), serveur simulé ».
2026-10-27 — Preuve visuelle (captures non committées, `test-results/screens/ap-t7-*.png`, relues) : 01 dialogue d'accord avec trois cases vides (Réunion — actions, Projet — questions et point, Administration — configuration, données listées : consignes fixes, versions publiées des méthodes), bandeau « Modèle Essentiel appliqué » ; 02 panneau « Assistant Administration — configuration » dans Fournisseurs, limite « Réglages et clés par poste… testé sur serveur simulé » (aucun « vérifié »), bouton d'aperçu grisé sans question ; 03 aperçu : « ce poste », classes, six versions publiées (builtin.blank, phases, simple 1.0.0 à 1.3.0), mention « textes envoyés tels que saisis », POST, 34381 caractères, coûts « inconnu », requête exacte repliable ; 04 réponse en texte brut (`<img …>` et `<b>` visibles comme texte), sources « builtin.simple — vérifiée » et « zz.inconnue — non vérifiée », sans bouton, note « clés de méthode » ; 05 réponse sans source : pastille « Aucune source vérifiée » et réponse précédente retrouvée dans « Réponses gardées » ; 06 relance : deux réponses gardées, « Reposer cette question » / « Effacer cette réponse » ; 07 échec : « Aucune réponse. Le fournisseur a rencontré une erreur : réessayez plus tard. » (« Panne simulée » absente).

## Demandes au coordinateur

1. **`tests/unit-web/assistant-accord.test.ts` (T4, hors fichiers attribués)** : deux essais sont rouges depuis la case « Administration » : « une case par assistant… pas Administration » (l. ≈ 46-49 : attendre `['meeting-actions', 'project', 'administration']`) et « aucune case cochée d'avance… » (≈ l. 57 : trois `<input>` au lieu de deux). Mes essais `assistant-administration-accord.test.ts` couvrent déjà les trois cases.
2. **Échecs préexistants hors fichiers** (rouges aussi sur la base `f81c718`, sans mes changements) : `tests/integration/providers-access.test.ts` (« compte sans droit de proposer… »), `providers-message-garde.test.ts` (deux essais « mode équipe »). Non liés à T7.
3. **Mention serveur « projet » pour l'Administration** : la mention fixe d'une réponse sans source (`answer.ts`, T1a) dit « ne s'appuie sur aucun élément du projet envoyé » ; pour l'Administration, « méthode » conviendrait. Texte à adapter par le responsable de `answer.ts`.
4. **Constat B de T2 confirmé à l'écran** : une réponse en prose sans clé reste « aucune source vérifiée » ; si la prose doit citer des clés, `answer.ts` est à modifier (décision ouverte).
5. **Placement** : le panneau est dans « Fournisseurs », sous « Assistants », visible seulement avec une connexion accordée à « Administration » ; pas d'onglet (la rubrique n'en a pas). À confirmer.
6. **Droits en équipe** : un compte sans droit `providers.askPreview` / `providers.ask` voit le refus du serveur dans le bandeau d'erreur (le refus est inscrit au Journal) ; aucun essai e2e en équipe (T5 en a un pour la portée partielle). Limite.
7. **Registre / STATUS** (coordination) : UC-41, critère écran de J2 : « intégré (Linux), serveur simulé », jamais « vérifié ». Guide (T16) : limite « poste » à écrire.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
