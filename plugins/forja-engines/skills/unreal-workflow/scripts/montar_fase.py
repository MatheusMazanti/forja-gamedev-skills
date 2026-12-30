#!/usr/bin/env python3
"""Monta uma fase da Unreal a partir de um desenho em texto. Roda dentro do editor, sem ninguém clicar.

Uso:
  UnrealEditor-Cmd MeuJogo.uproject -run=pythonscript -script="/caminho/montar_fase.py /caminho/praia.txt"
  python3 montar_fase.py praia.txt     sem a Unreal: só confere o desenho e conta as peças
  python3 montar_fase.py --teste

O desenho:
  fase = /Game/Fases/Praia
  celula = 200
  # = /Engine/BasicShapes/Cube escala 2,2,3 z 150
  P = /Script/Engine.PlayerStart z 100
  B = /Game/Atores/BP_Bau giro 90
  chao = /Engine/BasicShapes/Cube escala 6,14,0.1 z -5
  sol = /Script/Engine.DirectionalLight z 1000 inclina -45
  ceu = /Script/Engine.SkyAtmosphere
  luz = /Script/Engine.SkyLight z 500
  ---
  #######
  #P...B#
  #######

Cada letra é uma célula, em cm. A primeira linha é a de maior X, e as colunas andam em Y; o centro do desenho fica em (0, 0).
"." é vazio, e "#" pode ser peça. Nome com mais de uma letra é uma peça só, no centro: chão, sol, céu. Uma fase nova nasce sem nada disso.
Rodar de novo só mexe no que o desenho criou: peça que continua no mesmo lugar é o mesmo ator,
com o que você ajustou nele à mão, e o que não veio do desenho fica como está.
"""
import contextlib
import io
import re
import sys
import tempfile
from pathlib import Path

try:
    import unreal
except ImportError:
    unreal = None  # fora do editor

MARCA = "planta"  # a tag dos atores que vieram do desenho


def ler_planta(texto):
    """Devolve (caminho da fase, {rótulo: peça}). O rótulo diz a letra, a linha e a coluna."""
    cabeca, traco, desenho = texto.replace("\r\n", "\n").partition("\n---\n")
    if not traco:
        raise ValueError("falta a linha --- entre as definições e o desenho")
    ajustes, tipos = {}, {}
    for n, linha in enumerate(cabeca.split("\n"), 1):
        if not linha.strip():
            continue
        nome, igual, valor = (x.strip() for x in linha.partition("="))
        if not igual or not valor:
            raise ValueError(f"linha {n}: esperava nome = valor")
        if nome in ("fase", "celula"):
            ajustes[nome] = valor
            continue
        m = re.fullmatch(r"(/\S+)((?:\s+(?:escala|z|giro|inclina)\s+\S+)*)", valor)
        if nome == "." or not m:
            raise ValueError(f"linha {n}: peça é uma letra ou um nome, o caminho do asset e, se quiser, escala x,y,z, z N, giro N ou inclina N")
        extras = dict(re.findall(r"(escala|z|giro|inclina)\s+(\S+)", m[2]))
        escala = tuple(float(x) for x in extras.get("escala", "1,1,1").split(","))
        if len(escala) != 3:
            raise ValueError(f"linha {n}: escala pede três números, como 2,2,3")
        tipos[nome] = {"asset": m[1], "escala": escala, "z": float(extras.get("z", 0)), "giro": float(extras.get("giro", 0)), "inclina": float(extras.get("inclina", 0))}
    if not ajustes.get("fase", "").startswith("/Game/"):
        raise ValueError("fase precisa ser um caminho de /Game/")
    celula, linhas = float(ajustes.get("celula", 200)), desenho.strip("\n").split("\n")
    largura, pecas = len(linhas[0]), {nome: {**tipo, "lugar": (0, 0, tipo["z"])} for nome, tipo in tipos.items() if len(nome) > 1}
    for i, linha in enumerate(linhas):
        if len(linha) != largura:
            raise ValueError(f"desenho, linha {i + 1}: tem {len(linha)} colunas, e a primeira tem {largura}")
        for j, letra in enumerate(linha):
            if letra == ".":
                continue
            if letra not in tipos:
                raise ValueError(f"desenho, linha {i + 1}, coluna {j + 1}: '{letra}' não foi definida")
            tipo = tipos[letra]
            lugar = (((len(linhas) - 1) / 2 - i) * celula, (j - (largura - 1) / 2) * celula, tipo["z"])
            pecas[f"{letra}_{i + 1:02}_{j + 1:02}"] = {**tipo, "lugar": lugar}
    return ajustes["fase"], pecas


