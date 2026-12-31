#!/usr/bin/env python3
"""Confere se cada assinatura de bancada/csharp/Assinaturas/ existe na documentação oficial da Unity.

As assinaturas são escritas à mão. Sem esta conferência, um nome inventado nelas faria código errado "compilar".
O resultado fica em bancada/csharp/api_conferida.json, com a versão e o dia.

Uso:
  python3 bancada/csharp/conferir_api.py            sem internet: reprova assinatura que ainda não foi conferida
  python3 bancada/csharp/conferir_api.py --abrir    abre as páginas das que faltam e grava o resultado
  python3 bancada/csharp/conferir_api.py --abrir --tudo   confere todas de novo
  python3 bancada/csharp/conferir_api.py --motor 6000.7   procura as da engine em outra versão da Unity; só relata, não grava
"""
import argparse
import datetime
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

AQUI = Path(__file__).resolve().parent
REGISTRO = AQUI / "api_conferida.json"
MOTOR = "6000.3"  # a LTS mais antiga para a qual o código é escrito; a mais nova é conferida com --motor
PACOTES = {  # espaço de nomes, ou tipo inteiro: pacote@versão em que a página foi procurada
    "UnityEngine.InputSystem": "com.unity.inputsystem@1.14", "UnityEngine.TestTools": "com.unity.test-framework@1.6", "UnityEngine.Purchasing": "com.unity.purchasing@5.6", "UnityEngine.EventSystems": "com.unity.ugui@2.0", "UnityEngine.Localization": "com.unity.localization@1.5", "UnityEditor.Localization": "com.unity.localization@1.5", "UnityEngine.UI": "com.unity.ugui@2.0", "Unity.Cinemachine": "com.unity.cinemachine@3.1", "Unity.AI.Navigation": "com.unity.ai.navigation@2.0",
    "UnityEngine.AddressableAssets": "com.unity.addressables@2.10", "UnityEngine.ResourceManagement": "com.unity.addressables@2.10", "UnityEditor.AddressableAssets": "com.unity.addressables@2.10",
    "UnityEngine.XR.Interaction.Toolkit": "com.unity.xr.interaction.toolkit@3.7", "Unity.XR.CoreUtils": "com.unity.xr.core-utils@2.5",
    "Unity.Netcode": "com.unity.netcode.gameobjects@2.14", "Unity.Services": "com.unity.services.multiplayer@2.6",
    "Unity.Services.Core": "com.unity.services.core@1.16", "Unity.Services.Authentication": "com.unity.services.authentication@3.6", "Unity.Networking": "com.unity.transport@2.6",
    "UnityEngine.Rendering.Universal": "com.unity.render-pipelines.universal@17.0", "UnityEngine.Animations.Rigging": "com.unity.animation.rigging@1.4",
    # UnityEngine.Rendering também tem tipos da engine, como AmbientMode: estes são do pacote.
    **{f"UnityEngine.Rendering.{t}": "com.unity.render-pipelines.core@17.0" for t in ("Volume", "VolumeProfile", "VolumeComponent", "VolumeParameter`1", "FloatParameter")},
}
# Existem, mas a página do tipo não as lista. O valor é onde foram lidas.
OUTRA_FONTE = {"UnityEngine.Object.GetEntityId": "UnityCsReference 6000.3, Runtime/Export/Scripting/UnityEngineObject.bindings.cs, 29/12/2026",
    # O que Awaitable.MainThreadAsync e BackgroundThreadAsync devolvem: a documentação cita os nomes, sem página deles.
    **{f"UnityEngine.{t}{m}": "UnityCsReference 6000.3, Runtime/Export/Scripting/Awaitable.Threading.cs, 30/12/2026"
       for t in ("MainThreadAwaitable", "BackgroundThreadAwaitable") for m in ("", ".GetAwaiter", ".GetResult", ".IsCompleted", ".OnCompleted")},
    **{f"Newtonsoft.Json.JsonConvert{m}": "Json.NET, Src/Newtonsoft.Json/JsonConvert.cs, 30/12/2026" for m in ("", ".SerializeObject", ".DeserializeObject")}}
# O que está marcado com [Obsolete] fica de fora: a documentação nova já não mostra, e o papel dele é só reprovar.
LISTAR = """using System; using System.Linq; using System.Reflection;
foreach (var t in Assembly.Load("UnityAssinaturas").GetTypes().Where(t => t.IsPublic || t.IsNestedPublic)) {
  Console.WriteLine($"{t.FullName}|");
  if (typeof(Delegate).IsAssignableFrom(t)) continue;
  foreach (var m in t.GetMembers(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly))
    if (!(m is ConstructorInfo || m is Type) && !m.Name.StartsWith("op_") && !(m is MethodInfo f && f.IsSpecialName) && m.Name != "value__" && m.GetCustomAttribute<ObsoleteAttribute>() == null && !new[] { "Equals", "GetHashCode", "ToString", "GetEnumerator", "Current", "MoveNext", "Reset" }.Contains(m.Name))
      Console.WriteLine($"{t.FullName}|{m.Name}");
}"""


