/** Gestes de la feuille de secours (D-547), pour les essais du mode équipe assemblé. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamRescueView, TeamSheetDraft } from '../../src/core/contracts/api/team';
import { dossier, ordinateur, type Ordinateur } from './equipe-assemblee';

export type Place = { folderPath: string } | { serverAddress: string };

export const imprime = async (o: Ordinateur, password?: string): Promise<TeamSheetDraft> => {
  const feuille = await o.call('team.sheetPrepare', password === undefined ? {} : { password });
  await o.call('team.sheetConfirm', { mark: feuille.mark });
  await o.echange();
  return feuille;
};
export const revient = async (feuille: TeamSheetDraft, nom = 'Neuf', deja?: Ordinateur, ou: Place = { folderPath: dossier }): Promise<Ordinateur> => {
  const neuf = deja ?? (await ordinateur(nom));
  await neuf.call('team.sheetUse', { passphrase: feuille.words.join(' '), deviceLabel: `Poste ${nom}`, ...ou });
  return neuf;
};
export const retour = async (o: Ordinateur): Promise<TeamRescueView> => {
  const vue = await o.call('team.overview');
  if (vue.kind !== 'rescue') throw new Error(`${o.nom} : ${vue.kind}`);
  return vue;
};
export const etape = async (o: Ordinateur) => {
  const vue = await retour(o);
  return vue.step === 'spent' ? vue.why : vue.step;
};
/** Les ordinateurs perdus sont tous ceux que l'écran propose. */
export const termine = async (o: Ordinateur, anyway = false): Promise<void> => {
  const vue = await retour(o);
  if (vue.step !== 'choose') throw new Error(vue.step);
  await o.call('team.sheetFinish', { lost: vue.devices.map((d) => d.id), anyway });
};
export const feuilleDe = async (vu: Ordinateur, nom = 'Ana') => (await vu.equipe()).members.find((m) => m.name === nom)!.sheet;
export const postes = async (o: Ordinateur, nom = 'Ana') => (await o.equipe()).members.find((m) => m.name === nom)!.devices.map((d) => d.label);
/** Contenus fermés posés dans le dossier partagé. */
export const contenus = (): string[] => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes('entrees')).map((f) => join(f.parentPath, f.name));