def o_que_falta(pecas):
    """O que faz a fase nova não dar para jogar."""
    return [aviso for falta, aviso in (
        ("chao" not in pecas, "o desenho não tem a peça chao: em uma fase nova, o jogador nasce e cai"),
        (not any("Light" in p["asset"] for p in pecas.values()), "o desenho não tem luz: uma fase nova fica escura"),
        (not any(p["asset"].endswith(".PlayerStart") for p in pecas.values()), "o desenho não tem PlayerStart: o jogador nasce na origem"),
    ) if falta]


def montar(texto):
    """Dentro do editor. Devolve (criados, mantidos, apagados)."""
    fase, pecas = ler_planta(texto)
    niveis = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    atores = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    assets = unreal.get_editor_subsystem(unreal.EditorAssetSubsystem)
    # Antes de abrir a fase: um caminho errado não pode deixar a cena pela metade.
    fontes = {}
    for caminho in {p["asset"] for p in pecas.values()}:
        fontes[caminho] = unreal.load_class(None, caminho) if caminho.startswith("/Script/") else assets.load_asset(caminho)
        if not fontes[caminho]:
            raise RuntimeError(f"{caminho} não existe")
    # Da 5.9 em diante, dá para recusar a troca quando a fase aberta tem mudança por salvar. Antes, a mudança se perdia em silêncio.
    recusar = [unreal.LevelEditorUnsavedChangesPolicy.FAIL] if hasattr(unreal, "LevelEditorUnsavedChangesPolicy") else []
    if not (niveis.load_level(fase, *recusar) if assets.does_asset_exist(fase) else niveis.new_level(fase)):
        raise RuntimeError(f"não foi possível abrir {fase}")
    antigos = {a.get_actor_label(): a for a in atores.get_all_level_actors() if a.actor_has_tag(MARCA)}
    apagados = [a for rotulo, a in antigos.items() if rotulo not in pecas]
    for ator in apagados:
        atores.destroy_actor(ator)
    criados = 0
    for rotulo, p in pecas.items():
        lugar, giro, ator = unreal.Vector(*p["lugar"]), unreal.Rotator(roll=0, pitch=p["inclina"], yaw=p["giro"]), antigos.get(rotulo)
        if ator:
            ator.set_actor_location_and_rotation(lugar, giro, False, True)
        else:
            criar = atores.spawn_actor_from_class if p["asset"].startswith("/Script/") else atores.spawn_actor_from_object
            ator = criar(fontes[p["asset"]], lugar, giro)
            if not ator:
                raise RuntimeError(f"{p['asset']} não pode ser posto em uma fase")
            ator.set_editor_property("tags", [MARCA])
            ator.set_actor_label(rotulo)
            ator.set_folder_path("Planta")
            criados += 1
        ator.set_actor_scale3d(unreal.Vector(*p["escala"]))
    if not niveis.save_current_level():
        raise RuntimeError(f"não foi possível salvar {fase}: está bloqueada por outra pessoa?")
    return criados, len(pecas) - criados, len(apagados)


