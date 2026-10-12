"""Own synthetic ODB corpus generator. Test-only; never packaged or invoked by the reader.

Executed by confinedWitness with MODE and ENGINE constants set by the test.
All SQL statements are explicit fixture construction, not a SQL parser.
"""
from pathlib import Path
import base64
import shutil
sys.path.append('/usr/lib/python3/dist-packages')
import uno
from com.sun.star.beans import PropertyValue
from com.sun.star.document.MacroExecMode import NEVER_EXECUTE
from com.sun.star.document.UpdateDocMode import NO_UPDATE

def props(**values):
    return tuple(PropertyValue(Name=k, Value=v) for k, v in values.items())

process = subprocess.Popen([
    '/usr/lib/libreoffice/program/oosplash', '--headless', '--nologo', '--nodefault', '--norestore',
    '-env:UserInstallation=file:///work/profile',
    '--accept=pipe,name=odb_test_generator;urp;StarOffice.ComponentContext',
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
document = connection = desktop = None
try:
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
    for _ in range(100):
        try:
            context = resolver.resolve('uno:pipe,name=odb_test_generator;urp;StarOffice.ComponentContext')
            break
        except Exception:
            assert process.poll() is None, 'Office stopped'
            time.sleep(.05)
    else:
        raise AssertionError('No UNO service')
    manager = context.ServiceManager
    desktop = manager.createInstanceWithContext('com.sun.star.frame.Desktop', context)
    if MODE == 'types':
        ds = manager.createInstanceWithContext('com.sun.star.sdb.DataSource', context)
        ds.URL = 'sdbc:embedded:' + ENGINE
        document = ds.DatabaseDocument
        document.storeAsURL('file:///work/generated.odb', props(Overwrite=True))
        connection = ds.getConnection('', '')
        statement = connection.createStatement()
        binary = 'BLOB' if ENGINE == 'firebird' else 'LONGVARBINARY'
        statement.execute('CREATE TABLE "TYPES" ("ID" INTEGER PRIMARY KEY, "TITLE" VARCHAR(100), "BIG" BIGINT, "PRECISE" DECIMAL(18,8), "SPACES" VARCHAR(20), "EMPTY" VARCHAR(20), "ABSENT" VARCHAR(20), "MOMENT" TIMESTAMP, "OPAQUE" ' + binary + ')')
        statement.execute("INSERT INTO \"TYPES\" VALUES(1,'Fictive échantillon',9007199254740993,1234567890.12345678,'  ','',NULL,'2026-10-12 13:14:15.1234',NULL)")
        statement.execute('CREATE VIEW "UNSELECTABLE_VIEW" AS SELECT "ID" FROM "TYPES"')
        if ENGINE == 'firebird':
            statement.execute('ALTER TABLE "TYPES" ADD "COMPUTED" COMPUTED BY ("ID" + 1)')
    elif MODE == 'linked-hsqldb':
        shutil.copyfile('/input/source.odb', '/work/generated.odb')
        document = desktop.loadComponentFromURL('file:///work/generated.odb', '_blank', 0, props(Hidden=True, MacroExecutionMode=NEVER_EXECUTE, UpdateDocMode=NO_UPDATE))
        connection = document.DataSource.getConnection('', '')
        statement = connection.createStatement()
        statement.execute('CREATE TEXT TABLE "LINKED" ("VALUE" VARCHAR(100))')
    else:
        raise AssertionError('Unknown fixture operation')
    connection.commit()
    document.store()
    connection.close()
    connection = None
    document.store()
    document.close(True)
    document = None
    Path('/work/result.json').write_text(base64.b64encode(Path('/work/generated.odb').read_bytes()).decode('ascii'))
finally:
    if connection is not None:
        connection.close()
    if document is not None:
        document.close(True)
    if desktop is not None:
        desktop.terminate()
    process.wait()
