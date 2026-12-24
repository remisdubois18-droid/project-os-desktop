/** F2 étape 1 — table unique des refus dits en phrases simples (choix 5) : cohérence avec F1A, mots interdits, côtés. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROJECT_FILE_PHRASES, PROJECT_FILE_REASONS } from '../../src/core/contracts/project-file';
import { SHARING_FORBIDDEN_WORDS, notCarriedText, refusalSentence, refusalText, type RefusalSide } from '../../src/core/domain/sharing-text';

const SIDES: (RefusalSide | undefined)[] = ['file-newer', 'here-newer', 'both', undefined];
const FORBIDDEN = /paquet|empreinte|migration|identifiant|\btables?\b|rejeu|\(s\)|synchroniser|fabriqu/i;

describe('F2 — familles de refus ajoutées par le dépôt', () => {
  it('folder_not_set et folder_unreachable sont dans la liste fermée, avec leur phrase', () => {
    expect(PROJECT_FILE_REASONS).toContain('folder_not_set');
    expect(PROJECT_FILE_REASONS).toContain('folder_unreachable');
    expect(PROJECT_FILE_PHRASES.folder_not_set).toBe('Choisissez d’abord le dossier partagé.');
    expect(PROJECT_FILE_PHRASES.folder_unreachable.length).toBeGreaterThan(20);
    expect(PROJECT_FILE_PHRASES.documents_folder_required).toContain('Ce projet contient des documents');
  });
});

describe('F2 — table de phrases de l’écran', () => {
  it('chaque famille a une phrase de constat et une phrase de conduite, pour chaque côté', () => {
    for (const reason of PROJECT_FILE_REASONS) {
      for (const side of reason === 'schema_differs' ? SIDES : [undefined]) {
        const t = refusalText(reason, side);
        expect(t.finding.length, `${reason}/${side}`).toBeGreaterThan(10);
        expect(t.advice.length, `${reason}/${side}`).toBeGreaterThan(10);
        expect(refusalSentence(reason, side)).toBe(`${t.finding} ${t.advice}`);
      }
    }
  });
  it('même promesse que le texte d’erreur de l’API : « Rien n’a été modifié » exactement quand F1A la fait', () => {
    for (const reason of PROJECT_FILE_REASONS) {
      const api = PROJECT_FILE_PHRASES[reason].includes('Rien n’a été modifié');
      const screen = refusalSentence(reason).includes('Rien n’a été modifié');
      if (reason === 'folder_not_set' || reason === 'folder_unreachable') {
        // Famille propre au dépôt : la promesse vraie est « rien n’a été écrit ».
        expect(refusalSentence(reason)).toContain('Rien n’a été écrit');
      } else expect(screen, reason).toBe(api);
    }
  });
  it('aucun mot interdit, aucun « (s) », aucun « fabriqué » ; « enregistré » est le mot unique', () => {
    for (const reason of PROJECT_FILE_REASONS) for (const side of reason === 'schema_differs' ? SIDES : [undefined]) expect(refusalSentence(reason, side), `${reason}/${side}`).not.toMatch(FORBIDDEN);
    expect(SHARING_FORBIDDEN_WORDS.test('un paquet')).toBe(true);
    expect(SHARING_FORBIDDEN_WORDS.test('un fichier enregistré')).toBe(false);
    expect(readFileSync('src/core/domain/sharing-text.ts', 'utf8')).not.toMatch(/\(s\)/);
  });
  it('les quatre familles de fichier abîmé disent chacune la leur', () => {
    expect(refusalText('truncated').finding).toMatch(/abîmé ou incomplet/);
    expect(refusalText('altered').finding).toMatch(/modifié depuis qu’il a été enregistré/);
    expect(refusalText('not_project_file').finding).toMatch(/n’est pas un fichier de projet/);
    expect(refusalText('hostile').finding).toMatch(/données non valides ou pas sûres/);
  });
  it('exemples du choix 5', () => {
    expect(refusalSentence('already_present')).toContain('Ce projet est déjà sur ce poste. Project OS ne le remplace pas.');
    expect(refusalSentence('schema_differs', 'file-newer')).toContain('Ce fichier a été enregistré avec une version plus récente de Project OS que la vôtre. Installez la version la plus récente sur ce poste, puis ouvrez de nouveau le fichier.');
    expect(refusalSentence('schema_differs', 'here-newer')).toContain('Ce fichier a été enregistré avec une version plus ancienne de Project OS que la vôtre. Demandez à la personne qui l’a enregistré de mettre à jour Project OS, puis d’enregistrer de nouveau le projet.');
    expect(refusalSentence('documents_folder_required')).toContain('Ce projet contient des documents. Choisissez d’abord le dossier partagé de ce poste, puis recommencez.');
  });
  it('côté absent : phrase générique, qui ne nomme aucun côté', () => {
    const g = refusalSentence('schema_differs', undefined);
    expect(g).not.toBe(refusalSentence('schema_differs', 'file-newer'));
    expect(g).not.toBe(refusalSentence('schema_differs', 'here-newer'));
    expect(g).toContain('Rien n’a été modifié');
  });
  it('aucune phrase ne recopie une valeur : la table ne prend aucune valeur du fichier', () => {
    expect(refusalText.length).toBeLessThanOrEqual(2);
    expect(JSON.stringify(refusalText('hostile'))).not.toMatch(/SECRET/);
  });
});

describe('F2 — ce qui n’est pas repris', () => {
  const KEYS = ['links', 'meeting_minutes_drafts', 'link_ends', 'recording_shares', 'recording_share_grants', 'connector_mail_accounts', 'connector_mail_proposals', 'connector_mail_sends', 'connector_mail_files', 'ui_preferences'];
  it('chaque clé connue a sa phrase, accordée en nombre, sans la clé brute', () => {
    for (const key of KEYS) {
      for (const n of [1, 3]) {
        const t = notCarriedText(key, n);
        expect(t.length, key).toBeGreaterThan(10);
        expect(t).toContain(String(n));
        expect(t).not.toContain(key);
        expect(t).not.toMatch(FORBIDDEN);
        expect(t).not.toMatch(/\(s\)/);
      }
      expect(notCarriedText(key, 1)).not.toBe(notCarriedText(key, 3));
    }
  });
  it('clé du poste, clé non classée ou inconnue : phrase générique, jamais la clé', () => {
    for (const key of ['station:ui_secret_table', 'unclassified:ma_table_inconnue', 'autre_chose_x']) {
      const t = notCarriedText(key, 2);
      expect(t).toContain('autres données propres à ce poste');
      expect(t).not.toContain('ui_secret_table');
      expect(t).not.toContain('ma_table_inconnue');
      expect(t).not.toContain('autre_chose_x');
      expect(t).toContain('2');
    }
  });
});
