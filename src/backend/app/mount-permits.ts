/**
 * Autorisations du poste pour les disques montés sans lettre de lecteur (D233-DISQUE-SANS-LETTRE ; point 14 de D-226, option (c),
 * « en laissant le choix »). Lecture d'ORCH, à confirmer par le propriétaire : l'autorisation vaut « pour ce dossier, sur ce poste » ;
 * elle est tracée et réversible ; une autorisation illisible ne vaut pas autorisation ; elle n'est jamais posée par défaut.
 *
 * - Magasin : le champ `mountPermits` de `settings.json` (`settings.ts`), clé = identifiant d'espace ; jamais dans l'espace.
 * - Clé de l'autorisation = le dossier tel qu'il est : `place`, `path` (dans l'espace, avec des « / »), `dev` et `ino` relevés en
 *   `bigint` et écrits en chiffres décimaux. Un dossier remplacé, même par une autre jonction, change d'identité : le refus revient.
 * - Une autorisation ne lève que le verdict `unletteredMount` : jamais un lien ni `elsewhere` (le contrôle est refait à l'autorisation,
 *   par la **même marche** que celle des modules : `DocumentService.mountCandidate`, `reservedMountCandidate`, jamais une copie ici).
 * - Mémoire des refus récents : celle de la session du backend, jamais écrite sur le disque, 20 au plus par espace, sans doublon par
 *   lieu et chemin, retirée quand le dossier est autorisé.
 * Aucune variable d'environnement n'est lue ici.
 */
import { PosError } from '../../core/contracts/errors';
import type { StationMount, StationMounts } from '../../core/contracts/api/core';
import { PROJECT_FILES_DIR } from '../../core/contracts/project-file';
import { documentServiceOf } from '../modules/documents/service';
import { reservedMountCandidate } from '../modules/projectfile/shared';
import type { MountConsultation, MountKey, MountPlace, MountPort, MountSeenIn } from '../workspace/mount-port';
import type { WorkspaceSession } from '../workspace/session';
import { onShares } from '../workspace/share-run';
import { MOUNT_PERMITS_MAX, type AppSettingsStore, type MountPermit } from './settings';

/** Refus récents gardés par espace (mémoire de la session). */
export const MOUNT_REFUSED_MAX = 20;

const NOT_A_MOUNT = 'Ce dossier n’est pas un disque monté sans lettre de lecteur : il n’y a rien à autoriser. Un lien, ou un dossier qui mène ailleurs, n’est jamais autorisé.';
const NOT_ACKNOWLEDGED = 'Cochez la case pour confirmer que vous avez monté ce disque vous-même.';
const BAD_PATH = 'Ce dossier n’est pas valable : choisissez-le dans la liste des dossiers refusés.';

const DOCUMENTS_PREFIX = 'files/documents/';

/**
 * Chemin dans l'espace bien formé : `projets-partages` pour le partage ; sous `files/documents/` pour les documents, avec des « / »,
 * sans élément vide, `.` ou `..`, sans « \ » ni lettre de lecteur, jamais la racine elle-même.
 */
export function wellFormedMountPath(place: MountPlace, path: string): boolean {
  if (place === 'partage') return path === PROJECT_FILES_DIR;
  if (!path.startsWith(DOCUMENTS_PREFIX)) return false;
  const parts = path.slice(DOCUMENTS_PREFIX.length).split('/');
  return parts.every((part) => part !== '' && part !== '.' && part !== '..' && !/[\\:\u0000]/.test(part));
}

export class MountPermits {
  private readonly refusals = new Map<string, StationMount[]>();

