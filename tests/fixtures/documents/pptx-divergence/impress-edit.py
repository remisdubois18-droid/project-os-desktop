"""FMT-PPTX (UC-28) : modification réelle d'une présentation par LibreOffice Impress (UNO), comme une saisie au clavier.

Usage : python3 impress-edit.py <profil> <entrée.pptx> <sortie.pptx> <remplacements.json>
`remplacements.json` : liste de [ancien, nouveau, mode] ; mode « valeur » : seul le texte `ancien` est sélectionné puis
remplacé (les caractères qui l'entourent restent) ; mode « jusqu-fin » : la sélection va de `ancien` jusqu'à la fin du
paragraphe (saisie qui écrase la fin d'une valeur et la suite de la phrase). Cherché dans les formes de texte, les cellules
des tableaux et les notes de l'orateur. Rien n'est fait hors de ces gestes ; l'enregistrement est au format PowerPoint.
Sortie : une ligne JSON {"edited": [...]} ; code 2 si un texte cherché est introuvable.
"""
import json
import os
import subprocess
import sys
import time

import uno
from com.sun.star.beans import PropertyValue


def pv(name, value):
    p = PropertyValue()
    p.Name = name
    p.Value = value
    return p


def u16(text):
    return len(text.encode('utf-16-le')) // 2


def texts_of(shape):
    if shape.ShapeType == 'com.sun.star.drawing.TableShape':
        model = shape.Model
        for r in range(model.Rows.Count):
            for c in range(model.Columns.Count):
                yield model.getCellByPosition(c, r)
    elif shape.supportsService('com.sun.star.drawing.Text'):
        yield shape


def all_texts(doc):
    for i in range(doc.DrawPages.Count):
        page = doc.DrawPages.getByIndex(i)
        for container in (page, page.NotesPage):
            for j in range(container.Count):
                yield from texts_of(container.getByIndex(j))


def main():
    profile, src, dst, spec = sys.argv[1:5]
    edits = json.load(open(spec, encoding='utf-8'))
    pipe = 'fmtpptx%d' % os.getpid()
    proc = subprocess.Popen(['soffice', '-env:UserInstallation=' + uno.systemPathToFileUrl(os.path.abspath(profile)), '--headless', '--invisible', '--norestore', '--nologo', '--nodefault', '--accept=pipe,name=%s;urp;' % pipe], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        local = uno.getComponentContext()
        resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
        ctx = None
        for _ in range(120):
            try:
                ctx = resolver.resolve('uno:pipe,name=%s;urp;StarOffice.ComponentContext' % pipe)
                break
            except Exception:
                time.sleep(0.5)
        if ctx is None:
            raise RuntimeError('LibreOffice ne répond pas')
        desktop = ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)
        doc = desktop.loadComponentFromURL(uno.systemPathToFileUrl(os.path.abspath(src)), '_blank', 0, (pv('Hidden', True),))
        done = []
        for old, new, mode in edits:
            for text in all_texts(doc):
                s = text.getString()
                k = s.find(old)
                if k < 0:
                    continue
                cursor = text.getText().createTextCursor()
                cursor.gotoStart(False)
                cursor.goRight(u16(s[:k]), False)
                if mode == 'jusqu-fin':
                    end = s.find('\n', k)
                    cursor.goRight(u16(s[k:] if end < 0 else s[k:end]), True)
                else:
                    cursor.goRight(u16(old), True)
                cursor.setString(new)
                done.append(old)
                break
        doc.storeToURL(uno.systemPathToFileUrl(os.path.abspath(dst)), (pv('FilterName', 'Impress Office Open XML'),))
        doc.close(True)
        try:
            desktop.terminate()
        except Exception:
            pass
        print(json.dumps({'edited': done}, ensure_ascii=False))
        return 0 if len(done) == len(edits) else 2
    finally:
        try:
            proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == '__main__':
    sys.exit(main())
