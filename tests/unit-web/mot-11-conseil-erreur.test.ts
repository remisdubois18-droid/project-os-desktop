/**
 * MOT-11 (audit du 18/12/2026) — l'encadré d'erreur commun dit quoi faire quand le message ne le dit pas : conseil choisi par le
 * code de l'erreur (`INTERNAL`, `WORKSPACE_NOT_OPEN`), rien pour une erreur de saisie ni pour un message qui dit déjà quoi
 * faire ; « Échec inattendu. » n'est plus employé nulle part dans l'écran.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { ERROR_ADVICE, UNEXPECTED_FAILURE, errorAdvice } from '../../src/renderer/components/error-messages';
import { ErrorBanner } from '../../src/renderer/components/ui';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const racine = cheminDe(new URL('../../src/renderer/', import.meta.url));

describe('conseil sous un message d’erreur', () => {
  it('erreur imprévue : réessayer, puis rouvrir la page', () => {
    expect(errorAdvice(new ApiError('INTERNAL', 'database disk image is malformed'))).toBe(ERROR_ADVICE.INTERNAL);
    expect(ERROR_ADVICE.INTERNAL).toContain('fermez puis rouvrez la page');
  });
  it('espace fermé : le rouvrir depuis l’accueil', () => {
    expect(errorAdvice(new ApiError('WORKSPACE_NOT_OPEN', 'Aucun espace ouvert.'))).toContain('accueil');
  });
  it('aucun conseil pour une saisie refusée, un disque plein (déjà expliqué) ou un message qui dit déjà quoi faire', () => {
    expect(errorAdvice(new ApiError('VALIDATION', 'Le titre est obligatoire.'))).toBeNull();
    expect(errorAdvice(new ApiError('STORAGE', 'L’opération n’a pas été enregistrée. Le disque est plein.'))).toBeNull();
    expect(errorAdvice(new ApiError('INTERNAL', 'Micro indisponible : vérifiez qu’il est branché.'))).toBeNull();
    expect(errorAdvice(new ApiError('INTERNAL', 'Copie arrêtée. Rien n’a été modifié.'))).toBeNull();
    expect(errorAdvice({ message: 'Texte local sans code.' })).toBeNull();
    expect(errorAdvice({ code: 'INTERNAL', message: UNEXPECTED_FAILURE })).toBeNull();
  });
  it('l’encadré affiche le conseil sous le message, et seulement quand il y en a un', () => {
    const avec = renderToStaticMarkup(createElement(ErrorBanner, { error: new ApiError('INTERNAL', 'Échec du calcul.'), title: 'Impossible de calculer le budget.' }));
    expect(avec).toContain('data-error-advice');
    expect(avec).toContain('Impossible de calculer le budget.');
    expect(avec).toContain('Échec du calcul.');
    const sans = renderToStaticMarkup(createElement(ErrorBanner, { error: new ApiError('VALIDATION', 'Le titre est obligatoire.') }));
    expect(sans).not.toContain('data-error-advice');
  });
  it('« Échec inattendu. » n’apparaît plus dans le code de l’écran', () => {
    const fichiers = fs.readdirSync(racine, { recursive: true }).filter((f) => /\.tsx?$/.test(f));
    const restants = fichiers.filter((f) => fs.readFileSync(`${racine}${f}`, 'utf8').includes('\'Échec inattendu.\''));
    expect(restants).toEqual([]);
  });
});
