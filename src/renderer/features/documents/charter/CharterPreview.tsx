/** Aperçu de la charte (D-690) : une page et une diapositive d'exemple, redessinées à chaque choix. */
import { RUNNING_PAGE, RUNNING_PAGES, type Charter, type CharterZone, type NativePicture } from '../../../../core/contracts/api/documents';
import { charterFooterLine, charterText } from '../../../../core/documents/charter';
import { inkOn } from '../../../../core/documents/ink';

const SAMPLE = { project: 'Refonte du site', code: 'SITE', date: '15/03/2027' };
const shown = (text: string) => charterText(text, SAMPLE).replaceAll(RUNNING_PAGE, '1').replaceAll(RUNNING_PAGES, '4');

export function CharterPreview({ charter: c, logo }: { charter: Charter; logo: NativePicture | null }) {
  const url = logo && `data:${logo.mime};base64,${logo.data}`;
  const colors = { ['--charter-accent' as string]: `#${c.accent}`, ['--charter-second' as string]: `#${c.second}`, ['--charter-ink' as string]: `#${inkOn(c.accent)}`, fontFamily: `"${c.textFont}", sans-serif` };
  const titles = { fontFamily: `"${c.titleFont}", sans-serif` };
  const line = (kind: 'header' | 'footer', z: CharterZone) => (
    <div className="charter-line" data-kind={kind}>
      <span>{c.logoIn === kind && url && <img src={url} alt="" />}{shown(z.left)}</span>
      <span>{shown(z.center)}</span>
      <span>{shown(z.right)}</span>
    </div>
  );
  return (
    <div className="charter-preview" role="img" aria-label="Aperçu de la charte sur une page et une diapositive d’exemple" data-testid="charter-preview">
      <div className="charter-page" style={colors}>
        {line('header', c.header)}
        <p className="charter-title" style={titles}>Point d’avancement</p>
        <p className="charter-heading" style={titles}>Où en est le projet</p>
        <p>La maquette est validée. Les essais commencent lundi avec deux équipes.</p>
        <table aria-label="Étapes d’exemple">
          <thead><tr><th>Étape</th><th>Fin prévue</th><th>État</th></tr></thead>
          <tbody>
            <tr><td>Maquette</td><td>12/03/2027</td><td>Terminée</td></tr>
            <tr><td>Essais</td><td>30/04/2027</td><td>En cours</td></tr>
          </tbody>
        </table>
        {line('footer', c.footer)}
      </div>
      <div className="charter-slide" style={colors}>
        <p className="charter-title" style={titles}>Point d’avancement</p>
        <hr />
        <ul><li>Maquette validée</li><li>Essais à partir de lundi</li></ul>
        <div className="charter-line" data-kind="footer">
          <span>{url && <img src={url} alt="" />}</span>
          <span>{charterText(charterFooterLine(c), SAMPLE)}</span>
          <span>2</span>
        </div>
      </div>
    </div>
  );
}
