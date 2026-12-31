#!/usr/bin/env python3
"""Confere o APK, o AAB ou o IPA antes de enviar para a loja.

Uso:
  python3 conferir_pacote.py jogo.aab
  python3 conferir_pacote.py jogo.apk --alvo 36 --limite-mb 500
  python3 conferir_pacote.py jogo.ipa --sdk-ios 26
  python3 conferir_pacote.py --teste

Android: versão de 64 bits de cada biblioteca, páginas de 16 KB, tamanho do download, assinatura e manifesto
(debuggable, testOnly, targetSdkVersion, nome do pacote, permissões). Lê o manifesto binário do APK e o protobuf do AAB.
iOS: SDK usado, versão mínima, PrivacyInfo.xcprivacy, textos de permissão e tipo do perfil.

ERRO: a loja recusa, ou o jogo não abre em parte dos aparelhos. AVISO: confira à mão. Sai com código 1 se houver ERRO.
O script não valida a assinatura (use apksigner ou jarsigner) nem substitui o relatório da loja.
Os números das opções mudam todo ano: foram lidos em 30/12/2026 nas páginas citadas no SKILL.md. Confira antes de enviar.
"""
import argparse
import contextlib
import io
import plistlib
import re
import struct
import sys
import tempfile
import zipfile
from pathlib import Path
from unittest import mock

ALVO, LIMITE_ANTIGO_MB, SDK_IOS, IOS_MINIMO = 36, 200, 26, 13
LIMITE_MB = 500  # o FAQ do app bundle diz 500; outras páginas da Google ainda trazem o número antigo
PROXIMO_SDK_IOS, PROXIMO_IOS, PROXIMA_DATA = 27, 15, "abril de 2027"  # já anunciado pela Apple
PAGINA = 16384
PAR_64 = {"armeabi-v7a": "arm64-v8a", "armeabi": "arm64-v8a", "x86": "x86_64"}
BITS = {"arm64-v8a": 2, "x86_64": 2, "armeabi-v7a": 1, "x86": 1, "armeabi": 1}  # classe do ELF: 1 é de 32 bits, 2 é de 64
# Nome do atributo quando o empacotador apagou o texto e deixou só o número do recurso do Android.
ATRIBUTOS = {0x01010003: "name", 0x0101000F: "debuggable", 0x0101020C: "minSdkVersion", 0x0101021B: "versionCode",
             0x0101021C: "versionName", 0x01010270: "targetSdkVersion", 0x01010272: "testOnly", 0x010104EA: "extractNativeLibs"}
# Permissões que costumam pedir declaração, justificativa ou texto próprio na loja.
SENSIVEIS = {"RECORD_AUDIO", "CAMERA", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "ACCESS_BACKGROUND_LOCATION", "READ_CONTACTS", "GET_ACCOUNTS",
             "READ_PHONE_STATE", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "MANAGE_EXTERNAL_STORAGE", "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO",
             "SYSTEM_ALERT_WINDOW", "QUERY_ALL_PACKAGES", "REQUEST_INSTALL_PACKAGES", "AD_ID"}
# A Unity junta ali o manifesto do motor, dos pacotes e do projeto; as outras engines deixam na raiz do app.
# A Apple recusa app novo que traz um destes sem o manifesto dentro dele, e atualização que acrescenta um.
LISTA_DA_APPLE = set("""abseil afnetworking alamofire appauth boringssl openssl_grpc capacitor charts connectivity_plus cordova device_info_plus
dkimagepickercontroller dkphotogallery fbaemkit fblpromises fbsdkcorekit fbsdkcorekit_basics fbsdkloginkit fbsdksharekit file_picker firebaseabtesting
firebaseauth firebasecore firebasecorediagnostics firebasecoreextension firebasecoreinternal firebasecrashlytics firebasedynamiclinks firebasefirestore
firebaseinstallations firebasemessaging firebaseremoteconfig flutter flutter_inappwebview flutter_local_notifications fluttertoast fmdb geolocator_apple
googledatatransport googlesignin googletoolboxformac googleutilities grpcpp gtmappauth gtmsessionfetcher hermes image_picker_ios iqkeyboardmanager
iqkeyboardmanagerswift kingfisher leveldb lottie mbprogresshud nanopb onesignal onesignalcore onesignalextension onesignaloutcomes openssl orderedset
package_info package_info_plus path_provider path_provider_ios promises protobuf reachability realmswift rxcocoa rxrelay rxswift sdwebimage share_plus
shared_preferences_ios snapkit sqflite starscream svprogresshud swiftygif swiftyjson toast unityframework url_launcher url_launcher_ios
video_player_avfoundation wakelock webview_flutter_wkwebview""".split())
PRIVACIDADE = ("PrivacyInfo.xcprivacy", "Frameworks/UnityFramework.framework/PrivacyInfo.xcprivacy")


# --- ELF: os segmentos que o sistema põe na memória

def ler_elf(dados):
    """Devolve (classe, [(tipo, vaddr, memsz, align)]) ou None se não for ELF."""
    if dados[:4] != b"\x7fELF":
        return None
    try:
        return dados[4], ler_segmentos(dados)
    except struct.error:  # arquivo cortado
        return None


def ler_segmentos(dados):
    if dados[4] == 2:
        inicio, tamanho, quantos = struct.unpack_from("<Q", dados, 32)[0], *struct.unpack_from("<HH", dados, 54)
    else:
        inicio, tamanho, quantos = struct.unpack_from("<I", dados, 28)[0], *struct.unpack_from("<HH", dados, 42)
    segmentos = []
    for i in range(quantos):
        p = inicio + i * tamanho
        if dados[4] == 2:
            tipo, _, _, vaddr, _, _, memsz, align = struct.unpack_from("<IIQQQQQQ", dados, p)
        else:
            tipo, _, vaddr, _, _, memsz, _, align = struct.unpack_from("<IIIIIIII", dados, p)
        segmentos.append((tipo, vaddr, memsz, align))
    return segmentos


