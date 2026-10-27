# AP-T5-PANNEAU — Assistant Projet, tranche T5 : écran de l'assistant Projet

- **Branche** : `claude/ap-t5-panneau` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-41 (partiel : critère écran de J1)
- **État** : lancé le 2026-10-27 par ORCH (vague 41, après T1b, T6 et T4 fusionnées). Décisions D-47 à D-49.
- **Estimation** [H] : 8 à 16 $ (2 points). Observé : T4 1,71 $, T6 2,59 $, T1b 3,10 $.

## Mission

Exécute **T5** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.3, relecture §6) et de la fiche `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v14.2, T5 l. ≈ 1057-1068, D3, D4, D5 (b), REV-DR-9). Lis les fiches des tranches fusionnées et leurs « Demandes au coordinateur » : `docs/chantiers/AP-T1B-MOTEUR.md` (aperçu, envoi, `readEntire`), `AP-T6-REPONSES.md` (`providers.answers`, `deleteAnswer`, format de `sources` = `{ sources, notices }`), `AP-T4-ACCORD.md` (`AssistantConsentChoices.tsx`, `reads.ts`), ainsi que le code : `src/core/contracts/api/providers.ts` (`askPreview`, `ask`, `askRuns`, `answers`), `src/renderer/features/providers/AssistantsTab.tsx`.

À faire (rouge d'abord, puis vert) :
1. **`ProjectAssistantPanel.tsx`** et **`AnswerView.tsx`** (nouveaux) montés dans `AssistantsTab.tsx` (l'onglet ne s'affiche que si l'assistant Projet est accordé) : saisie de la question ; **aperçu exact avant envoi** (éléments qui partiront, requête exacte, mention fixe, classes de données autorisées, coûts saisis ou « inconnu », types « non lisibles en entier » nommés) ; envoi ; réponse en **texte brut** (aucun balisage interprété : `<img onerror>`, lien markdown rendus comme du texte) ; **sources vérifiées** qui ouvrent la fiche de l'objet ; **réponse sans aucune source vérifiée affichée comme telle** (mention fixe de `answer.ts`) ; relance (la réponse gardée est **retrouvée** par `providers.answers`, avec l'avertissement « non gardée » quand l'écriture a échoué) ; suppression d'une réponse (`deleteAnswer`) avec confirmation ; erreur d'envoi affichée sans le message brut du fournisseur ; une demande à la fois (« Une demande est déjà en cours. »).
2. **Compte à portée partielle ou projet non lu en entier** : le panneau affiche « L'assistant Projet demande la lecture du projet entier. » **au lieu du formulaire**, aucune requête. En équipe sans compte choisi : « Choisissez votre compte pour utiliser l'assistant. ».
3. **Aucun libellé « vérifié »** pour un fournisseur : « testé sur serveur simulé » ; limite D-48 « réglages et clés par poste » rappelée à l'écran ; accessibilité clavier (étiquettes, `aria-live` pour la réponse, focus après l'envoi).
4. e2e **sur l'application assemblée** : `tests/e2e/providers-assistant-projet.spec.ts` (nouveau, serveur simulé par protocole : accord, onglet, question, aperçu, envoi, réponse à source vérifiée qui ouvre la fiche, réponse sans source, relance, compte de portée partielle, balisage rendu en texte) ; essais web `tests/unit-web/assistant-projet*.test.ts` (**sans importer `src/backend`**). Rejoue `providers.spec.ts`, `providers-assistants-accord.spec.ts`, `providers-meeting-source.spec.ts` (deux passes).
5. **Preuve visuelle** : lance l'application assemblée, ouvre l'onglet, **lis les captures** (outil de lecture d'images) à chaque étape et dis ce qui est affiché ; ne committe pas de nouvelles captures sauf si le dépôt en tient déjà pour cet écran.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `providers*` et `unit-web` ciblés verts ; `node scripts/build.mjs` puis e2e deux fois. **Statut maximal : « intégré (Linux), serveur simulé »**, jamais « vérifié » (aucun vrai fournisseur essayé). Une relecture adversariale de ton diff avant de pousser (cherche : réponse d'un autre compte, texte HTML interprété, clic qui envoie sans aperçu, double envoi par double clic, fiche ouverte pour une source forgée).

**Hors mission** : Administration (T2, T7), moteur serveur, accord (T4), `service.ts`, contrats (écris un manque en « Demandes au coordinateur »).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/ProjectAssistantPanel.tsx`, `src/renderer/features/providers/AnswerView.tsx` (nouveaux), `src/renderer/features/providers/AssistantsTab.tsx`, `src/renderer/features/providers/providers.css`, `src/renderer/features/providers/reads.ts` (passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/providers/contexts/project.ts` (uniquement ce que l'écran exige du contexte, si un manque est prouvé ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/e2e/providers-assistant-projet.spec.ts` (nouveau), `tests/unit-web/assistant-projet*.test.ts` (nouveaux), `tests/e2e/providers.spec.ts` et `tests/e2e/providers-assistants-accord.spec.ts` (uniquement ce que le panneau change)
- `docs/chantiers/AP-T5-PANNEAU.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après AP-0-PLAN et les retours de T1b, T6 et T4.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
