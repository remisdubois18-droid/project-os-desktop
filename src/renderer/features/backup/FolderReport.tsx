/** Ce qu'une sauvegarde a pris des dossiers de projet (D-485), projet par projet, et les sauvegardes retenues pour leurs fichiers. */
import { TRASHED_PIECE, type ScheduleView } from '../../../core/contracts/api/backup';
import type { ProjectFolderBackupReport } from '../../../core/contracts/project-folder';
import { formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';

/** Noms montrés au plus ; les autres sont comptés. */
const NAMES_SHOWN = 5;
const namesOf = (names: readonly string[]) => `${names.slice(0, NAMES_SHOWN).join(', ')}${names.length > NAMES_SHOWN ? ` et ${plural(names.length - NAMES_SHOWN, 'autre', 'autres')}` : ''}`;

/** Ce que la sauvegarde ne prend pas dans un dossier de projet : dit à chaque fois, pour que personne ne compte dessus. */
export const OTHER_FILES_NOTE =
  'Les autres fichiers que vous avez posés vous-même dans un dossier de projet n’y sont pas : ajoutez-les au projet, ou copiez-les ailleurs. Le texte des comptes rendus est sauvegardé, mais pas leurs fichiers Word du dossier « Comptes rendus ».';

/** Une phrase par projet qui a son dossier, puis une pour tous les autres. `others` : projets rangés dans l'Espace de travail. */
export function FolderReport({ folders, others }: { folders: readonly ProjectFolderBackupReport[]; others: number }) {
  if (folders.length === 0) return null;
  const wrong = folders.flatMap((f) => [
    ...(f.taken ? [] : [`${f.name} : les fichiers de son dossier ne sont pas dans cette sauvegarde. ${f.message ?? ''}`.trim()]),
    ...(f.missing.length > 0 ? [`${f.name} : ${f.missing.length === 1 ? 'un fichier n’est pas' : 'des fichiers ne sont pas'} dans cette sauvegarde : ${namesOf(f.missing)}.${f.message === null ? '' : ` ${f.message}`} Le reste est sauvegardé.`] : []),
  ]);
  const right = [
    ...folders.filter((f) => f.taken && f.missing.length === 0).map((f) => `${f.name} : les documents et les pièces jointes de son dossier sont sauvegardés.`),
    ...(others > 0 ? [`${others === 1 ? 'L’autre projet est rangé' : `Les ${others} autres projets sont rangés`} dans l’Espace de travail : ${others === 1 ? 'ses' : 'leurs'} fichiers sont sauvegardés.`] : []),
  ];
  return (
    <>
      {wrong.length > 0 && (
        <div className="banner banner-warning" data-testid="backup-folders-missing">
          <ul>
            {wrong.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {right.length > 0 && (
        <ul className="muted small" data-testid="backup-folders-taken">
          {right.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {folders.length > 0 && (
        <p className="muted small" data-testid="backup-folders-others">
          {OTHER_FILES_NOTE}
        </p>
      )}
    </>
  );
}

/** Originaux de pièces jointes abîmés : la sauvegarde s'est faite sans eux (D-500). */
export function DamagedOriginals({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  const one = names.length === 1;
  return (
    <div className="banner banner-warning" data-testid="backup-damaged-originals">
      <p>
        {one ? 'L’original gardé par Project OS est abîmé pour cette pièce jointe' : 'Les originaux gardés par Project OS sont abîmés pour ces pièces jointes'} : {namesOf(names)}. {one ? 'Il n’est' : 'Ils ne sont'} pas dans cette sauvegarde ; le
        reste y est. Pour réparer, ajoutez de nouveau {one ? 'ce fichier au même endroit' : 'ces fichiers aux mêmes endroits'}.
      </p>
    </div>
  );
}

/**
 * Sauvegarde incomplète (D-1032) : ce qui n'y est pas, et quoi faire. `when` : elle vient d'être faite, c'est la dernière programmée, ou elle
 * est relue avant une restauration.
 */
export function LeftOutPieces({ names, when }: { names: readonly string[]; when: 'made' | 'scheduled' | 'read' }) {
  if (names.length === 0) return null;
  const one = names.length === 1;
  const trashOnly = names.every((n) => n.startsWith(TRASHED_PIECE));
  const what = when === 'scheduled' ? 'La dernière sauvegarde programmée est incomplète' : 'Cette sauvegarde est incomplète';
  return (
    <div className="banner banner-warning" data-testid="backup-left-out">
      <p>
        <strong>{what}.</strong> {one ? 'Il y manque une pièce, absente ou modifiée' : `Il y manque ${names.length} pièces, absentes ou modifiées`} sur le disque{when === 'read' ? ' quand elle a été faite' : ''} : {namesOf(names)}. Tout le reste y est.
      </p>
      <p className="small">
        {when === 'read'
          ? `Une sauvegarde plus ancienne ${one ? 'la contient' : 'les contient'} peut-être.`
          : trashOnly
            ? `Dans « Éléments supprimés » du projet, ${one ? 'effacez cette pièce' : 'effacez ces pièces'} pour de bon, ou gardez vos sauvegardes plus anciennes.`
            : `Ouvrez « Fichiers à vérifier », en tête de l’Espace de travail, pour ${one ? 'la remettre' : 'les remettre'}, puis refaites une sauvegarde. Gardez vos sauvegardes plus anciennes jusque-là.`}
      </p>
    </div>
  );
}

/** Sauvegardes programmées gardées en plus du nombre choisi : sans elles, des fichiers n'auraient plus aucune copie. */
export function HeldCopies({ copies }: { copies: NonNullable<ScheduleView['heldCopies']> }) {
  return (
    <div className="banner banner-info backup-rotation-note" data-testid="backup-schedule-held">
      <ul>
        {copies.map((c) => (
          <li key={c.fileName}>
            La sauvegarde du {formatDateTime(c.createdAt)} est gardée en plus.{' '}
            {c.projects
              .map((p) => (p.files === null ? `C’est la dernière qui contient les fichiers du projet « ${p.name} ».` : `C’est la dernière qui contient, pour le projet « ${p.name} » : ${namesOf(p.files)}.`))
              .join(' ')}
            {c.pieces === undefined ? '' : c.pieces === null ? ' C’est la dernière qui contient les pièces conservées.' : ` C’est la dernière qui contient : ${namesOf(c.pieces)}.`}
            <span className="muted small"> {c.fileName}</span>
          </li>
        ))}
      </ul>
      <p className="small">
        {copies.length === 1 ? 'Elle s’effacera comme les autres' : 'Elles s’effaceront comme les autres'} quand une nouvelle sauvegarde aura repris ces fichiers. S’ils ne doivent pas revenir, supprimez{' '}
        {copies.length === 1 ? 'cette sauvegarde' : 'ces sauvegardes'} vous-même.
      </p>
    </div>
  );
}