def relro_no_meio(segmentos):
    """A parte que vira só leitura termina no meio de uma página de 16 KB que ainda tem dado gravável?"""
    cargas = [(v, v + m) for tipo, v, m, _ in segmentos if tipo == 1]
    for tipo, v, m, _ in segmentos:
        fim = v + m
        if tipo == 0x6474E552 and fim % PAGINA and any(a <= fim < b for a, b in cargas):
            return True
    return False


# --- Manifesto: as duas formas viram a mesma lista [(elemento, {atributo: valor})]

def ler_axml(d):
    """XML binário do APK."""
    tipo, cabecalho, total = struct.unpack_from("<HHI", d, 0)
    if tipo != 0x0003:
        raise ValueError("o manifesto não está no formato binário do Android")
    textos, recursos, elementos, p = [], [], [], cabecalho
    while p < min(total, len(d)):
        tipo, cab, tam = struct.unpack_from("<HHI", d, p)
        if tam < 8:
            raise ValueError("manifesto cortado")
        if tipo == 0x0001:
            textos = ler_textos(d, p)
        elif tipo == 0x0180:
            recursos = struct.unpack_from(f"<{(tam - cab) // 4}I", d, p + cab)
        elif tipo == 0x0102:
            _, nome, inicio, passo, quantos = struct.unpack_from("<IIHHH", d, p + cab)
            atributos = {}
            for i in range(quantos):
                _, chave, cru, _, _, classe, valor = struct.unpack_from("<IIIHBBI", d, p + cab + inicio + i * passo)
                rotulo = textos[chave] or ATRIBUTOS.get(recursos[chave] if chave < len(recursos) else 0, "?")
                if classe == 0x03 or cru != 0xFFFFFFFF:
                    atributos[rotulo] = textos[valor if classe == 0x03 else cru]
                else:
                    atributos[rotulo] = {0x01: f"@0x{valor:08x}", 0x12: "true" if valor else "false"}.get(classe, str(valor))
            elementos.append((textos[nome], atributos))
        p += tam
    return elementos


def ler_textos(d, p):
    _, cab, _, quantos, _, marcas, inicio, _ = struct.unpack_from("<HHIIIIII", d, p)
    saida = []
    for i in range(quantos):
        q = p + inicio + struct.unpack_from("<I", d, p + cab + 4 * i)[0]
        if marcas & 0x100:  # UTF-8: tamanho em letras, depois em bytes, cada um com 1 ou 2 bytes
            q += 2 if d[q] & 0x80 else 1
            n = d[q]
            q += 1
            if n & 0x80:
                n, q = (n & 0x7F) << 8 | d[q], q + 1
            saida.append(d[q:q + n].decode("utf-8", "replace"))
        else:
            n = struct.unpack_from("<H", d, q)[0]
            q += 2
            if n & 0x8000:
                n, q = (n & 0x7FFF) << 16 | struct.unpack_from("<H", d, q)[0], q + 2
            saida.append(d[q:q + 2 * n].decode("utf-16-le", "replace"))
    return saida


def ler_proto(d):
    """Campos de uma mensagem protobuf: [(número, valor)]. Valor é inteiro ou bytes."""
    saida, p = [], 0

    def numero():
        nonlocal p
        n = deslocamento = 0
        while True:
            b = d[p]
            p += 1
            n |= (b & 0x7F) << deslocamento
            deslocamento += 7
            if not b & 0x80:
                return n
    while p < len(d):
        chave = numero()
        forma = chave & 7
        if forma == 0:
            valor = numero()
        else:
            tam = {1: 8, 5: 4}.get(forma) or (numero() if forma == 2 else None)
            if tam is None or p + tam > len(d):
                raise ValueError("protobuf inválido")
            valor, p = d[p:p + tam], p + tam
        saida.append((chave >> 3, valor))
    return saida


def ler_pxml(d):
    """XML em protobuf do AAB: as mensagens XmlNode, XmlElement e XmlAttribute do Resources.proto do aapt2."""
    elementos = []
    for campo, no in ler_proto(d):
        if campo != 1:
            continue
        nome, atributos, filhos = "", {}, []
        for c, v in ler_proto(no):
            if c == 3:
                nome = v.decode()
            elif c == 4:
                a = dict(ler_proto(v))
                rotulo = a.get(2, b"").decode() or ATRIBUTOS.get(a.get(5, 0), "?")
                atributos[rotulo] = valor_compilado(a.get(6, b"")) or a.get(3, b"").decode()
            elif c == 5:
                filhos.append(v)
        elementos.append((nome, atributos))
        for f in filhos:
            elementos += ler_pxml(f)
    return elementos


def valor_compilado(item):
    """Item.prim: número, hexadecimal ou booleano. Texto fica no campo value, e referência vira @."""
    campos = dict(ler_proto(item))
    if 1 in campos:
        return "@referência"
    for c, v in ler_proto(campos.get(7, b"")):
        if c in (6, 7):
            return str(v)
        if c == 8:
            return "true" if v else "false"
    return ""


def conferir_nome(r):
    if re.match(r"com\.(example|defaultcompany|unity|unitytechnologies|godot)\b|.*com\.unity\.template", r["pacote"], re.I):
        r["erros"].append(f"pacote {r['pacote']}: é o nome de exemplo da engine; troque antes do primeiro envio, porque depois ele não muda mais")


# --- Android

