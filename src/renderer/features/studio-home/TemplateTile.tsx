/** Un modèle dans la vitrine (D-757) : le dessin de sa sorte, son nom, ses gestes. Le dessin ne montre pas le contenu. */
import type { ReactNode } from 'react';
import { formatDayOf } from '../../components/dates';
import { MenuIcon, Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { TEMPLATE_KINDS, type TemplateKind, type TemplateRow } from './catalog';

/** Sortes qui se présentent en largeur. */
const WIDE: ReadonlySet<TemplateKind> = new Set(['pptx', 'xlsx', 'project', 'diagram', 'report']);

export function TemplateTile({ row: r, inTeam, marks, entries, onOpen }: { row: TemplateRow; inTeam: boolean; marks: ReactNode; entries: MenuEntry[]; onOpen: () => void }) {
  return (
    <li data-template={r.title}>
      <button type="button" className="studio-home-tile" disabled={r.archived} onClick={onOpen}>
        <span className="studio-home-sheet" data-wide={WIDE.has(r.kind) || undefined} aria-hidden="true">
          <span>
            <MenuIcon entryKey={`creer:${r.kind}`} />
            <i />
            <i />
            <i />
          </span>
        </span>
        <span className="studio-home-title">{r.title}</span>
        <span className="small muted">
          {[TEMPLATE_KINDS[r.kind], r.detail, formatDayOf(r.at), inTeam && r.by].filter(Boolean).join(' · ')}
        </span>
        <span className="studio-home-marks">{marks}</span>
      </button>
      <MenuButton size="sm" bare floating label={<Sign kind="more" />} ariaLabel={`Actions pour ${r.title}`} entries={entries} />
    </li>
  );
}
