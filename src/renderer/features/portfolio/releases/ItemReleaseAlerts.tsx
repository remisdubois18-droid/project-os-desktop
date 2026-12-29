/** Dans la fiche d'une mise en production : la période interdite ou l'autre projet qu'elle rencontre (D-1064). Muet s'il n'y a rien à dire. */
import type { ReleaseAlerts } from '../../../../core/contracts/api/portfolio-releases';
import { toIsoDate } from '../../../../core/domain/dates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Sign } from '../../../components/icons';
import { clashText, freezeWhen, moreClashesText, releaseName } from './release-text';
import './releases.css';

export const alertTexts = (a: ReleaseAlerts): string[] => [
  ...a.freezes.map((f) => `Période interdite : « ${f.title} », ${freezeWhen(f)}${f.reason ? ` (${f.reason})` : ''}.`),
  ...a.clashes.map((c) => `${clashText(releaseName(c), c.hours)}.`),
  ...moreClashesText(a.moreClashes).map((t) => `${t}.`),
];

export function ItemReleaseAlerts({ projectId, itemId }: { projectId: string; itemId: string }) {
  const today = toIsoDate(new Date());
  // Compare tous les projets : une fiche s'enregistre champ par champ, une relecture par seconde suffit.
  const q = useQuery(() => call('portfolio.releaseAlerts', { projectId, itemId, today }), [projectId, itemId, today], undefined, { everyMs: 1000 });
  const texts = q.data ? alertTexts(q.data) : [];
  if (texts.length === 0) return null;
  return (
    <ul className="release-warnings release-alerts" role="note" aria-label="Mise en production à vérifier" data-testid="item-release-alerts">
      {texts.map((t) => (
        <li key={t}>
          <Sign kind="warning" /> <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}