def conferir_android(z, tamanho, bruto, r, alvo, limite):
    nomes = z.namelist()
    aab = "BundleConfig.pb" in nomes or "base/manifest/AndroidManifest.xml" in nomes
    r["tipo"] = "AAB" if aab else "APK"
    if not aab:
        r["avisos"].append("é um APK: serve para testar e para outras lojas; app novo no Google Play só entra em AAB")
    base = "base/" if aab else ""
    achadas = [(i, m[1], m[2], m[3]) for i in z.infolist() if (m := re.fullmatch(r"(?:([^/]+)/)?lib/([^/]+)/([^/]+\.so)", i.filename))]
    libs = {(modulo, abi, nome) for _, modulo, abi, nome in achadas}
    r["abis"] = sorted({abi for _, abi, _ in libs})
    for modulo, abi, nome in sorted(libs, key=str):
        par = PAR_64.get(abi)
        if par and (modulo, par, nome) not in libs:
            motivo = "no aparelho de 64 bits o jogo fecha ao carregar essa biblioteca" if par in r["abis"] else f"o Google Play exige {par} junto de {abi}"
            r["erros"].append(f"lib/{abi}/{nome}: sem versão em {par}; {motivo}")
    if not achadas:
        r["avisos"].append("nenhuma biblioteca nativa: normal em jogo web embrulhado, estranho em Godot e Unity")

    elementos = []
    try:
        elementos = (ler_pxml if aab else ler_axml)(z.read("base/manifest/AndroidManifest.xml" if aab else "AndroidManifest.xml"))
    except (KeyError, ValueError, IndexError, struct.error) as erro:
        r["erros"].append(f"não li o manifesto ({erro!r}); confira debuggable e targetSdkVersion com aapt2 ou bundletool")
    app = conferir_manifesto(elementos, r, alvo) if elementos else {}
    if achadas and not r.get("pedaco") and not {"arm64-v8a", "armeabi-v7a", "armeabi"} & set(r["abis"]):
        r["erros"].append(f"bibliotecas só em {', '.join(r['abis'])}: é build de emulador, e o celular comum não instala. Ligue arm64-v8a na exportação")

    for info, modulo, abi, nome in achadas:
        elf = ler_elf(z.read(info))
        if not elf or abi not in BITS:
            r["avisos"].append(f"{info.filename}: não é uma biblioteca que eu saiba ler")
            continue
        classe, segmentos = elf
        if classe != BITS[abi]:
            r["erros"].append(f"{info.filename}: o arquivo é de {32 * classe} bits, na pasta de {32 * BITS[abi]}")
        elif classe == 2:  # página de 16 KB só existe em aparelho de 64 bits
            menor = min((a for t, _, _, a in segmentos if t == 1), default=PAGINA)
            if menor < PAGINA:
                r["erros"].append(f"{info.filename}: segmento LOAD alinhado em {menor // 1024} KB; precisa de 16 KB. Atualize a engine ou o plugin dono da biblioteca")
            elif relro_no_meio(segmentos):
                r["erros"].append(f"{info.filename}: a área RELRO termina no meio de uma página de 16 KB, e o jogo fecha com SIGSEGV nesse aparelho. Recompile com o NDK r28 ou atualize a engine")
        if not aab and classe == 2 and info.compress_type == zipfile.ZIP_STORED and app.get("extractNativeLibs") == "false":
            n, e = struct.unpack_from("<HH", bruto, info.header_offset + 26)
            if (info.header_offset + 30 + n + e) % PAGINA:
                r["erros"].append(f"{info.filename}: sem compressão e fora do limite de 16 KB dentro do zip; use zipalign -P 16 antes de assinar")
    if aab and achadas and "BundleConfig.pb" in nomes:
        otimiza = dict(ler_proto(dict(ler_proto(z.read("BundleConfig.pb"))).get(2, b"")))
        nativas = dict(ler_proto(otimiza.get(2, b"")))
        if nativas.get(1) and nativas.get(2) == 1:
            r["erros"].append("BundleConfig.pb: o bundle pede APKs com biblioteca alinhada em 4 KB; atualize o Android Gradle Plugin do projeto")
        elif nativas.get(1) and not nativas.get(2):  # o bundletool 1.18.3 usa 16 KB aqui, mas a Google avisa que o bundle do AGP 8.3 a 8.5 não instala
            r["avisos"].append("BundleConfig.pb não diz o alinhamento das bibliotecas; use o Android Gradle Plugin 8.5.1 ou mais novo, que pede 16 KB")

    # O aparelho baixa uma arquitetura só. O resultado é estimativa por cima: a loja ainda comprime de novo e separa texturas.
    abi = next((a for a in BITS if a in r["abis"]), "")
    outras = tuple(f"{base}lib/{a}/" for a in r["abis"] if a != abi)
    if aab:
        r["download_mb"] = sum(i.compress_size for i in z.infolist() if i.filename.startswith(base) and not i.filename.startswith(outras or "\0")) / 1048576
        r["modulos_mb"] = {m: sum(i.compress_size for i in z.infolist() if i.filename.startswith(m + "/")) / 1048576
                           for m in sorted({n.split("/")[0] for n in nomes if "/manifest/AndroidManifest.xml" in n})}
    else:
        r["download_mb"] = tamanho / 1048576
    if r["download_mb"] > limite and aab:
        r["erros"].append(f"módulo base com cerca de {r['download_mb']:.0f} MB; o limite conferido é {limite:g} MB. Mova arte e som para asset packs")
    elif r["download_mb"] > limite:
        r["avisos"].append(f"APK de {r['download_mb']:.0f} MB, acima dos {limite:g} MB do módulo base no Google Play; na loja em que ele vai entrar, confira o limite dela")
    elif aab and r["download_mb"] > LIMITE_ANTIGO_MB:
        r["avisos"].append(f"módulo base com cerca de {r['download_mb']:.0f} MB: cabe em {limite:g} MB, mas parte da documentação da Google ainda diz {LIMITE_ANTIGO_MB} MB; veja no Play Console")

    blocos = bloco_de_assinatura(bruto)
    certificados = b"".join(z.read(n) for n in nomes if re.fullmatch(r"META-INF/[^/]+\.(RSA|DSA|EC)", n, re.I))
    if not certificados and not blocos:
        r["erros"].append("sem assinatura; a loja recusa. Exporte em release com a sua chave de envio")
    elif b"Android Debug" in certificados + blocos or b"Stichting Godot" in certificados + blocos:
        r["erros"].append("assinado com a chave de depuração da engine; assine com a sua chave de envio")


def bloco_de_assinatura(d):
    """Assinatura v2 ou v3 do APK: fica entre os arquivos e o diretório central do zip."""
    fim = d.rfind(b"PK\x05\x06")
    diretorio = struct.unpack_from("<I", d, fim + 16)[0]
    if d[diretorio - 16:diretorio] != b"APK Sig Block 42":
        return b""
    return d[diretorio - struct.unpack_from("<Q", d, diretorio - 24)[0] - 8:diretorio]


