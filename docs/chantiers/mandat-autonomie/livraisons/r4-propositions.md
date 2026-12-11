# Livraison r4-propositions — propositions typées point par point, « à confirmer » (mandat D-288, vague 11, CH-386)

- Branche `claude/project-thread-jkzuj4` (branche désignée par la session, fil du projet, COMMUN § 6), base
  `b5ab4550c8292f3a16dad4af14beec9e7d36fe79`.
- Lignes : **RD-3b** (propositions typées par point, extrait et point d'origine), **RD-3d** (ce qui n'a pas été décidé arrive
  « à confirmer »), revue humaine (consigne § 1.3).
- Décision appliquée : **D-289 (Q6)** : l'assistant est facultatif ; tout ce qu'il rend reste une proposition ; sans assistant, le
  parcours manuel est entier (inchangé).
- Statut : **livré sur la branche, non intégré**. « Terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire envoie le compte rendu de la réunion à l'assistant (onglet « Assistants », réunion source, ou extraction depuis la
transcription). Dans l'onglet « Propositions » de la réunion, une nouvelle section **Propositions de l'assistant, point par point**
range les propositions sous chaque point de l'ordre du jour (ou « Hors ordre du jour »), avec leur nature (Action, Décision, Réserve,
Question), leur extrait et, s'il y a lieu, **À confirmer : négation / non tranché / hypothèse / date remplacée / question ouverte /
citation non vérifiée / signalé par l'assistant**. Elle **accepte**, **corrige puis accepte** ou **écarte** chacune ; une proposition
« à confirmer » demande un second geste (**Je confirme : accepter**). Tant qu'elle n'est pas acceptée, une « à confirmer » figure au
brouillon de compte rendu dans la section des points à confirmer, jamais parmi les propositions fermes. Une réponse mal formée est
refusée avec le message « La réponse de l'assistant n'est pas exploitable (…) : aucune proposition créée. ».

## Fonctionnement (résultat vérifié)

- **Consignes** (`MEETING_ACTIONS_SYSTEM`) : réponse `{"points":[{"point","propositions":[{"nature","title","assignee","due","excerpt",
  "a_confirmer"}]}]}`. Le message envoyé reste exactement « Compte rendu :\n\n<texte affiché> » : **aucun intitulé de l'ordre du jour
  n'est envoyé** (vérifié en intégration sur le corps de la requête).
- **Lecture stricte** (`parseMeetingActions`, pure) : clé inconnue, nature hors liste, point non textuel, `a_confirmer` non booléen,
  élément non objet, réponse tronquée ou texte libre → `null` : la réponse entière est refusée, rien n'est écrit (trace d'échec seule,
  comme avant).
- **Point d'origine** (`pointOf`, pure, local) : l'intitulé rendu par l'assistant s'il désigne un point de la réunion (numérotation et
  casse ignorées), sinon le dernier point dont l'intitulé ouvre une ligne du texte envoyé avant la citation, sinon hors ordre du jour.
  L'ordre du jour est lu par `meetings.get` avec les droits du compte ; refus ou source qui n'est pas une réunion → aucun point.
- **« À confirmer »** (`undecidedReason`, pure) : négation de la décision (« non validé », « n'a pas été accepté », « rien n'a été
  décidé », « pas prise », « pas encore arbitré »), non tranché (« reste à valider », « en suspens », « à revoir »), hypothèse (« si »,
  « sous réserve », « à condition », « sauf »…), date remplacée (deux dates et un mot de remplacement ou un « non » entre elles :
  « mardi, finalement jeudi », « Mardi ? Non, jeudi ») ou report vers une date (« reporté à jeudi »). **Date retenue** : relevée
  dans le texte par `replacedDateKept` (ligne de la citation, sinon citation annoncée, sinon titre), gardée avec la proposition
  (« … · date retenue « jeudi » ») et montrée à l'écran et au compte rendu ; une échéance proposée par l'assistant n'est pas
  vérifiable contre « jeudi » : un avertissement le dit à l'envoi (code `date-retenue`, forme codée seule dans la trace). Lue sur la **ligne entière** du texte envoyé qui porte la citation, sur la citation annoncée et sur le titre.
  Une question est toujours à confirmer ; une décision ou une réserve sans citation vérifiée aussi ; l'assistant peut ajouter
  `a_confirmer`, jamais en retirer.
- **Types** (`natureTypes`) : action et question → type choisi pour l'extraction ; décision → premier type au trait `decision` ;
  réserve → type du rôle « Réserves » de « Recette et qualité ». Nature sans type : non créée, avertissement (code
  `nature-sans-type`, forme codée seule dans la trace, AP-FIN-C).
