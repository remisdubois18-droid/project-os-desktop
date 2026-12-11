# Inventaire du reste à faire — mandat D-288, tranches 23 à 51 et registre détaillé D à H

Lecture seule de `/home/user/wt-mandat`, branche `claude/mandat-autonomie-cp`, tête `9b69cf27d` (2026-12-10).
Aucun fichier du dépôt modifié. Aucun build, aucun essai lancé. Commandes : lecture, grep, git log.

## 0. Méthode et légende

**Sources lues.**
- `docs/chantiers/mandat-autonomie/SUIVI.md` : registre des écarts (lignes V1 à V7b), plan des tranches (23 à 51), vagues 1 à 7 bis,
  questions au propriétaire, registre détaillé parties D à H.
- `docs/chantiers/MANDAT-AUTONOMIE.md` (journal, vagues 1 à 7 bis).
- `docs/DECISIONS.md`, lignes D-288 à D-304.
- Cadrage `cadrage/v7-reunions.md`.
- Notes de livraison : r1-public, r1-sources, anon-intervenants, j4a, j4b, l3-6, ch-rd, x-b1, s05, studio-suites, r3-micro, l3-2.
- Code : greps ciblés pour chaque statut douteux (chemins cités ci-dessous).

**Attention.** La colonne « État » du registre détaillé (parties D à H) date de la cartographie du 2026-12-07 (tête `c45633769`).
Elle dit encore « ouvert » pour beaucoup d'écarts livrés depuis. L'état réel ci-dessous vient des lignes V1 à V7b du registre
principal, du journal et du code.

**Légende.**
- **Livré** : intégré et vérifié sous Linux sur la branche du mandat (vague et révision de vérification). Windows jamais joué (Q12).
- **Partiel** : une partie livrée ; ce qui manque est dit.
- **Non commencé** : rien dans le code ni dans les branches non intégrées.
- **(a)** faisable maintenant sous Linux, sans décision du propriétaire ni matériel.
- **(b)** bloqué par une décision du propriétaire.
- **(c)** bloqué par du matériel, un service ou une personne (Q12).
- **Hors V1** : D-289 Q4 (V1 = un poste Windows, sans serveur ; invités, salle à distance et deux postes après la V1).

**Révisions de vérification par vague** (SUIVI) : vague 1 (CH-328, CH-329) ; vague 2 (CH-330, CH-331) ; vague 3 `29e1f0cee` ;
vague 3 bis (CH-333) ; vague 4 `d73654a33`, v4-suites `a0a3944f2` ; vague 5 `46995b46c` ; id-mono `8832f16de` ; ch-rd-m
`348054414` ; vague 6 `b86abccda` ; vague 7 `c71e3ddbd` ; vague 7 bis `5219a2524` (fusion `9c40e49de`).