def conferir_manifesto(elementos, r, alvo):
    juntos = {}
    for nome, atributos in elementos:
        juntos.setdefault(nome, {}).update(atributos if nome in ("manifest", "uses-sdk", "application") else {})
    manifesto, sdk, app = (juntos.get(n, {}) for n in ("manifest", "uses-sdk", "application"))
    r["pacote"], r["versao"] = manifesto.get("package", "?"), f"{manifesto.get('versionName', '?')} ({manifesto.get('versionCode', '?')})"
    r["alvo"] = sdk.get("targetSdkVersion", "")
    r["permissoes"] = sorted({a.get("name", "?").rsplit(".", 1)[-1] for n, a in elementos if n.startswith("uses-permission")})
    if manifesto.get("split"):
        r["pedaco"] = True
        r["avisos"].append(f"é só um pedaço do jogo (split {manifesto['split']}); confira também o AAB ou o APK base")
    elif not r["alvo"].isdigit() or int(r["alvo"]) < alvo:
        r["erros"].append(f"targetSdkVersion {r['alvo'] or 'ausente'}; a loja exige {alvo} ou mais")
    for marca, motivo in (("debuggable", "é um build de depuração; exporte em release"), ("testOnly", "só instala por adb; faça o build pelo menu de exportação, e não pelo botão de rodar")):
        if app.get(marca, "false") == "true":
            r["erros"].append(f"{marca}=true: {motivo}")
        elif app.get(marca, "").startswith("@"):
            r["avisos"].append(f"{marca} aponta para um recurso; confira o valor à mão")
    conferir_nome(r)
    if usa := sorted(SENSIVEIS & set(r["permissoes"])):
        r["avisos"].append(f"permissões que a loja vai perguntar: {', '.join(usa)}. Tire as que o jogo não usa e declare o resto")
    return app


# --- iOS

def conferir_ios(z, r, sdk, minimo):
    r["tipo"] = "IPA"
    raiz = next((m[0] for n in z.namelist() if (m := re.match(r"Payload/[^/]+\.app/", n))), None)
    if not raiz:
        r["erros"].append("não há Payload/<jogo>.app dentro do IPA")
        return
    nomes, info = set(z.namelist()), plistlib.loads(z.read(raiz + "Info.plist"))
    r["pacote"], r["versao"] = info.get("CFBundleIdentifier", "?"), f"{info.get('CFBundleShortVersionString', '?')} ({info.get('CFBundleVersion', '?')})"
    conferir_nome(r)

    def principal(texto):
        return int((re.search(r"\d+", str(texto)) or ["0"])[0])
    if (usado := principal(info.get("DTSDKName", info.get("DTPlatformVersion", "")))) < sdk:
        r["erros"].append(f"feito com o SDK {usado or 'desconhecido'} do iOS; a App Store exige {sdk} ou mais. Atualize o Xcode")
    elif usado < PROXIMO_SDK_IOS:
        r["avisos"].append(f"feito com o SDK {usado} do iOS: vale hoje, e a App Store passa a exigir o {PROXIMO_SDK_IOS} em {PROXIMA_DATA}")
    if (menor := principal(info.get("MinimumOSVersion", ""))) < minimo:
        r["erros"].append(f"versão mínima do iOS {info.get('MinimumOSVersion', 'ausente')}; precisa ser {minimo} ou mais")
    elif menor < PROXIMO_IOS:
        r["avisos"].append(f"versão mínima do iOS {info['MinimumOSVersion']}: vale hoje, e a App Store passa a exigir {PROXIMO_IOS} em {PROXIMA_DATA}")
    privacidade = [plistlib.loads(z.read(raiz + n)) for n in PRIVACIDADE if raiz + n in nomes]
    if not privacidade:
        r["erros"].append("falta PrivacyInfo.xcprivacy na raiz do app (na Unity, dentro do UnityFramework.framework); a engine usa APIs que exigem motivo declarado")
    elif not any(p.get("NSPrivacyAccessedAPITypes") for p in privacidade):
        r["avisos"].append("PrivacyInfo.xcprivacy sem nenhum motivo de API; confira com a lista da Apple")
    if any(p.get("NSPrivacyTracking") for p in privacidade) and not info.get("NSUserTrackingUsageDescription"):
        r["erros"].append("o manifesto de privacidade diz que rastreia, e falta NSUserTrackingUsageDescription no Info.plist")
    for chave in sorted(k for k, v in info.items() if re.fullmatch(r"NS\w+UsageDescription", k) and not str(v).strip()):
        r["avisos"].append(f"{chave} está vazio: escreva o motivo, ou tire a chave se o jogo não usa o recurso")
    if "ITSAppUsesNonExemptEncryption" not in info:
        r["avisos"].append("sem ITSAppUsesNonExemptEncryption: o App Store Connect vai perguntar sobre criptografia a cada envio")
    for quadro in sorted({m[0] for n in nomes if (m := re.match(re.escape(raiz) + r"Frameworks/[^/]+\.framework/", n))}):
        if not any(n.startswith(quadro) and n.endswith("PrivacyInfo.xcprivacy") for n in nomes):
            nome = quadro.split("/")[-2]
            if nome.removesuffix(".framework").lower() in LISTA_DA_APPLE:
                r["erros"].append(f"{nome} não traz PrivacyInfo.xcprivacy e está na lista da Apple de SDKs que precisam dele; atualize o SDK")
            else:
                r["avisos"].append(f"{nome} não traz PrivacyInfo.xcprivacy; pergunte ao dono do SDK")
    if raiz + "embedded.mobileprovision" in nomes:
        cru = z.read(raiz + "embedded.mobileprovision")
        perfil = plistlib.loads(cru[cru.index(b"<?xml"):cru.index(b"</plist>") + 8])
        if perfil.get("Entitlements", {}).get("get-task-allow") or perfil.get("ProvisionedDevices"):
            r["erros"].append("o perfil é de desenvolvimento ou ad hoc; a loja exige perfil de distribuição da App Store")
    else:
        r["erros"].append("sem embedded.mobileprovision: o app não foi assinado")


