/**
 * DOC-N03 (audit du 16/12/2026, D-423) — contrôle de vocabulaire : l'application est utilisée par une personne sur un poste.
 * Aucun texte de `src/renderer` ne parle d'équipe (« en équipe »), d'« autres postes », d'« autre poste » ni de « point de
 * synchronisation ». Les commentaires du code ne comptent pas. Seules exceptions, justifiées une à une ci-dessous : passer un
 * projet ou un fichier à un autre poste (échange par fichier, qui existe toujours), rouvrir l'espace ailleurs, un service
 * sur un autre ordinateur, et les libellés d'écrans ou d'entrées anciennes d'un espace d'équipe (mode retiré, code à retirer
 * avec ARCH-N02). Une exception qui ne sert plus fait échouer l'essai : la liste reste courte et à jour.
 */
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const repo = cheminDe(new URL('../../', import.meta.url));

/** Tournures refusées (sans tenir compte de la casse). */
export const INTERDITS = /en équipe|autres postes|autre poste|point de synchronisation/i;

/** Exceptions : fichier (sous src/renderer) → morceau de la ligne admise → raison. */
const EXCEPTIONS: { fichier: string; ligne: string; raison: string }[] = [
  { fichier: 'components/export-project-messages.ts', ligne: 'Pour le reprendre sur un autre poste', raison: 'échange d’un projet par fichier entre postes' },
  { fichier: 'features/sharing/sharing-messages.ts', ligne: 'seulement sur un autre poste', raison: 'documents restés chez la personne qui a passé le projet par fichier' },
  { fichier: 'features/surveys/FileResponses.tsx', ligne: 'répond depuis un autre poste', raison: 'réponse à un questionnaire par fichier' },
  { fichier: 'features/surveys/messages.ts', ligne: 'Répondre depuis un autre poste', raison: 'réponse à un questionnaire par fichier' },
  { fichier: 'features/vault/EncryptionPanel.tsx', ligne: 'rouvert sur un autre poste', raison: 'rouvrir l’espace sur un nouveau PC (mot de passe)' },
  { fichier: 'features/vault/VaultPanel.tsx', ligne: 'd’un autre poste ou d’une copie', raison: 'reprendre le coffre d’un ancien PC' },
  { fichier: 'shell/LockTakeOver.tsx', ligne: 'Espace ouvert sur un autre poste', raison: 'espace dans un dossier ouvert ailleurs' },
  // FDP-15 (audit du 21/12/2026) : le nom de l'ordinateur n'est plus montré ; « un autre poste » le remplace dans le panneau de reprise.
  { fichier: 'shell/LockTakeOver.tsx', ligne: 'est ouvert sur un autre poste{heldBy(lock)}', raison: 'espace dans un dossier ouvert ailleurs (FDP-15)' },
  { fichier: 'shell/LockTakeOver.tsx', ligne: 'Je confirme que l’autre poste', raison: 'confirmation de la reprise d’un espace ouvert ailleurs (FDP-15)' },
  { fichier: 'shell/NetworkShareNotice.tsx', ligne: 'l’ouvrir sur un autre poste', raison: 'espace dans un dossier réseau' },
  { fichier: 'shell/Welcome.tsx', ligne: 'rouvrir l’espace sur un autre poste', raison: 'rouvrir l’espace sur un nouveau PC (mot de passe)' },
  { fichier: 'features/providers/AdminAssistantPanel.tsx', ligne: 'sur un autre poste', raison: 'réglages d’assistant propres au PC' },
  { fichier: 'features/providers/AssistantConsentChoices.tsx', ligne: 'sur un autre poste, elles sont à régler', raison: 'réglages d’assistant propres au PC' },
  { fichier: 'features/providers/ProviderDialog.tsx', ligne: 'vers un autre poste', raison: 'service d’IA installé sur un autre ordinateur du réseau' },
  { fichier: 'features/connectors/ConnectionForm.tsx', ligne: 'vers un autre poste', raison: 'service installé sur un autre ordinateur du réseau' },
  { fichier: 'features/connectors/SyncPanel.tsx', ligne: 'autre session ou autre poste', raison: 'clé d’une connexion chiffrée pour un autre PC' },
  { fichier: 'features/projects/views/automation-messages.ts', ligne: 'En cours chez un autre poste', raison: 'suite de gestes commencée avant que l’espace soit rouvert sur un autre PC' },
  { fichier: 'features/history/JournalPage.tsx', ligne: "sync_point: 'Point de synchronisation'", raison: 'libellé d’entrées anciennes du Journal (mode équipe retiré)' },
  { fichier: 'features/projects/history-text.ts', ligne: "sync: 'point de synchronisation'", raison: 'libellé d’entrées anciennes de l’historique' },
  { fichier: 'features/projects/history-text.ts', ligne: "sync_point: 'Point de synchronisation'", raison: 'libellé d’entrées anciennes de l’historique' },
  { fichier: 'features/sharing/sharing-messages.ts', ligne: 'TEAM_GESTURES', raison: 'espace d’équipe ancien seulement (mode retiré, ARCH-N02)' },
  { fichier: 'features/meetings/GuestCopyPanel.tsx', ligne: 'depuis le point de synchronisation', raison: 'invitations d’un espace d’équipe ancien (mode retiré, ARCH-N02)' },
  { fichier: 'features/surveys/messages.ts', ligne: 'désigne un autre poste comme poste de l’urne', raison: 'sondage d’un espace d’équipe ancien (ARCH-N02)' },
  { fichier: 'features/surveys/messages.ts', ligne: 'clos depuis un autre poste', raison: 'sondage d’un espace d’équipe ancien (ARCH-N02)' },
  { fichier: 'features/surveys/messages.ts', ligne: 'ou un autre poste l’a ouvert le premier', raison: 'sondage d’un espace d’équipe ancien (ARCH-N02)' },
  { fichier: 'features/surveys/messages.ts', ligne: 'mais un autre poste en est le poste de l’urne', raison: 'sondage d’un espace d’équipe ancien (ARCH-N02)' },
  { fichier: 'features/surveys/messages.ts', ligne: 'En équipe : une réponse saisie sur ce poste', raison: 'affiché seulement pour un poste inscrit à un point (espace d’équipe ancien, ARCH-N02)' },
];

