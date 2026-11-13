/**
 * W4-7 (D-222) — essais des règles de mots des contrôles d'écran de la vague 3 (`helpers/w3-1-ecran.ts`, `w3-6-aide.ts`).
 * Sans Electron : on donne des textes d'écran fabriqués aux fonctions de contrôle, et l'on attend qu'elles refusent ce que
 * la vague interdit (identifiant, clé brute, apostrophe droite devant une lettre accentuée, « (s) » après une lettre accentuée,
 * « [object Object] »…) et qu'elles ne refusent pas les mots français.
 */
import { expect, test } from '@playwright/test';
import { entorseDeTexte } from './helpers/w3-1-ecran';
import { entorsesDeTexte } from './w3-6-aide';

test.describe('W4-7 controlerEcran (W3-1) : identifiants', () => {
  test('un identifiant (UUID, agenda.<identifiant>.notes) est refusé', () => {
    expect(entorseDeTexte('Identifiant de l’élément : 01a1d421-7f3c-4b1e-9d2a-5c6e8f901234 · Événement 7f')).toContain('identifiant');
    expect(entorseDeTexte('Champ : agenda.01a1d4217f3c4b1e9d2a5c6e8f901234.notes')).toContain('identifiant');
  });
  test('un texte ordinaire passe', () => {
    expect(entorseDeTexte('Comité de bascule du 12 octobre, 3 actions ouvertes')).toBeNull();
  });
});

test.describe('W4-7 controlerEcran (W3-1) : toutes les occurrences', () => {
  test('une occurrence tolérée n’excuse pas les suivantes', () => {
    const texte = 'Clé : builtin.simple\nAutre ligne : undefined';
    expect(entorseDeTexte(texte, [/builtin\./])).toContain('clé technique');
  });
  test('une tolérance n’excuse que le mot qu’elle désigne', () => {
    expect(entorseDeTexte('État closed puis closed_by', [/closed/])).not.toBeNull();
    expect(entorseDeTexte('État closed puis closed', [/closed/])).toBeNull();
    expect(entorseDeTexte('Clé builtin.simple', [/builtin\./])).toBeNull();
  });
  test('la tolérance est ancrée sur le mot entier', () => {
    expect(entorseDeTexte('État archived_at', [/archived/])).not.toBeNull();
  });
});

test.describe('W4-7 controlerEcran (W3-1) : valeur ou clé brute', () => {
  for (const brut of ['currentPhase', 'methodKey', 'projectId', 'accountId', 'a_faire', 'a_instruire', 'decided_in', 'due_date', 'createdAt', 'lastKind']) {
    test(`« ${brut} » est refusé`, () => {
      expect(entorseDeTexte(`Champ ${brut} → cloture`), brut).not.toBeNull();
    });
  }
  test('les mots français ne sont pas pris pour des clés', () => {
    expect(entorseDeTexte('Étape en cours : Clôture. Aujourd’hui, l’équipe a décidé : peut-être, c’est-à-dire oui. Porte-parole, grand-père, week-end. A-1 — Recenser les boîtes aux lettresRenommerOuvrir A-1 ↑ ↓ Retirer Date de basculeRenommer')).toBeNull();
    expect(entorseDeTexte('Identifiant du projet, Clé de la méthode, Phase de départ'.replace('Phase de départ', 'Étape de départ'))).toBeNull();
  });
});

test.describe('W4-7 aide W3-6 : mots (classes Unicode)', () => {
  const refuse = (texte: string, nom: string) => expect(entorsesDeTexte(texte).join('|'), texte).toContain(nom);
  test('apostrophe droite devant une lettre accentuée ou après un chiffre', () => {
    refuse("Dossier de l'équipe", 'apostrophe droite');
    refuse("Date d'échéance", 'apostrophe droite');
    refuse("Ce n'est qu'à midi", 'apostrophe droite');
    refuse("L'Écran", 'apostrophe droite');
  });
  test('« (s) » après une lettre accentuée', () => {
    refuse('2 élément(s) créé(s)', '(s)');
    refuse('Fichier sélectionné(s)', '(s)');
  });
  test('« [object Object] » précédé d’une espace', () => {
    refuse('Titre : [object Object]', 'clé technique');
  });
  test('codes d’erreur en majuscules', () => {
    refuse('Refus : VAULT_LOCKED', 'clé technique');
    refuse('Refus : NOT_FOUND', 'clé technique');
    refuse('Refus : FORBIDDEN', 'clé technique');
  });
  test('l’apostrophe typographique et les mots français passent', () => {
    expect(entorsesDeTexte('Dossier de l’équipe : élément créé, sélectionné. Peut-être c’est tout. Étape 2, Statut, État.')).toEqual([]);
  });
});
