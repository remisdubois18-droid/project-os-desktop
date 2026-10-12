"""Test-only positive and negative controls. Never installed as an ODB bridge."""
from pathlib import Path
sys.path.append('/usr/lib/python3/dist-packages')
import uno
from com.sun.star.beans import PropertyValue
from com.sun.star.document.MacroExecMode import NEVER_EXECUTE, ALWAYS_EXECUTE_NO_WARN
from com.sun.star.document.UpdateDocMode import NO_UPDATE

def props(**values):
    return tuple(PropertyValue(Name=k, Value=v) for k, v in values.items())

process = subprocess.Popen([
    '/usr/lib/libreoffice/program/oosplash', '--headless', '--nologo', '--nodefault', '--norestore',
    '-env:UserInstallation=file:///work/profile',
    '--accept=pipe,name=odb_active_witness;urp;StarOffice.ComponentContext',
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
desktop = document = connection = None
try:
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
    for _ in range(100):
        try:
            context = resolver.resolve('uno:pipe,name=odb_active_witness;urp;StarOffice.ComponentContext')
            break
        except Exception:
            assert process.poll() is None
            time.sleep(.05)
    else:
        raise AssertionError('UNO unavailable')
    manager = context.ServiceManager
    provider = manager.createInstanceWithContext('com.sun.star.configuration.ConfigurationProvider', context)
    desktop = manager.createInstanceWithContext('com.sun.star.frame.Desktop', context)
    if KIND == 'java':
        config = provider.createInstanceWithArguments('com.sun.star.configuration.ConfigurationUpdateAccess', props(nodepath='/org.openoffice.Office.DataAccess/DriverSettings/com.sun.star.sdbcx.comp.hsqldb.Driver/PermittedJavaMethods'))
        assert not config.getElementNames()
        if ALLOWED:
            config.insertByName('SyntheticWitness', 'java.lang.System.*')
            config.commitChanges()
    else:
        config = provider.createInstanceWithArguments('com.sun.star.configuration.ConfigurationUpdateAccess', props(nodepath='/org.openoffice.Office.Common/Security/Scripting'))
        config.setPropertyValue('MacroSecurityLevel', 0)
        config.commitChanges()
    document = desktop.loadComponentFromURL('file:///input/source.odb', '_blank', 0,
        props(Hidden=False, ReadOnly=True, MacroExecutionMode=ALWAYS_EXECUTE_NO_WARN if ALLOWED and KIND == 'macro' else NEVER_EXECUTE, UpdateDocMode=NO_UPDATE))
    if KIND == 'java':
        connection = document.DataSource.getIsolatedConnection('', '')
        connection.setReadOnly(True)
        statement = connection.createStatement()
        try:
            rows = statement.executeQuery('CALL "java.lang.System.getProperty"(\'java.version\')')
            assert rows.next()
            value = rows.getString(1)
        except Exception:
            assert not ALLOWED, 'Positive Java method witness failed'
            result = 'java-sql-refused'
        else:
            assert ALLOWED, 'Java SQL method unexpectedly allowed'
            assert value.startswith('21.'), value
            result = 'java-sql-executed'
    else:
        document.notifyDocumentEvent('OnLoad', None, None)
        for _ in range(20):
            if Path('/work/macro-fired').exists():
                break
            time.sleep(.05)
        fired = Path('/work/macro-fired').exists()
        assert fired == ALLOWED, str(fired)
        if fired:
            assert 'ODB-FICTIVE-MACRO' in Path('/work/macro-fired').read_text()
        result = 'macro-executed' if fired else 'macro-event-refused'
    Path('/work/result.json').write_text(result)
finally:
    if connection is not None:
        connection.close()
    if document is not None:
        document.close(True)
    if desktop is not None:
        desktop.terminate()
    process.wait()
