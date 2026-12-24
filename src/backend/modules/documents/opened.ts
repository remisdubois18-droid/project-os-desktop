/**
 * « Ouvert par » (D-538) : qui a un document d'un projet partagé ouvert dans Word, Excel ou LibreOffice, en ce moment. Rien n'est écrit dans la base et
 * personne n'est empêché d'ouvrir : c'est un avis, pas un verrou.
 *
 * Deux sources. Ce que cet ordinateur vient d'ouvrir part avec le signe de présence (D-540), tant que le logiciel garde son fichier de verrou à côté du
 * document. Et, dans un dossier tenu à plusieurs, ce même fichier de verrou se lit directement : il nomme aussi une personne qui n'a pas Project OS.
 * Un logiciel qui ne pose pas de fichier de verrou (bloc-notes, lecteur de PDF) ne se voit pas.
 */
import type { OpenedDocument } from '../../../core/contracts/api/documents-open';
import { inBackground } from '../../shared/call-place';
import { projectFoldersOf } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import { teamOfProject } from '../../workspace/shared-projects';
import { teamPresenceOf } from '../team/life/presence';
import { documentsOnShares } from './on-shares';

/** Durées ; les essais les raccourcissent. */
export const OPENED_TIMES = {
  lookMs: 15_000,
  /** Le temps, pour le logiciel, de démarrer et de poser son fichier de verrou. */
  startMs: 90_000,
};

interface Tracked {
  projectId: string;
  since: string;
  /** Fin de l'attente du premier verrou ; `null` : il a été vu. */
  until: number | null;
}

class OpenedDocuments {
  private readonly mine = new Map<string, Tracked>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly s: WorkspaceSession) {}

  /** Avant de confier un document au logiciel du poste. S'il y est déjà ouvert, par qui que ce soit, il ne l'est pas d'ici. */
  async opening(projectId: string, documentId: string): Promise<void> {
    if (this.mine.has(documentId) || teamOfProject(this.s.db, projectId) === null) return;
    if (await this.isOpen(documentId).catch(() => true)) return;
    this.mine.set(documentId, { projectId, since: new Date().toISOString(), until: Date.now() + OPENED_TIMES.startMs });
    this.plan();
  }

  async list(projectId: string): Promise<OpenedDocument[]> {
    const found = new Map<string, OpenedDocument>();
    const add = (documentId: string, name: string | null, where: OpenedDocument['where']) => {
      const one = found.get(documentId) ?? { documentId, names: [], where };
      if (name !== null && !one.names.includes(name)) one.names.push(name);
      if (where === 'program') one.where = where;
      found.set(documentId, one);
    };
    for (const o of teamPresenceOf(this.s).openedBy(projectId)) {
      if (o.kind === 'document') add(o.itemId, o.name, 'program');
      else if (o.editing) add(o.itemId, o.name, 'here');
    }
    for (const { documentId, by } of (await projectFoldersOf(this.s.db)?.openedIn(projectId)) ?? []) {
      // Un seul logiciel tient le fichier : la personne est déjà nommée par son signe, ou c'est celle d'ici.
      if (found.get(documentId)?.where !== 'program' && this.mine.get(documentId)?.until !== null) add(documentId, by, 'program');
    }
    return [...found.values()];
  }

  private async isOpen(documentId: string): Promise<boolean> {
    return documentsOnShares(this.s).isOpenInProgram(documentId);
  }

  private plan(): void {
    if (this.timer !== null || this.s.isClosed || this.mine.size === 0) return;
    this.timer = inBackground(() => setTimeout(() => void this.look(), OPENED_TIMES.lookMs));
    this.timer.unref();
  }

  private async look(): Promise<void> {
    for (const [documentId, tracked] of [...this.mine]) {
      if (this.s.isClosed) return;
      // Dossier qui ne répond pas, base occupée : l'état d'avant tient jusqu'au passage suivant.
      const open = this.s.inBatch ? null : await this.isOpen(documentId).catch(() => null);
      if (open === true) tracked.until = null;
      else if (open === false && (tracked.until === null || Date.now() > tracked.until)) this.mine.delete(documentId);
    }
    this.timer = null;
    if (this.s.isClosed) return;
    teamPresenceOf(this.s).setOpened(
      'documents',
      [...this.mine].filter(([, t]) => t.until === null).map(([itemId, { projectId, since }]) => ({ projectId, itemId, kind: 'document', editing: true, since })),
    );
    this.plan();
  }
}

export const openedDocumentsOf = (s: WorkspaceSession): OpenedDocuments => s.service('documents-opened', (session) => new OpenedDocuments(session));
