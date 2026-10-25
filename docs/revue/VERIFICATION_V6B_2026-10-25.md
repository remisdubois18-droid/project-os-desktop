# Vérification V6b de l'assemblage SCR (tête 9ba3788) — 2026-10-25

Chantier SCR-V6b. Assemblage `claude/scr-integration` (9ba3788), branche `claude/scr-v6b-verification`. Linux x64, 1 worker. Référence : `VERIFICATION_V5B_2026-10-25.md`. **Rien n'a été corrigé.** Seuls le build et les e2e ont été lancés (pas de vitest, typecheck ni lint des frontières).

## Résultat (sorties réelles)

- `npm ci --ignore-scripts` : ok. `node scripts/build.mjs` : exit 0 (26 paquets).
- `node scripts/run-e2e.mjs --reporter=list`, un seul passage sur tous les fichiers, aucun processus mort, aucune relance de groupe nécessaire : **126 fichiers de spec (126 présents dans `tests/e2e`, tous ont un résultat), 180 essais : 174 passés, 1 échoué, 5 ignorés, 14,1 min.**
- **Échec : un seul, l'e2e OneNote connu** `documents-one.spec.ts:18` (`expect(status.available, status.message).toBe(true)` à la ligne 35 ; message : « Le lecteur OneNote facultatif est absent… »). Inchangé vs V5b.
- **Aucun échec nouveau.** Donc pas de relance isolée ni d'analyse de cause à faire.
- Ignorés (5, identiques à V5b) : `extensions-host.spec.ts:293`, `imports-access.spec.ts:25`, `imports-odb.spec.ts:24` ×2, `vault.spec.ts:89`.

## Points demandés

- `team-setup.spec.ts:118`, `tranche1.spec.ts:166`, `ux-six-familles.spec.ts:52`, `ux-mon-travail-liste.spec.ts:156` : **passent** (corrigés par F7b).
- `access-code.spec.ts:23` : **passe** (20,5 s), pas d'instabilité de lancement cette fois.
- Nouvel e2e `documents-dossier-partage.spec.ts:37` (dossier partagé de l'entreprise, F7c : réglage, document dans le partage, partage coupé, retour à la copie locale) : **passe** (3,0 s).

## Parcours encore sans e2e

- **COM-1b** (réplication des communications entre postes) : `communications.spec.ts` ne contient aucune mention de réplication ni de deux postes (recherche textuelle) ; le parcours reste sans e2e, comme en V5b.
- Le reste de la liste de V5b (séance, partage, rappels, liste à cocher, sauvegarde programmée, communications COM-1a) est couvert et passe dans ce passage. Je n'ai pas refait un inventaire UC par UC ; le dossier partagé n'est plus dans la liste des manques.

## Ce qui n'a pas pu tourner / limites

- Composants facultatifs non qualifiés : OneNote (échec connu), Access/ODB, bac à sable non root, DPAPI (essais ignorés).
- Vitest, typecheck et lint des frontières non lancés (hors consigne).
- Un seul passage complet ; sortie brute conservée dans le scratchpad de la session, hors dépôt.