  constructor(
    private readonly settings: AppSettingsStore,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  /** Port rattaché à la base de l'espace `workspaceId` (`BackendApp.attach`) : lit les réglages à chaque appel. */
  portFor(workspaceId: string): MountPort {
    return {
      permitted: (key, seenIn, label, options) => this.permitted(workspaceId, key, seenIn, label, options),
      allowed: (place) => (this.settings.get().mountPermits[workspaceId] ?? []).filter((p) => p.place === place),
    };
  }

  private static same(permit: MountPermit, key: { place: MountPlace; path: string }): boolean {
    return permit.place === key.place && permit.path === key.path;
  }

  /**
   * Une autorisation correspond-elle à ce dossier (lieu, chemin, volume **et** numéro) pour cet espace ? Sinon le refus est noté
   * dans la mémoire des refus récents. Une autorisation d'un autre espace ne vaut pas ici.
   * Consultation sans note (`{ note: false }` ; session 1c, avenant D-234, demande P-9 n° 3 de D234-CHANGEMENT-DOSSIER) : même
   * réponse, mais la mémoire des refus récents n'est pas touchée (rien noté, rien retiré : le dossier consulté peut ne pas être
   * celui qui est en usage sous ce chemin).
   */
  permitted(workspaceId: string, key: MountKey, seenIn: MountSeenIn, label: string, options: MountConsultation = {}): boolean {
    const permits = this.settings.get().mountPermits[workspaceId] ?? [];
    const found = permits.some((p) => MountPermits.same(p, key) && p.dev === key.dev.toString() && p.ino === key.ino.toString());
    if (options.note === false) return found;
    if (found) {
      this.dropRefusal(workspaceId, key);
      return true;
    }
    this.noteRefusal(workspaceId, key, seenIn, label);
    return false;
  }

  private noteRefusal(workspaceId: string, key: { place: MountPlace; path: string }, seenIn: MountSeenIn, label: string): void {
    const kept = (this.refusals.get(workspaceId) ?? []).filter((r) => !(r.place === key.place && r.path === key.path));
    kept.push({ place: key.place, path: key.path, label, at: this.now(), seenIn });
    this.refusals.set(workspaceId, kept.slice(-MOUNT_REFUSED_MAX));
  }

  private dropRefusal(workspaceId: string, key: { place: MountPlace; path: string }): void {
    const list = this.refusals.get(workspaceId);
    if (list) this.refusals.set(workspaceId, list.filter((r) => !(r.place === key.place && r.path === key.path)));
  }

  /** Les deux listes de l'espace : refusés récemment (le plus récent d'abord) et autorisés (le plus récent d'abord). */
  view(workspaceId: string): StationMounts {
    const refused = [...(this.refusals.get(workspaceId) ?? [])].reverse();
    const allowed = [...(this.settings.get().mountPermits[workspaceId] ?? [])]
      .reverse()
      .map((p): StationMount => ({ place: p.place, path: p.path, label: p.label, at: p.allowedAt }));
    return { refused, allowed };
  }

  private writePermits(workspaceId: string, change: (list: MountPermit[]) => MountPermit[]): void {
    this.settings.update((s) => {
      s.mountPermits[workspaceId] = change(s.mountPermits[workspaceId] ?? []).slice(-MOUNT_PERMITS_MAX);
      if (s.mountPermits[workspaceId]!.length === 0) delete s.mountPermits[workspaceId];
    });
  }

  /**
   * Autorise sur ce poste le dossier `path` de l'espace ouvert. Refus `VALIDATION`, rien d'écrit : case non cochée, chemin mal formé,
   * dossier qui n'est pas un disque monté sans lettre (ordinaire, lien, dossier qui mène ailleurs, ou introuvable). L'autorisation
   * est écrite dans `settings.json` (échec : l'erreur est rendue et rien d'autre ne change), puis tracée ; si la trace échoue,
   * l'autorisation est retirée et l'erreur rendue : jamais une autorisation sans trace.
   */
  async allow(session: WorkspaceSession, input: { place: MountPlace; path: string; acknowledged?: boolean | undefined }): Promise<void> {
    if (input.acknowledged !== true) throw new PosError('VALIDATION', NOT_ACKNOWLEDGED, { reason: 'not_acknowledged' });
    if (!wellFormedMountPath(input.place, input.path)) throw new PosError('VALIDATION', BAD_PATH, { reason: 'bad_path' });
    const candidate =
      input.place === 'partage'
        ? await reservedMountCandidate(session.db)
        : await onShares(session, () => documentServiceOf(session).mountCandidate(input.path));
    if (!candidate) throw new PosError('VALIDATION', NOT_A_MOUNT, { reason: 'not_a_mount' });
    const workspaceId = session.info.id;
    const previous = this.settings.get().mountPermits[workspaceId] ?? [];
    const entry: MountPermit = {
      place: input.place,
      path: input.path,
      dev: candidate.dev.toString(),
      ino: candidate.ino.toString(),
      allowedAt: this.now(),
      label: candidate.label,
    };
    this.writePermits(workspaceId, (list) => [...list.filter((p) => !MountPermits.same(p, input)), entry]);
    try {
      this.trace(session, 'workspace.mount_allowed', input, `Disque monté sans lettre autorisé sur ce poste : ${candidate.label}`);
    } catch (e) {
      this.writePermits(workspaceId, () => previous); // jamais une autorisation sans trace
      throw e;
    }
    this.dropRefusal(workspaceId, input);
  }

  /** Retire toute autorisation de ce dossier pour l'espace ouvert et le trace (s'il y en avait une). Chemin mal formé : refus `VALIDATION`, comme `allow`. Trace impossible : rétabli, erreur rendue. */
  forget(session: WorkspaceSession, input: { place: MountPlace; path: string }): void {
    if (!wellFormedMountPath(input.place, input.path)) throw new PosError('VALIDATION', BAD_PATH, { reason: 'bad_path' });
    const workspaceId = session.info.id;
    const previous = this.settings.get().mountPermits[workspaceId] ?? [];
    const removed = previous.filter((p) => MountPermits.same(p, input));
    if (removed.length === 0) return;
    this.writePermits(workspaceId, (list) => list.filter((p) => !MountPermits.same(p, input)));
    try {
      this.trace(session, 'workspace.mount_forgotten', input, `Autorisation d’un disque monté sans lettre retirée sur ce poste : ${removed[removed.length - 1]!.label}`);
    } catch (e) {
      this.writePermits(workspaceId, () => previous);
      throw e;
    }
  }

  /**
   * Trace dans l'historique de l'espace ouvert (`entityKind: 'workspace'`), propre au poste (préfixe `workspace.`, jamais dans la
   * concordance). `data` : lieu, chemin **dans l'espace** (jamais le chemin absolu) et résumé écrit sans identifiant ; le chemin
   * n'est jamais affiché. Auteur : le profil du poste (`session.actor`).
   */
  private trace(session: WorkspaceSession, action: string, input: { place: MountPlace; path: string }, summary: string): void {
    session.tx(() =>
      session.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: session.info.id,
        action,
        data: { place: input.place, path: input.path, summary },
      }),
    );
  }
}