def conferir(caminho, alvo=ALVO, limite=LIMITE_MB, sdk=SDK_IOS, minimo=IOS_MINIMO):
    r = {"tipo": "", "pacote": "?", "versao": "?", "erros": [], "avisos": []}
    bruto = Path(caminho).read_bytes()
    with zipfile.ZipFile(io.BytesIO(bruto)) as z:
        if any(n.startswith("Payload/") for n in z.namelist()):
            conferir_ios(z, r, sdk, minimo)
        else:
            conferir_android(z, len(bruto), bruto, r, alvo, limite)
    return r


def relatorio(r):
    linhas = [f"{r['tipo']} {r['pacote']} {r['versao']}"]
    if r["tipo"] != "IPA":
        linhas.append(f"targetSdkVersion {r.get('alvo') or '?'}; arquiteturas: {', '.join(r['abis']) or 'nenhuma'}; download de cerca de {r['download_mb']:.1f} MB")
        if len(r.get("modulos_mb", {})) > 1:
            linhas.append("módulos: " + ", ".join(f"{m} {t:.1f} MB" for m, t in r["modulos_mb"].items()))
        linhas.append(f"permissões: {', '.join(r.get('permissoes', [])) or 'nenhuma'}")
    linhas += [f"ERRO  {e}" for e in r["erros"]] + [f"AVISO {a}" for a in r["avisos"]]
    return "\n".join(linhas + [f"{len(r['erros'])} erro(s), {len(r['avisos'])} aviso(s)"])


# --- Autoteste: fabrica cada pacote com defeito

def fabricar_elf(classe=2, align=PAGINA, relro=None):
    """ELF só com cabeçalho e segmentos: um LOAD de 40.000 bytes e, se pedido, uma área RELRO do tamanho dado."""
    segmentos = [(1, 0, 40000, align)] + ([(0x6474E552, 0, relro, 1)] if relro else [])
    if classe == 2:
        cab = b"\x7fELF\x02\x01\x01" + bytes(9) + struct.pack("<HHIQQQIHHHHHH", 3, 183, 1, 0, 64, 0, 0, 64, 56, len(segmentos), 0, 0, 0)
        return cab + b"".join(struct.pack("<IIQQQQQQ", t, 5, 0, v, v, m, m, a) for t, v, m, a in segmentos)
    cab = b"\x7fELF\x01\x01\x01" + bytes(9) + struct.pack("<HHIIIIIHHHHHH", 3, 40, 1, 0, 52, 0, 0, 52, 32, len(segmentos), 0, 0, 0)
    return cab + b"".join(struct.pack("<IIIIIIII", t, 0, v, v, m, m, 5, a) for t, v, m, a in segmentos)


def fabricar_axml(elementos, utf8=False, so_numero=False):
    """Manifesto binário. so_numero apaga o nome dos atributos, como fazem os ofuscadores, e deixa o número do recurso."""
    ids = {v: k for k, v in ATRIBUTOS.items()}
    chaves = sorted({c for _, a in elementos for c in a}, key=lambda c: (c not in ids, c))
    textos = [("" if so_numero and c in ids else c) for c in chaves]
    fixos = len(textos)

    def indice(t):
        if t not in textos[fixos:]:
            textos.append(t)
        return textos.index(t, fixos)
    corpo = b""
    for nome, atributos in elementos:
        itens = b""
        for c, v in atributos.items():
            classe, valor = (0x12, 0xFFFFFFFF if v else 0) if isinstance(v, bool) else (0x10, v) if isinstance(v, int) else (0x03, indice(v))
            itens += struct.pack("<IIIHBBI", 0xFFFFFFFF, chaves.index(c), 0xFFFFFFFF, 8, 0, classe, valor)
        corpo += struct.pack("<HHIIIIIHHHHHH", 0x0102, 16, 36 + len(itens), 1, 0xFFFFFFFF, 0xFFFFFFFF, indice(nome), 20, 20, len(atributos), 0, 0, 0) + itens
    dados, posicoes = b"", []
    for t in textos:
        posicoes.append(len(dados))
        cru = t.encode("utf-8" if utf8 else "utf-16-le")
        dados += bytes([len(t), len(cru)]) + cru + b"\0" if utf8 else struct.pack("<H", len(t)) + cru + b"\0\0"
    dados += bytes(-len(dados) % 4)
    inicio = 28 + 4 * len(textos)
    pool = struct.pack("<HHIIIIII", 0x0001, 28, inicio + len(dados), len(textos), 0, 0x100 if utf8 else 0, inicio, 0) + struct.pack(f"<{len(textos)}I", *posicoes) + dados
    mapa = [ids[c] for c in chaves if c in ids]
    recursos = struct.pack(f"<HHI{len(mapa)}I", 0x0180, 8, 8 + 4 * len(mapa), *mapa)
    return struct.pack("<HHI", 0x0003, 8, 8 + len(pool + recursos + corpo)) + pool + recursos + corpo


def campo(n, v):
    def numero(x):
        saida = b""
        while x > 0x7F:
            saida, x = saida + bytes([x & 0x7F | 0x80]), x >> 7
        return saida + bytes([x])
    return numero(n << 3) + numero(v) if isinstance(v, int) else numero(n << 3 | 2) + numero(len(v)) + v


def fabricar_pxml(elementos):
    """Manifesto em protobuf: o primeiro elemento é o pai dos outros."""
    def no(nome, atributos, filhos=b""):
        corpo = campo(3, nome.encode())
        for c, v in atributos.items():
            prim = campo(8, int(v)) if isinstance(v, bool) else campo(6, v) if isinstance(v, int) else b""
            corpo += campo(4, campo(2, c.encode()) + (campo(6, campo(7, prim)) if prim else campo(3, v.encode())))
        return campo(1, corpo + filhos)
    return no(*elementos[0], b"".join(campo(5, no(*e)) for e in elementos[1:]))