- **Provenance** : une ligne écrite par Project OS en tête de `Proposal.sourceExcerpt` (« Point « Budget » · Décision · à confirmer
  (négation) »), relue par `readAssistantHeader` pour les seules propositions de source `ai`. Absente pour une action ferme hors point
  (extrait identique à avant).
- **Compte rendu** (`minutes.ts`) : section `uncertain` = points incertains (comme avant) puis propositions d'assistant en attente « à
  confirmer » ; elles sortent de la section `pending`. Type de réunion sans section `uncertain` : elles restent en `pending` avec la
  mention « à confirmer ».
- **Mode équipe** (`recordingGuard.defer`) : les brouillons publiés n'ont qu'un type et pas de provenance ; seules les actions fermes
  du type choisi y sont présentées, les autres sont dites dans un avertissement (jamais publiées comme fermes).

## Couverture

| Ligne | Preuve |
|---|---|
| RD-3b types et point | unitaire `tests/unit/mandat-r4-propositions.test.ts` (propositions typées, `pointOf`) ; intégration `tests/integration/mandat-r4-propositions.test.ts` (types de la méthode, point retrouvé localement, extrait gardé) ; e2e `tests/e2e/mandat-r4-propositions.spec.ts` (sections par point à l'écran) |
| RD-3d « à confirmer » | unitaire (négation, non tranché, hypothèse, date remplacée, report, citation tronquée, sans citation, prudence de l'assistant) ; intégration et e2e (compte rendu, section « Points à confirmer ») |
| Revue | e2e : une acceptée, une « à confirmer » acceptée après le second geste, une corrigée puis acceptée, une écartée avec motif, une annulée puis lue au compte rendu |
| Refus | unitaire (10 réponses hors format, tronquée, hostile) ; intégration ; e2e (panne : réponse mal formée, rien d'écrit) |
| Mode équipe | intégration (brouillons : action ferme seule, avertissement) |

Non couvert : accès limité (V1 sans comptes, D-291 Q25 ; la section lit `proposals.list` avec `callIfAllowed`) ; qualité réelle de
l'extraction en français (Q12, ci-dessous).

## Changements visibles

- Nouvelle section de l'onglet « Propositions » de la réunion (ci-dessus). Libellés : « Accepter », « Corriger puis accepter »,
  « Écarter », « Je confirme : accepter », « J'ai vérifié : accepter » (doublon possible, même règle du noyau `proposalAlerts` que
  l'onglet « Assistants », comparée aux propositions en attente de toute origine), « Confirmer l'écart ».
- Onglet « Assistants » : une proposition « à confirmer » porte le badge « À confirmer : raison » au lieu de « À valider » ; « Valider »
  demande alors « Je confirme : accepter » (avec les alertes s'il y en a). Onglet « Propositions » du projet : même second geste ; il
  ne joue en pratique jamais, les propositions de création d'un assistant y étant renvoyées vers l'onglet « Assistants » (garde).
- Description de l'assistant « Réunion — actions » (accord dans « Fournisseurs ») : mentionne les quatre natures et « à confirmer ».
- Message d'une réponse inexploitable : précise le format attendu.
- Compte rendu : les propositions d'assistant « à confirmer » passent de « Propositions en attente » à la section des points à
  confirmer, avec la mention « — à confirmer (raison), point « … » ». Les comptes rendus déjà générés ne changent qu'à la régénération.
- Ancien format de réponse `{"actions":[…]}` : toujours lu ; les règles locales s'y appliquent désormais (une action dont l'extrait
  dit « non validé » arrive « à confirmer » avec la ligne « Hors ordre du jour · Action · à confirmer (négation) »).

## Contrat et migration

Aucun changement de contrat (`src/core/contracts/**` non touché ; l'ajout prévu à `recordings.ts` n'a pas été nécessaire). Aucune
migration. `ProposedAction` (noyau, hors contrat) gagne quatre champs facultatifs.

## Fichiers modifiés

`src/core/providers/assistants.ts`, `src/backend/modules/providers/service.ts`, `src/core/meetings/minutes.ts`,
`src/renderer/features/meetings/ReviewPanel.tsx`, `docs/guide/09-reunions-enregistrements.md` ; relance 1 (attribués par la
coordination) : `src/renderer/features/providers/AssistantsTab.tsx`, `src/renderer/features/projects/ProposalsTab.tsx` ; essais neufs
`tests/unit/mandat-r4-propositions.test.ts`, `tests/integration/mandat-r4-propositions.test.ts`,
`tests/unit-web/mandat-r4-propositions-ecrans.test.ts`, `tests/e2e/mandat-r4-propositions.spec.ts`.
`ProposalDialog.tsx` n'a pas eu à changer. Aucune feuille de style touchée.

## Commandes exécutées (session Cloud, préparation COMMUN § 6 complète, historique complet)

- Rouge sur la base : unitaire en échec d'import ; intégration 3 sur 4 rouges (le refus d'une réponse mal formée passait déjà).
- `npx vitest run tests/unit/mandat-r4-propositions.test.ts tests/integration/mandat-r4-propositions.test.ts` : 33 + 5 verts.
- Voisins, par groupes : unit `providers*`, `minutes*`, `meetings*`, `recordings*` (218 verts) ; unit-web (74) ; intégration
  `providers*` (160), `meetings*`/`ap-fin*`/`audit-provider*`/`c1*`/`mandat-rd-4g*` (113), `recordings*`/`acces-rattachement*`/
  `access-recordings` (153) ; tous les autres essais qui citent l'assistant ou le compte rendu (59 fichiers, 662 verts) ; essais des
  guides (30 fichiers, 404 verts).
- e2e, un à la fois : `mandat-r4-propositions` (1 vert), `w3-3-reunion-assistee` (2), `providers-meeting-source` (1),
  `mandat-rd-4g-partielle` (1), `mandat-r2-source` (3), `providers-assistant-projet` (1), `proposals` (1) : tous verts.
- `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` (statique) : aucun chevauchement.
- `node scripts/controle/check-overlaps.mjs --chantier MANDAT-AUTONOMIE --base b5ab4550c --branche
  MANDAT-AUTONOMIE=claude/project-thread-jkzuj4` (mode branche) : verdict « chevauchement à résoudre », 7 `HORS_ATTRIBUTION`, tous dus
  aux chemins abrégés de l'inscription de la vague 11 (`assistants.ts`, `providers/service.ts`, `ReviewPanel.tsx`, la note et les trois
  essais `mandat-r4*`) : ce sont bien les fichiers attribués par la consigne ; aucun chevauchement avec une autre tranche.
- Relance 1 : unitaire et intégration neufs 36 + 5 verts ; unit-web neuf 2 verts, avec `m1-mots-ecrans`, `ui-plural-unique` et les
  écrans d'assistant et de propositions (14 fichiers, 196 verts) ; voisins rejoués (mêmes groupes, 218 / 74 / 160 / 113 / 153 / 664 verts) ;
  e2e un à la fois : `mandat-r4-propositions`, `w3-3-reunion-assistee` (2), `providers-meeting-source`, `providers-assistant-projet`,
  `proposals`, `providers-assistants-accord` (2), `sm25-assistant` (2) : tous verts ; typecheck 0 erreur, frontières conformes.
- `tests/unit/` complet non rejoué (consigne : petits groupes).

## Mutations (une à la fois, restaurée ensuite ; toutes rougissent)

M1 négation retirée ; M2 hypothèse retirée ; M3 date remplacée sans mot de remplacement ; M4 l'assistant retire la prudence ; M5 nature
hors liste acceptée ; M6 clés inconnues acceptées ; M7 point sans repli sur la citation ; M8 ligne de provenance lue hors source
assistant ; M9 compte rendu : « à confirmer » laissée en attente ; M10 section des points à confirmer sans propositions ; M11 provenance
non gardée par le service ; M12 type unique pour toutes les natures ; M13 mode équipe sans filtre « à confirmer ». Relance 1 : M14 date
retenue non relevée ; M15 « non » entre deux dates ignoré ; M16 « pris » retiré ; M17 onglet « Assistants » sans « Je confirme » ;
M18 revue sans alertes de doublon.

## Commits

- `68e43e1f2ff75d7a7303fa36aea36836f8f2d9f5` étape 1 (analyse, service, compte rendu, essais)
- `418728652bde60c53a284a1f9e9ffba272d3dd90` étape 2 (revue de la réunion, e2e)
- `ee6b6ecf59fa309521e858857c49301334d015d5` suites de la relecture, guide 09
- `35ecf327b1dfa940c5774879c0f52f5a92140407` note de livraison
- relance 1 : commit unique (tête de branche donnée dans le message de fin)

## Relecture indépendante (agent en lecture seule)

Retenu et corrigé : règle locale lue sur la ligne entière de la citation (une citation tronquée masquait « non validée ») ; décision
ou réserve sans citation vérifiée « à confirmer » ; formulaires « Je confirme » et « Écarter » refermés après le geste ; texte d'aide
exact quand le type de réunion n'a pas de section des points à confirmer ; commentaire de `readAssistantHeader` ramené à sa vraie
garantie ; libellé du type de la méthode au compte rendu (sauf Question) ; « non tranché » et report vers une date ; essais du mode
équipe et des gestes corriger, écarter, confirmer à l'écran.

Non retenu :
- **Refuser l'ancien format `{actions}`** : une trentaine d'essais existants hors de mes fichiers (serveur simulé, `DEFAULT_REPLY`)
  l'emploient ; le refuser les casserait sans pouvoir les corriger ici. Il reste lu, sans nature ni point, avec les règles locales.
  Passage proposé ci-dessous.
- « par ? » si le nom du décideur manque : motif préexistant, repris tel quel.

## Choix de la session, à confirmer

1. **Question → action à confirmer** (y répondre) : aucune méthode n'a de type « question ». Réversible.
2. **Provenance dans `sourceExcerpt`** (première ligne écrite par Project OS) plutôt qu'une colonne : la table `proposals` et la
   liste des propositions de la réunion appartiennent à d'autres modules. Une colonne dédiée serait plus propre (passage ci-dessous).
   Garantie : l'assistant ne peut pas forger la ligne (point tiré de l'ordre du jour local) ; un appel direct `proposals.create` avec
   la source `ai` le pourrait (faible enjeu, poste d'une seule personne).
3. **Ordre du jour non envoyé** : le point est retrouvé localement ; l'envoi reste « le texte affiché et des consignes fixes ».
4. **Enregistrement non partagé** : l'extrait d'une proposition tirée d'une transcription porte désormais aussi le point et la raison
   « à confirmer » (classification, aucun texte de la transcription).
5. **Mode équipe** : seules les actions fermes deviennent brouillons (le reste est dit) tant que les brouillons n'ont ni type par
   nature ni provenance.

## Relance 1 de la coordination (moment C)

1. Date remplacée : `replacedDateKept` appelée dans `parseMeetingActions` ; date retenue gardée, montrée (revue, onglet « Assistants »,
   compte rendu), écart avec l'échéance de l'assistant signalé ; essais unitaires, unit-web et e2e.
2. Doublons dans la revue de la réunion : alertes du noyau, « J'ai vérifié : accepter », alertes aussi dans « Corriger puis
   accepter » ; le passage sur `meetings/service.ts` est retiré.
3. `NATURE_LABELS` renommé `ASSISTANT_NATURE_LABELS`.
4. Second geste dans l'onglet « Assistants » (`ValidationControls`, `toConfirm`) et l'onglet « Propositions » ; essais unit-web et e2e.
5. Contrôle des chevauchements en mode branche cité ci-dessus.
6. Règles élargies (pris, arbitré, à revoir, sauf, « non » entre deux dates) avec les cinq phrases de la relance en essai.

## Suites ouvertes (hors intégration, décision de la coordination)

- `src/backend/modules/core/migrations.ts` et `proposals.ts` (ou `meetings`) : colonne de provenance structurée (nature, point,
  « à confirmer ») au lieu de la ligne de tête, si la coordination préfère (migration en ajout seul, empreinte à recalculer dans
  `tests/unit/migrations-frozen.test.ts`).
- `tests/helpers/simulated/assistant-server.ts` (`DEFAULT_REPLY`) puis `parseMeetingActions` : passer au format par points et retirer
  l'ancien format `{actions}`.
- `src/backend/modules/recordings/service.ts` et `recordingShares` : brouillons du mode équipe avec type par nature et provenance.

## Phrases du guide pour la coordination

Aucune (le paragraphe est posé dans le guide 09, section « Propositions de l'assistant, point par point »).

## Questions pour le propriétaire

Aucune bloquante. Les choix ci-dessus sont prudents et réversibles.

## Limites

- **Q12** : aucune mesure de la justesse sur de vrais comptes rendus français ni avec un vrai modèle ; les règles locales sont des
  expressions simples (elles peuvent marquer « à confirmer » à tort, par prudence, et manquer des tournures). Aucun poste Windows ni
  fichier Office réel joué.
- La transcription n'a pas d'intitulés de points : sans repère, les propositions qui en viennent restent souvent « Hors ordre du jour ».
- Écran vérifié sous Linux (Electron, xvfb) seulement.
