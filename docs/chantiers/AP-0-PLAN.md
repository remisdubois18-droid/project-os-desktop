# AP-0-PLAN — Conception : plan des tranches des assistants Projet et Administration (UC-41)

- **Branche** : `claude/ap-0-plan` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-41
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 2 à 4 $ (lecture et conception)

## Mission

**Décision du propriétaire (D-47, 2026-10-27)** : « Les construire maintenant » (assistants **Projet** et **Administration**). Aujourd'hui seul l'assistant « Réunion — actions » existe ; `providers.askPreview`, `providers.ask` et `providers.askRuns` répondent « non disponible » (`src/backend/modules/providers/ask-service.ts`, bouchon, ≈ l. 21 et 33-43 ; `src/core/providers/assistants.ts`). La fiche de conception `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (v8, approuvée le 2026-10-19) et le registre (`UC41.assistant-projet`, `UC41.assistant-administration`, `UC41.accord-par-assistant`, `UC41.publication-equipe`, `UC41.reglage-donnees-ia`, `UC41.modules-en-option`, responsable AP, état « prévu ») cadrent le besoin ; T0 et T17 (contrat, droits, registre des envois, consentement) sont livrés.

Livrable : `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` qui, après lecture de la fiche v8, de `docs/CONTRACTS.md` (providers), de `docs/conception/FOURNISSEURS.md`, de l'assistant « Réunion — actions » existant (`src/backend/modules/providers/`, `src/renderer/features/providers/`, e2e et serveur simulé `tests/helpers/simulated/`) et de ce que dit `docs/STATUS.md` (UC-41, UC-40) :
1. dit **ce qui est livré** et réutilisable (aperçu des données avant envoi, accord, registre des envois, propositions à valider, droits) et ce qui manque pour **Projet** puis **Administration** ;
2. découpe en **tranches** exécutables dans l'ordre (par exemple : contexte de données du projet avec droits et plafond de taille ; aperçu ; question/réponse sourcée ; écran ; accord par assistant ; puis Administration), avec fichiers attribués, essais (serveur simulé par protocole, aucun vrai fournisseur), e2e, coût [H] ;
3. liste les **contrats partagés** touchés (`providers.ask*` existent-ils suffisants ?) et qui les modifie ;
4. note la **dépendance** : la correction CORR-UC34-ALERTES modifie `AssistantsTab.tsx` et `MeetingProposalsPanel.tsx` ; les tranches d'écran d'AP ne démarrent qu'après sa fusion ;
5. rappelle ce qui reste **non prouvé** par construction (aucun vrai fournisseur essayé) et les **questions** au propriétaire (données envoyées par assistant, publication en équipe, réglage de l'administrateur) avec une recommandation.

Une relecture adversariale de ton document avant de pousser est obligatoire (fuite de données hors droits, taille, injection par le contenu des objets, réponse sans source).

**Hors mission** : tout code, tout essai, les contrats, la fiche v8 (elle reste la référence).

## Fichiers attribués (seuls modifiables)

- `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (nouveau, seul fichier de contenu)
- `docs/chantiers/AP-0-PLAN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.
2026-10-27 — Lectures faites (fiche des assistants v14.2 en entier, contrats, moteur, registre des envois, écrans, serveur simulé, registre, procédure). Constats : la fiche est la v14.2 non approuvée (pas la v8) ; `ap-T3` est construite sur `claude/chantier-ap-assistants` (non livrée, non relue) ; le serveur simulé n'a pas de mode « recopie ».
2026-10-27 — `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` écrit : lots Projet puis Administration, contrats, dépendance à CORR-UC34-ALERTES, relecture adversariale (par l'auteur), cinq questions au propriétaire.

2026-11-27 — Annonce P-6 (BAO-16, lot C du nettoyage des textes, D-274, CH-244, branche `claude/bao-16-nettoyage-c`) : passage borné sur `src/backend/modules/providers/answer.ts`, fonction `plain` (l. 50-65) et un import seulement. Les contrôles sont lus dans `CONTROL_CHARS` (`src/core/domain/text.ts`) : C1 retirés, U+2028 et U+2029 deviennent `\n` ; marques de direction d'aujourd'hui gardées ; aucun autre signe retiré. Essai : `tests/unit/bao-16-reponse-controles.test.ts`. Rejeu `providers-*`, `c1-*`, `ap-*` et `providers-secret-confinement` verts.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, **conception seulement : aucun code, aucun essai modifié**. Tu écris un seul document (voir « Fichiers attribués »). Lis les sources avant d'écrire ; cite fichier et ligne pour chaque constat ; sépare ce que tu as **lu**, ce que tu **déduis**, ce que tu **proposes** et ce qui reste **ouvert** (CLAUDE.md « Vérité et traçabilité »). N'invente aucune règle métier : une décision qui manque est une question au propriétaire, écrite comme telle.
- Une seule relecture adversariale de ton propre document avant de pousser : cherche ce qui casserait (cas limites, droits, sécurité, taille, rejeu, ordre des opérations) et ajoute-le au document.
- Aucune dépendance nouvelle ; aucune règle de sécurité n'est affaiblie ; stabilise les contrats partagés **sur le papier** : un seul responsable modifie un contrat à la fois, dis lequel.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche (`npm ci --ignore-scripts` n'est utile que si tu lances un essai de lecture). Rends : le document, ce que tu as lu, ce que tu proposes (tranches, ordre, coût [H], essais), points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
