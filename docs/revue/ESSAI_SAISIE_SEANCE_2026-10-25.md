# Essai « saisie en séance et console de séance » (SCR-E2) — 2026-10-25

Branche `claude/scr-e2-saisie-seance` (depuis `claude/scr-integration`). UC-30, UC-33. Aucun fichier de `src/` modifié. Ajouté : `tests/integration/essai-saisie-seance.test.ts` et ce rapport.
Légende : **[V]** vérifié sur le code (fichier:ligne) ou par exécution ; **[N]** non vérifié ; **[H]** hypothèse ; **[O]** point ouvert.

## Résultat en une phrase
Aujourd'hui, une réserve ou une remarque se saisit **comme n'importe quel objet** et arrive dans le brouillon du compte rendu **à condition d'être inscrite à l'ordre du jour** ; mais l'écran de séance **ne propose aucune saisie d'objet** (réserve, remarque), le lien se fait à la **réunion** et non au **point**, et l'acteur n'apparaît dans le brouillon que s'il est un champ texte. Il manque trois petits ajouts génériques ; la console de séance sans diapositives est un panneau, pas un chantier lourd.

## 1. Ce qui existe, saisie par saisie

| Saisie voulue | Existe ? | Preuve |
|---|---|---|
| Participants, présence | **Oui** | `Participants.tsx:35` (`meetings.addParticipant`, présent/excusé/absent) ; rendu dans `SessionPanel.tsx:216` ; contrôle « présences non qualifiées » `core/meetings/closure.ts` [V lu] |
| Remarques par point, remarques générales (texte libre) | **Oui** | `PointNotes` `SessionPanel.tsx:17`, `GeneralNotes` `:56` ; point « incertain » `:38` |
| Décisions, actions | **Oui, par proposition** (UC-33) | bouton « Proposer… » `SessionPanel.tsx:46` et `:75` → `ProposalDialog` → `meetings.createProposal`, acceptation explicite ; lien créé `decided_in` (`service.ts:1128`) |
| Réserve (ouverte / bloquante / levée) | **Oui comme type d'objet, non depuis l'écran de séance** | essai 1 ci-dessous ; `proposableType` refuse tout type sans trait `action` ou `decision` (`service.ts:1037-1043`, `common.ts:13`) : « Réserve » ne peut pas être proposée en séance |
| Remarque catégorisée par acteur | **Oui comme type d'objet** (même limite) | essai 1 |
| Réserve/remarque reliée à un **point** | **Non** (lien à la **réunion**) | essais 1, 3 |
| Voir ces objets dans le brouillon | **Oui** (section `items`, SCR-A3) | essai 1 |

**Exécuté** (`npx vitest run tests/integration/essai-saisie-seance.test.ts`, avec `essai-seance-reserve` et `scr-a3-minutes-items` : **3 fichiers, 8 essais verts**) [V] :
- **Essai 1** : types « Réserve » (3 états) et « Remarque », section `items` configurée ; création par `items.create`, inscription par `meetings.addAgendaPoint { itemId }` ; le brouillon contient `- RS-1 Hébergement non validé (Acteur : sponsor) — état : Bloquante` et la remarque ; la réserve **levée** sort de la section au brouillon suivant (états retenus).
- **Essai 0** : sans rôle, l'acteur **n'apparaît pas** dans la ligne du brouillon.
- **Essai « limite 1 »** : un champ `reference` vers la réunion **ne relie rien** : la section lit le **lien** `meetings.agenda_item` (réunion → objet), pas les champs.
- **Essai « limite 2 »** : un point à intitulé libre ne peut pas « porter » une réserve ; un même objet ne figure qu'**une fois** à l'ordre du jour (`CONFLICT`, `service.ts:648-651`).

## 2. Manques et plus petit ajout générique [H sur lignes et heures]

