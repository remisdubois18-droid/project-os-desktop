# Relance 1 de la tranche ch-rd (moment C, après D-293)

La coordination a fait une relecture indépendante en lecture seule de `c184a1f4c236227e80c27195f70ae5a1720ef77e`. Verdict :
« prête avec corrections ».

Points vérifiés et conformes :
- attribution, contraintes dures (aucun contrat, aucune migration, aucun droit, `phases.ts` inchangé, méthodes du produit intactes) ;
- découpage des lignes, éligibilité, clé de provenance, règle unique `followedFrom` ;
- création à l'état initial, lien `relates`, verrou, « Reprendre », « Annuler » ;
- `latestDecision`, clôture, droits lus à l'ouverture seulement ;
- aucun `board.placeCard`.

La branche a été fusionnée à blanc avec l3-6 et la vague 5 : aucun conflit. L'essai croisé du mode « Oui » de l3-6 est posé par la
coordination (`tests/integration/mandat-croise-rd-l3-6.test.ts`, hors de tes fichiers) : il emploie `reserveFollowDraft` et
`actionFollowDraft`. Si tu changes leur signature, dis-le dans ta note.

Tu restes sur `claude/mandat-ch-rd`, avec les mêmes fichiers et les mêmes règles (`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. Le guide 05 promet un lien visible qui n'existe pas.**

Où : `docs/guide/05-phases-jalons.md`, environ l. 113, « (lien lisible dans les deux fiches et dans la matrice) ».

Constat : la fiche d'un élément (`ItemEditor.tsx`, environ l. 292) ne lit que les liens `depends_on` ; aucune fiche ne liste les liens
`relates` ; la matrice de traçabilité est organisée par exigence et cas de test, et une réserve née d'une décision n'y apparaît pas.

Correction : écris où le lien se lit vraiment, par exemple « (le lien se lit dans l'onglet Recette, sous la décision : « RS-1
(ouverte) — action A-1 ») ». Corrige aussi dans ta note la ligne « Lien `relates` … e2e ✓ (a, fiche de l'action) ».

**B2. Un déroulé interrompu par une panne est perdu dès qu'on quitte l'onglet.**

Où : `src/renderer/components/reserve-follow.tsx`, environ l. 695 (magasin créé par `useRef(new Map())` dans le crochet de l'écran) ;
environ l. 551, le commentaire dit le contraire.

Constat : `ProjectPage.tsx` ne monte `PhasesTab` que si l'onglet est actif ; RecetteTab est monté de la même façon ;
`ProjectSheet` (donc `ClosurePanel`) est remonté à chaque nouvelle révision du projet.

Scénario :
1. La création de l'action de la ligne 2 échoue. RS-3 est créée, sans action.
2. Claire ferme la fenêtre et va voir le tableau.
3. Elle revient sur « Étapes et jalons » : le magasin est vide.
4. « Suivre ces réserves… » marque la ligne « déjà suivie (RS-3) », sans « Reprendre ».
5. RS-3 reste sans action ni lien, et aucun geste de l'interface ne pose un lien `relates` à la main.

Correction : un magasin au niveau du module (par exemple `const RUNS = new Map<string, KeptRun>()`, clé
`${projectId}:${clé de la décision}`), commun aux trois écrans, qui survit aux changements d'onglet. Corrige le commentaire et la
limite de ta note : seule une relance de l'application perd le déroulé. Ajoute un essai unit-web : panne, démontage de l'écran,
remontage, « Reprendre » offert ; et une mutation.

## À corriger aussi (non bloquants)

1. **Ligne renommée reproposée.** `followedFrom` reconnaît une ligne suivie par son titre ou par la phrase d'origine, mais la phrase
   n'est écrite que si la ligne a été modifiée (`src/core/quality/reserve-follow.ts`, environ l. 134 et 193). Si Claire renomme RS-1,
   la ligne est reproposée cochée (doublon). Écris toujours `sourcePhrase(ligne d'origine)` dans la description de la réserve.
   Garde la reconnaissance par le titre pour les réserves créées avant cette relance. Essai unitaire.
2. **Champ de description de type `text`** (500 signes au plus, `fields.ts`). Une ligne longue, ou la provenance ajoutée à l'action,
   fait échouer `items.create`, et « Reprendre » échoue à l'identique. Quand le champ est `text`, borne le texte écrit (la ligne
   d'origine coupée avec « … » plutôt qu'un échec). Essai unitaire.
3. **Limite de 20 lignes.** Une fois les 20 premières suivies, `hasUnfollowed` est faux : les lignes 21 et suivantes ne sont plus
   jamais offertes. Applique la limite aux lignes **non suivies** seulement, et garde l'avis « N lignes au-delà de 20 ». Essai.
4. **Clé de provenance liée à un libellé d'écran.** `originKey` contient `RESERVES_DECISION_LABEL`, que `PhasesTab` emploie aussi
   pour ses libellés. Renommer l'étiquette détacherait les réserves déjà suivies. Une constante de clé à part, figée, avec un
   commentaire « ne jamais changer » ; la valeur actuelle est gardée (aucune réserve déjà créée ne se détache).
5. **« Reprendre » après un « Annuler » partiel.** Ne l'offre plus dès que l'annulation a commencé (sinon une action peut naître pour
   une réserve déjà à la corbeille, puis le lien est refusé). Essai unit-web.
6. **« Annuler » asymétrique.** Si l'action a été modifiée, elle est gardée mais sa réserve part à la corbeille. Lecture de la
   coordination, réversible : garde **la paire** dès que l'un des deux a été modifié, et dis-le dans le compte rendu (« RS-1 et A-1
   gardées : A-1 a été modifiée depuis »). Essai.
7. **Tirets.** Le tiret moyen `–` collé au texte est retiré (« –5 % » devient « 5 % »), alors que `-` collé est gardé. Traite les
   deux de la même façon : une puce n'est retirée que si elle est suivie d'une espace. Essai.
8. **CH-12.** `chosen` (`reserve-follow.tsx`, environ l. 333-341) recopie la normalisation `norm` du noyau : exporte `norm` et
   emploie-la. Retire le JSDoc en double (environ l. 331-332).
9. **Observatrice dans un projet modifiable** : elle voit le bouton, puis la fenêtre lui dit qu'elle n'a pas le droit. Garde ce
   comportement (droits lus à l'ouverture, `bao14-lectures` inchangé) et écris-le en limite dans ta note.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - la suite unit-web complète, avec l'historique complet ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e et `phases.spec.ts`.
2. Ajoute à ta note une section « Relance 1 ».
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
