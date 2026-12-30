/**
 * Aide › « Licences » (EFC-13, audit du 21/12/2026 ; D-1252) : la licence de Project OS, puis les composants tiers livrés avec leur version et leur licence, où
 * trouver leurs codes sources, et le texte de chaque licence. Tout vient de fichiers écrits à la construction ; aucun réseau.
 */
import type { ShippedComponent } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MoreHelp } from '../../components/MoreHelp';
import { ErrorBanner, Spinner } from '../../components/ui';
import { plural } from '../../components/text';

/** Version lisible : une empreinte de révision est raccourcie ; un modèle sans numéro est nommé par l'empreinte du fichier. */
const shortVersion = (v: string): string => (/^[0-9a-f]{40}$/.test(v) ? `révision ${v.slice(0, 9)}` : v.replace(/^sha256-/, 'sans numéro, empreinte '));

function ComponentsTable({ caption, components, roles }: { caption: string; components: readonly ShippedComponent[]; roles: boolean }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th>Nom</th>
            <th>Version</th>
            <th>Licence</th>
            {roles && <th>À quoi il sert</th>}
          </tr>
        </thead>
        <tbody>
          {components.map((c) => (
            <tr key={`${c.name}@${c.version}`}>
              <td>{c.name}</td>
              <td>{shortVersion(c.version)}</td>
              <td>{c.license}</td>
              {roles && (
                <td>
                  {c.role}
                  {c.parts > 0 && ` Réunit ${plural(c.parts, 'autre composant', 'autres composants')}.`}
                  {c.note && ` ${c.note}`}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FreeSoftwareHelp() {
  const components = useQuery(() => call('app.components'), [], () => false);
  if (components.error) return <ErrorBanner error={components.error} />;
  const data = components.data;
  if (components.loading) return <Spinner />;
  if (!data) return <p className="muted">Les licences sont écrites à la construction de l’application : elles ne sont pas disponibles ici.</p>;
  const main = data.components.filter((c) => c.role !== null);
  const libraries = data.components.filter((c) => c.role === null);
  return (
    <section className="help-logiciels-libres" data-testid="help-logiciels-libres">
      <h2>Project OS</h2>
      <p>Tous droits réservés. Project OS n’est pas un logiciel libre : le copier, le modifier ou le redistribuer demande l’accord écrit de son propriétaire.</p>
      <MoreHelp label="Licence de Project OS">
        <pre className="help-licences" tabIndex={0} aria-label="Licence de Project OS">
          {data.licence}
        </pre>
      </MoreHelp>
      <h2>Logiciels libres</h2>
      <p>
        Project OS est livré avec des logiciels libres, chacun sous sa propre licence. Les mêmes informations sont dans le dossier « resources » de l’application :
        LICENCE-PROJECT-OS.txt, LOGICIELS-LIBRES.txt, THIRD_PARTY_NOTICES.txt et composants.cdx.json.
      </p>
      <ComponentsTable caption="Logiciels livrés avec Project OS" components={main} roles />
      <MoreHelp label={`Voir les ${libraries.length} bibliothèques de l’application`}>
        <ComponentsTable caption="Bibliothèques de l’application" components={libraries} roles={false} />
      </MoreHelp>
      <MoreHelp label="Codes sources et droits accordés">
        <pre className="help-licences" tabIndex={0} aria-label="Codes sources et droits accordés">
          {data.freeSoftware}
        </pre>
      </MoreHelp>
      <MoreHelp label="Textes complets des licences">
        <pre className="help-licences" tabIndex={0} aria-label="Textes complets des licences">
          {data.notices}
        </pre>
      </MoreHelp>
    </section>
  );
}
