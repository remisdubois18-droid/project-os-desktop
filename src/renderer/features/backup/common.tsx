/** Éléments partagés des écrans de sauvegarde. */
import type { BackupInspection } from '../../../core/contracts/api/backup';
import type { BackupSummary } from '../../../core/backup/format';
import { formatDateTime } from '../../components/ui';

export const BACKUP_FILTERS = [{ name: 'Sauvegarde Project OS', extensions: ['posbackup'] }];

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Ko`;
  return `${(n / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Nom de fichier proposé : « <espace> <AAAA-MM-JJ HHhMM>.<ext> », sans caractère interdit. */
export function defaultBackupName(workspaceName: string, ext = 'posbackup', label = 'sauvegarde'): string {
  const d = new Date();
  const safe = workspaceName.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Espace';
  return `${safe} - ${label} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}h${pad(d.getMinutes())}.${ext}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function SummaryLine({ summary }: { summary: BackupSummary }) {
  return (
    <span>
      {plural(summary.projects, 'projet', 'projets')}, {plural(summary.items, 'objet', 'objets')}, {plural(summary.links, 'lien', 'liens')},{' '}
      {plural(summary.proposals, 'proposition', 'propositions')}, {plural(summary.methods, 'version de méthode', 'versions de méthodes')},{' '}
      {plural(summary.events, 'événement', 'événements')}, {plural(summary.files, 'fichier', 'fichiers')}
    </span>
  );
}

export function InspectionSummary({ info }: { info: BackupInspection }) {
  return (
    <div className="backup-inspection">
      <dl className="backup-facts">
        <dt>Espace</dt>
        <dd>{info.workspace.name}</dd>
        <dt>Sauvegardé le</dt>
        <dd>
          {formatDateTime(info.createdAt)}
          {info.createdBy ? ` par ${info.createdBy.name}` : ' (sauvegarde automatique)'}
        </dd>
        <dt>Version du logiciel</dt>
        <dd>{info.appVersion}</dd>
        <dt>Contenu</dt>
        <dd>
          <SummaryLine summary={info.summary} />
        </dd>
        <dt>Fichier</dt>
        <dd className="backup-path">{info.path}</dd>
      </dl>
      <ul className="backup-checks" aria-label="Contrôles réalisés">
        {info.checks.map((c) => (
          <li key={c}>
            <span aria-hidden="true">✓ </span>
            {c}
          </li>
        ))}
      </ul>
    </div>
  );
}
