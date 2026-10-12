/**
 * Profil Linux ODB fermé : plan pur, sans I/O ni lancement.
 * Le lecteur vérifie les realpath, types, propriétaires, permissions et empreintes
 * avant chaque appel. Ce type ne remplace pas ces vérifications.
 * Seul runExternal possède les timers, captures et arrêts de processus.
 */
import { posix } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { ExternalProcessOptions } from './external-process';

/**
 * Inventaire unique, partagé avec la découverte. Les destinations ne viennent
 * jamais du document. 176 natifs qualifiés : inventaire v1 SHA256
 * c9b1c347e7b5afe7656407c8f923f9ee6b3cbd77c00c161cd36499b56ceb9de3.
 * Aucun chemin de la machine de recette n'est incorporé.
 */
export const ODB_RUNTIME_SLOTS = Object.freeze([
  Object.freeze({ slot: 'office', target: '/usr/lib/libreoffice', kind: 'directory' } as const),
  Object.freeze({ slot: 'officeShare', target: '/usr/share/libreoffice', kind: 'directory' } as const),
  Object.freeze({ slot: 'officeRegistry', target: '/etc/libreoffice', kind: 'directory' } as const),
  Object.freeze({ slot: 'unoPython', target: '/usr/lib/python3/dist-packages/uno.py', kind: 'file' } as const),
  Object.freeze({ slot: 'unoPythonHelper', target: '/usr/lib/python3/dist-packages/unohelper.py', kind: 'file' } as const),
  Object.freeze({ slot: 'pythonStdlib', target: '/usr/lib/python3.13', kind: 'directory' } as const),
  Object.freeze({ slot: 'pythonExecutable', target: '/usr/bin/python3', kind: 'file' } as const),
  Object.freeze({ slot: 'firebirdEngine', target: '/usr/lib/x86_64-linux-gnu/firebird/4.0', kind: 'directory' } as const),
  Object.freeze({ slot: 'elfLoader', target: '/lib64/ld-linux-x86-64.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'javaRuntime', target: '/usr/lib/jvm/java-21-openjdk-amd64', kind: 'directory' } as const),
  Object.freeze({ slot: 'javaConfiguration', target: '/etc/java-21-openjdk', kind: 'directory' } as const),
  Object.freeze({ slot: 'firebirdConfiguration', target: '/etc/firebird/4.0', kind: 'directory' } as const),
  Object.freeze({ slot: 'fontConfiguration', target: '/etc/fonts', kind: 'directory' } as const),
  Object.freeze({ slot: 'fonts', target: '/usr/share/fonts', kind: 'directory' } as const),
  Object.freeze({ slot: 'passwd', target: '/etc/passwd', kind: 'file' } as const),
  Object.freeze({ slot: 'group', target: '/etc/group', kind: 'file' } as const),
  Object.freeze({ slot: 'nsswitch', target: '/etc/nsswitch.conf', kind: 'file' } as const),
  Object.freeze({ slot: 'hosts', target: '/etc/hosts', kind: 'file' } as const),
  Object.freeze({ slot: 'resolv', target: '/etc/resolv.conf', kind: 'file' } as const),
  Object.freeze({ slot: 'hsqldbJar', target: '/usr/share/java/hsqldb1.8.0.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'libreofficeJar', target: '/usr/share/java/libreoffice.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'unoilJar', target: '/usr/share/java/unoil.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'jurtJar', target: '/usr/share/java/jurt.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'juhJar', target: '/usr/share/java/juh.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'ridlJar', target: '/usr/share/java/ridl.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'unoloaderJar', target: '/usr/share/java/unoloader.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'javaUnoJar', target: '/usr/share/java/java_uno.jar', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libLerc.so.4', target: '/system-libs/libLerc.so.4', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libX11-xcb.so.1', target: '/system-libs/libX11-xcb.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libX11.so.6', target: '/system-libs/libX11.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXau.so.6', target: '/system-libs/libXau.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXdmcp.so.6', target: '/system-libs/libXdmcp.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXext.so.6', target: '/system-libs/libXext.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXft.so.2', target: '/system-libs/libXft.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXinerama.so.1', target: '/system-libs/libXinerama.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXrender.so.1', target: '/system-libs/libXrender.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libXss.so.1', target: '/system-libs/libXss.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_bad_variant_access.so.20240722', target: '/system-libs/libabsl_bad_variant_access.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_base.so.20240722', target: '/system-libs/libabsl_base.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_city.so.20240722', target: '/system-libs/libabsl_city.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_debugging_internal.so.20240722', target: '/system-libs/libabsl_debugging_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_decode_rust_punycode.so.20240722', target: '/system-libs/libabsl_decode_rust_punycode.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_demangle_internal.so.20240722', target: '/system-libs/libabsl_demangle_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_demangle_rust.so.20240722', target: '/system-libs/libabsl_demangle_rust.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_examine_stack.so.20240722', target: '/system-libs/libabsl_examine_stack.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_graphcycles_internal.so.20240722', target: '/system-libs/libabsl_graphcycles_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_hash.so.20240722', target: '/system-libs/libabsl_hash.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_int128.so.20240722', target: '/system-libs/libabsl_int128.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_kernel_timeout_internal.so.20240722', target: '/system-libs/libabsl_kernel_timeout_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_globals.so.20240722', target: '/system-libs/libabsl_log_globals.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_internal_format.so.20240722', target: '/system-libs/libabsl_log_internal_format.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_internal_globals.so.20240722', target: '/system-libs/libabsl_log_internal_globals.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_internal_log_sink_set.so.20240722', target: '/system-libs/libabsl_log_internal_log_sink_set.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_internal_message.so.20240722', target: '/system-libs/libabsl_log_internal_message.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_internal_proto.so.20240722', target: '/system-libs/libabsl_log_internal_proto.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_log_sink.so.20240722', target: '/system-libs/libabsl_log_sink.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_low_level_hash.so.20240722', target: '/system-libs/libabsl_low_level_hash.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_malloc_internal.so.20240722', target: '/system-libs/libabsl_malloc_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_raw_hash_set.so.20240722', target: '/system-libs/libabsl_raw_hash_set.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_raw_logging_internal.so.20240722', target: '/system-libs/libabsl_raw_logging_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_spinlock_wait.so.20240722', target: '/system-libs/libabsl_spinlock_wait.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_stacktrace.so.20240722', target: '/system-libs/libabsl_stacktrace.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_str_format_internal.so.20240722', target: '/system-libs/libabsl_str_format_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_strerror.so.20240722', target: '/system-libs/libabsl_strerror.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_string_view.so.20240722', target: '/system-libs/libabsl_string_view.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_strings.so.20240722', target: '/system-libs/libabsl_strings.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_strings_internal.so.20240722', target: '/system-libs/libabsl_strings_internal.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_symbolize.so.20240722', target: '/system-libs/libabsl_symbolize.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_synchronization.so.20240722', target: '/system-libs/libabsl_synchronization.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_throw_delegate.so.20240722', target: '/system-libs/libabsl_throw_delegate.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_time.so.20240722', target: '/system-libs/libabsl_time.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_time_zone.so.20240722', target: '/system-libs/libabsl_time_zone.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libabsl_utf8_for_code_point.so.20240722', target: '/system-libs/libabsl_utf8_for_code_point.so.20240722', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libassuan.so.9', target: '/system-libs/libassuan.so.9', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libatomic.so.1', target: '/system-libs/libatomic.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libavahi-client.so.3', target: '/system-libs/libavahi-client.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libavahi-common.so.3', target: '/system-libs/libavahi-common.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libblkid.so.1', target: '/system-libs/libblkid.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libboost_locale.so.1.83.0', target: '/system-libs/libboost_locale.so.1.83.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libboost_thread.so.1.83.0', target: '/system-libs/libboost_thread.so.1.83.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libbrotlicommon.so.1', target: '/system-libs/libbrotlicommon.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libbrotlidec.so.1', target: '/system-libs/libbrotlidec.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libbz2.so.1.0', target: '/system-libs/libbz2.so.1.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libc.so.6', target: '/system-libs/libc.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcairo.so.2', target: '/system-libs/libcairo.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcap.so.2', target: '/system-libs/libcap.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcom_err.so.2', target: '/system-libs/libcom_err.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcrypto.so.3', target: '/system-libs/libcrypto.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcups.so.2', target: '/system-libs/libcups.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libcurl.so.4', target: '/system-libs/libcurl.so.4', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libdb-5.3.so', target: '/system-libs/libdb-5.3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libdbus-1.so.3', target: '/system-libs/libdbus-1.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libdconf.so.1', target: '/system-libs/libdconf.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libdeflate.so.0', target: '/system-libs/libdeflate.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libepoxy.so.0', target: '/system-libs/libepoxy.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libexpat.so.1', target: '/system-libs/libexpat.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libexslt.so.0', target: '/system-libs/libexslt.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libffi.so.8', target: '/system-libs/libffi.so.8', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libfontconfig.so.1', target: '/system-libs/libfontconfig.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libfreeblpriv3.so', target: '/system-libs/libfreeblpriv3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libfreetype.so.6', target: '/system-libs/libfreetype.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgcc_s.so.1', target: '/system-libs/libgcc_s.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgcrypt.so.20', target: '/system-libs/libgcrypt.so.20', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgio-2.0.so.0', target: '/system-libs/libgio-2.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libglib-2.0.so.0', target: '/system-libs/libglib-2.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgmodule-2.0.so.0', target: '/system-libs/libgmodule-2.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgmp.so.10', target: '/system-libs/libgmp.so.10', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgnutls.so.30', target: '/system-libs/libgnutls.so.30', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgobject-2.0.so.0', target: '/system-libs/libgobject-2.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgpg-error.so.0', target: '/system-libs/libgpg-error.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgpgme.so.11', target: '/system-libs/libgpgme.so.11', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgpgmepp.so.6', target: '/system-libs/libgpgmepp.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgraphite2.so.3', target: '/system-libs/libgraphite2.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libgssapi_krb5.so.2', target: '/system-libs/libgssapi_krb5.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libharfbuzz.so.0', target: '/system-libs/libharfbuzz.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libhogweed.so.6', target: '/system-libs/libhogweed.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libhunspell-1.7.so.0', target: '/system-libs/libhunspell-1.7.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libicudata.so.76', target: '/system-libs/libicudata.so.76', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libicui18n.so.76', target: '/system-libs/libicui18n.so.76', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libicuuc.so.76', target: '/system-libs/libicuuc.so.76', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libidn2.so.0', target: '/system-libs/libidn2.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libjbig.so.0', target: '/system-libs/libjbig.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libjpeg.so.62', target: '/system-libs/libjpeg.so.62', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libk5crypto.so.3', target: '/system-libs/libk5crypto.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libkeyutils.so.1', target: '/system-libs/libkeyutils.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libkrb5.so.3', target: '/system-libs/libkrb5.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libkrb5support.so.0', target: '/system-libs/libkrb5support.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/liblber.so.2', target: '/system-libs/liblber.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/liblcms2.so.2', target: '/system-libs/liblcms2.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libldap.so.2', target: '/system-libs/libldap.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libltdl.so.7', target: '/system-libs/libltdl.so.7', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/liblzma.so.5', target: '/system-libs/liblzma.so.5', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libm.so.6', target: '/system-libs/libm.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libmount.so.1', target: '/system-libs/libmount.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libncursesw.so.6', target: '/system-libs/libncursesw.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnettle.so.8', target: '/system-libs/libnettle.so.8', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnghttp2.so.14', target: '/system-libs/libnghttp2.so.14', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnghttp3.so.9', target: '/system-libs/libnghttp3.so.9', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnspr4.so', target: '/system-libs/libnspr4.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnss3.so', target: '/system-libs/libnss3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libnssutil3.so', target: '/system-libs/libnssutil3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libopenjp2.so.7', target: '/system-libs/libopenjp2.so.7', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libp11-kit.so.0', target: '/system-libs/libp11-kit.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpanelw.so.6', target: '/system-libs/libpanelw.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpaper.so.2', target: '/system-libs/libpaper.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpcre2-8.so.0', target: '/system-libs/libpcre2-8.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpixman-1.so.0', target: '/system-libs/libpixman-1.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libplc4.so', target: '/system-libs/libplc4.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libplds4.so', target: '/system-libs/libplds4.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpng16.so.16', target: '/system-libs/libpng16.so.16', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpsl.so.5', target: '/system-libs/libpsl.so.5', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libpython3.13.so.1.0', target: '/system-libs/libpython3.13.so.1.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libraptor2.so.0', target: '/system-libs/libraptor2.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libre2.so.11', target: '/system-libs/libre2.so.11', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libreadline.so.8', target: '/system-libs/libreadline.so.8', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libresolv.so.2', target: '/system-libs/libresolv.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/librtmp.so.1', target: '/system-libs/librtmp.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsasl2.so.2', target: '/system-libs/libsasl2.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libselinux.so.1', target: '/system-libs/libselinux.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsharpyuv.so.0', target: '/system-libs/libsharpyuv.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsmime3.so', target: '/system-libs/libsmime3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsoftokn3.so', target: '/system-libs/libsoftokn3.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsqlite3.so.0', target: '/system-libs/libsqlite3.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libssh2.so.1', target: '/system-libs/libssh2.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libssl.so.3', target: '/system-libs/libssl.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libstdc++.so.6', target: '/system-libs/libstdc++.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libsystemd.so.0', target: '/system-libs/libsystemd.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libtasn1.so.6', target: '/system-libs/libtasn1.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libtcl8.6.so', target: '/system-libs/libtcl8.6.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libtiff.so.6', target: '/system-libs/libtiff.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libtinfo.so.6', target: '/system-libs/libtinfo.so.6', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libtk8.6.so', target: '/system-libs/libtk8.6.so', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libunistring.so.5', target: '/system-libs/libunistring.so.5', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libuuid.so.1', target: '/system-libs/libuuid.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libwebp.so.7', target: '/system-libs/libwebp.so.7', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libxcb-render.so.0', target: '/system-libs/libxcb-render.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libxcb-shm.so.0', target: '/system-libs/libxcb-shm.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libxcb.so.1', target: '/system-libs/libxcb.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libxml2.so.2', target: '/system-libs/libxml2.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libxslt.so.1', target: '/system-libs/libxslt.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libyajl.so.2', target: '/system-libs/libyajl.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libz.so.1', target: '/system-libs/libz.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/system-libs/libzstd.so.1', target: '/system-libs/libzstd.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libargon2.so.1', target: '/usr/lib/x86_64-linux-gnu/libargon2.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libclucene-contribs-lib.so.1', target: '/usr/lib/x86_64-linux-gnu/libclucene-contribs-lib.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libclucene-core.so.1', target: '/usr/lib/x86_64-linux-gnu/libclucene-core.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libclucene-shared.so.1', target: '/usr/lib/x86_64-linux-gnu/libclucene-shared.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libeot.so.0', target: '/usr/lib/x86_64-linux-gnu/libeot.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libexttextcat-2.0.so.0', target: '/usr/lib/x86_64-linux-gnu/libexttextcat-2.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libfbclient.so.2', target: '/usr/lib/x86_64-linux-gnu/libfbclient.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libharfbuzz-icu.so.0', target: '/usr/lib/x86_64-linux-gnu/libharfbuzz-icu.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libhyphen.so.0', target: '/usr/lib/x86_64-linux-gnu/libhyphen.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/liblangtag.so.1', target: '/usr/lib/x86_64-linux-gnu/liblangtag.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libmhash.so.2', target: '/usr/lib/x86_64-linux-gnu/libmhash.so.2', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libmythes-1.2.so.0', target: '/usr/lib/x86_64-linux-gnu/libmythes-1.2.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libnumbertext-1.0.so.0', target: '/usr/lib/x86_64-linux-gnu/libnumbertext-1.0.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/librasqal.so.3', target: '/usr/lib/x86_64-linux-gnu/librasqal.so.3', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/librdf.so.0', target: '/usr/lib/x86_64-linux-gnu/librdf.so.0', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libtomcrypt.so.1', target: '/usr/lib/x86_64-linux-gnu/libtomcrypt.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libtommath.so.1', target: '/usr/lib/x86_64-linux-gnu/libtommath.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libxmlsec1-nss.so.1', target: '/usr/lib/x86_64-linux-gnu/libxmlsec1-nss.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libxmlsec1.so.1', target: '/usr/lib/x86_64-linux-gnu/libxmlsec1.so.1', kind: 'file' } as const),
  Object.freeze({ slot: 'native:/usr/lib/x86_64-linux-gnu/libzxcvbn.so.0', target: '/usr/lib/x86_64-linux-gnu/libzxcvbn.so.0', kind: 'file' } as const),
] as const);

export type OdbRuntimeSlot = typeof ODB_RUNTIME_SLOTS[number]['slot'];
export type OdbOperation = 'probe' | 'tables' | 'export-table';
export interface VerifiedOdbRuntime {
  readonly platform: 'linux';
  readonly architecture: 'x64';
  readonly profile: 'debian13-amd64-base25.2-v1';
  readonly bwrapPath: string;
  readonly bwrapVersion: string;
  readonly runtimeFingerprint: string;
  readonly mounts: readonly {
    readonly slot: OdbRuntimeSlot;
    readonly sourceRealPath: string;
    readonly kind: 'file' | 'directory';
  }[];
}
export interface OdbIsolationRequest {
  readonly operation: OdbOperation;
  readonly runtime: VerifiedOdbRuntime;
  /** Copie privée 0400, obligatoire même pour chacun des deux probes. */
  readonly sourcePath: string;
  readonly requestPath: string;
  readonly bridgePath: string;
  /** Dossier hôte 0700, non monté ; contient seulement result.json précréé 0600. */
  readonly workDirectory: string;
}

const MIB = 1024 * 1024;
const GLOBAL_PATHS = new Set([
  '/', '/bin', '/sbin', '/lib', '/lib64', '/usr', '/usr/bin', '/usr/sbin',
  '/usr/lib', '/usr/lib64', '/usr/share', '/usr/local', '/usr/lib/x86_64-linux-gnu',
  '/usr/share/java', '/usr/lib/python3/dist-packages', '/etc', '/var', '/var/tmp',
  '/home', '/root', '/workspace', '/tmp', '/run', '/proc', '/sys', '/dev',
]);
const UNO_JARS = new Set<OdbRuntimeSlot>([
  'libreofficeJar', 'unoilJar', 'jurtJar', 'juhJar', 'ridlJar', 'unoloaderJar', 'javaUnoJar',
]);
const SLOT_BY_NAME = new Map<string, typeof ODB_RUNTIME_SLOTS[number]>(
  ODB_RUNTIME_SLOTS.map((slot) => [slot.slot, slot]),
);

function refuse(): never {
  throw new PosError('UNSUPPORTED', 'Le profil d’isolation ODB est indisponible ou incohérent.',
    { reason: 'SANDBOX_UNAVAILABLE' });
}
function record(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && own.every((key) => keys.includes(key));
}
function path(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4096 ||
      !posix.isAbsolute(value) || value.endsWith('/') || posix.normalize(value) !== value ||
      /[\x00-\x1f\x7f\\]/.test(value) || GLOBAL_PATHS.has(value)) refuse();
  return value;
}
function contains(parent: string, child: string): boolean {
  return parent === child || child.startsWith(parent + '/');
}
function overlaps(a: string, b: string): boolean {
  return contains(a, b) || contains(b, a);
}
function allowedReadOnlyOverlap(
  a: VerifiedOdbRuntime['mounts'][number], b: VerifiedOdbRuntime['mounts'][number],
): boolean {
  // Seules les paires recensées au port v1 ; aucune destination n'est superposée.
  if (a.slot === 'office' && UNO_JARS.has(b.slot)) return b.sourceRealPath.startsWith(a.sourceRealPath + '/');
  if (b.slot === 'office' && UNO_JARS.has(a.slot)) return a.sourceRealPath.startsWith(b.sourceRealPath + '/');
  return a.sourceRealPath === b.sourceRealPath &&
    ((a.slot === 'elfLoader' && b.slot.startsWith('native:')) ||
     (b.slot === 'elfLoader' && a.slot.startsWith('native:')));
}

/**
 * Préconditions physiques à la charge du lecteur : tous les chemins réels sont
 * contrôlés, les répertoires de runtime ne contiennent pas de liens vers un profil
 * ou des objets spéciaux, source/requête/pont sont RO et le résultat est régulier,
 * vide, privé. Le plan vérifie seulement leur structure et leurs recouvrements.
 *
 * Le pont vérifié applique avant UNO des RLIMIT soft=hard : AS 4 Gio, CPU 20 s,
 * FSIZE 64 Mio, CORE 0. AS/CPU sont PAR PROCESSUS, sans plafond RAM agrégé.
 * Les tmpfs bornent séparément les temporaires. Le résultat est ensuite relu
 * par le backend sous borne 64 Mio et validé strictement ; stdout est un diagnostic.
 */
export function buildOdbIsolationPlan(request: OdbIsolationRequest): ExternalProcessOptions {
  if (!record(request, ['operation', 'runtime', 'sourcePath', 'requestPath', 'bridgePath', 'workDirectory']) ||
      !['probe', 'tables', 'export-table'].includes(request.operation)) refuse();
  const runtime = request.runtime;
  if (!record(runtime, ['platform', 'architecture', 'profile', 'bwrapPath', 'bwrapVersion', 'runtimeFingerprint', 'mounts']) ||
      runtime.platform !== 'linux' || runtime.architecture !== 'x64' ||
      runtime.profile !== 'debian13-amd64-base25.2-v1' || runtime.bwrapVersion !== '0.12.0' ||
      typeof runtime.runtimeFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(runtime.runtimeFingerprint) ||
      !Array.isArray(runtime.mounts) || runtime.mounts.length !== ODB_RUNTIME_SLOTS.length) refuse();
  const executable = path(runtime.bwrapPath);
  const work = path(request.workDirectory);
  const inputs = [path(request.sourcePath), path(request.requestPath), path(request.bridgePath)];
  if (overlaps(work, executable)) refuse();
  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!;
    if (overlaps(input, work) || overlaps(input, executable)) refuse();
    for (const other of inputs.slice(i + 1)) if (overlaps(input, other)) refuse();
  }

  const mounts = new Map<OdbRuntimeSlot, VerifiedOdbRuntime['mounts'][number]>();
  for (const entry of runtime.mounts) {
    if (!record(entry, ['slot', 'sourceRealPath', 'kind']) || typeof entry.slot !== 'string') refuse();
    const slot = SLOT_BY_NAME.get(entry.slot);
    if (!slot || slot.kind !== entry.kind || mounts.has(slot.slot)) refuse();
    const source = path(entry.sourceRealPath);
    if (overlaps(source, work) || overlaps(source, executable) ||
        inputs.some((input) => overlaps(source, input))) refuse();
    const mount = { slot: slot.slot, kind: slot.kind, sourceRealPath: source };
    for (const prior of mounts.values()) {
      if (overlaps(prior.sourceRealPath, source) && !allowedReadOnlyOverlap(prior, mount)) refuse();
    }
    mounts.set(slot.slot, mount);
  }

  const args: string[] = [
    '--unshare-user', '--unshare-net', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
    '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--disable-userns',
    '--size', String(16 * MIB), '--tmpfs', '/',
  ];
  // Ordre constant ; les destinations ne sont jamais prises dans la requête.
  for (const slot of ODB_RUNTIME_SLOTS) {
    const mount = mounts.get(slot.slot);
    if (!mount) refuse();
    args.push('--ro-bind', mount.sourceRealPath, slot.target);
  }
  args.push(
    '--ro-bind', request.sourcePath, '/input/source.odb',
    '--ro-bind', request.requestPath, '/input/request.json',
    '--ro-bind', request.bridgePath, '/bridge/project_os_odb.py',
    '--proc', '/proc', '--dev', '/dev',
    '--size', String(32 * MIB), '--tmpfs', '/dev/shm',
    '--size', String(128 * MIB), '--tmpfs', '/tmp',
    '--size', String(128 * MIB), '--tmpfs', '/work',
    '--bind', posix.join(work, 'result.json'), '/work/result.json',
    '--remount-ro', '/', '--clearenv',
  );
  const env = {
    PATH: '/usr/bin:/usr/lib/jvm/java-21-openjdk-amd64/bin',
    LD_LIBRARY_PATH: '/usr/lib/libreoffice/program:/usr/lib/x86_64-linux-gnu:/system-libs',
    UNO_PATH: '/usr/lib/libreoffice/program',
    LANG: 'C.UTF-8',
    SAL_USE_VCLPLUGIN: 'svp',
    SAL_DISABLE_OPENCL: '1',
    XDG_CONFIG_HOME: '/work/config',
    XDG_CACHE_HOME: '/work/cache',
    _JAVA_OPTIONS: '-Xmx256m -XX:CompressedClassSpaceSize=64m -XX:ReservedCodeCacheSize=64m -Xss512k -Duser.home=/work/java-home -Dhsqldb.method_class_names=',
  } as const;
  for (const [name, value] of Object.entries(env)) args.push('--setenv', name, value);
  args.push('--chdir', '/work', '--', '/usr/bin/python3', '-I', '-S', '-B',
    '/bridge/project_os_odb.py', '/input/request.json', '/work/result.json');
  return {
    executable, args, cwd: work, env: {},
    timeoutMs: 30_000, maxStdoutBytes: 16 * 1024, maxStderrBytes: 16 * 1024,
    stopOnOutputLimit: true,
  };
}