def main(args):
    if args == ["--teste"]:
        return testar()
    arquivo = " ".join(args)  # caminho com espaço, dentro do -script, pode chegar partido
    if not args or args[0] in ("-h", "--help") or not Path(arquivo).is_file():
        print(f"não achei o desenho {arquivo}" if args and args[0] not in ("-h", "--help") else __doc__)
        return 0 if args and args[0] in ("-h", "--help") else 2
    texto = Path(arquivo).read_text(encoding="utf-8-sig")
    try:
        fase, pecas = ler_planta(texto)
    except ValueError as e:
        print(f"{arquivo}: {e}")
        return 1
    for aviso in o_que_falta(pecas):
        print(f"confira: {aviso}")
    if unreal:
        print("montar_fase: %d criados, %d mantidos, %d apagados" % montar(texto))
        return 0
    print(f"{fase}: {len(pecas)} peças. Rode dentro da Unreal para montar")
    return 0


def testar():
    """A parte pura, e a montagem em um editor de mentira que anota as chamadas."""
    global unreal
    falhas = []

    def espera(caso, certo):
        if not certo:
            falhas.append(caso)

    PLANTA = "fase = /Game/Fases/Praia\ncelula = 200\n# = /Engine/BasicShapes/Cube escala 2,2,3 z 150\nP = /Script/Engine.PlayerStart z 100 giro 90\n---\n###\n#P#\n..#\n"
    fase, pecas = ler_planta(PLANTA.replace("\n", "\r\n"))
    espera("fase e contagem", fase == "/Game/Fases/Praia" and len(pecas) == 7)
    espera("lugar da peça: a primeira linha é a de maior X, e a coluna anda em Y", pecas["#_01_03"]["lugar"] == (200, 200, 150) and pecas["#_03_03"]["lugar"] == (-200, 200, 150))
    espera("escala e giro", pecas["#_01_01"]["escala"] == (2, 2, 3) and pecas["P_02_02"]["giro"] == 90 and pecas["P_02_02"]["lugar"] == (0, 0, 100))
    INTEIRA = PLANTA.replace("---", "chao = /Engine/BasicShapes/Cube escala 6,6,0.1 z -5\nsol = /Script/Engine.DirectionalLight z 1000 inclina -45\n---")
    _, com_chao = ler_planta(INTEIRA)
    espera("peça com nome vai uma vez, no centro", len(com_chao) == 9 and com_chao["chao"]["lugar"] == (0, 0, -5) and com_chao["sol"]["inclina"] == -45)
    espera("não avisou que falta chão e luz", len(o_que_falta(pecas)) == 2 and not o_que_falta(com_chao) and len(o_que_falta({})) == 3)
    for caso, troca in {"desenho torto": ("..#", "..#."), "letra sem definição": ("..#", "..X"), "sem a linha ---": ("---", ""), "escala sem três números": ("2,2,3", "2,2"), "fase fora de /Game/": ("/Game/Fases", "/Fases"), "linha sem valor": ("celula = 200", "celula")}.items():
        try:
            ler_planta(PLANTA.replace(*troca))
            espera(f"aceitou {caso}", False)
        except ValueError:
            pass

    with tempfile.TemporaryDirectory() as d:
        arquivo = Path(d) / "Ana Maria" / "praia do sul.txt"
        arquivo.parent.mkdir()
        arquivo.write_text(PLANTA, encoding="utf-8")
        for caso, args, codigo, diz in [("não juntou o caminho com espaço", str(arquivo).split(" "), 0, "7 peças"), ("não avisou que falta chão e luz", [str(arquivo)], 0, "confira: o desenho não tem a peça chao"),
                                        ("argumento errado saiu com 0", [str(arquivo), "x"], 2, "não achei o desenho"), ("sem argumento saiu com 0", [], 2, "Uso:"), ("a ajuda é sucesso", ["--help"], 0, "Uso:")]:
            saida = io.StringIO()
            with contextlib.redirect_stdout(saida):
                veio = main(args)
            espera(caso, veio == codigo and diz in saida.getvalue())

    class Ator:
        def __init__(self, fonte, lugar, tags=()):
            self.fonte, self.lugar, self.tags, self.rotulo, self.escala = fonte, lugar, list(tags), "", None
        actor_has_tag = lambda s, t: t in s.tags
        get_actor_label = lambda s: s.rotulo
        set_actor_label = lambda s, r: setattr(s, "rotulo", r)
        set_editor_property = lambda s, nome, v: setattr(s, nome, v)
        set_folder_path = lambda s, p: None
        set_actor_scale3d = lambda s, v: setattr(s, "escala", v)
        set_actor_location_and_rotation = lambda s, lugar, giro, varrer, teleportar: setattr(s, "lugar", lugar)

    class Editor:
        """Faz o papel dos três subsistemas e do módulo unreal."""
        def __init__(self):
            self.cena, self.fases, self.salvou, self.aberta = [], set(), 0, None
        LevelEditorSubsystem = EditorActorSubsystem = EditorAssetSubsystem = None
        get_editor_subsystem = lambda s, _: s
        Vector = staticmethod(lambda x, y, z: (x, y, z))
        Rotator = staticmethod(lambda roll, pitch, yaw: (pitch, yaw))
        load_class = lambda s, dono, c: c
        load_asset = lambda s, c: None if "NaoExiste" in c else c
        does_asset_exist = lambda s, c: c in s.fases
        LevelEditorUnsavedChangesPolicy = type("Politica", (), {"FAIL": "recusar"})
        load_level = lambda s, c, politica=None: setattr(s, "aberta", politica) or True
        new_level = lambda s, c: s.fases.add(c) or setattr(s, "aberta", "nova") or True
        get_all_level_actors = lambda s: list(s.cena)
        destroy_actor = lambda s, a: s.cena.remove(a)
        save_current_level = lambda s: setattr(s, "salvou", s.salvou + 1) or True

        def spawn_actor_from_object(self, fonte, lugar, giro):
            self.cena.append(Ator(fonte, lugar))
            self.cena[-1].giro = giro
            return self.cena[-1]
        spawn_actor_from_class = spawn_actor_from_object

    unreal = Editor()
    espera("primeira montagem", montar(PLANTA) == (7, 0, 0) and unreal.aberta == "nova" and unreal.salvou == 1)
    amao = Ator("/Game/Luz", (0, 0, 0))
    jogador = next(a for a in unreal.cena if a.rotulo == "P_02_02")
    unreal.cena.append(amao)
    espera("rodar de novo não troca os atores", montar(PLANTA) == (0, 7, 0) and jogador in unreal.cena and unreal.aberta == "recusar")
    espera("só mexe no que o desenho mudou", montar(PLANTA.replace("\n..#", "\n..P")) == (1, 6, 1) and jogador in unreal.cena)
    espera("apagou o que foi posto à mão", amao in unreal.cena)
    espera("mudar a altura move o ator que já existe", montar(PLANTA.replace("z 100", "z 120")) and jogador.lugar == (0, 0, 120))
    antes = list(unreal.cena)
    try:
        montar(PLANTA.replace("BasicShapes/Cube", "NaoExiste"))
        espera("aceitou asset que não existe", False)
    except RuntimeError:
        espera("asset errado mexeu na cena", unreal.cena == antes)
    unreal.cena.clear()
    montar(INTEIRA)
    espera("o sol nasceu na horizontal", {a.rotulo: a.giro for a in unreal.cena if a.rotulo in ("sol", "P_02_02")} == {"sol": (-45, 0), "P_02_02": (0, 90)})
    unreal = None
    print("\n".join(f"FALHOU: {f}" for f in falhas) or "OK")
    return 1 if falhas else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):  # dentro do editor, a saída é a do Output Log
        sys.stdout.reconfigure(encoding="utf-8")
    codigo = main(sys.argv[1:])
    if codigo or not unreal:
        sys.exit(codigo)
