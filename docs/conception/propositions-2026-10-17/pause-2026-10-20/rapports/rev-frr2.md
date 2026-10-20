**Verdict : approuvée.** 0 bloquant, 0 majeur, 3 mineurs. Seconde relecture hostile de `6c8d7f5f` (parent `4239f2f9`), faite le 2026-10-20.

## Exécuté [V] (arbre détaché `/dev/shm/revfrr2`, retiré à la fin ; arbre du constructeur inchangé, propre, à `6c8d7f5f`)
- `acces-*` : 16 fichiers, **225/225**. `typecheck`, `lint:boundaries` (« conformes ») et `lint:overlaps` (« aucun chevauchement ») : sortie 0. Suite complète non relancée : rien ne fait douter d'une régression.
- `service.ts` et `citations.ts` de `d02400eb` remis avec les essais nouveaux : B10 et le cas Wo sont rouges (2 échecs sur 72). À `ea735359`, les 5 fichiers de FRR n'ont pas bougé depuis `4239f2f9`.

## Majeurs du tour 1 : fermés [V] (sondes `zz-sonde-frr2.test.ts`, résultats dans `sonde-out.txt`)
- **Suppression (P1 rejouée, élargie)** : l'administratrice supprime MODIFIEE, PRODUITE et DOCP. Pour Mia, Rémi et Lia, `meetings.get`, `history.list` de la réunion (15 entrées avant, 15 après) et `preparation` restent **égaux**, et l'écriture réelle `updateNotes` de Rémi aussi. Après rétablissement : égal. Pendant la suppression, Pat reçoit la même réponse que l'administratrice ; Tom ne perd que PRODUITE, qu'il lit.
- **Autres différences cherchées, aucune trouvée** : objets renommés, champs ou état changés (aucun nouveau titre rendu) ; ordre de `produced[]` (ordre des propositions) ; nombre d'entrées comparé à l'historique ; champs i2 et i6 dans l'historique de Mia (absents). Une proposition ne peut pas être rétablie : `proposals.*` ne compte que create, accept, reject et list.
- **Lecteur de tout** : mutation N3 rejouée, **rouge** (`citedItemOf`, B6 avec Pat, B6b avec Tom).

## Limite « lien `produced_by` retiré » (Q3) : ni fuite, ni écriture contournée
- La réponse de Mia, Rémi et Lia reste égale après le retrait. Titre consigné et référence sont déjà rendus par l'historique de la réunion (MODIFIEE, PRODUITE). D-UC08-7 (1) autorise ce titre, et l'ouverture reste refusée. Lia, qui a le groupe `links` en écriture, ne peut pas retirer ce lien (FORBIDDEN).
- Un lecteur de tout (administratrice, Noor, Pat) reçoit `produced` = [SECRETE-S] seul, mais garde les 3 objets **complets** en `resultItem`. Tom garde MODIFIEE et DOCP réduits dans `produced[]`.

## Mineurs
1. **`produced[]` d'un lecteur partiel plus large que celui d'un lecteur de tout** (lien retiré ou objet supprimé, Q1 et Q3). Le commentaire du contrat (`MeetingDetail.produced` : « liens `produced_by` ») ne vaut plus pour ce compte, et la ligne proposée pour CONTRACTS §8 ne cite que la suppression. C'est le prix voulu de la non-déduction ; à écrire dans la fiche et CONTRACTS, et à faire acter.
2. **Mutation X7 survivante** : la règle « le premier événement `created` fait foi » n'a pas d'essai. La mutation est équivalente sur les données actuelles (un seul `created` par objet).
3. **Documentation à la coordination** (fichiers non permis à la tranche) : notes m2 et m5 de la fiche, ordre de `produced[]`, lien retiré, CONTRACTS, STATUS, registre (FRR encore « en file »).

## m1, m3, m4 : fermés [V]
- **m1 (Q4)** : Wo, qui écrit la réunion sans la lire, reçoit FORBIDDEN sur `meetings.get`. Sa réponse à `updateNotes` a `produced` vide et tous les `resultItem` à `null` ; `createProposal` lui rend la même chose. **[P] i2 et i6 gardés** : acceptable, plus strict que le parent et conforme à la colonne « compte qui ne lit pas l'élément » du §2.3, à acter. Hors FRR et sans régression (E1, C-11) : Wo reçoit encore le contenu de la réunion (titres, PENDFZQ), et P4 (Rex) reste ouvert.
- **m3 (B5d)** : écritures refusées et DOCP inchangé vérifiés ; la lecture dérivée « invité » est réservée aux lectures (`reach.ts` l. 143-144).
- **m4 (G1)** : liste fermée, méthode par méthode, `proposals.*`, `links.*` et `providers.*` compris (§1.3.1).

## Mutations nouvelles (appliquées une à une, puis retirées ; `mutations.txt`)
- X1, création rejetée privée de ses champs → i3 (unitaire), B6, B6b. X2, entrée réduite aussi pour un objet lu → B6, B6b, 3 cas de preparation-divergences.
- X3, `createProposal` sans la réunion → G1. X4, `resultItem` remplacé par l'objet complet faute d'entrée réduite → cas Wo.
- X5, identifiants retirés par i6 → i6 (unitaire), B1, C1. X6, provenance `manual` → unitaire seul. X7, dernier `created` retenu → aucun (équivalente).

## Fichiers et règle unique [V]
- Exactement les 5 fichiers permis, sans contrat ni migration ; `service.ts` ne change que les réponses de la réunion. `produced[]` et `resultItem` d'une création illisible viennent de la même table (`reducedCreations`) ; leur égalité est vérifiée par B1, B6b et preparation-divergences.

Preuves : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/revfrr2/` (`sonde-out.txt`, `zz-sonde-frr2.test.ts`, `mutations.txt`, `mut-*.log`, `rouge-d02400eb.log`).
