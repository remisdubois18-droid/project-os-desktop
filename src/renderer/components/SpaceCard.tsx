/** Encart du tableau de bord fait de quelques chiffres et de ce qui presse : « Exigences et preuves », « Formations » (D-800, D-802).
 * Le titre ne porte pas de nombre : celui des lignes qui pressent se lisait comme le nombre de réserves ou de formations (D-1513). */
import { MoreRows } from './more-rows';
import { Button, DashboardCard } from './ui';

export interface SpaceCardProps {
  title: string;
  testId: string;
  figures: readonly { key: string; label: string; value: string | number; tone?: 'warning' | 'danger' }[];
  /** Ce qui presse, le plus grave d'abord. */
  lines: readonly { id: string; text: string; danger?: boolean }[];
  empty: string;
  /** Rien n'a encore été saisi : l'encart ne se montre pas (D-1187). */
  nothing?: boolean;
  more: string;
  onOpen: (id: string) => void;
  onMore: () => void;
}

export function SpaceCard({ title, testId, figures, lines, empty, nothing = false, more, onOpen, onMore }: SpaceCardProps) {
  const tone = lines.some((l) => l.danger) ? 'danger' : lines.length > 0 ? 'warning' : undefined;
  return (
    <DashboardCard title={title} tone={tone} testId={testId} empty={nothing}>
      {figures.length > 0 && (
        <dl className="cockpit-figures">
          {figures.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd data-measure={f.key}>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {lines.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <ul className="cockpit-list">
          <MoreRows
            rows={lines}
            max={4}
            what="lignes"
            line={(l) => (
              <li key={`${l.id} ${l.text}`} className={`cockpit-entry ${l.danger ? 'text-danger' : ''}`}>
                <button type="button" className="link-button" onClick={() => onOpen(l.id)}>
                  {l.text}
                </button>
              </li>
            )}
          />
        </ul>
      )}
      <Button size="sm" variant="ghost" onClick={onMore}>
        {more}
      </Button>
    </DashboardCard>
  );
}
