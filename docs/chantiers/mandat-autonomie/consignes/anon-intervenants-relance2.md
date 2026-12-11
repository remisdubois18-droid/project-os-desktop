# Relance 2 de la tranche anon-intervenants (CH-360)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `45cd0ceb4`) : **conforme avec réserves**. R1 à R3
sont faits ; un défaut reste dans la règle des libellés.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/anon-intervenants.md`. Ne fusionne
rien. Un commit au moins. Rejoue `tests/integration/mandat-anon-intervenants.test.ts`, `sav-anon-*` et la mutation de R1.

## R1. Une lettre collée n'est pas un numéro

`GENERIC_SPEAKER_LABEL` (`anonymize.ts:245-255`) accepte une lettre en suffixe **sans** séparateur (`[\s_#.\-]*`) : `<v Salles>`,
`<v Hoste>`, `<v Callery>` sont pris pour des libellés génériques, ne sont pas relevés, et sortent en clair (transcription, brouillon,
version publiée). Exige un séparateur avant une lettre seule (un numéro peut rester collé : « Speaker1 »). Essais : « Salles »,
« Hoste » → relevés et remplacés ; « Salle B », « Speaker1 », « Guest B » → libellés gardés. Mutation : séparateur facultatif → rouge.

## R2. Note et commentaire

- Limites à écrire : noms très courts écartés par la garde des mots gardés (« Ma », « Du », « Le ») ; libellés composés non reconnus
  (« Unknown Speaker ») ; l'essai R1 ne publie pas (ou ajoute la publication à l'essai).
- Restes périmés : note l. 90, l. 101-103, l. 219 (« libellés génériques relevés ») ; commentaire `anonymize.ts:231-232`.
- Passage P1 (forme structurée des intervenants avec le compte rendu) : la coordination le garde comme tranche à venir (module
  `meetings`, migration) ; ajoute à sa description : union avec la valeur précédente à la régénération, et effet sur le fichier du
  projet et sur `profiles.ts`.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
