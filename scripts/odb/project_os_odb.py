"""Closed ODB bridge. Run only in the mandatory, qualified bwrap profile.

Uses the locally installed LibreOffice UNO API. No third-party runtime is bundled.
This bridge owns its UNO service, not the application's process runner/timeout.
"""
import json
import math
import os
import resource
import stat
import subprocess
import sys
import time

resource.setrlimit(resource.RLIMIT_AS, (4 * 1024**3, 4 * 1024**3))
resource.setrlimit(resource.RLIMIT_CPU, (20, 20))
resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024**2, 64 * 1024**2))
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))

MAX_OUTPUT = 64 * 1024**2
MAX_ROWS = 5000
MAX_COLUMNS = 500
MAX_CELL = 1_048_576
SOURCE = '/input/source.odb'
OUTPUT = '/work/result.json'
TYPE_NAMES = {1: 'CHAR', 12: 'VARCHAR', -1: 'LONGVARCHAR', -6: 'TINYINT', 5: 'SMALLINT',
              4: 'INTEGER', -5: 'BIGINT', 2: 'NUMERIC', 3: 'DECIMAL', 7: 'REAL',
              6: 'FLOAT', 8: 'DOUBLE', 16: 'BOOLEAN', -7: 'BIT', 91: 'DATE', 93: 'TIMESTAMP'}
KINDS = {name: ('text' if code in (1, 12, -1) else 'integer' if code in (-6, 5, 4, -5)
         else 'decimal' if code in (2, 3) else 'float' if code in (7, 6, 8)
         else 'boolean' if code in (16, -7) else 'local-datetime') for code, name in TYPE_NAMES.items()}


