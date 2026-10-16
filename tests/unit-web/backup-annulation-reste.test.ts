/**
 * Annulation d'une restauration (`cancelledMessage`, `features/backup/common.tsx`) : la phrase « aucun fichier partiel
 * n'a été conservé » n'est dite que si c'est vrai. Quand la préparation n'a pas pu être retirée (verrou durable,
 * `details.leftoverDirectory` posé par `backup/archive.ts`, relecture ro-backup-store du 2026-10-16), le message du poste,
 * qui nomme le dossier à supprimer (copie des données de la sauvegarde), est rendu tel quel.
 */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { cancelledMessage } from '../../src/renderer/features/backup/common';

describe('cancelledMessage — annulation sans affirmation fausse', () => {
  it('annulation ordinaire : phrase habituelle', () => {
    expect(cancelledMessage(new ApiError('CANCELLED', 'Opération annulée.'))).toBe('Opération annulée : aucun fichier partiel n’a été conservé.');
    expect(cancelledMessage(new ApiError('CANCELLED', 'Opération annulée.', { cancelled: true }))).toBe('Opération annulée : aucun fichier partiel n’a été conservé.');
  });

  it('dossier de préparation resté : message du poste avec le chemin, jamais « aucun fichier partiel »', () => {
    const message = 'Restauration annulée. Le dossier de préparation de la restauration n’a pas pu être supprimé : il contient une copie des données de la sauvegarde, supprimez-le (C:\\Equipe\\.Equipe.restauration).';
    const text = cancelledMessage(new ApiError('CANCELLED', message, { leftoverDirectory: 'C:\\Equipe\\.Equipe.restauration' }));
    expect(text).toBe(message);
    expect(text).not.toContain('aucun fichier partiel');
  });
});