def fabricar_zip(caminho, arquivos, bloco=b"", torto=False, comprimir=False):
    """Zip com cada .so no limite de 16 KB (ou fora dele, se torto) e, se pedido, o bloco de assinatura do APK."""
    memoria = io.BytesIO()
    with zipfile.ZipFile(memoria, "w") as z:
        for nome, dados in arquivos.items():
            info = zipfile.ZipInfo(nome)
            if comprimir:
                info.compress_type = zipfile.ZIP_DEFLATED
            if nome.endswith(".so"):
                falta = -(memoria.tell() + 34 + len(nome.encode())) % PAGINA + (4 if torto else 0)
                info.extra = struct.pack("<HH", 0xD935, falta) + bytes(falta)
            z.writestr(info, dados)
    d = memoria.getvalue()
    if bloco:
        fim = d.rfind(b"PK\x05\x06")
        diretorio = struct.unpack_from("<I", d, fim + 16)[0]
        par = struct.pack("<QI", len(bloco) + 4, 0x7109871A) + bloco
        tam = struct.pack("<Q", len(par) + 24)
        meio = tam + par + tam + b"APK Sig Block 42"
        d = d[:diretorio] + meio + d[diretorio:fim + 16] + struct.pack("<I", diretorio + len(meio)) + d[fim + 20:]
    Path(caminho).write_bytes(d)
    return caminho


EXEMPLOS = ("com.example.jogo", "com.DefaultCompany.Jogo", "com.UnityTechnologies.com.unity.template.urpblank", "com.UnityTechnologies.jogo", "com.estudio.com.unity.template.mobile2d", "com.godot.jogo")