/** Texte sans les commentaires (`/* … *\/` et `// …`), lignes gardées à leur place. */
export function sansCommentaires(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\w\\])\/\/[^\n]*/g, '$1');
}

/** Lignes refusées d'un fichier : `[numéro, texte]`. */
export function lignesRefusees(source: string): [number, string][] {
  return sansCommentaires(source)
    .split('\n')
    .map((l, i) => [i + 1, l] as [number, string])
    .filter(([, l]) => INTERDITS.test(l));
}

const fichiers = fs
  .readdirSync(repo + 'src/renderer', { recursive: true })
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f));

describe('DOC-N03 — vocabulaire d’un poste seul', () => {
  it('le contrôle reconnaît les tournures et ignore les commentaires', () => {
    expect(lignesRefusees("const a = 'partagé en équipe';")).toHaveLength(1);
    expect(lignesRefusees("// en équipe\n/* autres postes */\nconst b = 'ok';")).toEqual([]);
    expect(lignesRefusees("const u = 'https://exemple.org'; const c = 'un autre poste';")).toHaveLength(1);
  });

  it('aucun texte de src/renderer ne parle d’équipe, d’autres postes ou de point de synchronisation (hors exceptions)', () => {
    const utilisees = new Set<number>();
    const refus: string[] = [];
    for (const f of fichiers) {
      for (const [n, l] of lignesRefusees(fs.readFileSync(`${repo}src/renderer/${f}`, 'utf8'))) {
        const i = EXCEPTIONS.findIndex((e) => e.fichier === f && l.includes(e.ligne));
        if (i >= 0) utilisees.add(i);
        else refus.push(`src/renderer/${f}:${n} : ${l.trim().slice(0, 160)}`);
      }
    }
    expect(refus, refus.join('\n')).toEqual([]);
    const inutiles = EXCEPTIONS.filter((_, i) => !utilisees.has(i)).map((e) => `${e.fichier} : ${e.ligne}`);
    expect(inutiles, 'exceptions qui ne servent plus').toEqual([]);
  });
});
