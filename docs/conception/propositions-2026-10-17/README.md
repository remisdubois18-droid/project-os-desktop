# Propositions de conception du 2026-10-17

Quatre fiches de conception écrites par la coordination pour les manques relevés par la réévaluation des cas d'usage,
chacune relue de façon adversariale par une relecture d'architecte (quatre versions pour trois d'entre elles). Ce sont
des **propositions** : aucune règle métier n'y est décidée, et aucune tranche n'est lancée sans les décisions du
propriétaire qu'elle attend.

| Fiche | Objet | UC | Dernière relecture | Décisions |
|---|---|---|---|---|
| [`sync-documents`](sync-documents.md) | Documents, versions, imports, packs et autres données synchronisés entre postes | UC-42, UC-23 à UC-28 | non approuvée (3 défaut(s) majeur(s), en annexe) | 14 |
| [`uc08-visibilite`](uc08-visibilite.md) | Visibilité par vue et par champ, lecteurs partiels, invités | UC-08, UC-36 | non approuvée (1 défaut(s) majeur(s), en annexe) | 7 |
| [`connecteurs-familles`](connecteurs-familles.md) | Familles de connecteurs (tableur, REST, CardDAV, git), rapprochement sûr des lignes | UC-39 | non approuvée (1 défaut(s) majeur(s), en annexe) | 12 |
| [`assistants-projet-admin`](assistants-projet-admin.md) | Assistants « Projet » et « Administration » | UC-41 | approuvée | 9 |

Les décisions des quatre fiches, et celles nées des intégrations du 2026-10-17, sont regroupées dans
[`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md), avec les constats du code actuel qui n'ont pas encore de chantier.

Pourquoi les révisions s'arrêtent ici : chaque tour corrigeait les défauts relevés, puis la relecture suivante en
trouvait de nouveaux, plus profonds (écritures concurrentes, droits par canal, références entre espaces). Les
premières décisions (D-SD-0 en particulier) changent le périmètre ; les fiches seront reprises après les réponses.

Tranches déjà construites à partir de ces fiches et intégrées : T1 `sync-fichiers-hors-portee` (`778db792`), T6
`sync-finance-portefeuille` (`5b755ca9`, voir la question I-1), T1b `realign-magasin-sauvegardes` (dans `90850a5c`),
et les correctifs de sécurité `acces-resume-projet` (`3c425fce`), `fuites-preparation-divergences` (`f12c67eb`),
`fuites-message-fournisseur` (`90850a5c`).