def testar():
    def manifesto(alvo=ALVO, pacote="br.estudio.jogo", permissoes=("INTERNET",), **app):
        sdk = {"minSdkVersion": 24, **({"targetSdkVersion": alvo} if alvo else {})}
        return [("manifest", {"package": pacote, "versionCode": 7, "versionName": "1.2"}), ("uses-sdk", sdk),
                *(("uses-permission", {"name": f"android.permission.{p}"}) for p in permissoes), ("application", {"extractNativeLibs": False, **app})]

    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        certo = {"lib/arm64-v8a/libjogo.so": fabricar_elf(), "lib/armeabi-v7a/libjogo.so": fabricar_elf(1, 4096)}

        def apk(m=None, libs=certo, bloco=b"CN=Estudio", axml={}, **op):
            return conferir(fabricar_zip(d / "a.apk", {"AndroidManifest.xml": fabricar_axml(m or manifesto(), **axml), **libs}, bloco, **op))

        def config(alinhamento):  # Optimizations.uncompress_native_libraries: ligado, com este alinhamento
            return campo(2, campo(2, campo(1, 1) + (campo(2, alinhamento) if alinhamento else b"")))

        def aab(m=None, libs=certo, bloco=b"CN=Estudio", alinhamento=2, limite=LIMITE_MB, **mais):
            arquivos = {"BundleConfig.pb": config(alinhamento), "base/manifest/AndroidManifest.xml": fabricar_pxml(m or manifesto()),
                        **{"base/" + n: v for n, v in libs.items()}, **({"META-INF/ENVIO.RSA": bloco} if bloco else {}), **{k.replace("__", "/"): v for k, v in mais.items()}}
            return conferir(fabricar_zip(d / "a.aab", arquivos), limite=limite)

        def acusa(r, trecho, onde="erros"):
            return any(trecho in x for x in r[onde])

        for nome, r in (("APK", apk()), ("APK em UTF-8", apk(axml={"utf8": True})), ("APK sem nome de atributo", apk(axml={"so_numero": True})), ("AAB", aab())):
            assert not r["erros"], f"pacote certo reprovado, {nome}: {r['erros']}"
            assert (r["alvo"], r["versao"], r["permissoes"]) == (str(ALVO), "1.2 (7)", ["INTERNET"]), f"não leu o manifesto, {nome}: {r}"
        assert acusa(apk(), "só entra em AAB", "avisos") and not aab()["avisos"], "não avisou que o APK não entra no Google Play"
        for faz in (apk, aab):
            f = faz.__name__
            assert acusa(faz(libs={"lib/armeabi-v7a/libjogo.so": fabricar_elf(1)}), "sem versão em arm64-v8a"), f"biblioteca só de 32 bits passou, {f}"
            assert acusa(faz(libs={**certo, "lib/armeabi-v7a/libanuncio.so": fabricar_elf(1)}), "libanuncio.so: sem versão"), f"um plugin sem 64 bits passou, {f}"
            falta, manca = faz(libs={"lib/armeabi-v7a/libjogo.so": fabricar_elf(1)}), faz(libs={**certo, "lib/armeabi-v7a/libanuncio.so": fabricar_elf(1)})
            assert acusa(falta, "exige arm64-v8a junto") and acusa(manca, "o jogo fecha ao carregar"), f"trocou o motivo dos 64 bits, {f}: {falta['erros'] + manca['erros']}"
            assert acusa(faz(libs={"lib/arm64-v8a/libjogo.so": fabricar_elf(align=4096)}), "alinhado em 4 KB"), f"página de 4 KB passou, {f}"
            assert acusa(faz(libs={"lib/arm64-v8a/libjogo.so": fabricar_elf(1)}), "é de 32 bits, na pasta de 64"), f"arquivo de 32 bits na pasta de 64 passou, {f}"
            assert acusa(faz(libs={"lib/arm64-v8a/libjogo.so": fabricar_elf(relro=8192)}), "RELRO"), f"RELRO no meio da página passou sem aviso, {f}"
            assert not acusa(faz(libs={"lib/arm64-v8a/libjogo.so": fabricar_elf(relro=PAGINA)}), "RELRO"), f"RELRO certa foi acusada, {f}"
            assert acusa(faz(libs={"lib/x86_64/libjogo.so": fabricar_elf()}), "build de emulador"), f"pacote só de emulador passou, {f}"
            assert acusa(faz(libs={"lib/armeabi/libjogo.so": fabricar_elf(1)}), "sem versão em arm64-v8a"), f"biblioteca só em armeabi passou, {f}"
            assert acusa(faz(manifesto(debuggable=True)), "debuggable=true"), f"build de depuração passou, {f}"
            assert acusa(faz(manifesto(testOnly=True)), "testOnly=true"), f"build de testOnly passou, {f}"
            assert acusa(faz(manifesto(alvo=ALVO - 1)), f"targetSdkVersion {ALVO - 1}"), f"targetSdk baixo passou, {f}"
            assert acusa(faz(manifesto(alvo=None)), "targetSdkVersion ausente"), f"manifesto sem targetSdk passou, {f}"
            for nome in EXEMPLOS:
                assert acusa(faz(manifesto(pacote=nome)), "nome de exemplo"), f"pacote com.example passou, {f}: {nome}"
            assert not acusa(faz(manifesto(pacote="com.unityfarm.jogo")), "nome de exemplo"), f"nome de verdade foi tratado como exemplo, {f}"
            assert acusa(faz(manifesto(permissoes=("INTERNET", "AD_ID", "RECORD_AUDIO"))), "AD_ID, RECORD_AUDIO", "avisos"), f"não listou as permissões sensíveis, {f}"
            assert acusa(faz(bloco=b""), "sem assinatura"), f"pacote sem assinatura passou, {f}"
            assert acusa(faz(bloco=b"CN=Android Debug"), "chave de depuração"), f"chave de depuração passou, {f}"
            assert acusa(faz(bloco=b"CN=Godot, O=Stichting Godot"), "chave de depuração"), f"chave de depuração do Godot passou, {f}"
        for abi in ("arm64-v8a", "x86_64"):
            pedaco = apk([("manifest", {"package": "br.estudio.jogo", "split": "config." + abi}), ("application", {})], {f"lib/{abi}/libjogo.so": fabricar_elf()})
            assert not pedaco["erros"] and acusa(pedaco, "é só um pedaço do jogo", "avisos"), f"o pedaço de APK foi cobrado como jogo inteiro: {pedaco['erros']}"
        assert acusa(apk(torto=True), "fora do limite de 16 KB dentro do zip"), "biblioteca fora do limite no zip passou"
        assert not apk(torto=True, comprimir=True)["erros"], "biblioteca comprimida foi cobrada pelo limite no zip"
        assert acusa(aab(alinhamento=1), "alinhada em 4 KB"), "BundleConfig que gera APK de 4 KB passou"
        assert not aab(alinhamento=0)["erros"], "BundleConfig sem alinhamento foi acusado"
        assert acusa(aab(alinhamento=0), "não diz o alinhamento", "avisos"), "BundleConfig sem alinhamento passou sem aviso"
        peso = bytes(3 << 20)
        grande = aab(limite=2, base__assets__fase=peso)
        assert acusa(grande, "limite conferido é 2 MB"), "pacote acima do limite passou"
        with mock.patch.dict(globals(), LIMITE_ANTIGO_MB=2):
            grande = aab(base__assets__fase=peso)
        assert not grande["erros"] and acusa(grande, "ainda diz 2 MB", "avisos"), f"módulo base entre os dois limites passou sem aviso: {grande}"
        grande = conferir(fabricar_zip(d / "a.apk", {"AndroidManifest.xml": fabricar_axml(manifesto()), **certo, "assets/fase": peso}, b"CN=Estudio"), limite=2)
        assert not grande["erros"] and acusa(grande, "acima dos 2 MB", "avisos"), f"o limite do Google Play reprovou, ou não avisou, um APK de outra loja: {grande}"
        assert not aab(limite=2, libs={**certo, "lib/x86_64/libjogo.so": fabricar_elf() + peso})["erros"], "somou no download a arquitetura que o aparelho não baixa"
        pacote = {"musica__manifest__AndroidManifest.xml": fabricar_pxml(manifesto()), "musica__assets__tema": peso}
        separado = aab(limite=2, **pacote)
        assert not separado["erros"] and round(separado["modulos_mb"]["musica"]) == 3, "o asset pack contou no módulo base"
        ruim = conferir(fabricar_zip(d / "a.apk", {"AndroidManifest.xml": b"<manifest/>", **certo}, b"CN=Estudio"))
        assert acusa(ruim, "não li o manifesto"), "manifesto ilegível passou calado"
        assert acusa(apk(libs={"lib/arm64-v8a/libjogo.so": fabricar_elf()[:80]}), "não é uma biblioteca", "avisos"), "biblioteca cortada passou calada"

        def ipa(plist={}, privacidade={"NSPrivacyAccessedAPITypes": [{}]}, perfil={}, mais={}):
            info = {"CFBundleIdentifier": "br.estudio.jogo", "CFBundleShortVersionString": "1.2", "CFBundleVersion": "7", "DTSDKName": "iphoneos27.1",
                    "MinimumOSVersion": "15.0", "ITSAppUsesNonExemptEncryption": False, **plist}
            arquivos = {"Payload/Jogo.app/Info.plist": plistlib.dumps({k: v for k, v in info.items() if v is not None}, fmt=plistlib.FMT_BINARY), **mais}
            if privacidade is not None:
                arquivos["Payload/Jogo.app/PrivacyInfo.xcprivacy"] = plistlib.dumps(privacidade)
            if perfil is not None:
                arquivos["Payload/Jogo.app/embedded.mobileprovision"] = b"\x30\x82" + plistlib.dumps({"Entitlements": {"get-task-allow": False}, **perfil}) + b"\0fim"
            return conferir(fabricar_zip(d / "a.ipa", arquivos))

        assert not ipa()["erros"] + ipa()["avisos"], f"IPA certo reprovado: {ipa()}"

        def unity(**privacidade):  # a Unity só traz o manifesto dentro do framework dela
            quadro = "Payload/Jogo.app/Frameworks/UnityFramework.framework/"
            return ipa(privacidade=None, mais={quadro + "UnityFramework": b"x", quadro + "PrivacyInfo.xcprivacy": plistlib.dumps(privacidade)})
        certo_ios = unity(NSPrivacyAccessedAPITypes=[{}])
        assert not certo_ios["erros"] + certo_ios["avisos"], f"IPA certo da Unity reprovado: {certo_ios}"
        for caso, r, trecho, onde in (
                ("SDK antigo", ipa({"DTSDKName": "iphoneos18.5"}), "a App Store exige 26", "erros"),
                ("versão mínima antiga", ipa({"MinimumOSVersion": "12.0"}), "versão mínima do iOS 12.0", "erros"),
                ("SDK que vence logo", ipa({"DTSDKName": "iphoneos26.5"}), "exigir o 27 em abril de 2027", "avisos"),
                ("versão mínima que vence logo", ipa({"MinimumOSVersion": "14.0"}), "exigir 15 em abril de 2027", "avisos"),
                ("sem manifesto de privacidade", ipa(privacidade=None), "falta PrivacyInfo", "erros"),
                ("manifesto de privacidade vazio", ipa(privacidade={}), "nenhum motivo de API", "avisos"),
                ("rastreio sem texto", ipa(privacidade={"NSPrivacyTracking": True, "NSPrivacyAccessedAPITypes": [{}]}), "NSUserTrackingUsageDescription", "erros"),
                ("rastreio declarado na Unity", unity(NSPrivacyTracking=True, NSPrivacyAccessedAPITypes=[{}]), "NSUserTrackingUsageDescription", "erros"),
                ("manifesto só em um SDK", ipa(privacidade=None, mais={"Payload/Jogo.app/Frameworks/Anuncio.framework/PrivacyInfo.xcprivacy": plistlib.dumps({})}), "falta PrivacyInfo", "erros"),
                *((f"nome de exemplo {n}", ipa({"CFBundleIdentifier": n}), "nome de exemplo", "erros") for n in EXEMPLOS),
                ("texto de câmera vazio", ipa({"NSCameraUsageDescription": ""}), "NSCameraUsageDescription está vazio", "avisos"),
                ("sem resposta sobre criptografia", ipa({"ITSAppUsesNonExemptEncryption": None}), "criptografia", "avisos"),
                ("SDK de terceiro sem manifesto", ipa(mais={"Payload/Jogo.app/Frameworks/Anuncio.framework/Anuncio": b"x"}), "Anuncio.framework não traz", "avisos"),
                ("SDK da lista da Apple sem manifesto", ipa(mais={"Payload/Jogo.app/Frameworks/FirebaseCore.framework/FirebaseCore": b"x"}), "lista da Apple", "erros"),
                ("perfil de desenvolvimento", ipa(perfil={"Entitlements": {"get-task-allow": True}}), "perfil de distribuição", "erros"),
                ("perfil ad hoc", ipa(perfil={"ProvisionedDevices": ["x"]}), "perfil de distribuição", "erros"),
                ("sem assinatura", ipa(perfil=None), "não foi assinado", "erros")):
            assert acusa(r, trecho, onde), f"IPA passou calado, {caso}: {r}"

        def recusa(arquivo):
            with contextlib.redirect_stderr(io.StringIO()) as s:
                try:
                    return rodar(arquivo)
                except SystemExit as fim:
                    return fim.code == 2 and "não consegui ler" in s.getvalue()
                except Exception as erro:
                    return repr(erro)

        def rodar(*args):
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main([str(a) for a in args])
            return codigo, s.getvalue()

        apk()
        codigo, saida = rodar(d / "a.apk")
        assert codigo == 0 and "0 erro(s), 1 aviso(s)" in saida and "permissões: INTERNET" in saida, f"relatório errado: {saida}"
        assert rodar(d / "a.apk", "--alvo", ALVO + 1)[0] == 1, "pacote reprovado saiu com código 0"
        cru = bytearray(fabricar_zip(d / "a.apk", {"AndroidManifest.xml": fabricar_axml(manifesto())}, b"CN=Estudio", comprimir=True).read_bytes())
        cru[30 + len("AndroidManifest.xml")] = 0xFF  # tipo de bloco que o zlib não conhece
        (d / "torto.apk").write_bytes(cru)
        app = "Payload/Jogo.app/"
        for defeito, arquivo in (("compressão", d / "torto.apk"), ("sem Info.plist", fabricar_zip(d / "s.ipa", {app + "Jogo": b"x"})),
                                 ("Info.plist quebrado", fabricar_zip(d / "q.ipa", {app + "Info.plist": b"<plist><a></plist>"})),
                                 ("Info.plist sem chaves", fabricar_zip(d / "l.ipa", {app + "Info.plist": plistlib.dumps([])}))):
            assert (r := recusa(arquivo)) is True, f"arquivo estragado não virou mensagem, {defeito}: {r}"
        skill = Path(__file__).resolve().parent.parent / "SKILL.md"
        if skill.exists():
            texto = skill.read_text(encoding="utf-8")
            for numero in (f"API {ALVO}", f"{LIMITE_MB} MB", f"{LIMITE_ANTIGO_MB} MB", f"SDK do iOS {SDK_IOS}", f"iOS {IOS_MINIMO}", f"SDK {PROXIMO_SDK_IOS}", f"iOS {PROXIMO_IOS}", PROXIMA_DATA, f"{PAGINA // 1024} KB"):
                assert numero in texto, f"o SKILL.md não traz o número que o script usa: {numero}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("pacote", nargs="?")
    p.add_argument("--alvo", type=int, default=ALVO, help=f"targetSdkVersion mínimo que a loja aceita (padrão {ALVO}; 35 em Wear OS e Android Automotive, 34 em TV e XR)")
    p.add_argument("--limite-mb", type=float, default=LIMITE_MB, help=f"limite do módulo base, em MB; no APK é só aviso (padrão {LIMITE_MB})")
    p.add_argument("--sdk-ios", type=int, default=SDK_IOS, help=f"SDK mínimo do iOS (padrão {SDK_IOS})")
    p.add_argument("--ios-minimo", type=int, default=IOS_MINIMO, help=f"menor versão do iOS que o app pode mirar (padrão {IOS_MINIMO})")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.pacote:
        p.error("informe o arquivo .apk, .aab ou .ipa")
    try:
        r = conferir(a.pacote, a.alvo, a.limite_mb, a.sdk_ios, a.ios_minimo)
    except Exception as erro:  # arquivo estragado quebra em qualquer camada: zip, compressão, XML, plist ou protobuf
        p.error(f"{a.pacote}: não consegui ler ({type(erro).__name__}: {erro})")
    print(relatorio(r))
    return 1 if r["erros"] else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