def assinaturas():
    """Compila as assinaturas e lista {tipo: [membros]} por reflexão."""
    with tempfile.TemporaryDirectory() as d:
        shutil.copytree(AQUI / "Assinaturas", Path(d) / "Assinaturas", ignore=shutil.ignore_patterns("bin", "obj"))
        p = Path(d) / "Listar"
        p.mkdir()
        (p / "Program.cs").write_text(LISTAR, encoding="utf-8")
        (p / "Listar.csproj").write_text('<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><RollForward>Major</RollForward></PropertyGroup><ItemGroup><ProjectReference Include="../Assinaturas/Assinaturas.csproj" /></ItemGroup></Project>', encoding="utf-8")
        r = subprocess.run([os.environ.get("DOTNET", "dotnet"), "run", "--project", str(p), "-v", "q"], capture_output=True, text=True, env={**os.environ, "DOTNET_CLI_TELEMETRY_OPTOUT": "1", "DOTNET_NOLOGO": "1"})
        if r.returncode:
            sys.exit("as assinaturas não compilam:\n" + (r.stdout + r.stderr)[-3000:])
    tipos = {}
    for linha in r.stdout.splitlines():
        if "|" in linha:
            tipo, membro = linha.split("|")
            tipos.setdefault(tipo.replace("+", "."), set()).update([membro] if membro else [])
    return tipos


def pagina(tipo, sem_numero=False):
    # Tipo genérico, na documentação da engine, ora é objectpool1 (de ObjectPool<T>), ora só o nome.
    nome = re.sub(r"`(\d)", r"-\1", tipo)
    pacote = next((v for k, v in sorted(PACOTES.items(), key=lambda x: -len(x[0])) if f"{tipo}.".startswith(k + ".")), None)
    if pacote:
        return f"https://docs.unity3d.com/Packages/{pacote}/api/{nome}.html", pacote
    return f"https://docs.unity.com/en-us/engine/{MOTOR}/script-reference/{re.sub(r'-([0-9])', '' if sem_numero else lambda m: m.group(1), nome).replace('.', '/').lower()}", MOTOR


def abrir(tipo):
    """Texto da página do tipo, ou None se ela não existe."""
    achado = abrir_pagina(*pagina(tipo))
    if "`" not in tipo or pagina(tipo, sem_numero=True) == achado[:2]:
        return achado
    outra = abrir_pagina(*pagina(tipo, sem_numero=True))  # o que UnityEvent<T> herda de UnityEvent está na página da outra
    return (*(achado if achado[2] else outra)[:2], (achado[2] or "") + (outra[2] or "") or achado[2])


def abrir_pagina(url, versao):
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
                return url, versao, html.unescape(re.sub(r"<[^>]+>", " ", r.read().decode("utf-8", "ignore")))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return url, versao, None
        except Exception:
            pass
        time.sleep(2 * (tentativa + 1))
    return url, versao, ""


def outra_versao(tipos, motor):
    """Procura cada assinatura da engine (sem os pacotes) na documentação de outra versão."""
    global MOTOR
    MOTOR = motor
    da_engine = {t: ms for t, ms in tipos.items() if pagina(t)[1] == motor}
    faltam = []
    with ThreadPoolExecutor(6) as fila:
        for (t, ms), (url, _, texto) in zip(da_engine.items(), fila.map(abrir, da_engine)):
            faltam += [f"{n}: não está em {url}" for n in ([t] if not texto else [f"{t}.{m}" for m in ms if not re.search(rf"\b{re.escape(m)}\b", texto)]) if n not in OUTRA_FONTE]
    print("\n".join(faltam))
    print(f"{sum(len(ms) + 1 for ms in da_engine.values()) - len(faltam)} assinaturas da engine estão na documentação da {motor}; faltam {len(faltam)}.")
    return 1 if faltam else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--abrir", action="store_true", help="procura na documentação o que falta conferir")
    ap.add_argument("--motor", metavar="VERSAO", help="só relata o que falta na documentação dessa versão da engine")
    ap.add_argument("--tudo", action="store_true", help="com --abrir, confere todas de novo")
    op = ap.parse_args()
    tipos = assinaturas()
    if op.motor:
        return outra_versao(tipos, op.motor)
    feito = json.loads(REGISTRO.read_text(encoding="utf-8")) if REGISTRO.exists() else {}
    nomes = {t: [t, *(f"{t}.{m}" for m in sorted(ms))] for t, ms in tipos.items()}
    feito = {n: v for n, v in feito.items() if any(n in ns for ns in nomes.values())}
    falta = {t: [n for n in ns if op.tudo or n not in feito] for t, ns in nomes.items()}
    falta = {t: ns for t, ns in falta.items() if ns}
    ruins = []
    if op.abrir and falta:
        hoje = datetime.date.today().strftime("%d/%m/%Y")
        with ThreadPoolExecutor(6) as fila:
            for (t, ns), (url, versao, texto) in zip(falta.items(), fila.map(abrir, falta)):
                if texto == "":
                    ruins.append(f"{t}: a página não abriu, tente de novo ({url})")
                    continue
                for n in ns:
                    membro = n[len(t) + 1:]
                    if n in OUTRA_FONTE:
                        feito[n] = OUTRA_FONTE[n]
                    elif texto is None or (membro and not re.search(rf"\b{re.escape(membro)}\b", texto)):
                        ruins.append(f"{n}: não está em {url}")
                        feito.pop(n, None)
                    else:
                        feito[n] = f"{versao}, {hoje}"
        REGISTRO.write_text(json.dumps(dict(sorted(feito.items())), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    elif falta:
        ruins = [f"{n}: assinatura sem conferência na documentação (rode com --abrir)" for ns in falta.values() for n in ns]
    print("\n".join(ruins))
    print(f"{len(feito)} de {sum(map(len, nomes.values()))} assinaturas conferidas na documentação da Unity.")
    return 1 if ruins else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
