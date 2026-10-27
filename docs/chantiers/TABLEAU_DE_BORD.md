# Tableau de bord d'orchestration — séance et compte rendu

Tenu par la session ORCH (`session_0135WLGnCEnWVgubsVypGtC6`, branche `claude/orchestration-base`). Date : 2026-10-25.
Règle du propriétaire : **un chantier ou une action = une session séparée** ; ORCH ne garde que ce tableau et n'exécute aucun chantier.
Source : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` (résultat vérifié), `RECADRAGE_2026-10-25.md` (RC-20 à RC-24).

**Aucune session de chantier n'est lancée** : attente de la validation de ce tableau et des décisions D1 à D4 par le propriétaire.

## Contexte vérifié (2026-10-25)

- Arrêt général demandé par le propriétaire le 2026-10-25 : les sessions de domaine (CF, SD, UC08, AP, SEC, STU, SAV, PIL) sont en « PAUSE (non livré) », leurs branches gardent le travail (`docs/chantiers/README.md`, en tête).
- `git fetch --all --prune` fait : 127 branches distantes. Contrôle automatique `node scripts/controle/check-overlaps.mjs --statique` : « aucun chevauchement trouvé » (il ne voit que des signes, PROCEDURE.md).
- Sessions existantes liées : `ESSAI` (`session_017Bacj1JodoNHbCpVfxC79y`, terminée), `PIL` (`session_01QoYNqNXPuTcauJe2rArdeW`, terminée/pause), `STU` (`session_01F6BeQHFWuenvmwnqaVrSLd`, terminée/pause), `SAV` (`session_01RnDD3hWEAQPNf9uFEEqCKK`, terminée/pause), `SEC` (bloquée), `UC08`. Branche `claude/chantier-c-reunions` : chantier C clos.

## Chevauchements trouvés (moment A, lecture seule — verdict de ORCH, **revue indépendante pas encore faite**)

| Id | Chantiers proposés | Registre / fiche | Constat | Action proposée |
|---|---|---|---|---|
| CHV-1 | A5 (export HTML rangé dans la réunion), A6 (DOCX) | `UC32.compte-rendu-fichier` → **PIL** (prévu ; PIL-CR-0 à CR-2 ; fiche PIL §4.6, D-PIL-8/11/15) | PIL a déjà conçu « Créer le fichier » Word/ODT/PDF depuis la version publiée, rangé en pièce jointe de la réunion, avec marque (origine, version, format, empreinte). Aucun code livré (PIL-CR « en attente du contrat »). Même fonction. | **Ne pas créer A5/A6.** Décider : PIL reprend A5/A6 (modèle Word/ODT/PDF déjà dessiné) ou la fonction est déplacée (ligne déplacée, PIL prévenue). Voir D5. |
| CHV-2 | A4 (empreinte de la source) | Fiche PIL §4.6 : empreinte de la **pièce générée** ; `meetings/migrations.ts:78-88` : empreinte du compte rendu publié | Deux « empreintes » différentes (pièce fichier / données source). Probablement pas un doublon, mais le même fichier de migration `meetings` est visé par D-PIL-15 et A4. | Un seul responsable des migrations `meetings` à la fois ; A4 après PIL-CR-0 ou fusionné avec lui. |
| CHV-3 | A3 (section de compte rendu par type) | D-PIL-11 : liste `typeKey: 'cr.sections'` (balises de modèle) | Recouvrement possible entre la nature de section « liste d'objets d'un type » (A3) et les balises de liste du modèle PIL. Non tranché : comportements non comparés. | Revue indépendante avant d'attribuer A3. |
| CHV-4 | A1 (condition « objets liés ») | `UC10.moteur-workflow` et `UC10.portee-transitions` → COORD ; zone STU (Studio, contrat de méthode) | Touche `src/core/domain/{workflow,conditions}.ts`, `src/core/contracts/method.ts` et trois appelants de `checkTransition` (`items.ts`, `sync/service.ts`, `connectors/spreadsheet.ts`). Un seul responsable de contrat à la fois (CLAUDE.md). | A1 attribué à une session nouvelle, contrat inscrit au registre ; STU prévenue (Studio). |
| CHV-5 | A2, A7 | `meetings/**` : COORD/UC08, U (`SessionPanel`, `MinutesPanel`) ; PIL-CR-2 sur les mêmes fichiers | Fichiers `meetings/**` partagés avec PIL-CR-2 et U. | Attribution des fichiers au moment B avant lancement. |

Non vérifié : comportements comparés ligne à ligne ; branches `devin/*` non rattachées ; contenu des branches STU/PIL au-delà des messages de pause.

## Chantiers proposés (une session chacun, ordre conseillé)

| Id | Chantier | Estimation (non mesurée) | Session responsable | État | Dépend de | Décision ouverte |
|---|---|---|---|---|---|---|
| A1 | Condition de transition « objets liés » (contrat de méthode, Studio) | 150-250 l., 3-5 h | à créer | proposé, non lancé | CHV-4 | — |
| A2 | Contrôle présences/décisions/actions à la clôture | 60-100 l., 1-2 h | à créer | proposé | A1 ; D1 | D1 |
| A3 | Section de compte rendu « liste des objets d'un type » | 80-120 l. | à créer | proposé | CHV-3 | D1 |
| A4 | Empreinte de la source, refus si les données ont changé | 100-150 l. + migration | à créer | proposé | A3 ; CHV-2 | D2 |
| A5 | Export HTML du compte rendu rangé dans la réunion | 100-150 l. | **PIL** (PIL-CR-2) si D5 = oui | **chevauchement CHV-1** | A3, A4 | D4, D5 |
| A6 | Export DOCX (facultatif) | 80-150 l. | **PIL** (PIL-CR-1) si D5 = oui | **chevauchement CHV-1** | A5 | D5 |
| A7 | Génération à la clôture | ~30 l. | à créer | proposé | A5 | D3 |
| P | Pack de méthode DSI (réserve, remarque, catégories par acteur) | configuration | à créer | après validation du propriétaire | A1-A3 | contenu à valider |

Total estimé de l'essai : 8-14 h d'agent, jusqu'à 20 h avec DOCX et génération à la clôture.

## Décisions ouvertes (une par une, avec recommandation)

| Id | Question | Recommandation de ORCH | Réponse |
|---|---|---|---|
| D1 | Lien réunion ↔ actions/décisions : champ `reference` ou lien `meetings.agenda_item` ? | Lien `meetings.agenda_item` : déjà prévu par le module réunions, traçable ; `reference` est un texte libre. À confirmer par l'essai (non regardé). | — |
| D2 | Empreinte à la 2e version du compte rendu : refuser ou demander de régénérer ? | Demander de régénérer, avec message clair ; ne jamais publier en silence des données périmées. | — |
| D3 | Génération à la clôture : automatique ou proposée ? | Proposée (accord humain ; cohérent avec « pas de validation à la place d'un humain »). | — |
| D4 | Export : pièce jointe de l'espace, ou chemin choisi (R-41) ? | Chemin choisi pour l'export hors espace (R-41) ; pièce jointe de la réunion pour la copie de référence, comme prévu par PIL. | — |
| D5 | (nouvelle) Qui fait l'export fichier : PIL (déjà conçu) ou nouvelle session ? | PIL, par une session de PIL relancée (moment A, P-7) : évite un doublon. | — |
| D6 | Reprise malgré l'arrêt général du 2026-10-25 (« pas les moyens de finir ») : quels chantiers, dans quelle limite de coût ? | À décider par le propriétaire avant tout lancement ; sinon rester sur A1-A3. | — |

Autres points déjà ouverts (recadrage) : droits du N+1 (RC-23, lecture seule décidée), console de séance, diapositives.

## Prochaine action

1. Propriétaire : valider ce tableau, répondre à D1-D6.
2. ORCH ensuite : revue indépendante (PROCEDURE.md, moment A) pour CHV-1 à CHV-5, mise à jour du registre, puis une session par chantier.

## Réponses du propriétaire (2026-10-25) — décisions confirmées

| Id | Décision |
|---|---|
| D6 | Continuer **seulement si cela répond à la nouvelle vision** (RC-19, RC-20 : compte rendu automatique avec actions, remarques, réserves, comme la première version). A1-A4 et A7 y répondent ; A5/A6 (export fichier) aussi mais en second. Rien d'autre ne reprend. |
| D1 | Lien avec le point de l'ordre du jour (`meetings.agenda_item`) — à confirmer dans le code par la session A2. |
| D2 | Demander de **régénérer** ; si la version précédente avait été **validée**, **garder une trace de cette première version** (historique conservé, jamais écrasé). |
| D3 | Le compte rendu se **génère tout seul** à la clôture, en **brouillon** ; l'humain valide ensuite le contenu. |
| D4 | **Les deux** : copie rangée dans la réunion + enregistrement à un chemin choisi (R-41). |
| D5 | **Reconfirmé** : l'export fichier (A5/A6) est fait par une **session neuve économique**, pas par PIL (`PIL-CR` mis de côté, session PIL endormie). |

Conséquence : A7 passe de « facultatif » à retenu (génération automatique en brouillon) ; A4 inclut la conservation de la version validée.
Prochaine action de ORCH : revue indépendante des chevauchements CHV-1 à CHV-5, puis une session par chantier, A1 d'abord.

## Correction après relecture des documents des sessions « architecture » et « essai » (2026-10-25)

Relu en entier : `RECADRAGE` (RC-1 à RC-24), `PLAN_V1_RECADREE`, `ETAT_REEL`, `COMPARAISON_FPD_V19600`, `ESSAI_SEANCE_CR`. Je n'ai accès qu'à ce que ces sessions ont **écrit dans le dépôt**, pas à leurs conversations.

1. **PIL-CR est mis de côté** (ETAT_REEL §C, PLAN_V1 « mis de côté », COMPARAISON : le lot séance + compte rendu « remplace `PIL-CR` »). Ma recommandation D5 « PIL fait l'export » était donc fausse. Le registre dit encore PIL : à corriger au moment A.
2. **Mode de travail voulu** (COMPARAISON, « Comment la baisser ») : session neuve, modèle économique, effort moyen, une seule relecture ; ne pas réveiller les grosses sessions de domaine. Le tableau doit le respecter.
3. **Le lot est aussi le « go » du plan v1** : `PLAN_V1_RECADREE` attend encore l'accord du propriétaire ; ce lot (essai RC-24) est le seul autorisé à démarrer. Budget visé : 4 à 7 % du quota (hypothèse), pas 8 à 12 %.
4. **Chevauchement non vu avant** : le compte rendu est aussi une « communication » de l'espace Communications (plan v1, point 2). À séparer : ici la génération et la validation ; là le collage mis en forme.
5. **Non décidés, hors de ce lot** : console de séance (4-6 %), diapositives (10-15 % ou plus), pack de méthode DSI, droits du N+1 (lecture seule décidée, RC-23).
6. **À réutiliser** : la logique de la 1re version (`meeting-report-versioning.js`, 11 Ko) est dans l'archive FPD, hors dépôt, jamais exécutée ; à relire avant reprise.
7. **Cohérent avec les réponses D2, D3** : la 1re version avait déjà brouillon 0.x puis validée 1.0, refus si les données ont changé, génération à la clôture.

## Lancement de la vague 1 (2026-10-25, ~11:27Z)

| Chantier | Session | Branche | État | Estimation [H] |
|---|---|---|---|---|
| SCR-A1 condition « objets liés » | `session_018KMbh7G9aMFB3KsRBw87NX` | `claude/scr-a1-condition-objets-lies` | lancé | 3-5 h |
| SCR-A3 section par type | `session_01SaYPNWPcmMo8kanQhzpwLR` | `claude/scr-a3-section-par-type` | lancé | 1,5-3 h |

Moment A fait par ORCH : recherche sur 127 branches (aucune implémentation `linked` ni nature `items`), `check-overlaps` sans bloquant après passages accordés sur les fichiers de DATA, CF, K et R (arrêt général, aucun commit non intégré sur ces fichiers). Revue indépendante complète **non faite** (économie) : le contrôle est un grep des branches + le script.

Vague 2 (pas lancée ; dépend de l'intégration de A1/A3 et partage `meetings/service.ts`, donc **en série**) : A4 empreinte + conservation de la version validée ; A2 contrôles de clôture (après A1) ; A7 génération automatique en brouillon ; A5 export (pièce jointe + chemin choisi). A6 DOCX reporté (économie). Budget visé : 20 % du quota au plus pour tout le lot.

## Vague 1 terminée, vague 2 lancée (2026-10-25, ~12:45Z)

Vague 1 : SCR-A1 (`1b4571b0`, 568 essais verts selon la session) et SCR-A3 (`dfa3353b`, 145 essais verts) livrées (coût des sessions : 1,41 $ et 0,70 $). **Vérifié par ORCH** sur l'assemblage `claude/scr-integration` (A1 + A3 fusionnées sans conflit) : `npm run typecheck` propre, `lint:boundaries` conforme, 52 essais ciblés verts (A1, A3, essai séance, réunions). Suite complète non lancée.

| Chantier | Session | Branche | État |
|---|---|---|---|
| SCR-A4 empreinte + trace version validée | voir ci-dessous | `claude/scr-a4-empreinte-source` | lancé |
| SCR-A1b suites de A1 (validation, tableur, contrat) | voir ci-dessous | `claude/scr-a1b-suites` | lancé |

Ensuite, en série (même fichier `meetings/service.ts`) : SCR-A2 (contrôles de clôture + génération automatique en brouillon, A2 et A7 réunis car même endroit du code), puis SCR-A5 (export).
Point ouvert pour le propriétaire : droits de la condition « objets liés » (choix actuel de A1 : les objets non lisibles par le compte comptent quand même, pour qu'un contrôle de clôture ne se contourne pas).

## Vague 2 terminée, A2 lancée (2026-10-25, ~12:55Z)

SCR-A4 (0,60 $) et SCR-A1b (1,03 $) livrées et fusionnées dans `claude/scr-integration`. Vérifié par ORCH : typecheck propre, lint:boundaries conforme, 13 fichiers d'essais ciblés, 110 essais verts (suite complète non lancée). Points ouverts de A1b : `format.ts` à traiter par UC10 (non fait, hors fichiers attribués). SCR-A2 lancée (contrôles de clôture + brouillon automatique) ; SCR-A5 (export) à suivre après intégration de A2.

## A2 intégrée, A5 lancée (2026-10-25, ~13:08Z)

SCR-A2 (0,92 $) livrée et fusionnée dans `claude/scr-integration`. Vérifié par ORCH : typecheck propre, lint:boundaries conforme, 68 essais ciblés verts.
**Écart avec la décision D3** : la clôture est contrôlée (présences non qualifiées, dérogation possible), mais le brouillon n'est **pas** encore généré par le serveur à la clôture : il se génère à l'ouverture de l'onglet compte rendu d'une réunion tenue (palliatif écran, une fois). Cause : la transition « tenue » est `items.transition` (noyau) et il n'y a aucun crochet après transition ; la session a refusé de contourner par `filterApiResult` (écriture non répliquée, doublons possibles entre postes). Suite proposée **SCR-A2b** : crochet générique `afterItemTransition` dans le noyau (`items.ts`, `modules/types.ts`), à lancer après A5 (même fichier `meetings/index.ts` et `MinutesPanel.tsx`). Point d'attention : une clôture rejouée depuis un autre poste est refusée si les présences y sont encore inconnues.
SCR-A5 (export : pièce jointe + chemin choisi) lancée.

## A5 intégrée, A2b lancée (2026-10-25, ~13:20Z)

SCR-A5 (0,78 $) livrée et fusionnée. Vérifié par ORCH : typecheck propre, lint:boundaries conforme, 61 essais ciblés verts. Limites de la session : DOCX/PDF non faits ; rangement exige « Modifier » ; deux rangements simultanés pourraient créer deux pièces ; **écran non essayé dans l'application assemblée**. SCR-A2b (crochet après transition, brouillon serveur à la clôture) lancée.

## Bilan du lot séance + compte rendu (2026-10-25, ~13:45Z)

Assemblage final : branche `claude/scr-integration` (A1, A1b, A2, A2b, A3, A4, A5 fusionnées, sans conflit). **Vérifié par ORCH** sur cet assemblage : `npm run typecheck` propre, `lint:boundaries` conforme, 60 fichiers d'essais (essais SCR, réunions, invités, items, toute la synchronisation) : 593 verts, 5 échecs attendus (déjà marqués), 1 ignoré. **Non fait** : suite complète (6 000+ essais), e2e, essai des écrans dans l'application assemblée, essai sur deux postes réels.

| Session | Rôle | Coût |
|---|---|---|
| SCR-A1 | condition « objets liés » | 1,41 $ |
| SCR-A3 | section de compte rendu par type | 0,70 $ |
| SCR-A4 | empreinte de la source, refus si changée | 0,60 $ |
| SCR-A1b | validation, tableur, contrat | 1,03 $ |
| SCR-A2 | contrôle des présences à la clôture | 0,92 $ |
| SCR-A5 | export (pièce jointe + chemin choisi) | 0,78 $ |
| SCR-A2b (analyse) | arrêt avant code, demande de périmètre | 0,39 $ |
| SCR-A2b (reprise) | crochet après transition, brouillon à la clôture | 0,61 $ |
| **Total** | 8 sessions | **≈ 6,44 $** |

Décisions restantes pour le propriétaire : (1) droits de la condition « objets liés » (choix actuel : les objets illisibles pour le compte comptent) ; (2) fusion de `claude/scr-integration` vers la branche d'assemblage `claude/cool-curie-c6snmd` ; (3) DOCX/PDF (reporté) ; (4) console de séance, diapositives, pack de méthode DSI ; (5) `format.ts` à traiter par UC10 (signalé par A1b) ; (6) rappel : les passages accordés sur les fichiers de DATA, CF, K, R, U, G sont à signaler à leur reprise.

## Vague 3 lancée (2026-10-25, ~13:55Z)

| Chantier | Branche | Rôle |
|---|---|---|
| SCR-V | `claude/scr-v-verification` | suite complète + e2e sur l'assemblage vs base, régressions seulement |
| SCR-A6 | `claude/scr-a6-docx` | export Word du compte rendu |
| SCR-E2 | `claude/scr-e2-saisie-seance` | essai court (lecture) : saisie en séance, console, options diapositives |

Non lancés (décisions du propriétaire requises) : pack de méthode DSI (contenu à valider), diapositives (moteur de rendu), fusion vers `claude/cool-curie-c6snmd`.

## Vague 3 : A6 et E2 intégrées (2026-10-25, ~16:05Z)

SCR-A6 (0,51 $) export Word fusionné ; SCR-E2 (0,82 $) essai fusionné (rapport `docs/revue/ESSAI_SAISIE_SEANCE_2026-10-25.md`, 6 décisions posées au propriétaire). Vérifié par ORCH : typecheck propre, lint:boundaries conforme, 14 essais ciblés verts. SCR-V (vérification complète) en cours.

## Décisions saisie en séance (propriétaire, 2026-10-25)

1. Saisie rapide : **bouton dans l'écran de séance** (option A, objet = point de l'ordre du jour). 2. Acteur : **liste de valeurs + affichage** dans le compte rendu (option `fields`). 3. Console : **panneau** dans la même fenêtre. 4. Diapositives : **ouvrir le .pptx joint** suffit. Reste à valider par le propriétaire : les catégories de remarques par acteur (pack DSI, hors noyau).
SCR-S1 lancée (~16:30Z) sur `claude/scr-s1-saisie`. SCR-V toujours en cours.

## Résultat de SCR-V (2026-10-25, ~16:40Z, coût 0,55 $)

Rapport : `docs/revue/VERIFICATION_SCR_2026-10-25.md` (fusionné). Suite complète sur l'assemblage : 6 268 essais passés, 9 échoués, 141 ignorés ; base : 6 226 passés, 7 échoués. **7 échecs connus** identiques sur la base (lecteur OneNote facultatif absent). **2 échecs nouveaux**, côté test : `acces-canaux-reunion.test.ts` G1 (`meetings.exportMinutes` non classée) et C8 (clôture refusée : présences non qualifiées). E2E : 13/13 réunions passés + 7/7 enregistrements, phases, jalons. Typecheck, frontières, build : OK. Limites : 10 fichiers e2e voisins non lancés ; OneNote, micro réel, LibreOffice, Windows non qualifiés.
Suite : SCR-F1 lancée (mise à jour de l'essai d'accès, test seulement). Le registre est corrigé (les 7 lignes SCR passent à « intégré » : les 7 bloquants de `lint:overlaps` disparaissent).

## S1 et F1 intégrées (2026-10-25, ~16:50Z)

SCR-S1 (1,12 $) saisie rapide d'un objet en séance, champs affichés au compte rendu, panneau console ; SCR-F1 (0,31 $) essai d'accès corrigé (34/34 selon la session). Fusionnées dans `claude/scr-integration`. Vérifié par ORCH : typecheck propre, lint:boundaries conforme, `check-overlaps --statique` : aucun chevauchement trouvé. Limite signalée par S1 : **écrans non essayés à la main** (boîte de saisie, Précédent/Suivant, minuteur, case « champs », rendu CSS). Suite complète finale lancée par ORCH.

## Vague 5 lancée en parallèle (2026-10-25, ~17:15Z)

Cinq chantiers disjoints, une session chacun : SCR-G (guide utilisateur), SCR-E3 (parcours e2e de la séance : consigne les défauts, ne corrige pas), SCR-A1c (validation de condition « objets liés » dans les packs), SCR-A5b (export : une seule pièce par version et format), SCR-P (pack de méthode « réunions de projet », **brouillon à valider par le propriétaire**, non inclus par défaut). SCR-V2 (suite complète finale) tourne en parallèle.

## Vague 5 intégrée, vague 6 lancée (2026-10-25, ~17:25Z)

Fusionnées dans `claude/scr-integration` (sans conflit) : SCR-G guide (0,68 $, 7 captures à reprendre), SCR-E3 parcours e2e (0,92 $ : **parcours complet vert sur l'application réelle**, 2 défauts mineurs), SCR-A1c packs (0,38 $), SCR-A5b doublon (0,27 $), SCR-P pack brouillon (0,78 $, dérogation à trancher par le propriétaire). Vérifié par ORCH : typecheck propre, lint:boundaries conforme, 70 essais ciblés verts.
Défauts E3 : SCR-F2 (message de clôture affiché deux fois) et SCR-F3 (champ « Motif » inutile) lancées en parallèle. SCR-V2 (suite complète finale) en cours.

## Vague 6 intégrée (2026-10-25, ~17:35Z)

SCR-F2 (0,32 $) message de refus de clôture affiché une seule fois ; SCR-F3 (0,33 $) champ « Motif » seulement s'il y a une différence à publier. Fusionnées dans `claude/scr-integration`. Reste : SCR-V2 (suite complète finale) en cours.

## Résultat de SCR-V2 (2026-10-25, ~17:45Z, coût 0,56 $)

Assemblage vérifié (état antérieur aux vagues 5 et 6) : vitest 6 296 passés, **7 échecs, tous OneNote connus, aucun nouveau** ; build OK ; e2e 38 fichiers : 58 passés, 2 échoués (1 OneNote connu, **1 nouveau** `meetings.spec.ts:17` : le test attend tous les points saisissables alors que la console n'affiche que le point courant, comportement voulu), 4 ignorés (composants facultatifs absents). SCR-F4 lancée pour adapter ce test. Rappel : le parcours console/saisie rapide est couvert de bout en bout par l'e2e SCR-E3 (vert), fusionné après V2.

## F4 intégrée, vérification finale V3 lancée (2026-10-25, ~17:55Z)

SCR-F4 (0,30 $) : `meetings.spec.ts` adapté à la console, 6/6 e2e verts selon la session ; fusionnée. Mes contrôles : typecheck propre, lint:boundaries conforme. L'assemblage contient maintenant tout le lot (A1 à A6, S1, G, P, F1 à F4, E3, V). SCR-V3 : suite complète et e2e sur cet état final, dans une session dédiée.

## Résultat de SCR-V3 (2026-10-25, ~18:25Z, coût 0,44 $)

Vérification complète sur l'assemblage final (tête `a19d9216`) : build OK ; vitest 6 310 passés, **7 échecs tous OneNote connus, aucun nouveau** ; **e2e sur les 121 fichiers : 163 passés, 2 échoués, 5 ignorés** (1 OneNote connu, **1 nouveau** `studio.spec.ts:23` : sélecteur non exact « Ajouter une condition » devenu ambigu avec le bouton « … sur les objets liés » ajouté par SCR-A1 ; défaut du test). `meetings.spec.ts:17` passe (SCR-F4 confirmé). 5 ignorés = composants facultatifs absents. SCR-F5 lancée pour corriger le sélecteur.

## Bilan final (2026-10-25, ~18:35Z)

SCR-F5 (0,22 $) fusionnée : `studio.spec.ts` 3/3 verts selon la session. Assemblage final = `claude/scr-integration` (aussi recopié sur `claude/orchestration-base`). Dernières vérifications ORCH : typecheck propre, lint:boundaries conforme, `check-overlaps --statique` : aucun chevauchement trouvé. Preuve la plus large : SCR-V3 sur la tête `a19d9216` (vitest 6 310 passés, 7 échecs OneNote connus, 0 nouveau ; e2e 163/170 dont 1 nouveau corrigé depuis par SCR-F5).
Coût des 23 sessions de chantier ≈ 15 $ (hors la présente session d'orchestration).
Décisions restantes pour le propriétaire : droits de « objets liés » ; dérogation du pack SCR-P ; validation du pack et des catégories d'acteur (pack DSI) ; fusion vers `claude/cool-curie-c6snmd` ; second écran ; diapositives rendues ; plan v1 Communications ; `format.ts`/UC10 traité par SCR-A1c.
Limites : dialogue natif « Enregistrer sous » non exercé ; Windows non essayé ; OneNote, Access, ODB, LibreOffice, bac à sable, DPAPI non qualifiés ; écrans vus par e2e automatisé mais jamais à la main par un humain ; essai sur deux postes réels jamais fait ; V3 n'a pas rejoué la base.

## Plan v1 : P0 intégrée, cadrages reçus, vague 11 lancée (2026-10-25, ~20:00Z)

P0-INT (0,75 $) fusionnée dans `claude/scr-integration` : « pour modifier il faut voir », historique filtré, PIL-V2. Vérifié par ORCH : typecheck propre, lint:boundaries conforme, `check-overlaps` aucun chevauchement, **535 essais ciblés verts (70 fichiers : accès, réunions, scr, historique)**.
Cadrages reçus (0,5 à 1,0 $ chacun) : P2-COMM, P3-RAPPELS, P4-BUDGET, P4B-DOSSIER, P8-SAUVEGARDE ; contre-revue P1 (1,03 $, verdict « à corriger » : mission P1a corrigée, découpée en P1a livrable de bout en bout + P1b N+1).
Lancés : **P1a** (partage simple), **SCR-V4** (vérification complète de l'assemblage avec P0), cinq **contre-revues indépendantes** (P2, P3, P4, P4B, P8).

## Contre-revues reçues, vague 12 lancée (2026-10-25, ~20:15Z)

Contre-revues (0,6 à 1,1 $ chacune) : P2-COMM, P3-RAPPELS, P4-BUDGET, P4B-DOSSIER, P8-SAUVEGARDE ont toutes rendu « à corriger » et corrigé les missions. Constats utiles : P4B — l'espace ne s'ouvrirait plus et la sauvegarde échouerait si les documents sont rangés hors de l'espace (`integrity.ts`, `archive.ts` à modifier) ; P4-BUDGET — 7 fichiers partagés oubliés dont 5 avec P1a ; P2-COMM — la copie par le presse-papiers passe par le processus principal ; P3-RAPPELS — découpée en P3a (rappel) et P3b (liste à cocher, synchronisation à prévoir) ; P8 — la « décision 7 » du cadrage était fausse (transfert déjà fait) ; la seule vraie question était « lance-t-on la sauvegarde programmée ? » : le « lance tout » du propriétaire vaut oui [C].
Lancés en parallèle (fichiers partagés : ajouts seulement, intégration en série par la coordination) : **COM-1a** (Communications), **P3a** (rappel de bureau au lancement), **P8a** (sauvegarde programmée : reprise des 9 fichiers livrés). Déjà en cours : P1a, SCR-V4.
Suite planifiée : P1b (N+1) et P3b (liste à cocher) et P4a (budget) après P1a ; P8b (branchement) après P8a ; P4B (dossier partagé) après P8a.

## P1a, P3a, P8a intégrées ; vague 13 lancée (2026-10-25, ~20:35Z)

Fusionnées dans `claude/scr-integration` : **P1a** (3,82 $), **P3a** (1,27 $), **P8a** (0,35 $). Conflit d'ajout dans le journal du contrat résolu (les deux lignes gardées). Vérifié par ORCH : typecheck propre, lint:boundaries conforme, `check-overlaps` aucun chevauchement ; **vitest ciblé : 993 passés, 6 échecs** (tests d'accès : plafond 66 > 65 après P3a ; liste des rôles avec les 3 rôles système de P1a ; refus attendus qui n'ont plus lieu dans `access.test.ts` et `acces-copies.test.ts` — **possible régression de sécurité de P1a à qualifier**). Assemblage **rouge connu** jusqu'à la session **P1a-fix**.
Lancés en parallèle : P1a-fix, P4a (budget), P3b (liste à cocher), P8b (branchement de la sauvegarde), P4B (dossier partagé). En cours : COM-1a, SCR-V4. Ensuite : P1b (N+1, après P1a-fix), vérification complète finale.

## P1a-fix, COM-1a, P4a intégrées ; vague 14 lancée (2026-10-25, ~20:50Z)

**P1a-fix (1,09 $) : AUCUNE régression de sécurité.** Les 6 essais d'accès en échec étaient des retards de test, prouvés par comparaison avec l'état d'avant P1a (worktree `933ad7fc` : 40/40 verts ; cause unique des refus levés : l'indicateur `anyAccount` sur `projects.list/create`, `methods.list/get`, voulu par RC-16 ; sondes : un compte sans attribution reçoit `[]` à `projects.list` et reste refusé sur fiche, objets, historique ; rôle Propriétaire sans `access.assign/unassign` ; jamais zéro propriétaire). Essais adaptés en gardant et en ajoutant des assertions de sécurité. 2 essais `sec2f` restent à adapter (F6).
**COM-1a (3,29 $)** Communications : noyau, module, onglet, 6 standards, copie texte/mail/Teams/Word par le processus principal, e2e vert ; Outlook/Teams/Word réels non vérifiés. **P4a (1,97 $)** correspondances d'import enregistrées + budget par fichier, prouvés en intégration et e2e. Fusionnées dans `claude/scr-integration` ; conflits d'AJOUT résolus (catalogue, empreintes de migrations). Vérifié : typecheck propre, lint:boundaries conforme, `check-overlaps --statique` aucun chevauchement.
Lancés : **F6** (retards de tests/libellés), **COM-1b** (réplication entre postes + 10 standards, brouillon à valider), **P1b** (N+1 lecture seule, guide, projets sans propriétaire actif). En cours : P3b, P8b, P4B, SCR-V4.

## F6, P3b, P8b, P4B, COM-1b, P1b intégrées ; vague 15 lancée (2026-10-25, ~21:00Z)

Fusionnées dans `claude/scr-integration` (coûts de session) : **SCR-V4** (0,34 $, aucun échec nouveau par rapport à V3 : le changement de règle de droits de P0-INT ne casse aucun parcours), **F6** (0,73 $), **P3b** liste à cocher (2,51 $), **P8b** sauvegarde programmée branchée (2,84 $), **P4B** dossier partagé (3,81 $), **COM-1b** communications : 16 modèles standard répliqués entre postes (1,14 $), **P1b** responsable N+1 en lecture seule + guide du partage + écran Membres (2,46 $). Total de la vague ≈ 13,8 $.
Défauts de fusion trouvés et réparés par ORCH (le typecheck les a révélés, pas les essais) : la résolution « garder les deux côtés » avait dupliqué `export type ApiSpec` et les listes d'export de `src/core/contracts/api/index.ts` (les méthodes `checklist.*` sortaient de `ApiMethod`) et l'import de `createShellHandlers` dans `src/main/main.ts` ; un essai de groupes de droits attendait `communications` sans `checklist`. Après réparation : typecheck propre, lint:boundaries conforme, `check-overlaps --statique` 0 bloquant, vitest ciblé vert (400 essais accès, partage, communications, listes à cocher, sauvegarde ; 295 essais accès/partage/sec2f/migrations après P1b).
Constat de la vérification ORCH : `tests/integration/sync-portees-coordination.test.ts` est rouge sur la tête (portée de `import_mappings` ajoutée par P4a) → confié à **F7a**.
Lancés en parallèle : **SCR-V5a** (vitest complet + contrôles statiques), **SCR-V5b** (construction + tous les e2e), **F7a** (droits de la sauvegarde programmée dans le catalogue, essai de portées en retard, guide Communications). Aucune ne corrige hors de ses fichiers : les échecs nouveaux de V5 iront à un chantier F7b à responsable unique.
Points ouverts remontés par les chantiers (décisions du propriétaire, pas des corrections) : P3b — une personne désignée sur une action (portée partielle) peut-elle cocher ses cases ? ; P4B — O1 poste neuf sans fichier local (impasse), O2 restauration en copie refusée, O3 réalignement de la synchronisation non essayé avec dossier réglé ; P8b — messages O-8/O-11 (anciennes sauvegardes non effacées, liste de 200) non affichés, bandeau levé seulement par la sauvegarde programmée, non qualifié sous Windows (clé USB, FAT32/exFAT, antivirus, OneDrive, SMB) ; COM-1b — portée « espace » d'un modèle commun à `project_id` nul (aucun écran n'en crée).

## Vérification V5 reçue, vague 16 lancée (2026-10-25, ~21:30Z)

**P8c** (0,87 $) fusionnée : messages de rotation O-8 et O-11 affichés par un passage à blanc de la rotation (aucun changement du fichier d'état), essai du droit perdu ajouté ; 239 essais ciblés verts. **F7a** (0,36 $ + 0,18 $ d'une première session qui avait cloné une version trop ancienne) fusionnée : essai de portées et guide Communications ; son point sur les droits de la sauvegarde programmée est repris par F7b (décision d'ORCH : déclarer les cinq méthodes en `a(...)`, administrateur seulement, aucun élargissement).
**V5a** (0,68 $, tête `96bab4d7`) : vitest complet, 6 656 essais passés, **14 échecs = 7 OneNote connus + 7 nouveaux** (5 essais en retard sur des fonctions voulues : `copies-titulaire` ×2 (RC-16), `sync-dossier-recuperation` (communications.update), `sync-portees-coordination` (corrigé par F7a), `recovery-fields-ecrans` (checklist.rename) ; 2 à trancher : paramètre `folder` de `documents.setFolder/checkFolder` contre la règle de nommage des chemins locaux ; `backupBeforeMigrate` qui écrit dans `workspace_meta` avant le contrôle attendu). typecheck, frontières, chevauchements conformes ; guide : 13 lignes d'écart, comme avant le lot.
**V5b** (0,48 $) : build ok ; e2e **168 passés / 179, 6 échecs = 1 OneNote connu + 5 nouveaux** : 1 instabilité de lancement d'Electron (passe seul), 1 attente de refus levée par RC-16 (`team-setup.spec.ts`), 3 attentes d'onglets/familles en retard sur l'onglet Communications. **Aucune régression de produit avérée.** Parcours nouveaux avec e2e vert : séance et compte rendu, partage, écran Membres/N+1, Communications (modèles de COM-1a), rappels, liste à cocher, sauvegarde programmée. **Sans e2e : dossier partagé (P4B)** ; réplication des communications entre deux postes (COM-1b : intégration seulement).
Lancés en parallèle : **F7b** (les cinq essais/attentes en retard + droits de la sauvegarde), **F7d** (renommer `folder` en `folderPath` ; établir si la sauvegarde avant migration peut échouer sur une base ancienne — vraie régression ou essai irréaliste), **F7c** (e2e du réglage du dossier partagé). Ensuite : V6 (vérification complète, deux sessions), mise à jour de `STATUS.md` et du guide d'après V6 seulement, bilan.
Décision à confirmer par le propriétaire (levée de refus de `projects.create` par RC-16 : tout compte actif crée un projet et en devient propriétaire ; rien d'autre ne s'ouvre, sondes de P1a-fix).

## F7b, F7c, F7d, P8c intégrées ; vérification finale V6 verte (2026-10-25, ~22:35Z)

Fusionnées : **F7b** (0,76 $) 5 essais et attentes en retard + droits de la sauvegarde programmée en administrateur seulement ; **F7c** (0,77 $) premier e2e du dossier partagé (vert deux fois) ; **F7d** (0,47 $) `folder` → `folderPath` et sauvegarde avant migration ; **P8c** (0,87 $) messages de rotation. Tête d'assemblage vérifiée : `9ba37885` (aucun code n'a changé depuis, seuls des rapports et fiches ont été ajoutés).
**V6a** (0,30 $) : typecheck, frontières, chevauchements (0 bloquant) conformes ; **vitest complet 6 666 essais passés, 7 échecs = exactement les 7 OneNote connus, 0 nouveau** ; guide : 13 lignes d'écart, identiques à l'avant-lot.
**V6b1 + V6b2** (0,39 $ + 0,39 $ ; une première V6b est morte sans rapport et a été remplacée, 0,21 $ perdus) : e2e des 126 fichiers de spec, **180 essais : 171 réussis, 5 ignorés (composants/environnement : extensions-host, imports-access, imports-odb ×2, vault), 1 échec connu (OneNote `documents-one.spec.ts:18`), 3 instabilités de lancement d'Electron en tête de passage (« Electron failed to install correctly »), réussies relancées seules, cause non établie**. Les 4 specs corrigées par F7b et le nouvel e2e du dossier partagé passent.
Reste : DOC-V6 (STATUS.md et guide d'après ces preuves), bilan et décisions du propriétaire.

## DOC-V6 intégrée, séance terminée côté assemblage (2026-10-25, ~22:50Z)

**DOC-V6** (1,79 $) fusionnée : `docs/STATUS.md` mis à jour sur 16 lignes UC d'après les preuves V6 (un seul état change : UC-10 ; UC-31 et UC-36 restent « intégré (Linux) », UC-42 « en développement » ; recomptage par programme : 36 « vérifié », 5 « intégré », 1 « en développement »), guide aligné : `node docs/guide/verifier-guide.mjs` passe de **13 lignes d'écart à 0** (42 états identiques à STATUS.md, référence `0b22c44`). Sans e2e, écrit comme tel : condition « objets liés », réplication des communications entre deux postes, empreinte de la source du compte rendu, liste de 200 sauvegardes. Un point de prose du chapitre 09 du guide (micro réel) reste à réaligner par le propriétaire du guide.
**Coût de la séance** : 62 sessions de chantier, de vérification et de documentation lancées par l'orchestration ≈ **58,6 $** (hors la session d'orchestration elle-même ; les 100 sessions les plus récentes du compte, dont 38 autres sessions de domaine, ne sont pas comptées).
**Assemblage final** : `claude/scr-integration` = `claude/orchestration-base` ; jamais fusionné vers `claude/cool-curie-c6snmd` (décision du propriétaire attendue). Preuves : V6a vitest complet (7 échecs OneNote connus, 0 nouveau), V6b1 + V6b2 e2e des 126 fichiers de spec (171 réussis sur 180, 1 échec OneNote connu, 3 instabilités de lancement d'Electron réussies relancées seules, 5 ignorés par l'environnement), typecheck, frontières et chevauchements conformes, guide 0 écart.

## Décisions du propriétaire du 2026-10-26 (bilan, première série)

- **D-31** : tout compte actif peut créer un projet et en devient propriétaire (RC-16) — **confirmé**, aucun changement.
- **D-32** : cocher une case exige le droit d'écriture sur le projet ; une personne désignée sur l'action à portée partielle ne peut pas cocher — **comportement actuel conservé**.
- **D-33** : le dossier des documents se règle à l'accueil et à la jonction d'équipe (poste neuf, O1) — chantier **P4C** lancé ; O2 (restauration en copie) et O3 (réalignement avec dossier réglé) restent ouverts.
- **D-34** : les 16 modèles de communications standard sont validés tels quels ; une « grosse passe » de relecture de tous les modèles et textes aura lieu quand tout le reste sera réglé.

## Bilan : décisions du 2026-10-26 (seconde série), P4C intégrée, P4D lancée

**P4C** (1,97 $) fusionnée : à la jonction d'équipe (`sync.join`) et à la restauration (`backup.restore`), le poste indique son dossier partagé (`documentsFolderPath`, facultatif) avant l'ouverture ; essai d'intégration 5/5 rouge puis vert, e2e « restauration sur un poste neuf » vert deux fois ; typecheck, frontières, chevauchements et 149 essais ciblés verts après fusion. **P4D** lancée : l'accueil (`workspace.open`, espace déjà présent sur le poste), avec un garde-fou (le dossier proposé doit contenir un des fichiers manquants).
Décisions : **D-35** pas de fusion vers `cool-curie` pour l'instant ; **D-36** pack SCR-P reste en brouillon non validé ; **D-37** « objets liés » : mêmes droits que les autres conditions de transition ; **D-38** suite à cadrer : connecteurs (premier lot) puis second écran et diapositives rendues (installateur Windows et réveil des 8 sessions de domaine non retenus pour l'instant).
Points toujours ouverts : P4B O2 (restauration en copie) et O3 (réalignement avec dossier réglé) ; instabilité de lancement d'Electron en début de passage e2e (cause non établie) ; chapitre 09 du guide (prose sur le micro réel) à réaligner ; relecture générale des 16 modèles de communications et des textes (« grosse passe »).

## Contre-revues CONN-L1 et SEANCE-ECRAN2 reçues (2026-10-26, ~02:30Z)

**CONN-L1** (cadrage 1,14 $ + contre-revue 1,54 $) : verdict « à corriger » ; coûts surévalués d'un facteur ~10 (réel ≈ 17-35 $, 0,7-1,6 % de la semaine) ; S2 (premier outil par API) est en fait la tranche CF1b de la fiche CF, dont trois préconditions écrites (CF-G, CF-T, relecture des pages primaires de l'API) ne sont pas levées : la dérogation doit être écrite par ORCH (moment B de la procédure, ligne de registre + livraison à la fiche CF, sans réveiller la session CF) ; la clé externe existe déjà côté API (`connector_links`), côté import elle exige deux contrats partagés mais aucune migration ; Trello est irréalisable avec le descripteur actuel ; garde « compte partiel » absente des connecteurs (S2a). Mission corrigée : S0 (ORCH) → S1a (profils d'export + synonymes) → S1b (clé externe, si Q3 = B) → S2a (garde compte partiel) → S2b (un descripteur).
**SEANCE-ECRAN2** (cadrage 0,80 $ + contre-revue 1,17 $) : verdict « à corriger » ; coûts 15 à 30 fois trop hauts (option A ≈ 3-5 $, option B ≈ 11-18 $) ; la fenêtre publique doit avoir son propre preload et sa propre page (sinon elle hériterait de tous les droits d'appel de la fenêtre principale) ; le PPTX→PDF marche (essayé : 3,3 s) mais la pièce jointe d'une réunion n'est pas un document (nouvelle méthode d'API, droit au catalogue) ; pdf.js (Apache-2.0) à prouver par un essai borné. Mission corrigée : E4 (écran public texte, avec écran noir) → E5a (essai pdf.js) ‖ E5b (dérivation du PDF) → E5c (diapositives).

## E4, E5a, E5b, CONN-S2a intégrées ; E5c lancée (2026-10-26, ~08:30Z)

**SCR-E4** (1,27 $) : écran public — seconde fenêtre durcie (session propre en mémoire, preload qui n'expose que `onState`, page d'entrée sans `App`, aucun droit d'appel, garde « expéditeur = fenêtre principale », fermeture avec la principale / au changement d'espace / au démontage de la console), point en cours + chronomètre + écran noir ; e2e à deux fenêtres 2 passes vertes, `meetings.spec.ts` et `scr-seance-compte-rendu.spec.ts` rejoués verts. Limite notée : `publicScreen.*` passe par le canal d'appel existant servi par le processus principal avant le backend (hors contrat et catalogue de droits) ; la CSP de `public.html` reprend celle de `index.html` (durcissement `connect-src 'none'` demanderait d'adapter le greffon `productionCsp`).
**SCR-E5a** (1,28 $) : essai pdf.js — verdict **faisable** (worker chargé depuis `file:`, CSP inchangée, +1,62 Mio, e2e 3 passes vertes) ; demandes reprises par E5c (`pdfjs-dist` dans `SHIPPED` de `licences-lib.mjs`, traitement de `@napi-rs/canvas`, ligne `DEPENDENCIES.md`).
**SCR-E5b** (1,00 $) : `meetings.slideDeck` — exception nominative étroite de `check-boundaries.mjs` retenue plutôt que le port (le port aurait exigé trois fichiers hors attribution) ; essai d'intégration 5/5 avec LibreOffice réel (PDF de 2 pages) ; **notes de l'orateur par numéro de diapositive : non fournies par `pptx.ts` actuel** (reprises par E5c). Ligne d'inventaire `meetings.slideDeck: 'other'` de `acces-canaux-reunion.test.ts` appliquée par ORCH à l'intégration.
**CONN-S2a** (0,90 $) : garde « compte partiel » des connecteurs — le cas est atteignable (sonde), création refusée pour un compte partiel, mises à jour permises ; `ReadDecider` non importable depuis `connectors/` (frontière), critère refait en 8 lignes dans `service.ts` (dette technique notée : copie ou emplacement commun à décider).
Après fusion : typecheck, frontières, chevauchements (0 bloquant), 263 essais ciblés verts, `npm run licenses` sans alerte nouvelle.
**E5c** lancée (diapositives en console et à l'écran public, notes par diapositive, dépendance déclarée). Le workflow de recherche des leaders du marché tourne toujours.

## Recherche des leaders du marché reçue, décision D-43, CONN-S1a et CONN-S2b lancées (2026-10-26, ~09:00Z)

**Recherche sourcée** (workflow : 14 agents, 299 appels d'outils, 1,16 million de jetons) : `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md`. Limite essentielle : **aucune page n'a pu être ouverte** (lecture de page en échec, DNS / proxy) ; tout vient d'extraits de recherche, souvent de communiqués d'éditeurs ; aucun nom de colonne d'export n'est établi de façon fiable. Les leaders d'analystes (Gartner / Forrester : Asana, monday.com, Smartsheet, Wrike, Atlassian ; Planview, Planisware pour le portefeuille) sont presque tous en nuage seulement ; le sur site se trouve chez Jira Data Center (clients existants, fin 2029-03-28), Microsoft Project Server SE, GitLab Self-Managed, Azure DevOps Server, Redmine, OpenProject. Le critique a relevé : Azure DevOps Server omis, rang 2 de Microsoft Project fragile (adoption seulement), chiffre d'usage de GitLab non comparable (contrôle de version et non tickets), monday.com exclu à tort pour un motif qui vaut aussi pour deux outils retenus.
**D-43 (propriétaire)** : profils d'import par fichier pour Jira, Microsoft Project, Smartsheet, Asana, monday.com ; sur site : Redmine, OpenProject, GitLab auto-hébergé, Azure DevOps Server, Jira Data Center / Microsoft Project Server ; première connexion directe (API, lecture seule) : **Redmine**.
Lancés : **CONN-S1a** (profils des cinq leaders, mécanisme et synonymes, zone imports) et **CONN-S2b** (descripteur Redmine, zone connecteurs, étape 0 : pages primaires de l'API citées ou arrêt). Suivront CONN-S1b (numéro de ticket, D-41) et CONN-S1a2 (profils des outils sur site) en série dans la zone imports.

## SCR-E5c intégrée (2026-10-26, ~09:10Z) ; E5d lancée

**SCR-E5c** (1,81 $) : diapositives dans la séance — console (courante + suivante rendues à l'avance, précédente/suivante indépendantes du point, notes de l'orateur), écran public plein écran (jamais les notes ; « Écran noir » prioritaire), lecteur de notes par numéro de diapositive (`slideNotes` : suit la relation diapositive → notes, essais sur trois cas dont un décalé), repli « Ouvrir le .pptx » sans convertisseur ; `pdfjs-dist` distribué (`SHIPPED`), `@napi-rs/canvas` exclu de la fermeture (aucun `.node` dans `dist/`), `npm run licenses` vert, `node scripts/build.mjs` accepté ; e2e deux fenêtres avec LibreOffice réel 2 passes vertes, sans convertisseur. **Écart accepté par ORCH** : `meetings.slideDeck` rend aussi `pdfBase64` (plafond 50 Mio, `PREVIEW_TOO_LARGE`) parce que la fenêtre est isolée du disque (pas de pont de lecture, `connect-src 'self'`). Intégrée sans conflit ; typecheck, frontières, chevauchements conformes ; **2 essais en échec à l'intégration** (`tests/unit-web/slide-page.test.ts` : `page.cleanup is not a function`, retard d'essai d'E5a) → **E5d** (0,5 à 1 $) corrige ces essais et ajoute les essais du champ `diapo`. Parcours connecteurs : CONN-S1a et CONN-S2b tournent.

## E5d intégrée ; CONN-S2b arrêtée sur l'authentification de Redmine, CONN-S2c lancée (2026-10-26, ~09:45Z)

**SCR-E5d** (0,31 $) : les 2 essais en retard de `slide-page` corrigés (`cleanup` ajouté à la fausse page + assertion), 6 cas du champ `diapo` ajoutés à `public-screen.test.ts` ; 17 essais verts, aucun code produit modifié. Écarts constatés entre la liste de la fiche et le code (à connaître, rien à corriger tout de suite) : le plafond de 8 Mio porte sur la chaîne entière ; un refus de `diapo` refuse tout l'état ; l'« écran noir prioritaire » est fait par `public.tsx` (pas par le relais) ; la validation n'est pas un vrai contrôle base64 ni de signature JPEG (à décider si un contrôle plus strict est voulu) ; seul `image/jpeg` en minuscules est admis.
**CONN-S2b (reprise)** (0,50 $) : étape 0 faite à partir du code de Redmine (GPL v2, 7.0.2 devel ; `rest_api_enabled` à activer par l'administrateur ; clé d'API par `X-Redmine-API-Key`, `?key=` ou Basic avec la clé comme identifiant ; pagination offset/limit ≤ 100 ; forme JSON des demandes) ; **arrêt** : le descripteur actuel ne sait envoyer le secret que par `Authorization: Bearer` ou Basic (Redmine ne lit Bearer que comme jeton OAuth ; Basic avec la clé comme identifiant la mettrait hors du coffre). **Décision d'ORCH (option 3 recommandée par la session)** : tranche **CONN-S2c** — champ facultatif `tokenHeader` du descripteur (le jeton du coffre part dans un en-tête nommé à la place de `Authorization: Bearer`), avec cinq garde-fous prouvés par essais (nom validé, valeur nettoyée, origine contrôlée et redirections jamais suivies, aucune fuite dans les sorties, descripteur sans secret). Utile aussi à GitLab (`PRIVATE-TOKEN`) et d'autres. CONN-S2b reprendra ensuite depuis sa branche.

## CONN-S1a intégrée ; CONN-S1b lancée (2026-10-26, ~09:55Z)

**CONN-S1a** (1,50 $) : menu « Profil d'outil » dans l'assistant d'import (`ToolProfileBar`), `src/core/imports/profiles.ts` (cinq profils : Jira Cloud/Data Center, Microsoft Project, Smartsheet, Asana, monday.com ; même `settings.mapping` que les correspondances enregistrées ; aucun stockage ni contrat), `SYNONYMS` élargis, 14 essais unitaires, e2e `imports-profils.spec.ts` (Jira : 3 exports ; Asana : 2) deux passes vertes ; 160 essais ciblés verts après fusion. **Les cinq listes de colonnes sont [N]** : la session n'a pas pu ouvrir de documentation (accès web refusé), elles sont écrites de mémoire, tolérantes (variantes anglais et français) et à confirmer sur un export réel lors d'une recette du propriétaire (D-40) ; un nom erroné dégrade en « colonne non reconnue ». Constat : un changement de statut apporté par un import n'est pas annulable par lot (règle existante de `service.ts`). **CONN-S1b** lancée : numéro de ticket (D-41), avec vérification préalable de la réplication de la provenance enrichie ; CONN-S1a2 (profils des outils sur site) la suivra.

## CONN-S2c intégrée ; CONN-S1b arrêtée sur un constat de réplication, décision A ; reprises lancées (2026-10-26, ~10:05Z)

**CONN-S2c** (0,62 $) : le descripteur de source REST accepte un champ facultatif `tokenHeader` ; avec `auth: ['bearer']` le jeton du coffre part dans cet en-tête à la place de `Authorization: Bearer`. Garde-fous prouvés (24 essais rouges puis verts) : nom validé (`^[A-Za-z0-9-]{1,64}$`, jamais Authorization / Cookie / Host / Proxy-* / en-têtes de contrôle, pas de doublon d'un en-tête fixe, `bearer` requis), valeur d'une seule ligne, origine contrôlée, redirections jamais suivies, jeton absent de toutes les sorties. Aucun contrat partagé ni migration touché ; 355 essais ciblés des connecteurs verts.
**CONN-S1b, première vérification en échec — constat de produit** (0,67 $) : **un lot d'import n'est pas répliqué entre postes** : `imports.execute` est journalisée `local` (motif `local-path`, `recovery-fields.ts:167`, module `imports` « sans réplication ») ; sur un montage à deux postes et un point, après un import sur le poste A le second poste n'a aucun élément importé (essai de caractérisation `tests/integration/imports-cle-externe-deux-postes.test.ts`, intégré). Limite préexistante, indépendante de la clé externe ; **elle concerne l'usage en équipe (UC-42)**. **Décision d'ORCH, option A** : la clé externe est limitée au poste importateur comme tout l'import ; la limite est écrite dans le guide ; la question de répliquer les éléments importés est ouverte (à décider avec le propriétaire, tranche à cadrer dans la zone synchronisation, en pause depuis RC-3).
**Reprises lancées** : CONN-S1b-2 (clé externe, décision A) et CONN-S2b-2 (descripteur Redmine avec `tokenHeader: 'X-Redmine-API-Key'`), zones disjointes (imports / connecteurs).

## CONN-S1b-2 et CONN-S2b-2 intégrées ; CONN-S1a2 et CONN-S2d lancées (2026-10-26, ~09:20Z)

**CONN-S1b-2** (1,78 $) : le numéro de ticket de l'outil d'origine est gardé dans la provenance (`externalKey`, `externalSource` = clé du profil) et sert en premier au rapprochement, **limité au poste importateur** (décision A : un lot d'import n'est pas répliqué entre postes ; le constat est consigné dans la fiche). Menu « Profil d'outil » : la clé de ticket des profils va à la cible « Clé externe », jamais à `ref`. Essais unitaires, d'intégration (`imports-cle-externe-deux-postes`) et e2e verts ; guide `10-import.md` et `CONTRACTS.md` à jour. Une ligne hors fiche dans `src/core/connectors/spreadsheet.ts` (le type de rapprochement `external` ramené à `ref` pour le tableur) : adaptation de type vérifiée par ORCH, sans effet de comportement.
**CONN-S2b-2** (2,07 $ ; reprise 1 : 0,50 $) : descripteur Redmine auto-hébergé, lecture seule, clé d'API dans le coffre envoyée par `X-Redmine-API-Key` (`tokenHeader`), pagination `offset-total`, filtres `project_id` et `status_id`, aucun nom de statut ni de priorité codé ; « testé sur serveur simulé » seulement (aucun Redmine réel essayé). 599 essais ciblés et e2e `connectors-sources.spec.ts` verts (parcours : création, clé au coffre, test, analyse sur 2 pages, application de 120 demandes, relance sans doublon).
**Vérification d'ORCH après les deux fusions** (`3bea5314`, `836263b5`) : `npm run typecheck` propre, `lint:boundaries` conforme, `check-overlaps --statique` : aucun chevauchement, 67 fichiers d'essais (894 essais passés, 75 ignorés) sur connecteurs, imports, accès, partage. Registre : CONN-S1b et CONN-S2b « clos » ; `UC06.cle-externe` et `UC39.descripteur-redmine` « intégré ».
**Lancées (zones disjointes)** : **CONN-S1a2** (profils d'import Redmine, OpenProject, GitLab auto-hébergé, Azure DevOps Server ; listes de colonnes lues dans le code des outils libres via `raw.githubusercontent.com`, sinon [N]) ; **CONN-S2d** (quatre défauts rendus par CONN-S2b : création sans toucher un champ, bouton WebDAV resté coché, aide d'adresse du descripteur, message de refus 401 / 403 qui nomme l'accès par API désactivé).
**Constat de produit à garder** : « testé sur serveur simulé » n'est pas « essayé sur un vrai Redmine » ; la recette réelle (une instance Redmine de test avec l'API activée) reste à faire par le propriétaire.

## CONN-S1a2 et CONN-S2d intégrées ; décision D-44 ; cinq chantiers lancés (2026-10-26, ~09:45Z)

**Décisions du propriétaire (D-44)** : réplication des imports (chantier REP-IMP, conception d'abord) ; connexions directes GitLab auto-hébergé, OpenProject et Azure DevOps Server (CONN-S3a, S3b, S3c ; Azure DevOps Server : faisabilité d'abord) ; dossier partagé : garder le refus de la restauration en copie et faire l'essai de réalignement (P4E). Une question a dû être reformulée en termes simples (dossier partagé) avant réponse.
**CONN-S1a2** (1,14 $) : profils d'import Redmine, OpenProject, GitLab auto-hébergé, Azure DevOps Server (menu « Profil d'outil »). Sources **lues dans le code** (`raw.githubusercontent.com`, citées dans `profiles.ts`) : Redmine (`lib/redmine/export/csv.rb`, locales), OpenProject (`work_package/exports/csv.rb`, locales), GitLab (`app/services/issues/export_csv_service.rb`) ; Azure DevOps Server **[N]** (code fermé). Constats : le `#` de Redmine est une légende littérale ; le séparateur suit la langue (`;` en français, `,` en anglais) et l'export porte un BOM UTF-8 ; « Issue ID » de GitLab est le numéro **dans le projet**. 26 essais unitaires (11 rouges d'abord) et e2e Redmine (3 tests, deux passes vertes) ; 80 essais verts. Limite : l'e2e n'a pas été constaté rouge avant le code.
**CONN-S2d** (0,50 $) : (1) création possible sans toucher un champ (valeur initiale émise au choix du descripteur), (2) bouton WebDAV plus coché avec « Depuis un outil », (3) aide d'adresse = `baseUrl.hint` du descripteur (rien s'il n'en a pas), (4) refus 401 / 403 : « accès par API non activé côté outil : demandez à l'administrateur ». 4 essais rouges d'abord ; 74 essais verts ; e2e `connectors-sources.spec.ts` sans contournement, deux passes ; `connectors.spec.ts` vert ; le binaire d'Electron a été téléchargé au premier lancement (pas d'erreur « failed to install correctly »). **Limite déclarée par la session : relecture adversariale du diff non faite.**
**Vérification d'ORCH après fusion** (`4f4caf18`, `b2f52cf3`) : `npm run typecheck` propre, `lint:boundaries` conforme, `check-overlaps --statique` aucun chevauchement, 65 fichiers d'essais (959 essais passés, 76 ignorés).
**Point ouvert décidé par ORCH** : la clé GitLab « Issue ID » est propre au projet → deux projets GitLab importés dans un même projet ProjectOS pouvaient se confondre (mise à jour d'un mauvais élément). Décision : la clé du profil GitLab est l'**URL** du ticket ; chantier **CONN-S1a3** lancé (0,5 à 1,5 $).
**Lancés** : REP-IMP (réplication des imports), CONN-S3a (GitLab), CONN-S3b (OpenProject), CONN-S3c (Azure DevOps Server), P4E (essai de réalignement) et CONN-S1a3.

## Vague 22 intégrée (S3a, S3b, S1a3, P4E), S3c et REP-IMP arrêtées à l'étape 0 ; vague 23 lancée (2026-10-26, ~10:00Z)

**CONN-S3a** (0,83 $) : descripteur GitLab auto-hébergé (`gitlab-project-issues`), jeton dans `PRIVATE-TOKEN`, pagination `next-page-header`, tableau JSON à la racine, identifiant `iid` ; lu dans le code de GitLab (`lib/api/issues.rb`, pagination, entités) ; **testé sur serveur simulé seulement**. **CONN-S3b** (1,30 $) : descripteur OpenProject (`openproject-work-packages`), clé d'API en Basic avec l'identifiant littéral `apikey`, pagination par le lien `_links.nextByOffset` (`odata-next-link`) car `offset` y est un numéro de page ; lu dans `opf/openproject` ; 81 essais verts ; simulé seulement. **CONN-S1a3** (0,32 $) : clé externe du profil GitLab = URL du ticket (essai à deux projets). **P4E** (1,01 $) : essai de réalignement à deux postes + guide ; **deux défauts trouvés** : D1 le réalignement recrée une copie locale de `files/documents/**` même avec le dossier partagé réglé (essai `it.fails`, correction : P4F) ; D2 l'écran de restauration n'avertit qu'après la validation (correction : P4G). **CONN-S3c** (0,45 $) : arrêt après l'étape 0 — liste en GET inexistante (WIQL en POST, ou flux de rapport `reporting/workitemrevisions` exprimable en `body-cursor`), mais chemins et noms de champs **non lisibles** depuis les sessions : rien n'a été inventé. **REP-IMP** (0,53 $) : étape 0 faite (trois options chiffrées), option B retenue (méthode `imports.apply` rejouable + mécanisme générique « journaliser sous »), arrêt car contrat partagé et `dispatcher.ts` concernés.
**Vérification d'ORCH** (6 branches fusionnées, conflits d'ajout GitLab/OpenProject résolus en gardant les deux) : typecheck propre, frontières conformes, `check-overlaps --statique` aucun chevauchement, 74 fichiers d'essais (1032 essais passés, 1 défaut attendu `it.fails`, 76 ignorés).
**Décisions** : D-45 (propriétaire) : autoriser les sites de documentation puis reprendre Azure DevOps Server et la vérification des colonnes [N] — **action du propriétaire en attente**. ORCH : REP-IMP-2 avec les décisions (1) à (5) (contrat `imports.apply` accepté, mécanisme (b) générique avec six garde-fous dont refus de l'appel direct, mesure de taille, fichier source non répliqué).
**Lancés (vague 23)** : REP-IMP-2 (`session_013cPin8Y3Hu5GE5gNhEWazn`), P4F (`session_01Tghax9Tj4Z5uwS8exyuktj`), P4G (`session_018iAe1n6cfSakefTopfuuGK`).

## Vague 23 intégrée, revue adversariale de REP-IMP-2, REP-IMP-3 et V7 lancées (2026-10-26, ~12:30Z)

**P4F** (0,46 $) : `realign.ts` retire `files/documents` de la copie préparée quand le « Dossier des documents » est réglé ; l'essai `it.fails` de P4E est devenu un essai vert, un second essai garde le comportement sans réglage. **P4G** (0,55 $) : champ facultatif `sharedDocuments` de l'inspection, « À l'identique » présélectionné, phrase du refus dite avant la validation, bouton de copie refusé. **REP-IMP-2** (2,65 $ ; étape 0 : 0,53 $) : `imports.execute` journalisée sous la nouvelle méthode interne `imports.apply` (jamais appelable directement : refus `FORBIDDEN`), mécanisme générique `journalUnder` / `declareJournal` (même module, capturable, schéma propre, une fois, avant toute écriture, jamais en rejeu), module `imports` déclarant sa `replication` ; lot de 5 000 lignes = une opération de 2,37 Mo ; refus au-delà de 4 Mio de paramètres en mode équipe (accepté par ORCH : un lot reste « tout ou rien » en une transaction) ; fichier source non répliqué.
**Constats de vérification d'ORCH après les fusions** : (1) P4G avait écrit un pluriel à la main (`n > 1 ? 's'`) et E5c un paramètre nommé `(s)` : deux essais `ui-plural-unique` rouges que ni l'un ni l'autre n'avaient vus (essais ciblés seulement) ; (2) REP-IMP-2 avait laissé deux essais qui épinglaient « import sans réplication » (`sync-portees-coordination`, `sync-fichiers-objets`). Corrigés par ORCH (4 petits fichiers, commit `75a96a9d`) ; 28 essais verts. **Leçon** : le contrôle ciblé des sessions ne suffit pas ; la suite complète V7 reste la seule preuve.
**Revue adversariale de REP-IMP-2** (workflow : 4 relecteurs sur le merge `0526e998`, 27 constats bruts, vérification contradictoire en cours) : **12 défauts distincts** dont, pour les plus graves, A (droit `imports.apply` distinct d'`imports.execute` : import accepté en local, refusé au point pour un rôle par capacité), B (une seule ligne dont l'élément a changé ailleurs fait échouer tout le lot partout, sans conflit, et l'annulation devient impossible chez l'importateur — reproduit à trois postes), C (deux lignes « mettre à jour » du même élément refusées à l'exécution : régression locale possible), F (doublons de clé externe si deux postes importent le même export), G (annulation rejouée tout-ou-rien), D/E (borne de 4 Mio et bornes du schéma incohérentes avec l'aperçu), I/J (confidentialité du plan journalisé et fichier source d'un lot antérieur à l'inscription). **Décision d'ORCH** : pas de retour en arrière ; chantier de durcissement **REP-IMP-3** (10 à 16 $, arrêt à 20 $), essai rouge d'abord pour chaque défaut, « non reproduit » consigné si non reproductible ; règle voulue pour les lignes périmées : conflit existant si possible, sinon ligne ignorée et comptée au compte rendu, jamais d'échec du lot entier.
**V7 anticipée** : V7a (vitest complet), V7b1 et V7b2 (e2e A–L et M–Z) lancées sur la tête actuelle en parallèle de REP-IMP-3 pour trouver tôt les régressions sans rapport ; une passe finale sera refaite après REP-IMP-3.
**Attente du propriétaire (D-45)** : les hôtes de documentation répondent toujours « refusé par le proxy » ; Azure DevOps Server (CONN-S3c) et la vérification des colonnes [N] restent en attente.

## V7 anticipée (tête `d21f0844`) : résultats (2026-10-26, ~13:00Z)

**V7a** (0,33 $) : typecheck, frontières, chevauchements statiques, guide (**0 écart**, 119 images, 42 états identiques à STATUS.md) conformes ; **vitest complet : 6 841 essais passés, 7 échecs = exactement les 7 connus (OneNote ×6 + `formats-matrix`, dont une entrée ODB non exécutée faute de composant), 141 ignorés, 5 échecs attendus (`it.fails`)**, 626 fichiers passés sur 633, durée 928 s. Les 6 échecs introduits par les fusions précédentes (2 `ui-plural-unique`, 2 `sync-*`) sont bien corrigés. Réserve de la session : l'entrée ODB de `formats-matrix` est attribuée à l'environnement sans recherche d'historique.
**V7b1** (0,35 $) : 62 fichiers e2e A–L, **83 passés, 1 échec connu (`documents-one.spec.ts:18`, OneNote absent), 4 ignorés** (bac à sable des extensions en non-root, import Access, import ODB ×2) : **ces 4 essais n'ont pas tourné, rien n'est prouvé pour eux**.
**V7b2** (0,45 $) : 70 fichiers e2e M–Z, **100 passés, 1 ignoré** (`vault.spec.ts:89`, trousseau empaqueté / DPAPI : exécutable empaqueté non fourni, non vérifié) ; 1 instabilité de lancement d'Electron (binaire téléchargé au premier essai, `meetings-invite`, relancé : 2 passés) ; **1 échec NOUVEAU réel** : `sec2b-import-dossier.spec.ts:118` et `:244` (`TypeError … reading 'id'`) — l'essai fabriquait un événement IPC sans `sender`, alors que la garde de la fenêtre principale de l'écran public (SCR-E4, `isMainWindowSender(event.sender.id, …)`) le lit désormais. **Test seulement** (un événement IPC réel a toujours un `sender`) : corrigé par ORCH (une ligne), `build` puis les 2 essais verts en 20,7 s (commit `961d6524`). Leçon : V6 précédait E4, c'est V7 qui l'a vu.
**Reste** : REP-IMP-3 (durcissement), puis passe finale V7 sur la tête finale (vitest complet + e2e A–L et M–Z), DOC-V7, bilan.

## REP-IMP-3 intégrée ; REP-IMP-4 lancée (2026-10-26, ~13:25Z)

**REP-IMP-3** (5,52 $) : 10 défauts sur 12 corrigés, chacun avec un essai rouge d'abord (essai `imports-replication-durcissement` : 436 lignes, 13 cas) : B (une ligne dont l'élément a changé est **ignorée et comptée** au compte rendu du lot — le mécanisme de conflits de `sync` ne s'offre pas à un rejeu de `imports.apply` sans changer son contrat), C (la révision de l'aperçu ne vaut que pour la première écriture de l'objet dans le lot : comportement d'avant REP-IMP-2 rétabli), F (doublon de clé externe ignoré et compté), G (annulation rejouée partielle, comptée), D (borne mesurée sur l'opération journalisée entière : paramètres + identifiants créés + enveloppe, limite réelle d'envoi `MAX_BATCH_BYTES` = 4 Mio, même condition que le journal : équipe **et** point configuré), E (bornes du schéma et de l'aperçu alignées, `IMPORT_APPLY_LIMITS`), H (compte partiel au rejeu, lecture avant révision, réponse unique sans fuite ; **les conditions 2 et 3 de la règle 5 ne sont pas ré-imposées au rejeu : le plan est cru tel quel, rejeu sous les droits de l'auteur — dit au guide et à `CONTRACTS.md`**), J (plan journalisé minimal), K (un seul instant pour tout le lot, `session.atInstant`), L (annulation d'un lot « jamais partagé » refusée clairement). **A partiel** (refus avant toute écriture si l'auteur ne peut pas faire rejouer `imports.apply`), **I non corrigé** (le fichier d'un lot fait avant l'inscription voyage au point) : **REP-IMP-4** lancée.
**Vérification d'ORCH** : typecheck, frontières, chevauchements propres ; `npx vitest run` sur unit + sync + capture + imports + accès + sec + dossier : **4 855 passés, 3 échecs** = 2 connus (OneNote, `formats-matrix`) + 1 **instabilité sous charge** (`controle-chevauchements-portee` : 21,9 s dans la grande passe, 4/4 verts seul en 40 s ; test lourd qui lance `check-overlaps`). `session.ts` (`atInstant`, ~20 lignes) ratifié. Limites relevées : `BackendApp.dispatcher` est public (`REPLAY_ONLY_METHODS` ne protège que `invoke` : un code du processus principal qui détient l'application peut rejouer `imports.apply` sous un compte de son choix ; le renderer n'atteint que `invoke` par l'IPC) ; un lot qui n'a que des mises à jour n'est pas reconnu par `assertShared` ; le poste qui importe en premier garde ses copies avec d'autres identifiants en cas de doublon (F).
**Coût cumulé de la réplication des imports** : 0,53 + 2,65 + 5,52 = 8,70 $ (+ revue adversariale : agents du workflow, hors facturation de sessions).

**Revue adversariale de REP-IMP-2 : terminée** (workflow à 58 agents : 4 relecteurs puis 2 vérificateurs par constat, 2 h 15, environ 9 millions de jetons de sous-agents) : **27 constats vérifiés, 27 confirmés, 0 réfuté** (dont 2 « high » et 14 « medium », plusieurs reproduits par exécution d'essais jetables hors du dépôt). Tous sont couverts par REP-IMP-3 (10 défauts corrigés) ou remis à REP-IMP-4 (A, I) ; reste connu et non corrigé : `BackendApp.dispatcher` public (« seul sync rejoue » n'est pas étanche pour le code du processus principal) et les conditions 2 et 3 de la règle 5 non ré-imposées au rejeu (documenté).

## REP-IMP-4 intégrée ; REP-IMP-5 lancée (2026-10-26, ~14:00Z)

**REP-IMP-4** (1,44 $) : **A** — champ facultatif `equivalentTo` du catalogue (`imports.apply` ← `imports.execute`) lu par `selectorCovers` (cas `capability`), sens unique, plafond de 66 inchangé, `imports.apply` toujours rejeu seul (aucun droit élargi) ; le refus préalable de REP-IMP-3 est retiré ; un rôle par capacité (`imports.preview` + `imports.execute`) voit maintenant son import voyager. **I** — le module `imports` déclare `stationFileDirs: ['imports']` (plus d'`objectFileDirs`) et la nouvelle déclaration générique `replication.stationColumns` (`import_batches.stored_path`), lue par `sync` (`nullStationColumns`) à l'état initial, à la jonction et dans l'état réduit ; le fichier source d'un lot ne quitte plus jamais le poste, que le lot soit d'avant ou d'après l'inscription. Essais adaptés (le fichier ne suit plus sa ligne). Fichiers hors attribution ratifiés par ORCH : `src/backend/modules/types.ts` (champ facultatif de `ReplicationDeclaration`), `tests/integration/sync-portees-coordination.test.ts` (une attente). **Deux manques laissés au réalignement** (`realign.ts`, non touché) : face à un point d'avant REP-IMP-4 le réalignement échoue à la réouverture (données conservées) ; face à un point à jour le poste réaligné perd le chemin du fichier de ses propres lots (le fichier reste sur disque) → **REP-IMP-5**.
**Vérification d'ORCH** : typecheck, frontières, chevauchements propres ; 140 fichiers d'essais ciblés (accès, sync, capture, imports, dossier partagé) : 1 461 passés, 6 échecs attendus.
**Coût cumulé de la réplication des imports** : 0,53 + 2,65 + 5,52 + 1,44 = 10,14 $ (sessions) ; REP-IMP-5 en cours.

## REP-IMP-5 intégrée ; passe V7 finale lancée (2026-10-26, ~14:15Z)

**REP-IMP-5** (0,60 $) : `realign.ts` — remise à NULL des colonnes propres au poste (`nullStationColumns`) sur la copie préparée (le réalignement face à un point d'avant REP-IMP-4 n'échoue plus à la réouverture) puis report du chemin d'origine du fichier source des lots du poste (chemin sûr sous `files/`, fichier encore présent), sans écriture au journal ni envoi au point ; l'essai `it.fails` est devenu un essai vert, un essai « point à jour » (Bob importe dans Alpha, perd Beta, réalignement) l'accompagne. **Vérification d'ORCH** : typecheck, frontières, chevauchements propres ; 88 fichiers d'essais ciblés, 905 passés, 5 échecs attendus.
**Réplication des imports — bilan chiffré** : REP-IMP 0,53 + REP-IMP-2 2,65 + REP-IMP-3 5,52 + REP-IMP-4 1,44 + REP-IMP-5 0,60 = **10,74 $** de sessions, plus la revue adversariale (58 agents de workflow). 27 constats vérifiés, tous confirmés, tous traités sauf deux limites connues (`BackendApp.dispatcher` public ; règle 5 conditions 2 et 3 non ré-imposées au rejeu, documentée).
**Passe V7 finale** lancée sur la tête qui suit cette fusion : V7a-final (vitest complet), V7b1-final (e2e A–L, avec rejeu de `documents-one`, `imports-profils`, `connectors-sources`, `documents-dossier-poste-neuf`), V7b2-final (e2e M–Z, avec rejeu de `sec2b-import-dossier` et des parcours de l'écran public / diapositives).

## V7 finale (tête `2147f299`) : aucun échec nouveau (2026-10-26, ~14:45Z)

**V7a-final** (0,42 $) : typecheck, frontières, chevauchements statiques, guide (**0 écart**) conformes ; **vitest complet : 6 851 essais passés, 7 échecs = exactement les 7 connus (OneNote ×6 + `formats-matrix`)**, 141 ignorés, 5 échecs attendus (`it.fails`), 626 fichiers passés, 1 020 s. Une suite (`documents-dossier-partage.test.ts`) n'a pas pu charger (« Electron failed to install correctly », 0 essai exécuté) : instabilité d'environnement connue, 11/11 passés relancée seule. `controle-chevauchements-portee` est passé cette fois. **V7b1-final** (0,38 $) : 62 fichiers e2e A–L, **83 passés, 1 échec connu (`documents-one.spec.ts:18`, OneNote absent, rejoué seul : même échec), 4 ignorés** (`extensions-host` bac à sable non-root, `imports-access`, `imports-odb` ×2 : rien n'est prouvé pour eux), 0 instable ; `imports-profils` (3), `connectors-sources` (2), `documents-dossier-poste-neuf` (1) rejoués seuls : verts. **V7b2-final** (0,33 $) : 70 fichiers e2e M–Z, **102 passés, 0 échec, 1 ignoré** (`vault.spec.ts:89`, trousseau empaqueté / DPAPI : exécutable empaqueté non fourni, **non vérifié**), 0 instable ; `sec2b-import-dossier`, `meetings-public-screen`, `meetings-slide-page`, `meetings-slides`, `scr-seance-compte-rendu` rejoués seuls : verts.
**Résultat** : sur la tête finale, **aucun échec nouveau** ; seuls restent les échecs connus du composant OneNote absent et les essais ignorés pour composants facultatifs ou exécutable empaqueté. Preuve d'intégration sur le produit assemblé : e2e complets (132 fichiers, 185 essais passés, 1 échec connu, 5 ignorés).
**Suite** : DOC-V7 lancée (STATUS.md et guide d'après ces preuves), puis bilan.

## DOC-V7 intégrée (2026-10-26, ~14:55Z)

**DOC-V7** (1,18 $) : `docs/STATUS.md` (7 lignes UC : 02, 03, 06, 25, 30, 39, 42, précédées d'un paragraphe daté avec preuves et limites ; **aucun état de ligne ne change** : 36 « vérifié », 5 « intégré », 1 « en développement », recomptés par programme) et guide (chapitres 08, 09, 10, 12, références `a3cf35e` dans README.md, `etats.md` et les 14 chapitres). « Vérifié par e2e (Linux) » n'est écrit que pour les parcours réussis dans les rapports V7 finals ; tout le reste est écrit « intégration vitest seulement (sans e2e) » : réplication des imports, jonction d'équipe avec dossier réglé, réalignement avec dossier réglé, profils Microsoft Project / Smartsheet / monday.com / OpenProject / GitLab / Azure DevOps Server, descripteurs GitLab et OpenProject. Limites reportées sans adoucissement : serveur simulé seulement, Azure DevOps Server non réalisé, colonnes [N], lot > 4 Mio refusé en équipe, `BackendApp.dispatcher` public, règle 5 non ré-imposée au rejeu, validation légère du champ `diapo`, `pdfBase64` jusqu'à 50 Mio, Windows et deux postes réels jamais essayés, écrans jamais vus par un humain. Vérifié par ORCH après fusion : `node docs/guide/verifier-guide.mjs` → 0 écart ; `check-overlaps --statique` → aucun chevauchement. Détail déduit non écrit dans les rapports : les essais « avec LibreOffice » de `meetings-slides.spec.ts` se sautent d'eux-mêmes sans `soffice` et sont comptés passés, donc le convertisseur était présent (déduction signalée comme telle dans STATUS.md).

## Bilan de l'orchestration au 2026-10-26 (~15:05Z) — état final de `claude/scr-integration`

**Coût** (somme de `cost_usd` des 102 sessions enfants directes d'ORCH, toutes Sonnet, relevée par l'API le 2026-10-26 à ~15:05Z) : **101,13 $** (2026-10-25 : 62 sessions, 58,56 $ ; 2026-10-26 : 40 sessions, 42,57 $). Les deux workflows d'ORCH (recherche des leaders du marché, 14 agents ; revue adversariale de REP-IMP-2, 58 agents, environ 9 millions de jetons de sous-agents) ne sont pas dans cette somme. Les autres sessions du compte (domaines, vérifications anciennes) ne sont pas des enfants d'ORCH et ne sont pas comptées.
**Tête** : `claude/scr-integration` = `claude/orchestration-base` (jamais fusionnée vers `claude/cool-curie-c6snmd`, décision D-35 : pas sans accord explicite du propriétaire).
**Preuve d'intégration sur le produit assemblé** (V7 finale, tête `2147f299` ; DOC-V7 ensuite, documentation seule) : typecheck, frontières, chevauchements, guide (0 écart) conformes ; vitest complet 6 851 essais passés, 7 échecs connus (lecteur OneNote absent) ; e2e 132 fichiers : 185 passés, 1 échec connu (`documents-one.spec.ts:18`), 5 ignorés (bac à sable des extensions non-root, import Access, import ODB ×2, trousseau empaqueté / DPAPI). Aucun échec nouveau.
**Décisions du propriétaire enregistrées** : D-31 à D-45. **En attente d'une action du propriétaire** : D-45 (autoriser les sites de documentation dans les réglages réseau de l'environnement) pour reprendre Azure DevOps Server (CONN-S3c) et vérifier les colonnes [N] des profils d'import.
**Points ouverts à décider** : grosse passe des 16 modèles de communication ; fusion vers `claude/cool-curie-c6snmd` ; durcissement de `BackendApp.dispatcher` (public) ; recette sur exports réels et instances réelles ; Windows et deux postes réels.

**Décisions D-46 (2026-10-26, ~15:10Z)** : grosse passe des 16 modèles de communication « plus tard » ; fusion vers `claude/cool-curie-c6snmd` : attendre la grosse passe (D-35 maintenu) ; durcissement de `BackendApp.dispatcher` : dans le prochain lot. Rien n'est en cours côté sessions de code ; reste seule l'action du propriétaire D-45 (sites de documentation), testée régulièrement par ORCH.

**Veille D-45 arrêtée (2026-10-26, 18:40Z)** : trois contrôles horaires (16:36Z, 17:38Z, 18:40Z) sans changement — les sites de documentation (learn.microsoft.com, www.redmine.org, docs.gitlab.com, www.openproject.org, support.atlassian.com) restent refusés par le proxy de sortie de l'environnement. Aucune reprise lancée : CONN-S3c-2 (Azure DevOps Server), CONN-VERIF-N (colonnes [N]) et SEC-D1 (`BackendApp.dispatcher` privé) restent à lancer dès que les sites sont autorisés ou sur demande du propriétaire. `claude/scr-integration` = `claude/orchestration-base` = `304262b7` (hors cette ligne).

## E2E-ELEC et SCR-E6 intégrées (2026-10-26, ~22:00Z) ; SEC-D1 en cours

**E2E-ELEC** (0,44 $) : cause des « Electron failed to install correctly » traitée à la source — `scripts/ensure-electron.mjs` (idempotent : binaire prêt → une ligne ; absent → exécute `node_modules/electron/install.js`, qui garde son contrôle de somme, attend, vérifie, sinon échoue avec un message clair) appelé par `scripts/run-e2e.mjs` avant `playwright test` et par le script `pretest` avant vitest ; aucune dépendance changée. 8 essais unitaires (rouges d'abord) ; preuve réelle : binaire supprimé, script relancé, e2e `sec2b-import-dossier` 2 passés ; binaire supprimé encore, le seul lanceur e2e le prépare lui-même. `docs/DEVELOPMENT.md` (une phrase) ratifié par ORCH (hors liste mais prévu par la fiche : « le fichier de développement qui cite `npm ci` »). **SCR-E6** (0,32 $) : `diapo` exige un base64 canonique (longueur multiple de 4, `=` seulement en fin) et la signature JPEG `/9j/` (= FF D8 FF), sans décodage ; une première regex à groupe répété débordait la pile sur 8 Mio, remplacée par un contrôle linéaire ; le plus grand état valide est 8 Mio − 1 (le préfixe fait 23 caractères) ; e2e `meetings-public-screen` (2), `meetings-slides` (2), `meetings-slide-page` (1) verts deux passes avec les vraies images de pdf.js. **Vérification d'ORCH après fusion** : typecheck, frontières, chevauchements propres ; 31 essais ciblés verts.

## SEC-D1 intégrée ; V8 courte lancée (2026-10-26, ~22:10Z)

**SEC-D1** (0,44 $) : `BackendApp.dispatcher` est `private` (TypeScript ; **pas** `#dispatcher`, car l'essai d'enregistrements de la zone M lit encore le champ par conversion de type) ; le reste du produit passe par `invoke`, `call`, `checkAccess`, `registerHandlers`, et le module `sync` n'atteint `replay` que par son port de capture. Essai d'étanchéité sur le code source (rouge d'abord : 2 échecs sur 4), assistant d'essai unique `dispatcherOf`, 7 fichiers d'essai migrés. **Garanti** : refus à la compilation et essai ; **non garanti** : barrière à l'exécution contre du code déjà dans le processus principal (écrit dans `docs/ARCHITECTURE.md`, §5). Vérification d'ORCH après fusion : typecheck, frontières, chevauchements propres ; 4 911 essais ciblés passés, 2 échecs = les connus OneNote (`formats-pieces`, `formats-matrix`). Demande au coordinateur restante (zone M) : faire utiliser `dispatcherOf` par `recordings.test.ts:1686`, après quoi le passage à `#dispatcher` est possible.
**V8 courte** (vitest complet, e2e A–L, e2e M–Z) sur la tête qui suit cette fusion : la première passe où le binaire d'Electron est préparé par `ensure-electron` (toute erreur « failed to install correctly » qui subsisterait est un échec de E2E-ELEC).

## V8 courte terminée : aucun échec nouveau (2026-10-26, ~23:00Z)

**Tête vérifiée** `067d757` (après E2E-ELEC, SCR-E6 et SEC-D1). **V8a** (0,37 $) : typecheck, frontières, chevauchements statiques, guide (0 écart) conformes ; vitest complet **6 876 essais passés, 7 échecs = exactement les 7 connus** (OneNote absent ×6 + `formats-matrix`), 141 ignorés, 0 erreur « failed to install correctly ». **V8b1** (0,50 $, e2e A à L) : 83 réussis, 1 échec connu (`documents-one.spec.ts:18`), 4 ignorés (extensions-host, imports-access, imports-odb ×2). **V8b2** (0,45 $, e2e M à Z) : 102 réussis, 0 échec, 1 ignoré (`vault.spec.ts:89`, exécutable empaqueté) ; les e2e de l'écran public, des diapositives et de l'import de dossier (`sec2b-import-dossier`) rejoués verts.
**Incident traité** : au premier lancement, le téléchargement d'Electron a été coupé en TLS par le proxy (V8b1 et V8b2, `AssertionError … client-h1.js:374`) ; ce n'est pas le défaut « failed to install correctly » mais une coupure réseau. ORCH a ajouté à `ensure-electron.mjs` jusqu'à trois tentatives (variable `ELECTRON_ENSURE_ATTEMPTS`, pauses de 2 s puis 4 s ; le contrôle de somme n'est jamais contourné), avec essais unitaires (10 verts). Ces tentatives sont postérieures à V8 (tête `abc78639`) : couvertes par essai unitaire, pas rejouées sur l'assemblage entier.
**Documentation** : `docs/STATUS.md` (paragraphe daté, limite de `diapo` remplacée, `BackendApp.dispatcher` « privé en TypeScript seulement », recomptage inchangé 36 / 5 / 1 = 42) et guide (référence `1cd89de0`, limite de `diapo` alignée ; vérificateur du guide : 0 écart).
**Coût cumulé de V8** : 1,32 $. **Aucune session en cours.**
**En attente du propriétaire** : D-45 (autoriser les sites de documentation) pour CONN-S3c-2 (Azure DevOps Server) et CONN-VERIF-N (colonnes [N]) ; fusion vers `claude/cool-curie-c6snmd` seulement sur accord explicite.
**Points ouverts** : essai d'enregistrements de la zone M à passer par `dispatcherOf` avant de durcir en `#dispatcher` ; grosse passe des 16 modèles de communication ; recette sur exports et instances réels ; Windows et deux postes réels.

## Vague 31 lancée (2026-10-26, ~23:00Z) : composants facultatifs préparés, Azure DevOps Server par les clients publics

**Constat d'ORCH (réel, dans son conteneur Ubuntu 24.04 en root)** : les 7 échecs vitest « connus » et les essais Access ignorés tenaient à des **composants facultatifs non préparés**, pas à des défauts du produit. Préparation faite par ORCH : `apt-get install bubblewrap` (0.9.0), `rustup toolchain install 1.90.0 --profile minimal`, `node scripts/one/build.mjs` (143 fichiers, `build/one/linux-x64`), `NODE_USE_ENV_PROXY=1 npm run prepare:access`. Résultat constaté : Access 52 essais réussis (4 fichiers) ; OneNote : `documents-one`, `formats-pieces` ×2, `one-component`, `one-contract` réussis ; **seul reste** `formats-matrix` pour la preuve `formats:odb:import` (l'ODB réel exige Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0 exact, miroirs Debian refusés par le proxy : non préparable ici). LibreOffice complet (Writer, Impress, Draw 24.2.7) est présent : 55 essais réussis sans ignoré. Ces constats sont à **refaire par des sessions neuves** avant toute écriture dans STATUS.md.
**Lancées** : **V9a** (vitest complet avec composants préparés, `session_013hVWJuam5UTkfrDK4374vq`), **V9b** (e2e `documents-one`, `imports-access` et specs liés, deux passes, `session_01MdFuC5C1FfUuSGtk2ziZTQ`), **CONN-S3c-2** (Azure DevOps Server : étape 0 bis puis descripteur si le moteur l'exprime ; sources `microsoft/azure-devops-rust-api`, `azure-devops-mcp`, clients Python et Go sur `raw.githubusercontent.com`, `session_01HgeEoR5U9H1f2wnk6RU3D2`).
**Non lancés, avec la raison** : CONN-VERIF-N (colonnes [N] de Jira, MS Project, Smartsheet, Asana, monday.com) : exports de produits fermés, aucune source lisible sur GitHub ; reste soumis à D-45. Durcissement `#dispatcher` : écarté — l'accesseur d'essai `dispatcherOf` lit le champ par conversion de type, un `#` le casserait et un remplaçant (registre accessible aux essais) n'apporterait pas de barrière réelle. ODB réel : non préparable ici.

## Vague 31 intégrée (2026-10-26, ~23:35Z)

**V9a** (0,38 $) et **V9b** (0,36 $), sessions neuves : la préparation des composants facultatifs **fonctionne depuis un conteneur vierge** (bubblewrap 0,9 par apt, Rust 1.90.0 par rustup, `scripts/one/build.mjs`, `npm run prepare:access` : ≈ 1 minute en tout). Vitest complet sur `76f142c6` : **6 958 essais réussis, 1 échec, 67 ignorés** (V8a : 6 876 / 7 / 141) ; l'échec restant est `formats-matrix` pour `formats:odb:import`. Les six autres échecs « connus » (OneNote) **disparaissent** : c'était un composant non préparé, pas un défaut du produit. E2E `documents-one`, `imports-access` et `formats` : réussis deux fois chacun ; plus aucun échec e2e connu. **Reste non prouvé** : ODB réel (25 essais d'intégration, `imports-odb` ×2 ; profil Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0, miroirs Debian refusés) ; Windows ; bwrap 0.12.0.
**CONN-S3c-2** (1,38 $) : étape 0 bis « réalisable avec le moteur actuel » après lecture de `microsoft/azure-devops-rust-api` (`wit/mod.rs`, `models.rs`), `azure-devops-python-api` (`v7_0`, `v7_1`), `azure-devops-go-api` (`v7`) et `azure-devops-mcp` (champs) sur `raw.githubusercontent.com` ; descripteur `azure-devops-server-work-items` (flux de rapport en `GET`, `body-cursor`, Basic, projet dans le chemin) ; 14 essais sur serveur simulé ; après fusion : typecheck, frontières, 0 bloquant nouveau, **672 essais de connecteurs verts** (45 fichiers), guide 0 écart. Statut : « testé sur serveur simulé » seulement ; **[N]** listés dans la fiche (serveur sur site réel, versions du serveur et de l'API, identifiant Basic, champs de dates, forme de la dernière page, droits du flux de rapport). Les sites de documentation (D-45) permettront de confirmer ces points.
**Documentation** : `docs/STATUS.md` (paragraphe daté, lignes UC-06 et UC-39, limites du lot), `docs/formats/COMPOSANTS_FACULTATIFS.md` (section « Préparer OneNote et Access dans une session Cloud »), `docs/DEVELOPMENT.md` (une phrase), guide (référence `f070a200`). Aucun état de ligne ne change (36 / 5 / 1 = 42).
**Coût de la vague 31** : 2,12 $. **Aucune session en cours.** Reste soumis à D-45 : CONN-VERIF-N (colonnes [N] de Jira, MS Project, Smartsheet, Asana, monday.com, Azure DevOps Server).

## V10 terminée : tête finale vérifiée, aucun échec nouveau (2026-10-27, ~00:20Z)

**V10** (0,42 $, session neuve, composants OneNote et Access préparés) sur `17696dbf` (après CONN-S3c-2) : typecheck, frontières, chevauchements statiques, guide (0 écart) conformes ; **vitest complet 6 972 essais réussis, 1 échec, 67 ignorés, 5 échecs attendus** (V9a sur `76f142c6` : 6 958 / 1 / 67 / 5 ; +14 réussis, attribués par hypothèse aux essais de CONN-S3c-2). L'unique échec est le connu `formats-matrix.test.ts:128` (preuve `formats:odb:import`, ODB réel non préparable) ; **aucun échec nouveau**. E2E des connecteurs et fournisseurs : `connectors*` ×7 et `providers*` ×2 réussis, `connectors-sources` et `connectors` deux fois chacun. Limite relevée par V10 : l'e2e `connectors-sources` n'ouvre pas le descripteur Azure DevOps Server (couvert par vitest seulement).
**Documentation** : `docs/STATUS.md` (phrase datée complétée), guide (référence `f5df0237`, date de la copie 2026-10-27). **Coût cumulé des vagues 31 et 32** : 2,54 $. **Aucune session en cours.**
**Bilan de l'état de l'assemblage** (`claude/scr-integration` = `claude/orchestration-base`) : vitest complet à un seul échec connu (ODB réel) ; e2e : plus aucun échec connu avec les composants préparés. **Reste à faire, hors de portée de la session** : sites de documentation (D-45) pour CONN-VERIF-N ; ODB réel (profil Debian 13) ; recette sur exports et instances réels ; Windows et deux postes réels ; fusion vers `claude/cool-curie-c6snmd` seulement sur accord explicite.