**M1 — Saisie rapide d'un objet depuis l'écran de séance.** Aujourd'hui il faut créer l'objet dans le registre, puis l'ajouter à l'ordre du jour en « Préparation » (`PreparationPanel.tsx:64`). Le lien à un point n'existe pas : un point (`meeting_agenda`) n'est pas un objet, il ne porte qu'un `itemId` (celui qu'il traite) ; la table des liens relie des objets.
- *Option A (recommandée)* — **interface seule** : bouton « Saisir un objet… » par point dans `SessionPanel` : formulaire du type choisi (réutilise `FieldInput`), `items.create`, puis `meetings.addAgendaPoint { itemId }`. L'objet devient **son propre point** de l'ordre du jour, relié à la réunion par le lien existant. Aucun contrat, aucune migration. **~90-130 lignes, 1,5-2 h.** Limite : pas de lien « né du point X » ; on peut recopier le titre du point dans le champ de description.
- *Option B* — **lien au point** : table `meeting_agenda_items(agenda_id, item_id)` + migration + option de section `perPoint` + synchronisation de la table. **~200-260 lignes, 4-6 h**, touche le contrat et la synchronisation (chevauchement à contrôler, CTRL-5).
- Variante : élargir `proposableType` aux types « réserve » (passage par proposition, acceptation explicite). Plus lourd en saisie ; le lien créé est `decided_in` (objet → réunion), or `linkedItemsBySection` ne retient que `fromId === réunion` (`service.ts:1197`) : une section `linkKind: 'decided_in'` serait **vide** [V sur le code, non exécuté]. Non recommandé.

**M2 — Afficher l'acteur (et autres champs) dans la ligne du brouillon.** Seuls les rôles `assignee`/`due`/`date` sont lus (`minutes.ts:38-47`), et `assignee` exige un champ **texte ou personne** (message du publieur, exécuté) : une liste de valeurs « acteur » n'est pas affichée ; avec un champ texte (essai 1) elle l'est, mais la saisie n'est plus contrôlée. Plus petit ajout : option `fields: string[]` de la section `items`, affichant ces champs avec leur libellé. **~25-40 lignes + essai, 0,5-1 h** (`config.ts`, `contracts/api/meetings.ts`, `minutes.ts`, Studio).

**M3 — Grouper par acteur.** Une section par catégorie se configure déjà avec N sections `items` ; filtrer par valeur de champ (`where: {acteur: 'dsi'}`) serait la suite de M2 : **~30-50 lignes, 1 h** [H]. Inutile tant qu'on accepte un tri par référence.

**M4 — Saisir pendant la séance une fois la réunion « tenue »/figée.** Non regardé : `assertAgendaWritable` / `assertContentWritable` décident ce qui reste modifiable (`service.ts`) [N].

Total petit ajout recommandé (A + M2) : **~120-170 lignes, 2-3 h d'agent** [H], plus essais ; hors processus (relecture, suite complète).

## 3. Console de séance

