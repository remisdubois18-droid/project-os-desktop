# Signaler une faille de sécurité

Project OS est une application de bureau qui garde toutes ses données sur le poste. Une faille peut toucher ces
données : merci de la signaler **en privé**, jamais dans une demande publique.

## Versions suivies

Seule la dernière version remise (0.9.N, voir `docs/guide/NOUVEAUTES.md`) reçoit des corrections. Une faille trouvée
dans une version plus ancienne est corrigée dans la suivante.

## Comment signaler

1. Ouvrez l'onglet **Security** du dépôt, puis **Report a vulnerability** (signalement privé de GitHub). Seul le
   propriétaire du dépôt lit ce signalement.
2. Si ce bouton n'apparaît pas, ouvrez une demande publique (onglet **Issues**) qui dit seulement « faille de sécurité à
   signaler en privé », **sans aucun détail** : le propriétaire vous répondra pour convenir d'un échange privé.

Décrivez si possible : la version (Aide > À propos), le poste (version de Windows), les gestes qui montrent la faille et
ce qu'elle permet. Ne joignez aucune donnée réelle de projet ni aucun mot de passe.

## Ce qui suit

- Le propriétaire accuse réception dès que possible.
- Correction dans la version suivante, avec une ligne dans `docs/guide/NOUVEAUTES.md` une fois l'installateur remis.
- Les composants tiers (Electron, Java, moteur de transcription…) sont suivis chaque semaine (`.github/dependabot.yml`) ; une faille
  qui vient d'eux est signalée à leur éditeur et corrigée par une montée de version.

## Hors du champ

Les essais et outils du dépôt (`tests/`, `scripts/`, `tools/`), qui ne sont pas livrés dans l'installateur.