class Refusal(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def refuse(code, message):
    raise Refusal(code, message)


def emit(value):
    fd = os.open(OUTPUT, os.O_WRONLY | os.O_NOFOLLOW)
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise RuntimeError('Output is not a regular file')
        os.ftruncate(fd, 0)
        total = 0
        with os.fdopen(fd, 'wb', closefd=False) as stream:
            for part in json.JSONEncoder(ensure_ascii=False, allow_nan=False, separators=(',', ':')).iterencode(value):
                data = part.encode('utf-8', errors='strict')
                total += len(data)
                if total > MAX_OUTPUT:
                    refuse('LIMIT_EXCEEDED', 'Le résultat ODB dépasse 64 Mio. Rien n’est importé.')
                stream.write(data)
    finally:
        os.close(fd)


def unique_object(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError('Duplicate request key')
        out[key] = value
    return out


def request():
    if sys.argv[1:] != ['/input/request.json', OUTPUT]:
        raise ValueError('Fixed bridge paths required')
    with open('/input/request.json', 'rb') as stream:
        raw = stream.read(16_385)
    if len(raw) > 16_384:
        raise ValueError('Request too large')
    r = json.loads(raw.decode('utf-8', errors='strict'), object_pairs_hook=unique_object)
    if not isinstance(r, dict) or set(r) != {'protocol', 'operation', 'engine', 'table', 'excluded'}:
        raise ValueError('Closed request required')
    if type(r['protocol']) is not int or r['protocol'] != 1 or r['operation'] not in ('probe', 'tables', 'export-table') or r['engine'] not in ('hsqldb', 'firebird'):
        raise ValueError('Invalid operation')
    if not isinstance(r['excluded'], list) or len(r['excluded']) > MAX_COLUMNS or any(type(x) is not int or x < 0 or x >= MAX_COLUMNS for x in r['excluded']) or len(set(r['excluded'])) != len(r['excluded']):
        raise ValueError('Invalid exclusions')
    if r['operation'] == 'export-table':
        if not isinstance(r['table'], str) or not 1 <= len(r['table']) <= 200:
            raise ValueError('Invalid table')
    elif r['table'] is not None or r['excluded']:
        raise ValueError('Unexpected table/exclusions')
    if os.stat(SOURCE).st_size > 10 * 1024**2:
        refuse('LIMIT_EXCEEDED', 'La source ODB dépasse 10 Mio.')
    return r


def quoted(name):
    if not isinstance(name, str) or not 1 <= len(name) <= 200 or '\0' in name:
        refuse('LIMIT_EXCEEDED', 'Un nom de table ou de colonne ODB dépasse les limites.')
    return '"' + name.replace('"', '""') + '"'


def query(connection, sql):
    statement = connection.createStatement()
    statement.setPropertyValue('MaxRows', MAX_ROWS + 1)
    return statement, statement.executeQuery(sql)


def catalog_rows(connection, sql, width):
    statement, rows = query(connection, sql)
    result = []
    try:
        while rows.next():
            if len(result) >= MAX_ROWS:
                refuse('LIMIT_EXCEEDED', 'Le catalogue ODB dépasse les limites.')
            result.append([rows.getString(i + 1) for i in range(width)])
        return result
    finally:
        rows.close()
        statement.close()


def table_list(connection, engine):
    computed = set()
    if engine == 'firebird':
        relations = catalog_rows(connection,
            'SELECT RDB$RELATION_NAME, RDB$EXTERNAL_FILE FROM RDB$RELATIONS WHERE RDB$EXTERNAL_FILE IS NOT NULL', 2)
        if relations:
            refuse('EXTERNAL_TABLE', 'Cette base ODB contient une table externe. Aucun lien n’est ouvert.')
        for table, column in catalog_rows(connection,
            'SELECT RF.RDB$RELATION_NAME, RF.RDB$FIELD_NAME FROM RDB$RELATION_FIELDS RF JOIN RDB$FIELDS F ON F.RDB$FIELD_NAME = RF.RDB$FIELD_SOURCE WHERE F.RDB$COMPUTED_BLR IS NOT NULL', 2):
            computed.add((table.rstrip(), column.rstrip()))
    else:
        for table, table_type, storage in catalog_rows(connection,
            "SELECT TABLE_NAME, TABLE_TYPE, HSQLDB_TYPE FROM INFORMATION_SCHEMA.SYSTEM_TABLES WHERE TABLE_SCHEM = 'PUBLIC'", 3):
            if table_type != 'VIEW' and storage.upper() not in ('MEMORY', 'CACHED'):
                refuse('EXTERNAL_TABLE', 'Cette base ODB contient une table externe ou non qualifiée. Aucun lien n’est ouvert.')
    metadata = connection.getMetaData()
    rows = metadata.getTables(None, '%', '%', ('TABLE', 'VIEW'))
    tables = []
    try:
        while rows.next():
            schema, name, kind = rows.getString(2), rows.getString(3), rows.getString(4)
            if name.startswith('RDB$') or name.startswith('MON$') or schema == 'INFORMATION_SCHEMA':
                continue
            if schema not in ('', 'PUBLIC'):
                refuse('UNSUPPORTED_COLUMN', 'Le schéma de cette base ODB n’est pas qualifié pour ce lecteur.')
            quoted(name)
            if any(t['name'] == name for t in tables) or len(tables) >= MAX_COLUMNS:
                refuse('LIMIT_EXCEEDED', 'Le catalogue ODB contient trop de tables ou des noms ambigus.')
            if kind not in ('TABLE', 'VIEW'):
                refuse('EXTERNAL_TABLE', 'Cette base ODB contient une table non qualifiée.')
            tables.append({'name': name, 'kind': 'local' if kind == 'TABLE' else 'view', 'selectable': kind == 'TABLE'})
    finally:
        rows.close()
    return sorted(tables, key=lambda x: x['name']), computed


def columns_for(connection, table, computed):
    columns = []
    table_object = connection.getTables().getByName(table)
    collection = table_object.getColumns()
    for index, name in enumerate(collection.getElementNames()):
        if index >= MAX_COLUMNS:
            refuse('LIMIT_EXCEEDED', 'Cette table ODB dépasse 500 colonnes.')
        quoted(name)
        column = collection.getByName(name)
        sql_type = int(column.getPropertyValue('Type'))
        calculated = (table, name) in computed
        column_type = TYPE_NAMES.get(sql_type, 'SDBC_' + str(sql_type))
        precision = int(column.getPropertyValue('Precision'))
        scale = int(column.getPropertyValue('Scale'))
        supported = sql_type in TYPE_NAMES and not calculated
        # The shared protocol represents at most 38 exact decimal digits.
        if sql_type in (2, 3) and not (0 <= precision <= 38 and 0 <= scale <= 38):
            column_type, supported = 'DECIMAL_OUT_OF_RANGE', False
        result = {'index': index, 'name': name, 'dataType': column_type,
                  'nullable': int(column.getPropertyValue('IsNullable')) != 0,
                  'calculated': calculated, 'hyperlink': False, 'supported': supported}
        if sql_type in (2, 3) and supported:
            result.update(precision=precision, scale=scale)
        columns.append(result)
    if not columns:
        refuse('CORRUPT_SOURCE', 'La table ODB ne possède aucune colonne lisible.')
    return columns


def cell_value(rows, offset, column):
    kind = KINDS[column['dataType']]
    value = rows.getString(offset)
    if rows.wasNull():
        if not column['nullable']:
            refuse('PROTOCOL_INVALID', 'La base ODB contient une valeur NULL incohérente avec son schéma.')
        return None
    if kind == 'boolean':
        value = 'true' if rows.getBoolean(offset) else 'false'
    elif column['dataType'] in ('DATE', 'TIMESTAMP'):
        date = rows.getDate(offset) if column['dataType'] == 'DATE' else rows.getTimestamp(offset)
        value = f'{date.Year:04d}-{date.Month:02d}-{date.Day:02d}T'
        if column['dataType'] == 'DATE':
            value += '00:00:00'
        else:
            value += f'{date.Hours:02d}:{date.Minutes:02d}:{date.Seconds:02d}'
            if date.NanoSeconds:
                value += '.' + f'{date.NanoSeconds:09d}'.rstrip('0')
    elif kind == 'float' and not math.isfinite(float(value)):
        refuse('UNSUPPORTED_COLUMN', 'Une valeur numérique ODB n’est pas finie.')
    if len(value) > MAX_CELL:
        refuse('LIMIT_EXCEEDED', 'Une cellule ODB dépasse la limite de lecture.')
    return {'kind': kind, 'value': value}


def read_rows(connection, table, columns, excluded):
    if any(i >= len(columns) for i in excluded):
        refuse('PROTOCOL_INVALID', 'Les exclusions ODB ne correspondent pas aux colonnes.')
    selected = [c for c in columns if c['supported'] and c['index'] not in excluded]
    # A constant preserves the row count even when every column is explicitly excluded.
    projection = ','.join(quoted(c['name']) for c in selected) if selected else '1'
    statement, cursor = query(connection, 'SELECT ' + projection + ' FROM ' + quoted(table))
    result, size = [], 0
    try:
        while cursor.next():
            if len(result) >= MAX_ROWS:
                refuse('LIMIT_EXCEEDED', 'La table ODB dépasse 5 000 lignes. Rien n’est importé.')
            cells, offset = [], 1
            for c in columns:
                if c['index'] in excluded:
                    cell = {'kind': 'excluded', 'value': ''}
                elif not c['supported']:
                    cell = {'kind': 'unsupported', 'value': ''}
                else:
                    cell = cell_value(cursor, offset, c)
                    offset += 1
                size += len(json.dumps(cell, ensure_ascii=False).encode('utf-8')) + 2
                if size > MAX_OUTPUT - 1024 * 1024:
                    refuse('LIMIT_EXCEEDED', 'Le résultat ODB dépasse la limite de lecture.')
                cells.append(cell)
            result.append({'index': len(result), 'cells': cells})
        return result
    finally:
        cursor.close()
        statement.close()


def main(r):
    sys.path.append('/usr/lib/python3/dist-packages')
    import uno
    from com.sun.star.beans import PropertyValue
    from com.sun.star.document.MacroExecMode import NEVER_EXECUTE
    from com.sun.star.document.UpdateDocMode import NO_UPDATE

    def props(**values):
        return tuple(PropertyValue(Name=k, Value=v) for k, v in values.items())

    office = subprocess.Popen([
        '/usr/lib/libreoffice/program/oosplash', '--headless', '--nologo', '--nodefault', '--norestore',
        '-env:UserInstallation=file:///work/profile',
        '--accept=pipe,name=project_os_odb;urp;StarOffice.ComponentContext',
    ], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    desktop = document = connection = None
    try:
        local = uno.getComponentContext()
        resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
        context = None
        for _ in range(100):
            try:
                context = resolver.resolve('uno:pipe,name=project_os_odb;urp;StarOffice.ComponentContext')
                break
            except Exception:
                if office.poll() is not None:
                    refuse('ENGINE_INCOMPLETE', 'LibreOffice Base n’a pas pu démarrer dans le confinement.')
                time.sleep(.05)
        if context is None:
            refuse('ENGINE_INCOMPLETE', 'Le service UNO privé n’a pas pu démarrer.')
        manager = context.ServiceManager
        configuration = manager.createInstanceWithContext('com.sun.star.configuration.ConfigurationProvider', context)
        permitted = configuration.createInstanceWithArguments('com.sun.star.configuration.ConfigurationUpdateAccess', props(nodepath='/org.openoffice.Office.DataAccess/DriverSettings/com.sun.star.sdbcx.comp.hsqldb.Driver/PermittedJavaMethods'))
        if permitted.getElementNames():
            refuse('ENGINE_INCOMPLETE', 'Le moteur HSQLDB autorise des méthodes Java SQL ; cette configuration est refusée.')
        product = configuration.createInstanceWithArguments('com.sun.star.configuration.ConfigurationAccess', props(nodepath='/org.openoffice.Setup/Product'))
        version = str(product.getPropertyValue('ooSetupVersionAboutBox'))
        if not version.startswith('25.2.'):
            refuse('ENGINE_INCOMPLETE', 'Cette version de LibreOffice Base n’est pas qualifiée.')
        desktop = manager.createInstanceWithContext('com.sun.star.frame.Desktop', context)
        document = desktop.loadComponentFromURL('file://' + SOURCE, '_blank', 0, props(Hidden=True, ReadOnly=True, MacroExecutionMode=NEVER_EXECUTE, UpdateDocMode=NO_UPDATE))
        if document is None or document.DataSource.URL != 'sdbc:embedded:' + r['engine']:
            refuse('EXTERNAL_CONNECTION', 'La connexion ODB ne correspond pas au moteur embarqué attendu.')
        connection = document.DataSource.getIsolatedConnection('', '')
        connection.setReadOnly(True)
        if not connection.isReadOnly():
            refuse('READ_ONLY_UNAVAILABLE', 'Le moteur ODB n’a pas accepté la lecture seule.')
        database_version = str(connection.getMetaData().getDatabaseProductVersion())
        tables, computed = table_list(connection, r['engine'])
        out = {'protocol': 1, 'engine': 'libreoffice-' + r['engine'], 'libreOfficeVersion': version,
               'databaseVersion': database_version, 'fileFormat': 'odb-' + r['engine'], 'tables': tables,
               'table': None, 'columns': [], 'rows': [], 'diagnostics': []}
        for table in tables:
            if not table['selectable']:
                out['diagnostics'].append({'code': 'UNSUPPORTED_COLUMN', 'severity': 'warning', 'table': table['name'], 'message': 'Vue non sélectionnable : ses expressions ne sont pas exécutées.'})
        if r['operation'] == 'tables':
            return out
        table = 'PEOPLE' if r['operation'] == 'probe' else r['table']
        if not any(t['name'] == table and t['selectable'] for t in tables):
            refuse('EXTERNAL_TABLE', 'La table demandée n’est pas une table locale sélectionnable.')
        columns = columns_for(connection, table, computed)
        rows = read_rows(connection, table, columns, r['excluded'])
        if r['operation'] == 'probe':
            expected = [
                ['1', 'Élodie fictive', None, '', '123.45', 'true', '2026-10-12T00:00:00'],
                ['2', 'Zoë 测试', 'texte', '', '-7.50', 'false', '2025-02-28T00:00:00'],
            ]
            actual = [[None if c is None else c['value'] for c in row['cells']] for row in rows]
            if actual != expected:
                refuse('ENGINE_INCOMPLETE', 'Le témoin ODB n’a pas conservé ses valeurs attendues.')
            statement = connection.createStatement()
            try:
                statement.execute('INSERT INTO "PEOPLE"("ID") VALUES(999)')
            except Exception as e:
                if not any(marker in str(e).lower() for marker in ('read only mode', 'read-only transaction')):
                    refuse('READ_ONLY_UNAVAILABLE', 'Le témoin ne confirme pas le refus d’écriture ODB.')
            else:
                refuse('READ_ONLY_UNAVAILABLE', 'Le témoin ODB a autorisé une écriture.')
            finally:
                statement.close()
            return {'protocol': 1, 'probe': True, 'engine': r['engine'], 'libreOfficeVersion': version,
                    'databaseVersion': database_version, 'readOnly': True}
        for c in columns:
            if not c['supported']:
                out['diagnostics'].append({'code': 'UNSUPPORTED_COLUMN', 'severity': 'warning', 'table': table,
                    'columnIndex': c['index'], 'message': 'Colonne non représentable : son exclusion explicite est nécessaire.'})
        out.update(table=table, columns=columns, rows=rows)
        return out
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass
        if document is not None:
            try:
                document.close(True)
            except Exception:
                pass
        if desktop is not None:
            try:
                desktop.terminate()
            except Exception:
                pass
        # No competing timeout/kill: the one application runner bounds this wait and all descendants.
        office.wait()


try:
    result = main(request())
    emit(result)
except Refusal as error:
    emit({'protocol': 1, 'error': {'code': error.code, 'message': str(error)}})
    sys.exit(2)
except BaseException:
    # Never return driver messages with file paths, SQL, credentials or partial rows.
    emit({'protocol': 1, 'error': {'code': 'CORRUPT_SOURCE', 'message': 'La base ODB est illisible ou contient une construction non prise en charge. Rien n’est importé.'}})
    sys.exit(2)