**Sans diapositives** [H, [N] sur l'intégration Electron] : un seul `BrowserWindow` principal existe (`src/main/main.ts:123`) ; le second sert à l'impression (`print-host.ts:128`).
- *Découpage 1 (recommandé, ~2 h)* : **panneau « Console »** dans l'étape « Tenue », sur la même fenêtre : point courant, point suivant, minuteur, boutons Précédent/Suivant, notes du point, accès à M1 et aux « Proposer… ». Interface seule, aucune donnée nouvelle (point courant en état local). **~150-220 lignes.**
- *Découpage 2 (+2-3 h)* : **second écran** = seconde fenêtre chargeant le même rendu avec une route « console » ; synchronisation du point courant entre fenêtres (canal du processus principal). Utile si l'animateur projette ailleurs ; sinon superflu. **~120-180 lignes** en plus [H].
- Le « Participants / Décisions / Actions / Réserves » en onglets de la première version = les mêmes panneaux déjà là, regroupés.

**Diapositives, trois options à bas coût (aucun moteur de rendu)** :
1. **Ouvrir le `.pptx` joint** dans l'application du poste : la pièce jointe a déjà « Ouvrir » (`SessionPanel.tsx:165`, `shell.openPath`). **0 ligne**, aujourd'hui. Limite : aucune synchronisation avec la console ; la mention du support dans le compte rendu se fait à la main.
2. **Notes par diapositive** saisies comme points d'ordre du jour (« Diapo 3 — … ») avec leurs notes : **0 ligne** ; ou un bouton « Ajouter N points » à partir d'un nombre de diapositives, **~40 lignes, 0,5 h**. Limite : pas de lecture du contenu du `.pptx`.
3. **Pièce jointe + mention dans le brouillon** : section `free` ou ligne « Support : nom du fichier » tirée des pièces jointes, **~30 lignes**. Limite : seul le nom, pas d'aperçu.
Non retenu : instantané Google Slides (réseau, hors règle « sans dépendance externe ») et rendu dans l'application (10-15 % du quota selon la comparaison, hors de cet essai).

## 4. Limites de l'essai
- Lu : `SessionPanel.tsx`, `PreparationPanel.tsx` (extraits), `MeetingView.tsx` (étapes), `Participants.tsx` (extraits), `service.ts` (agenda, propositions, sections `items`, empreinte), `minutes.ts`, `closure.ts`, `config.ts`. **Non lu** : `ReviewPanel.tsx` en détail, Studio, `main.ts` au-delà de la création de fenêtre, branches non intégrées (CLAUDE.md : « absent » vaut pour `claude/scr-integration`).
- Aucun écran lancé : les constats d'interface sont **par lecture du code**, les constats de données par exécution.
- `npm run typecheck` : sans erreur. Il n'existe pas de script de lint dans `package.json` (pas de configuration ESLint) ; `lint:boundaries` : conforme. `lint:overlaps` : verdict « chevauchement à résoudre » (7 fonctions SCR-A* « livrées sur branche » alors que les chantiers sont clos), **identique sans mes fichiers** : non lié à cet essai. Suite complète non lancée (consigne).
- Estimations d'heures : fourchettes [H], non mesurées.

## 5. Décisions à poser au propriétaire (une par une)

1. **Où saisit-on une réserve en séance ?** (a) Option A : formulaire dans l'écran de séance, l'objet devient un point de l'ordre du jour ; (b) Option B : lien à un point précis (4-6 h, migration) ; (c) ne rien faire, saisie via le registre. **Recommandation : A** — elle donne la saisie rapide voulue sans toucher au contrat, et le brouillon fonctionne déjà.
2. **Acteur : liste de valeurs ou texte ?** Pour apparaître dans le brouillon sans M2 il doit être un champ texte (contrôle perdu). **Recommandation : liste de valeurs + ajout M2 (affichage de champs choisis)**, 0,5-1 h.
3. **Console de séance : panneau (découpage 1) ou second écran (découpage 2) ?** **Recommandation : panneau d'abord**, second écran seulement si l'animateur projette sur un autre écran.
4. **Diapositives : option 1 (ouvrir le `.pptx` joint) suffit-elle ?** **Recommandation : oui pour l'instant**, plus l'option 3 si la mention du support dans le compte rendu compte.
5. **Les catégories de remarques par acteur (demandeur, sponsor, DSI…) : à vous de valider** avant tout pack de méthode (CLAUDE.md) ; je n'en écris aucune ici. **Recommandation : un pack facultatif à part, après votre liste.**
6. **Lancer M1 (option A) + M2 + panneau console en un chantier d'environ 5 h d'agent ?** Procédure de contrôle des chevauchements d'abord (le registre montre `src/renderer/features/meetings/**` et `core/meetings/**` déjà attribués à d'autres chantiers). **Recommandation : oui, une seule fiche, après contrôle des chevauchements.**