**Branches non intégrées.** 135 branches distantes ne sont pas dans la tête. Aucune ne porte un geste restant de ce domaine
(contrôlé par nom ; `devin/coord-*` datent d'octobre ; `claude/cf-fin-t4` est déjà intégrée).

## 1. Synthèse

- Tranches 23 à 51 (29 tranches) : **17 livrées**, **3 partielles** (R-1, R-3, X-B1 pour EXT-B4), **5 non commencées** (R-4, R-5, X-C, X-E, X-T),
  **2 études bloquées** (R-7, R-8), **1 hors V1** (R-6), **1 bloquée par décision** (X-B2).
- Lot 3, lot 4, extensions D et F : tout le code prévu est livré. Restent des questions, des choix à confirmer et la recette Windows.
- Le reste du travail faisable se concentre sur : réunions (RD-0e, RD-3b, RD-3d, RD-4b panne, RD-4g, TI-0, TI-5, TI-Autre, S18),
  extension E hors Q11 (EXT-E3, EXT-E4), situations transverses (S03, S06, S07-c, S07-d, S20, S21, S26, S27, S35, OUT-2) et des suites.
- 15 tranches (a) sont proposées ci-dessous (section 5).

## 2. Plan des tranches 23 à 51 : état réel

| N° | Tranche du plan | État réel | Ce qui reste | Classe du reste |
|---|---|---|---|---|
| 23 | R-1 : import de transcription, régénération fusionnée, lacune, état public | **Partiel**. Livré vague 6 (`b86abccda`) : r1-sources (RD-1e, RD-4f collecte, RD-4d, RD-4a affichage), r1-regen (RD-3g), r1-public (RD-4b partie V1). RD-0a, RD-0b déjà couverts. | Panne du micro affichée « suspendu » au lieu d'« interrompu » (r1-public, limite) ; remarque A3 ; invités | panne : (a) ; A3 : (b) ; invités : hors V1 |
| 24 | R-2 : journal de séance, provenance, traitement de clôture | **Livré**. r2-seance vague 7 (`c71e3ddbd`, RD-2c, RD-4f au CR) ; r2-source vague 7 bis (`5219a2524`, RD-3c, RD-3a, D-300). RD-2f déjà couvert. | Quatre choix de r2-source à confirmer | choix non bloquants |
| 25 | R-3 : modalité et lien, son, notes privées, conservation | **Partiel**. r3-micro vague 7 (RD-1b micro, D-304) ; r3-avant vague 7 bis (RD-1a, RD-1b, RD-2g, D-299) ; r1-sources (RD-4d, RD-4a affichage). RD-2h poste seul : B-1 (vague 1). | RD-4g non commencé ; RD-4a : règle du CR publié | RD-4g : (a) + (c) ; RD-4a : (b) |
| 26 | R-4 : texte parlé en équipe, propositions typées, négation et date | **Non commencé**. Q6 répondue (D-289). | RD-0c (équipe) ; RD-3b, RD-3d (poste seul) ; RD-3e, RD-3f déjà couverts | RD-0c : hors V1 ; RD-3b, RD-3d : (a) pour le code avec serveur simulé, (c) pour la preuve |
| 27 | R-5 : invitations reconnues, capacités, demande de CR à l'hôte, situation 18 | **Non commencé**. Aucune reconnaissance de plateforme (grep `teams.microsoft`, `zoom.us`, `meet.google` : vide) ; `parseIcs` ne lit ni `URL` ni `LOCATION`. | TI-0 (.ics), TI-Autre, TI-5, S18 ; partie M365 de TI-0 | .ics : (a) ; M365 : (c) |
| 28 | R-6 : salle à distance, invité, pistes, chat, annotations | Non commencé | Tout | **Hors V1** (D-289 Q4) |
| 29 | R-7 : réunions chez un tiers, étude | Non commencé | Étude, puis adaptateur | (b) Q5 + (c) comptes |
| 30 | R-8 : moteur de transcription réel | Non commencé | Recette | (c) Q12 |
| 31 | 3-1 : COPIL, point choisi, valeurs figées | **Livré** : l3-1 (vague 1), l3-1b (vague 2) | — | — |
| 32 | 3-2 : Studio, scénarios, migration d'un seul projet | **Livré** : l3-2 (vague 1) | Validation humaine de l'exemple neutre | (c) personne habilitée |
| 33 | 3-3 : quatre mesures de l'avancement | **Livré** : l3-3 (vague 1) | Libellé de la 4e mesure à confirmer | choix non bloquant |
| 34 | 3-4 : indicateur de comité, pièces, édition diffusée, S31 | **Livré** : l3-4 (vague 2), l3-4b (vague 3), l3-5 (vague 4), l3-5b et l3-5c (vague 5) | Phrase absente au portefeuille quand la lecture des points échoue (l3-5c) | (a) petite suite |
| 35 | 3-5 : Kanban en mode statuts, S09 | **Livré** : l3-6 (vague 5, D-293) | Deux questions (colonne archivée, création limitée) ; e2e instable l. 155 | questions : (b) ; e2e : (a) |
| 36 | 3-6 : situation 05 | **Livré** : s05 (vague 6), studio-suites (vague 7), decision-motif (vague 7 bis) | Q-S05 ; contrôle bloquant facultatif de `method-validation.ts` | Q-S05 : (b) ; contrôle : (a) |
| 37 | 4-1 : dette de charge visible, guide 07 | **Livré** : l4-1 (vague 1), l4-1b (vague 2), suites-v2 (vague 3). Guide 07 corrigé (grep « pas repris » : absent). | — | — |
| 38 | 4-2 : simulation multi-projets | **Livré** : l4-2 (vague 2) | Q17 ; lecteur partiel en équipe | Q17 : (b) non bloquante ; équipe : hors V1 |
| 39 | 4-3 : application d'un scénario, S08 | **Livré** : l4-3 (vague 3) | Recette Windows | (c) |
| 40 | 4-4 : glissement inter-projets, S10 | **Livré** : l4-4 (vague 3), l4-4b (vague 5) | Dates d'un `slip` non recalculées par le serveur (sans effet : rien n'est écrit) | aucune action utile |
| 41 | 4-5 : relève d'une personne | **Livré** : l4-5 (vague 5), message à copier (S12-c) | Windows | (c) |
| 42 | X-B1 : restauration, diagnostic, PV visé | **Livré pour EXT-B1, B5, B6** (x-b1, vague 6, `b86abccda`). **EXT-B4 : étude seulement** (note x-b1). | Rejouer le diagnostic sur un espace ouvert ; date de restauration du partage à demander ; « même PC » ; « fichier altéré » quand le partage est injoignable (zone SD) | (a), sous CTRL-5 (SAV-FINALISATION, SD en pause pour le dernier point) |
| 43 | X-B2 : restauration sans partage, archive autonome | Non commencé | EXT-B2, EXT-B3 | (b) Q9 (D-303 n'y répond que pour le dossier exporté) |
| 44 | X-D : économie approuvée, rapprochement | **Livré** : x-d (vague 2), x-d2 (vague 3 bis, D-290 Q10) | « Libérer » : case de baisse du prévu à confirmer | choix non bloquant |
| 45 | X-F1 : Mon travail, décisions | **Livré** : x-f1 (vague 1) | Essai avec des personnes réelles | (c) |
| 46 | X-F2 : jalons à surveiller, clavier, petit écran | **Livré** : x-f2 (vague 2) | Lecteur d'écran réel, échelle Windows | (c) |
| 47 | X-Q : chaînes risque → action, test → réserve, réserve → décision | **Livré** : x-q (vague 3), ch-rd (vague 5), ch-rd-m (`348054414`) | Q21, Q22 ; suites ch-rd (liens `relates` sur la fiche, `reserves_suivies`) | questions : (b) ; suites : (a) |
| 48 | X-S : recherche dans les pièces, dossier complet | **Livré** : x-s (vague 3), s36a1 (vague 7), s36a2 (vague 7 bis) | Treize choix de s36a1 ; lenteur DEM-X-S-1 | choix non bloquants ; perf : (a) facultatif |
| 49 | X-C : connecteurs (fraîcheur, cause, rejeu, fournisseur) | **Non commencé** (aucun champ `cause`/`transient`, aucune ligne « Repris de … le … ») | S35-a, S35-c, S35-b (essai), S36-b | (a) sous CTRL-5 (CF-FINALISATION, contrat `connectors.ts`) ; S36-b réel : (c) |
| 50 | X-E : avant-projet, refus, RUN, REX, arbitrage | **Non commencé** (aucun modèle « Dossier d'exploitation », aucun encart REX dans `NewProjectWizard.tsx`) | EXT-E1, E2, S02 ; EXT-E3, EXT-E4 | E1, E2, S02 : (b) Q11 ; E3, E4 : (a) (n'en dépendent pas : à confirmer par la coordination) |
| 51 | X-T : terrain, site fermé, trois vues, situations restantes | **Non commencé** | S07-c, S07-d, S03, S06, S20, S21, S26, S27, S28 (essai CSV), OUT-2 : (a) ; S25, S34 : hors V1 ; S01 : (c) + (b) Q7 ; S28 direct : (c) ; S29, S30 : (b) ; S35-d : (b) Q8 + (c) | mixte |

## 3. Registre détaillé, parties D à H : état réel de chaque écart

### D. Réunion à distance, compte rendu, réunion chez un tiers

| Écart | État réel | Reste | Classe |
|---|---|---|---|
| RD-0a | Déjà couvert (avant le mandat) | Windows | (c) |
| RD-0b | Déjà couvert ; repères posés par la console depuis r2-seance (vague 7) | Moteur réel | (c) |
| RD-0c | Non commencé | CR à partir d'une transcription partagée en équipe | Hors V1 (Q6 répondue pour l'après-V1) |
| RD-0d | Non commencé (`c2-moteur-reel.spec.ts` jamais joué) | Jouer l'essai sur un poste équipé | (c) R-8 |
| RD-0e | **Non commencé** : aucun `desktopCapturer`, `getDisplayMedia` ni `loopback` côté réunions ; `media-gate.ts` (`src/backend/app/media-gate.ts`, `allows`) refuse tout autre type qu'`audio` | Capter le son du poste avec l'accord | (a) pour le code ; (c) pour la preuve : la capture du son du système (`audio: 'loopback'`) n'existe que sous Windows et macOS 14.2+ (documentation Electron consultée) |
| RD-1a | **Livré** vague 7 bis (r3-avant, `5219a2524`) | — | — |
| RD-1b | **Livré** vague 7 (r3-micro) et 7 bis (r3-avant) | Micro et haut-parleur réels | (c) |
| RD-1c | Non commencé | Salle à distance | Hors V1 |
| RD-1e | **Livré** vague 6 (r1-sources) | Fichiers réels Teams, Zoom, Meet ; choix 5 (`audio_deleted_at` posé à l'import) | (c) ; choix non bloquant |
| RD-2a | Non commencé | Pistes des distants | Hors V1 |
| RD-2b | **Partiel** : locuteur d'un VTT (`<v Nom>`, r1-sources) ; intervenant au CR (r2-seance) ; moteur du poste : `speaker: null` (`localEngine.ts`) | « Salle » ou « inconnu » ; attribution par piste | (a) partiel avec RD-0e (une piste micro, une piste poste) ; diarisation : (c) |
| RD-2c | **Livré** vague 7 (r2-seance) | — | — |
| RD-2d | Non commencé | Chat public | Hors V1 |
| RD-2e | Non commencé | Annotations communes | Hors V1 |
| RD-2f | Déjà couvert | — | — |
| RD-2g | **Livré** pour le poste (r3-avant, D-299) | Partie invités | Hors V1 |
| RD-2h | **Livré** pour le poste seul (B-1, vague 1) | Dédoublonnage des invités | Hors V1 |
| RD-3a | **Livré** vague 7 bis (r2-source, D-300) | Délai mesuré avec le moteur réel | (c) |
| RD-3b | **Non commencé** : l'assistant « Réunion — actions » ne propose que des actions (`src/core/providers/assistants.ts`, `MEETING_ACTIONS_SYSTEM`) | Propositions typées par point | (a) avec serveur simulé (CTRL-5 AP-FINALISATION) ; (c) modèle réel |
| RD-3c | **Livré** vague 7 bis (r2-source) | — | — |
| RD-3d | **Non commencé** : aucune marque « à confirmer » sur une proposition (les sections `uncertain` existent dans les types de réunion) | Négation, hypothèse, date corrigée | (a) structure et jeu d'essais simulés ; (c) modèle réel et corpus français |
| RD-3e | Déjà couvert | — | — |
| RD-3f | Déjà couvert | — | — |
| RD-3g | **Livré** vague 6 (r1-regen) | — | — |
| RD-4a | **Partiel** : affichage seulement (r1-sources : « Compte rendu publié : conservé, jamais supprimé par Project OS ») | Durée de conservation d'un CR publié | (b) question RD-4a |
| RD-4b | **Partiel** : partie V1 livrée (r1-public, D-296, trois états) | Panne du micro affichée « suspendu » ; A3 ; invités | panne : (a) ; A3 : (b) ; invités : hors V1 |
| RD-4c | Déjà couvert | Notice à l'arrivée d'un invité | Hors V1 |
| RD-4d | **Livré** vague 6 (r1-sources) | Moteur réel | (c) |
| RD-4e | Déjà couvert | Service externe réel | (c) |
| RD-4f | **Livré** : collecte (r1-sources, vague 6), CR (r2-seance, vague 7) | — | — |
| RD-4g | **Non commencé** : à l'annulation rien n'est gardé ; le moteur ne rend que l'avancement (`localEngine.ts`, `stt-worker.ts`) | Version « partielle » gardée et signalée | (a) avec moteur factice (CTRL-5 AP-FINALISATION) ; (c) moteur réel |
| RD-5 | Non commencé | Réunion Tablettes à distance puis hybride | Hors V1 |
| TI-0 | **Non commencé** | Invitation .ics → réunion avec lien et plateforme ; relevé M365 (`onlineMeeting.joinUrl`) | .ics : (a) (CTRL-5 CF-FINALISATION pour `src/core/connectors/ics.ts`) ; M365 : (c) |
| TI-1 | Non commencé | Assistant tiers | (b) Q5 + (c) |
| TI-2 | Non commencé | Participer depuis Project OS | (b) Q5 + (c) SDK, licences |
| TI-5 | **Non commencé** (grep « demande de transmission », « sans source orale » : vide) | Message à copier pour l'hôte ; mention dans le brouillon | (a) |
| TI-Teams | Non commencé | Graph transcripts | (b) Q5 + (c) deux locataires M365 |
| TI-Zoom | **Partiel** : import `.vtt` (RD-1e) | Flux RTMS | (b) Q5 + (c) |
| TI-Meet | **Partiel** : import `.txt` (RD-1e) ; « Nom : texte » non lu comme intervenant (choix prudent de `transcript-import.ts`) | Fichiers réels | (c) ; lecture du « Nom : » : choix à confirmer |
| TI-Autre | **Non commencé** | Table des capacités par plateforme | (a), avec TI-0 |
| TI-Recette | Non commencé | Grille sur deux organisations | (c) |
| S18 | **Partiel** : RD-1e livré | TI-0, TI-5 et e2e de la situation | (a) |
| EXT-P1 | Non commencé | Étude comparée | (b) Q5 |

### E. Lot 3 : méthode, Kanban, KPI, COPIL

| Écart | État réel | Reste | Classe |
|---|---|---|---|
| L3.5-a | Déjà couvert ; rejoué par l3-2 | — | — |
| L3.5-b, c, d | **Livré** vague 1 (l3-2) | — | — |
| L3.5-e | **Livré** en exemple neutre (`tests/fixtures/methods/intervention-reseau-1.0.0.json`) | Validation par une personne habilitée | (c) humain |
| L3.6-a | Déjà couvert | — | — |
| L3.6-b à f | **Livré** vague 5 (l3-6, `46995b46c`), reformulé par D-293 | Deux questions ; e2e instable | (b) ; (a) |
| L3.7-a, c, e | **Livré** vague 1 (l3-3) | Libellé de la 4e mesure | choix |
| L3.7-b | **Livré** : l3-4 (vague 2), l3-5c (vague 5) | Phrase au portefeuille si la lecture des points échoue | (a) petite suite |
| L3.7-d | Déjà couvert | — | — |
| L3.8-a | **Livré** : l3-1 (vague 1), l3-1b (vague 2) | — | — |
| L3.8-b | **Livré** : l3-1 (vague 1), responsable figé l3-5 (vague 4) | — | — |
| L3.8-c, f | Déjà couverts | — | — |
| L3.8-d | **Livré** : l3-4 (vague 2), pièces ajoutées après coup l3-4b (vague 3) | — | — |
| L3.8-e | **Livré** : l3-4b (vague 3), l3-5 (vague 4), l3-5b et l3-5c (vague 5) | Fichier verrouillé par Word | (c) |
| L3.8-g, h | **Livré** vague 1 (l3-1) | — | — |
| S05 | **Livré** : s05 (vague 6), studio-suites (vague 7), decision-motif (vague 7 bis) | Q-S05 ; contrôle bloquant facultatif | (b) ; (a) |
| S09 | **Livré** vague 5 (l3-6) | Windows | (c) |
| S31 | **Livré** : l3-4 (vague 2, `mandat-l3-4-situation-31`), l3-4b (vague 3) | — | — |

### F. Lot 4 et extension C : charge

| Écart | État réel | Reste | Classe |
|---|---|---|---|
| L4.9-a | Déjà couvert | — | — |
| L4.9-b, c, d, f | **Livré** vague 2 (l4-2) | Q17 (les deux formes sont offertes) | (b) non bloquante |
| L4.9-e | **Livré** vague 1 (l4-1) | Enveloppe = capacité de projet (choix) | choix |
| L4.9-g | **Livré** vague 3 (l4-3) | — | — |
| EXT-C-a | **Livré** : l4-1, l4-1b, suites-v2 | — | — |
| EXT-C-b | **Livré** vague 2 (l4-2) | — | — |
| EXT-C-c | **Livré** vague 3 (l4-3) | — | — |
| L4-guide07 | **Livré** vague 1 (l4-1) ; vérifié dans `docs/guide/07-portefeuille.md` | — | — |
| S08 | **Livré** vague 3 (`mandat-l4-3-situation-08`) | Recette finale Windows | (c) |
| S10-a | Déjà couvert | — | — |
| S10-b | **Livré** : l4-4 (vague 3), l4-4b (vague 5) | — | — |
| S10-c | **Livré** vague 3 (l4-3) | — | — |
| S11-a | **Livré** vague 5 (geste actuel gardé, l4-5) | — | — |
| S11-b | Déjà couvert | — | — |
| S12-a à d | **Livré** vague 5 (l4-5) ; S12-c par message à copier ; S12-d sur un poste | Deux postes | Hors V1 |

### G. Extensions B, D, E et situations 01 à 06, 19 à 30

| Écart | État réel | Reste | Classe |
|---|---|---|---|
| EXT-B1 | **Livré** vague 6 (x-b1) | Poste vierge Windows, partage réel ; choix a à j | (c) ; choix |
| EXT-B2 | Non commencé | Restauration sans partage | (b) Q9 |
| EXT-B3 | Non commencé | Archive autonome | (b) Q9 |
| EXT-B4 | **Étude seulement** (x-b1) | Rejouer le diagnostic sur un espace ouvert ; dire la date de sauvegarde du partage à demander ; archive | (a) pour les deux premiers ; archive : (b) Q9 |
| EXT-B5, B6 | **Livré** vague 6 (x-b1) | Windows | (c) |
| EXT-D1, D3 | Déjà couverts (gardes renforcées par x-d2) | — | — |
| EXT-D2, D5, S19 | **Livré** : x-d (vague 2), x-d2 (vague 3 bis) | Second effet refusé par l'écran seulement | (a) facultatif |
| EXT-D4 | **Livré** : x-d (vague 2), PDF par suites-v2 (vague 3) | — | — |
| S20 | **Non commencé** (préavis existe déjà dans `procurement.ts`) | Réception partielle, réserve liée au marché : essai d'abord | (a) |
| S21 | **Non commencé** (grep « Comparer des options » : vide) | Deux options côte à côte | (a) |
| S22 | **Livré** vague 3 (x-q) | Q22 | (b) |
| S23 | **Livré** vague 3 (x-q), garde au point d'entrée | Q21 | (b) |
| EXT-E1, E2 | Non commencé | Demande avant projet, refus ou report | (b) Q11 |
| EXT-E3 | **Partiel** : réserves suivies (ch-rd, ch-rd-m) | Modèle « Dossier d'exploitation », remise, accusé | (a) |
| EXT-E4 | Non commencé | Enseignements des projets clos à la création | (a) |
| S01 | Non commencé | Pièces de courriel, fil, accusé | (c) messagerie réelle + (b) Q7 ; CTRL-5 CF |
| S02 | Non commencé | Figer l'arbitrage de trois demandes | (b) Q11 |
| S03 | Non commencé | Essai d'abord | (a) |
| S06 | Non commencé | Regroupement en versions à l'import | (a) sous CTRL-5 SD (en pause, D-282) |
| S26, S27 | Non commencé | Exemples neutres et essais | (a) |
| S28 | **Partiel** : profil CSV GLPI et clé externe (CF-FINALISATION T6, `src/core/imports/profiles.ts`, `mapping.ts`) | Réserve liée au ticket (essai) ; connecteur direct | essai : (a) ; direct : (c) GLPI réel + E7-1 en pause |
| S29, S30 | Non commencé | Genres de fin ; bénéfice après clôture | (b) (question non encore posée) |

### H. Extension F et conditions transverses

| Écart | État réel | Reste | Classe |
|---|---|---|---|
| EXT-F-1, 2a, 2b | **Livré** vague 1 (x-f1) | — | — |
| EXT-F-3, 4b | **Livré** vague 2 (x-f2) | — | — |
| EXT-F-4a | **Livré** (protocole `PROTOCOLE-ERGONOMIE-F.md`) | Jouer le protocole | (c) personnes réelles |
| S07-a | **Livré** (lot 1, L1-A) | — | — |
| S07-b | **Livré** vague 1 (l3-1) | — | — |
| S07-c | Non commencé (aucun calendrier par site) | Essai avec fermeture d'équipe ou de projet | (a) |
| S07-d | Couvert en principe ; aucun essai croisé | Essai croisé Gantt, feuille de route, rapport | (a) |
| S25 | Non commencé | Terrain hors ligne et synchronisation | Hors V1 (deux postes, SD en pause) |
| S32-a, b | **Livré** vague 3 (x-s) | — | — |
| S33-a, b | **Livré** vague 2 (x-f2) | Lecteur d'écran réel, Windows 125 et 150 % | (c) |
| S33-c | Non commencé | Agent réel observé | (c) |
| S34-a, b | Couverts en principe | Deux PC, vrai réseau | Hors V1 |
| S35-a | Non commencé | « Repris de … le … » sur la fiche | (a) CTRL-5 CF |
| S35-b | Couvert en principe | Essai de panne au milieu d'un « Appliquer » | (a) |
| S35-c | Non commencé (cause en texte libre, `connectors.ts` l. 674, 902) | Cause classée, caractère temporaire | (a) CTRL-5 CF |
| S35-d | Non commencé | Facture dans le logiciel de finances | (b) Q8 + (c) |
| S36-a | **Livré** : s36a1 (vague 7), s36a2 (vague 7 bis) | Treize choix à confirmer | choix |
| S36-b | Non commencé | Même import depuis deux profils | (a) simulé ; (c) fournisseurs réels |
| CH-RA, CH-TR | **Livré** vague 3 (x-q) | — | — |
| CH-RD | **Livré** : ch-rd (vague 5), ch-rd-m (`348054414`) | Fiche sans liens `relates` ; `reserves_suivies` « à remplir » ; blocage d'une réserve dans les rapports non essayé | (a) |
| OUT-1 | Déjà couvert (non-régression à chaque vague) | — | — |
| OUT-2 | Non commencé (essais séparés existent) | Atelier : sondage et tableau blanc enchaînés, usage manuel | (a) |

## 4. Suites ouvertes des vagues 4 à 7 bis dans ces domaines

| Suite (source) | État vérifié | Classe | Tranche proposée |
|---|---|---|---|
| Intervenants d'une transcription gardés avec le CR pour l'export anonymisé (P1 d'anon-intervenants, vague 7 bis) | Non fait : `PERSON_NAME_JSON_COLUMNS` (`src/backend/modules/backup/anonymize.ts` l. 238) ne contient que `recording_transcripts` ; aucune colonne `speakers` dans `meetings/migrations.ts` (dernière : `meetings.0008_access_private_notes`) | (a) | A5 |
| Nom d'un titulaire écrit seulement dans les rôles du projet : en clair dans `given_as` et `role_assignments` de l'export anonymisé (j4b, vague 7 bis) | Non fait : aucun relevé de clé JSON de nom dans `anonymize.ts` | (a) | A5 |
| `JOURNAL_ADDABLE_KEYS` pour `phases.assignRole` (j4a, passage facultatif) | Non fait : `src/backend/api/dispatcher.ts` l. 42 à 49 (cinq méthodes, pas `phases.assignRole`) | (a), effet V1 faible (rejeu entre postes) | A15 |
| Instabilité de `mandat-l3-6-kanban-statuts` l. 155 (vague 7 bis) | Ouverte. **Hypothèse** (lecture du code, non rejouée) : après Alt + ↑ sur T-4, `pendingFocus` (2,5 s) et `keyLock` (2 s, mêmes `ctx.items`) de `KanbanView.tsx` (l. 221, 289, 325 à 334, 602 à 612) peuvent rendre le focus à T-4 ou avaler Alt + → quand le rechargement tarde sous charge | (a) | A6 |
| Message « closez-le » (`src/backend/modules/docreviews/service.ts` l. 314, antérieur au mandat, BAO-21) | Présent. Le bouton s'appelle « Clore le circuit » (`visa-model.ts` l. 39). L'essai `mandat-s24a-avis-specialises.test.ts` l. 129 ne fige que le début de la phrase | (a) | A15 |
| RD-0e (son du poste), inscrit vague 6 | Non commencé | (a) + (c) | A3 |
| RD-4g (transcription partielle), « plus tard » vagues 6 à 7 bis | Non commencé | (a) + (c) | A2 |
| État « panne » sur l'écran public (r1-public, vague 6) | Non fait : `collection-state.ts` lit le seul `status` de la capture ; `CollectionGapKind` porte déjà `'panne'` | (a) | A1 |
| Remarque A3 de r1-public | Choix prudent (la plus récente) | (b) | — |
| RD-4a : effacer un CR publié (vague 6, à grouper) | Affichage seulement | (b) | — |
| r1-sources passage 3 : `integrity.ts` ne pas exiger de fichier pour une transcription importée (choix 5) | Non fait (`src/backend/workspace/integrity.ts`, aucun `transcript`) | (a) facultatif | A15 |
| r1-sources passage 5 : refus « transcription importée : pas de son » | **Fait** (`recordings/shares.ts` l. 433, 1122 ; `RecordingShares.tsx` l. 266) | — | — |
| Fin du test du micro au rechargement de la page (`src/main/main.ts`, r3-micro passage 8) | Non fait | (a) facultatif | A15 |
| Contrôle bloquant d'une comparaison sur une question ni nombre ni date (`src/core/domain/method-validation.ts`, studio-suites) | Non fait (phrase non bloquante seulement) | (a) facultatif | A15 |
| Message « absente » au féminin (j4a, vague 7) | **Réglé** par j4b (« absence de … ») | — | — |
| Message du `.posdossier` dans `archive.ts` (vague 7) | **Repris** par s36a2 | — | — |
| Repères de `profiles.ts` (vague 6) | **Recalés** à la vague 7 bis | — | — |
| ch-rd : fiche d'un élément sans liste des liens `relates` (vague 5) | Non fait (`ItemEditor.tsx` l. 293 ne lit que `depends_on`) | (a) | A8 |
| ch-rd-m : `reserves_suivies` du PV de mise en production « à remplir » ; blocage d'une réserve dans les rapports non essayé (vague 5) | Non fait (`library-deliverables.ts` l. 243) | (a) ; liaison : choix réversible | A8 |
| l3-5c : aucune phrase au portefeuille quand la lecture des points échoue (vague 5) | Non fait | (a) | A15 |
| l3-6 : deux questions (colonne archivée ; création limitée au statut de départ) | Choix prudents | (b) | — |
| x-b1 : « même PC » ; « fichier altéré » quand le partage est injoignable (vague 6) | Non faits | (a) (SD en pause pour le second) | A9 |
| Trois « lien introuvable » du guide 04 ; capture c05 changée (vague 6) | Non vérifiés ici | (a) | A15 |
| Libellés inexacts du catalogue des droits (vague 2, réunions) : `meetings.slideDeck` « Dériver le PDF d'une présentation jointe », `documents.exportNative` « (DOCX, PDF) » | Toujours là (`src/core/access/catalog.ts` l. 357, 466) | (a) | A15 |
| Hors V1 : `sync_ops.params` qui garde le lien d'accès ; poste ancien qui refuse `givenAs`/`receivedOn` (R-ANCIEN) ; lecteurs partiels en équipe | — | Hors V1 | — |
| Choix à confirmer : r2-source (± 15 s, « Le texte parlé » pris au clic, enregistrement retenu, brouillon ancien jamais régénéré), s36a1 (treize), s36a2, lecture de la coordination sur le lien d'accès | — | non bloquants | — |
| Limites relevées (course d'un lien pendant l'export, point final d'un nom sous Windows, méthode migrée pendant une déclaration d'absence, fenêtre réduite pendant le test du micro) | — | Windows : (c) ; reste : cas limites sans tranche | — |

## 5. Tranches (a) proposées

Chaque tranche : une session (D-292), contrôle des chevauchements (CTRL-5) avant le lancement. La preuve réelle (Windows, Q12) n'est
jamais annoncée sans recette.

### A1 — r1-panne (S)
- **Geste** : lire « Enregistrement interrompu » sur l'écran de la salle quand le micro tombe en panne pendant la capture.
- **Écarts** : RD-4b (suite de r1-public).
- **Fichiers** : `src/renderer/features/meetings/collection-state.ts`, `src/renderer/features/meetings/SessionConsole.tsx` (l. 152,
  lecture des captures), `src/renderer/features/recordings/MeetingRecordingPanel.tsx` (l. 145 à 158, cause `device`),
  `tests/unit-web/mandat-r1-public-ecrans.test.ts`, `tests/e2e/mandat-r1-public.spec.ts`, `docs/guide/09-reunions-enregistrements.md`.
- **Règle** : un intervalle `panne` ouvert donne « interrompu ». Les trois états de D-296 ne changent pas. A3 reste au propriétaire.
- **Dépendances** : aucune (`CaptureSummary.gaps` existe).
- **Mêmes fichiers** : A3 (`MeetingRecordingPanel.tsx`).

### A2 — rd-4g, transcription partielle (M)
- **Geste** : après une transcription annulée ou coupée, retrouver les passages déjà reçus dans une version « partielle » signalée.
- **Écarts** : RD-4g.
- **Fichiers** : `src/backend/stt-worker.ts`, `src/backend/modules/providers/localEngine.ts` (rappel par passage), 
  `src/backend/modules/recordings/service.ts` (`transcribe`), `src/core/contracts/api/recordings.ts` (ajout seul),
  `src/backend/modules/recordings/migrations.ts` (étape après `recordings.0011_sources`), `src/renderer/features/recordings/TranscriptionPanel.tsx`,
  `transcription-progress.ts`, `RecordingsPage.tsx`, guide 09 ; essais avec le moteur factice (`POS_STT_WORKER`).
- **Dépendances** : CTRL-5 avec AP-FINALISATION (actif, tient `stt-worker.ts`). Preuve avec Whisper réel : (c).
- **Mêmes fichiers** : A3 et A4 (contrat `recordings.ts`, `recordings/service.ts`) : un seul responsable du contrat à la fois.

### A3 — rd-0e, son du poste (M, proche de L)
- **Geste** : pendant une réunion tenue dans l'outil de visio d'un autre, capter aussi le son du poste (voix entendues dans le casque),
  sous l'accord d'enregistrement.
- **Écarts** : RD-0e ; RD-2b en partie (piste « micro » et piste « poste » distinguées).
- **Fichiers** : `src/backend/app/media-gate.ts` (règle `allows` étendue pendant une capture armée seulement), `src/main/main.ts`
  (gestionnaire `setDisplayMediaRequestHandler`, son `loopback`, image refusée), `src/renderer/features/recordings/MeetingRecordingPanel.tsx`,
  `capture-lifecycle.ts`, `MeetingPreparationChecks.tsx` ou `src/renderer/features/meetings/BeforeSession.tsx` (source du son),
  `src/core/contracts/api/recordings.ts`, `src/backend/modules/recordings/service.ts`, guide 09.
- **Limite connue** : sous Linux, la capture du son du système n'existe pas dans Electron (Windows et macOS 14.2+ seulement). L'e2e Linux
  ne peut prouver que la garde, les refus et le mélange avec un flux simulé. Preuve réelle : (c).
- **Dépendances** : r3-micro, r3-avant (livrées). Lecture D-289 Q4 suffisante ; choix de session : son mêlé ou piste à part.
- **Mêmes fichiers** : A1 (`MeetingRecordingPanel.tsx`), A2 et A4 (contrat `recordings.ts`), A7 (`BeforeSession.tsx`).

### A4 — r4-propositions (L)
- **Geste** : obtenir, point par point, des propositions typées (action, décision, réserve, question) ; une négation, une hypothèse ou
  une date remplacée arrive « à confirmer ».
- **Écarts** : RD-3b, RD-3d (partie V1 de R-4 ; RD-0c hors V1).
- **Fichiers** : `src/core/providers/assistants.ts` (`MEETING_ACTIONS_SYSTEM`, `parseMeetingActions`), `src/backend/modules/providers/service.ts`,
  `src/core/contracts/api/recordings.ts` (`recordings.extractActions`), `src/core/meetings/minutes.ts` (section `uncertain`),
  `src/renderer/features/meetings/ReviewPanel.tsx`, `ProposalDialog.tsx` ; jeu d'essais « Tablettes » sur serveur simulé.
- **Dépendances** : D-289 Q6 (IA facultative, locale de préférence) ; CTRL-5 AP-FINALISATION ; CR-MODELE si `MinutesPanel.tsx` est touché.
  Qualité réelle de l'extraction : (c) modèle et corpus français.
- **Mêmes fichiers** : A2, A3 (contrat `recordings.ts`) ; A7 (`minutes.ts`).

### A5 — anon-v2 (M)
- **Geste** : exporter anonymisé un projet dont les transcriptions ont été effacées par la conservation, sans nom d'intervenant ni de
  titulaire de rôle en clair.
- **Écarts** : suite P1 d'anon-intervenants ; suite de j4b (`given_as`, `role_assignments`).
- **Fichiers** : `src/backend/modules/meetings/migrations.ts` (colonnes `speakers` de `meeting_minutes_drafts` et `meeting_minutes`),
  `src/backend/modules/meetings/service.ts` (`generateMinutes`, `publishMinutes`, union à la régénération),
  `src/backend/modules/backup/anonymize.ts` (l. 238 et relevé des noms dans les clés JSON), `tests/integration/sav-anon-inventaire.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/unit/f1a-classement-tables.test.ts`, `tests/unit/f1a-fichier-contrat.test.ts`,
  `src/core/access/profiles.ts`, `src/backend/modules/sync/recovery-fields.ts`, guide 02.
- **Dépendances** : CTRL-5 avec SAV-FINALISATION (actif, `anonymize.ts`). Aucune décision.
- **Mêmes fichiers** : A4 et A7 si elles touchent `meetings/service.ts`.

### A6 — kanban-focus (S)
- **Geste** : au clavier, changer le statut d'une carte juste après en avoir rangé une autre, sans que le focus revienne sur la première.
- **Écarts** : suite vague 7 bis (`mandat-l3-6-kanban-statuts` l. 155).
- **Fichiers** : `src/renderer/features/projects/views/KanbanView.tsx` (`pendingFocus`, `keyLock`), `tests/e2e/mandat-l3-6-kanban-statuts.spec.ts`
  (l. 146 à 156), un essai unit-web.
- **Démarche** : reproduire d'abord sous charge ; si l'hypothèse se confirme, effacer `pendingFocus` quand la personne place le focus sur une
  autre carte. Sinon, corriger seulement l'attente de l'essai.
- **Mêmes fichiers** : aucune autre tranche proposée.

### A7 — ti-invitation (M)
- **Geste** : créer la réunion du projet depuis l'invitation `.ics` d'un partenaire, avec lien et plateforme reconnus et ce que l'on
  peut en obtenir ; préparer à copier la demande de compte rendu à l'hôte.
- **Écarts** : TI-0 (partie `.ics`), TI-Autre, TI-5, S18 (e2e de la situation).
- **Fichiers** : `src/core/connectors/ics.ts` (ajout de `URL`, `LOCATION`, `CONFERENCE`, `X-MICROSOFT-SKYPETEAMSMEETINGURL`), 
  `src/core/contracts/api/meetings.ts` (`meetingAccessLink` l. 363 : plateforme), une règle pure neuve sous `src/core/meetings/`,
  `src/renderer/features/meetings/MeetingsTab.tsx` (« Planifier une réunion »), `BeforeSession.tsx` (plateforme et capacités : « à qualifier »
  tant qu'aucun fichier réel n'est joué), `src/core/meetings/minutes.ts` (mention « séance sans source orale »), guide 09 ; fichiers `.ics`
  fictifs.
- **Dépendances** : r3-avant (livrée). CTRL-5 avec CF-FINALISATION (`ics.ts`, partagé avec `caldav.ts` et les imports) et CR-MODELE si
  `MinutesPanel.tsx`. Relevé M365 (`joinUrl`) : (c).
- **Mêmes fichiers** : A3 (`BeforeSession.tsx`), A4 (`minutes.ts`), A13 (zone connecteurs).

### A8 — ch-rd-suites (S)
- **Geste** : voir, sur la fiche d'une action, la réserve et la décision qui lui sont reliées ; retrouver les réserves suivies dans le PV de
  mise en production.
- **Écarts** : CH-RD (suites de ch-rd et ch-rd-m).
- **Fichiers** : `src/renderer/features/projects/ItemEditor.tsx` (section « Éléments reliés », l. 293), `src/core/documents/library-deliverables.ts`
  (l. 243, liaison de `reserves_suivies`), essais d'intégration (blocage d'une réserve « Bloquante » dans le rapport d'un point).
- **Dépendances** : aucune. La liaison de `reserves_suivies` est un choix réversible (alias ou version 2 du modèle).
- **Mêmes fichiers** : A11 (`library-deliverables.ts`), A13 (`ItemEditor.tsx`).

### A9 — x-b4-diagnostic (M)
- **Geste** : après la restauration du partage par la DSI, rejouer le diagnostic des pièces sur l'espace ouvert, et lire la date de
  sauvegarde du partage à demander.
- **Écarts** : EXT-B4 (partie sans Q9) ; observation « même PC » de x-b1.
- **Fichiers** : `src/backend/workspace/shared-documents-diagnostic.ts`, `src/renderer/features/backup/RestoreDiagnostic.tsx`,
  `RestoreBackupDialog.tsx`, `src/core/contracts/api/backup.ts` (ajout), `src/backend/modules/backup/index.ts`,
  `src/backend/workspace/manager.ts` (l. 286 à 292), guide 02.
- **Dépendances** : CTRL-5 avec SAV-FINALISATION. La note x-b1 rattache le rejeu à X-B2 (Q9) ; il n'en dépend pas : à confirmer par la
  coordination. Volet « fichier altéré » quand le partage est injoignable : `src/backend/modules/documents/service.ts` et
  `src/renderer/features/documents/**`, zone SD en pause (D-282) : seulement si la coordination l'ouvre.
- **Mêmes fichiers** : A14 (`documents/service.ts`).

### A10 — x-t-essais (M)
- **Geste** : rejouer de bout en bout les situations 03, 07 (site fermé ; même date dans trois vues), l'atelier et une reprise de
  connecteur coupée, et ne corriger que ce qui échoue.
- **Écarts** : S03, S07-c, S07-d, S35-b, OUT-2 (atelier), S28 (réserve liée à un ticket repris par le profil CSV GLPI).
- **Fichiers** : essais neufs `tests/e2e/mandat-x-t-*.spec.ts` et `tests/integration/mandat-x-t-*.test.ts` ; lecture de
  `src/core/portfolio/roadmap.ts`, `src/core/reports/snapshot.ts`, `src/core/imports/plan.ts` ; code seulement si un essai échoue.
- **Dépendances** : aucune. Règle du plan (tranche 51) : essais et protocoles d'abord.
- **Mêmes fichiers** : aucun a priori.

### A11 — x-e-run (M) et A11b — x-e-rex (S)
- **A11, geste** : remettre au support le dossier d'exploitation généré, avec les réserves suivies (responsable et échéance de leur action),
  et inscrire son accusé comme un visa reçu daté (D-301).
- **Écarts** : EXT-E3.
- **Fichiers** : `src/core/documents/library-deliverables.ts` (modèle neutre, `PROJECT_DELIVERABLES`), `src/renderer/features/documents/DocumentsTab.tsx`,
  guide 08 ; aucun changement des méthodes fournies (le type « Réserve » reste celui de D-294).
- **A11b, geste** : en créant un projet, retrouver les enseignements des projets clos de la même méthode.
- **Écarts** : EXT-E4.
- **Fichiers** : `src/renderer/features/projects/NewProjectWizard.tsx` (zone L1-B, tenue par le mandat), une lecture filtrée par droits
  (recherche des projets clos, voir `t10-recherche-archives`).
- **Dépendances** : le plan place X-E « après Q11 ». EXT-E3 et EXT-E4 n'en dépendent pas : à confirmer par la coordination.
  Expression_Besoin n'est pas réintroduit.
- **Mêmes fichiers** : A8 (`library-deliverables.ts`).

### A12 — s21-options (M)
- **Geste** : comparer côte à côte deux options d'une demande urgente (coût, délai), avec le rôle qui approuve, sans rien écrire avant la
  décision.
- **Écarts** : S21.
- **Fichiers** : `src/renderer/features/changes/ReportSection.tsx`, `report.ts`, `ChangesTab.tsx`, `src/core/changes/report-plan.ts`,
  `report-budget.ts`, `impacts.ts`, guide 05.
- **Dépendances** : x-d2 (livrée).
- **Mêmes fichiers** : aucune autre tranche proposée.

### A13 — x-c-connecteurs (M)
- **Geste** : lire sur la fiche d'un élément repris d'un outil « Repris de … le … » et, en cas d'échec, la cause en mots et si elle est
  temporaire.
- **Écarts** : S35-a, S35-c ; S36-b avec deux fournisseurs simulés.
- **Fichiers** : `src/core/contracts/api/connectors.ts` (l. 674, 902 : champs additifs), `src/backend/modules/connectors/service.ts`,
  `src/renderer/features/connectors/SyncHistory.tsx`, `SyncPanel.tsx`, `src/renderer/features/projects/ItemEditor.tsx`
  (`provenance`, `src/core/contracts/entities.ts` l. 368 à 370).
- **Dépendances** : contrat tenu par CF-FINALISATION (actif) ; le plan la place après B-6, elle-même bloquée par Q7. Lancement possible si
  la coordination lève cet ordre. Fournisseurs réels : (c).
- **Mêmes fichiers** : A7 (zone connecteurs), A8 (`ItemEditor.tsx`).

### A14 — s06-versions (M)
- **Geste** : importer trois versions d'un PV de même nom et les retrouver rangées comme versions d'un seul document, conflit de date
  signalé, lot annulable.
- **Écarts** : S06.
- **Fichiers** : `src/backend/modules/imports/service.ts`, `src/core/imports/plan.ts`, `src/backend/modules/documents/service.ts`
  (version importée), `docs/guide/10-import.md`.
- **Dépendances** : CTRL-5 avec SD (en pause, D-282) pour `documents/service.ts`.
- **Mêmes fichiers** : A9 (volet SD).

### A15 — petites-suites (S, à découper en deux sessions si besoin)
- **Geste** : lire des messages exacts et retrouver le même état après une relance ou un rejeu.
- **Contenu** :
  - « closez-le » → renvoyer à « Clore le circuit » ou « Retirer le circuit » (`src/backend/modules/docreviews/service.ts` l. 314) ;
  - libellés de `meetings.slideDeck` et `documents.exportNative` (`src/core/access/catalog.ts` l. 357, 466 ; vérifier les essais qui citent
    ces mots) ;
  - phrase au portefeuille quand la lecture des points échoue (l3-5c ; `src/renderer/features/portfolio/IndicatorsPanel.tsx`) ;
  - trois liens du guide 04 ;
  - facultatifs : `'phases.assignRole': ['absenceRecord']` dans `src/backend/api/dispatcher.ts` (avec `src/backend/modules/core/phases.ts`) ;
    contrôle bloquant de `src/core/domain/method-validation.ts` ; fin du test du micro au rechargement (`src/main/main.ts`) ; transcription
    importée sans fichier dans `src/backend/workspace/integrity.ts` (choix 5 de r1-sources).
- **Dépendances** : aucune décision ; `catalog.ts` et `dispatcher.ts` sont des fichiers communs : passages de la coordination.
- **Mêmes fichiers** : A3 (`src/main/main.ts`), A9 (`src/backend/workspace/*`).

### Ordre conseillé et regroupement par vague (fichiers disjoints)
- **Vague A** (en parallèle) : A1, A5, A6, A8, A10, A12, A15 (textes seulement).
- **Vague B** : A2 puis A3 (même contrat `recordings.ts`), A7, A9, A11, A11b.
- **Vague C** : A4 (après A2 et A3), A13, A14 (selon CTRL-5 avec CF-FINALISATION et SD).

## 6. Blocages (b) : décisions du propriétaire

| Question (texte exact de SUIVI ou de la note citée) | Écarts bloqués | Effet aujourd'hui |
|---|---|---|
| **Q5** « Quelles plateformes vos partenaires imposent-ils réellement (Teams, Zoom, Google Meet, autres) ? Un service d'assistant de réunion tiers, payant et hébergé hors de la DSI, est-il acceptable ? » | TI-1, TI-2, TI-Teams, TI-Zoom (RTMS), EXT-P1, tranche 29 (R-7) | Seul l'import après coup est possible (livré) |
| **Q7** « Quelle messagerie cible faut-il qualifier : Exchange sur site (quelle version), Microsoft 365, relais SMTP interne ? L'invitation iCalendar envoyée par le relais SMTP suffit-elle, ou faut-il écrire directement dans l'agenda (EWS) ? Pouvez-vous fournir un serveur SMTP de recette et des destinataires fictifs ? » | S01 ; envoi direct de TI-5 (contourné par un message à copier) ; ordre de X-C (après B-6) | Messages à copier en V1 |
| **Q8** « Quel prestataire de signature électronique (ou parapheur de l'organisation) et quel logiciel de finances sont réellement employés ? La signature fait-elle partie des opérations indispensables de la recette finale ? » | S35-d | Sortie vers le logiciel de finances |
| **Q9** « Quand le dossier partagé est indisponible, faut-il permettre de restaurer quand même les données du projet, les pièces étant signalées « introuvables » jusqu'au retour du partage ? La politique de stockage de la DSI permet-elle qu'une sauvegarde de poste emporte aussi une copie des pièces du partage ? » | EXT-B2, EXT-B3, archive de EXT-B4, tranche 43 (X-B2) | D-303 n'y répond que pour le dossier exporté |
| **Q11** « Une demande avant projet doit-elle être un projet dans un état « Demande » (hors des projets actifs du portefeuille), ou une entrée d'un registre de demandes distinct, transformée en projet au moment de l'accord ? » | EXT-E1, EXT-E2, S02 (et la partie « demande devient projet » de S01) | Rien de construit |
| **Q17** « « réaffecter », est-ce changer la personne de l'élément, lui ajouter une part d'affectation, ou les deux au choix ? Les deux sont offerts. » | L4.9-c (confirmation) | Non bloquant : les deux formes livrées |
| **Q21** « La décision d'un procès-verbal de recette (favorable, avec réserves, défavorable, ajourné) doit-elle devenir un champ structuré du type Document, contrôlé par Project OS, au lieu d'un texte libre ? » | S23 hors du point d'entrée | Garde au point d'entrée seulement |
| **Q22** « « Le risque s'est réalisé » doit-il aussi faire passer le risque dans un état final (« réalisé » ou « clos »), ou le chef de projet le fait-il lui-même par la transition existante ? » | S22 | Le risque reste ouvert jusqu'à la transition |
| **RD-4a** (note r1-sources l. 142, à grouper selon SUIVI vague 6) « Un compte rendu publié doit-il pouvoir être effacé au bout d'une durée ? Si oui, qui la fixe ? » | RD-4a | CR publié jamais supprimé |
| **A3** (note r1-public l. 144) « Faut-il afficher « Enregistrement interrompu » dès qu'une capture interrompue de la réunion attend une décision, même si une capture plus récente existe ? » | RD-4b (cas limite) | La plus récente seulement |
| **l3-6** (note l3-6) « Archiver une colonne-statut où une carte est rangée la masque, même si elle s'affichait dans la colonne de son statut (règle T4b gardée). Faut-il plutôt la montrer dans la colonne de son statut ? » et « En « Oui », faut-il interdire la création dans les colonnes-statuts autres que celle du statut de départ ? » | L3.6 (cas limites) | Choix prudents appliqués |
| **Q-S05** (note s05) « le jalon budgétaire reste-t-il un document visé et une décision humaine, sans lecture des montants du module Budget ? » | S05 (contrôle par les montants) | Aucun contrôle par les montants |
| **S29, S30** : aucune question écrite dans SUIVI (« Par prudence, rien sans décision ; à arbitrer ») | S29 (suspension, arrêt, fusion, clôture), S30 (bénéfice mesuré après clôture) | Question à formuler par la coordination |
| **Lecture de la coordination** (SUIVI vague 7 bis) : lien d'accès retiré du dossier exporté et de l'export anonymisé, gardé dans le fichier du projet ; « À confirmer par le propriétaire s'il préfère une seule règle. » | aucun écart bloqué | Règle appliquée |

**Choix de session à confirmer (non bloquants)** : x-b1 (a à j), r1-sources (choix 5, lecteur `.txt`/`.srt` sans intervenant deviné),
r2-source (quatre), s36a1 (treize), s36a2, l3-3 (libellé de la 4e mesure), l4-1 (enveloppe), x-d2 (case de baisse du prévu), ch-rd-m
(liaison de `reserves_suivies`).

## 7. Blocages (c) : matériel, service ou personne (Q12)

| Moyen manquant | Écarts concernés |
|---|---|
| Poste Windows (toute recette réelle) | Tous les écarts livrés ; S08 (recette finale étape 2) ; L3.8-e (fichier verrouillé par Word) ; limites s36a1 (point final d'un nom) |
| Micro réel et modèle Whisper small (≈ 390 Mo ; hôte refusé dans le conteneur) | RD-0d (R-8), RD-1b, RD-3a (délai), RD-4d, RD-4g (preuve), RD-2b (diarisation) |
| Casque et outil de visio réel sous Windows (capture `loopback`) | RD-0e (preuve) |
| Modèle d'IA local réel et corpus français | RD-3b, RD-3d (qualité) |
| Compte Microsoft 365 réel ; deux locataires et consentement administrateur | TI-0 (relevé `joinUrl`), TI-Teams |
| Comptes Zoom (application Marketplace) et Google Workspace partenaires | TI-Zoom (RTMS), TI-Meet |
| Comptes de trois plateformes dans deux organisations | TI-Recette, S18 réel |
| Fichiers `.vtt`, `.srt`, `.txt` réels de Teams, Zoom, Meet | RD-1e, TI-Meet |
| Messagerie réelle (Exchange sur site, M365 ou SMTP de recette) | S01 |
| Instance GLPI réelle ; E7-1 de CF-FINALISATION en pause | S28 (connecteur direct) |
| Logiciel de finances | S35-d |
| Deux fournisseurs réels | S36-b |
| Poste vierge Windows et partage réseau réel | EXT-B1, EXT-B5 (recette) |
| Deux écrans, télécommande, projecteur | RD-4b (bandeau sur un vrai projecteur), console de séance |
| Lecteur d'écran réel ; échelle Windows 125 et 150 % | S33-a, S33-b |
| Personnes réelles (recette humaine) | EXT-F-4a, S33-c, L3.5-e (validation par une personne habilitée) |

## 8. Hors V1 (D-289 Q4)

RD-0c, RD-1c, RD-2a, RD-2d, RD-2e, RD-5, parties « invités » de RD-2g, RD-2h, RD-4b et RD-4c ; tranche 28 (R-6) ; S25, S34-a, S34-b
(deux postes, synchronisation en pause) ; S12-d à deux postes ; filtres des lecteurs partiels en équipe (EQUIPE-DROITS en pause) ;
`sync_ops.params` qui garde le lien d'accès ; R-ANCIEN (poste d'une version antérieure).

## 9. Limites de cet inventaire

- Lecture seule : aucun essai rejoué. Les états « livré » reprennent les vérifications écrites dans SUIVI et le journal.
- La cause de l'instabilité de l. 155 est une **hypothèse** tirée du code ; elle est à reproduire avant toute correction.
- Les numéros de ligne cités valent pour `9b69cf27d`.
- Les chevauchements avec les chantiers actifs (AP-FINALISATION, CF-FINALISATION, SAV-FINALISATION, CR-MODELE, SD en pause) sont à
  contrôler par `npm run lint:overlaps` et la procédure CTRL-5 avant chaque lancement ; ce contrôle n'a pas été lancé ici.
- Aucune tranche n'est « terminée » sans intégration et vérification sur le produit assemblé.
