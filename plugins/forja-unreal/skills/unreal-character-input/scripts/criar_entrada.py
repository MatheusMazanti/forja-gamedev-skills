#!/usr/bin/env python3
"""Cria os assets de Enhanced Input a partir de uma tabela, sem clicar no editor: Input Actions, Mapping Contexts, modificadores e nomes para remapear.

Dentro da Unreal (plugin Python Editor Script Plugin ligado):
  UnrealEditor-Cmd "C:/jogo/Jogo.uproject" -run=pythonscript -script="C:/caminho/criar_entrada.py"
  ou, com o editor aberto, no console: py "C:/caminho/criar_entrada.py"
Fora dela, confere a tabela e a montagem com uma Unreal de mentira:
  python3 criar_entrada.py --teste

Rodar de novo atualiza os assets que já existem. Mude ACOES e CONTEXTOS para o seu jogo.
"""
import sys

PASTA = "/Game/Entrada"
ZONA_MORTA = 0.2

# nome: (tipo do valor, funciona com o jogo pausado, nome na tela de controles; vazio é ação que não se remapeia por inteiro)
ACOES = {
    "IA_Mover": ("AXIS2D", False, ""),
    "IA_OlharMouse": ("AXIS2D", False, ""),
    "IA_OlharAnalogico": ("AXIS2D", False, ""),
    "IA_Pular": ("BOOLEAN", False, "Pular"),
    "IA_Atacar": ("BOOLEAN", False, "Atacar"),
    "IA_Agachar": ("BOOLEAN", False, "Agachar"),
    "IA_Correr": ("BOOLEAN", False, "Correr"),
    "IA_Dash": ("BOOLEAN", False, "Dash"),
    "IA_Pausar": ("BOOLEAN", True, ""),
    "IA_Voltar": ("BOOLEAN", True, ""),  # fecha o menu: com o jogo pausado, só dispara com essa marca
}

# contexto: [(ação, tecla, modificadores na ordem, nome desta tecla na tela de controles)]
CONTEXTOS = {
    "IMC_Jogo": [
        ("IA_Mover", "W", ["trocar"], "MoverFrente"),  # tecla só dá X; trocar passa o X para o Y
        ("IA_Mover", "S", ["negar", "trocar"], "MoverTras"),
        ("IA_Mover", "A", ["negar"], "MoverEsquerda"),
        ("IA_Mover", "D", [], "MoverDireita"),
        ("IA_Mover", "Gamepad_Left2D", ["zona"], ""),
        ("IA_OlharMouse", "Mouse2D", [], ""),
        ("IA_OlharAnalogico", "Gamepad_Right2D", ["zona"], ""),
        ("IA_Pular", "SpaceBar", [], ""),
        ("IA_Pular", "Gamepad_FaceButton_Bottom", [], ""),
        ("IA_Atacar", "LeftMouseButton", [], ""),
        ("IA_Atacar", "Gamepad_FaceButton_Left", [], ""),
        ("IA_Agachar", "LeftControl", [], ""),
        ("IA_Agachar", "Gamepad_FaceButton_Right", [], ""),
        ("IA_Correr", "LeftShift", [], ""),
        ("IA_Correr", "Gamepad_LeftThumbstick", [], ""),
        ("IA_Dash", "Q", [], ""),
        ("IA_Dash", "Gamepad_RightShoulder", [], ""),
        ("IA_Pausar", "Escape", [], ""),
        ("IA_Pausar", "Gamepad_Special_Right", [], ""),
    ],
    "IMC_Menu": [
        ("IA_Voltar", "Escape", [], ""),
        ("IA_Voltar", "Gamepad_FaceButton_Right", [], ""),
        ("IA_Voltar", "Gamepad_Special_Right", [], ""),
    ],
}


def modificador(unreal, qual, dono):
    if qual == "negar":
        return unreal.new_object(unreal.InputModifierNegate, dono)
    if qual == "trocar":
        m = unreal.new_object(unreal.InputModifierSwizzleAxis, dono)
        m.set_editor_property("order", unreal.InputAxisSwizzle.YXZ)
        return m
    m = unreal.new_object(unreal.InputModifierDeadZone, dono)
    m.set_editor_property("type", unreal.DeadZoneType.RADIAL)
    m.set_editor_property("lower_threshold", ZONA_MORTA)
    m.set_editor_property("upper_threshold", 1.0)
    return m


def nomear(unreal, dono, nome):
    """O nome vai para o arquivo de quem remapeou: depois de publicar o jogo, não mude."""
    n = unreal.new_object(unreal.PlayerMappableKeySettings, dono)
    n.set_editor_property("name", nome)
    n.set_editor_property("display_name", unreal.Text(nome))
    return n


def abrir_ou_criar(unreal, nome, classe, fabrica):
    caminho = f"{PASTA}/{nome}"
    if unreal.EditorAssetLibrary.does_asset_exist(caminho):
        return unreal.EditorAssetLibrary.load_asset(caminho)
    return unreal.AssetToolsHelpers.get_asset_tools().create_asset(nome, PASTA, classe, fabrica())


def criar(unreal):
    acoes, prontos = {}, []
    for nome, (tipo, pausado, na_tela) in ACOES.items():
        a = acoes[nome] = abrir_ou_criar(unreal, nome, unreal.InputAction, unreal.InputAction_Factory)
        a.set_editor_property("value_type", getattr(unreal.InputActionValueType, tipo))
        a.set_editor_property("trigger_when_paused", pausado)
        if na_tela:
            a.set_editor_property("player_mappable_key_settings", nomear(unreal, a, na_tela))
        prontos.append(a)
    for nome, linhas in CONTEXTOS.items():
        c = abrir_ou_criar(unreal, nome, unreal.InputMappingContext, unreal.InputMappingContext_Factory)
        mapa = []
        for acao, tecla, modificadores, na_tela in linhas:
            k = unreal.Key()
            k.set_editor_property("key_name", tecla)
            m = unreal.EnhancedActionKeyMapping()
            m.set_editor_property("action", acoes[acao])
            m.set_editor_property("key", k)
            m.set_editor_property("modifiers", [modificador(unreal, q, c) for q in modificadores])
            if na_tela:
                m.set_editor_property("setting_behavior", unreal.PlayerMappableKeySettingBehaviors.OVERRIDE_SETTINGS)
                m.set_editor_property("player_mappable_key_settings", nomear(unreal, c, na_tela))
            mapa.append(m)
        # A lista vai de uma vez: map_key() devolve uma cópia, e o modificador posto nela se perde.
        if hasattr(unreal, "InputMappingContextMappingData"):
            dados = unreal.InputMappingContextMappingData()
            dados.set_editor_property("mappings", mapa)
            c.set_editor_property("default_key_mappings", dados)
        else:  # engine mais antiga: a lista ficava direto no contexto
            c.set_editor_property("mappings", mapa)
        prontos.append(c)
    for x in prontos:
        if not unreal.EditorAssetLibrary.save_loaded_asset(x):
            raise RuntimeError(f"não gravou {x.get_name()}: o arquivo está aberto por outra pessoa no controle de versão?")
    unreal.log(f"criar_entrada: {len(ACOES)} ações e {len(CONTEXTOS)} contextos em {PASTA}")


def testar():
    """Uma Unreal de mentira guarda o que o script pede. Depois, cada tecla é apertada pela conta dos modificadores."""
    import types

    class Objeto:
        def __init__(self, *a, **k):
            self.p = {}

        def set_editor_property(self, n, v):
            self.p[n] = v

        def get_name(self):
            return self.nome

    class Nomes:
        def __getattr__(self, n):
            return n

    def classe(n):
        return type(n, (Objeto,), {})
    u, disco = types.SimpleNamespace(Text=str), {}
    for n in ("InputAction", "InputMappingContext", "InputAction_Factory", "InputMappingContext_Factory", "InputModifierNegate", "InputModifierSwizzleAxis",
              "InputModifierDeadZone", "PlayerMappableKeySettings", "Key", "EnhancedActionKeyMapping", "InputMappingContextMappingData"):
        setattr(u, n, classe(n))
    for n in ("InputActionValueType", "InputAxisSwizzle", "DeadZoneType", "PlayerMappableKeySettingBehaviors"):
        setattr(u, n, Nomes())
    criados, gravados = [], []

    def create_asset(nome, pasta, tipo, fabrica):
        o = disco[f"{pasta}/{nome}"] = tipo()
        o.nome = nome
        criados.append(nome)
        return o
    u.new_object = lambda tipo, dono: tipo()
    u.log = lambda t: None
    u.AssetToolsHelpers = types.SimpleNamespace(get_asset_tools=lambda: types.SimpleNamespace(create_asset=create_asset))
    u.EditorAssetLibrary = types.SimpleNamespace(does_asset_exist=lambda c: c in disco, load_asset=disco.get, save_loaded_asset=lambda x: gravados.append(x.nome) or True)

    falhas = []

    def certo(ok, texto):
        if not ok:
            falhas.append(texto)
    criar(u)
    criar(u)  # de novo, por cima do que já existe
    certo(len(criados) == len(set(criados)) == len(ACOES) + len(CONTEXTOS), "rodar duas vezes criou asset repetido")
    certo(len(gravados) == 2 * len(criados), "algum asset ficou sem gravar")

    def apertar(m, x, y=0.0):
        for q in m.p["modifiers"]:
            tipo = type(q).__name__
            if tipo == "InputModifierNegate":
                x, y = -x, -y
            elif tipo == "InputModifierSwizzleAxis":
                x, y = (y, x) if q.p["order"] == "YXZ" else (x, y)
            else:
                t = (x * x + y * y) ** 0.5
                k = 0.0 if t < q.p["lower_threshold"] else min(1.0, (t - q.p["lower_threshold"]) / (q.p["upper_threshold"] - q.p["lower_threshold"])) / t
                x, y = x * k, y * k
        return round(x, 6) + 0.0, round(y, 6) + 0.0
    nomes = [a.p["player_mappable_key_settings"].p["name"] for c, a in disco.items() if "player_mappable_key_settings" in a.p]
    for contexto in CONTEXTOS:
        mapa = disco[f"{PASTA}/{contexto}"].p.get("default_key_mappings", Objeto()).p.get("mappings", [])
        certo(len(mapa) == len(CONTEXTOS[contexto]), f"{contexto} perdeu teclas")
        por_tecla = {m.p["key"].p["key_name"]: m for m in mapa}
        certo(len(por_tecla) == len(mapa), f"{contexto} tem a mesma tecla em duas ações")
        nomes += [m.p["player_mappable_key_settings"].p["name"] for m in mapa if "player_mappable_key_settings" in m.p]
        certo(all(m.p["action"].p["trigger_when_paused"] for m in mapa) or contexto != "IMC_Menu", "ação do menu não dispara com o jogo pausado")
        if contexto == "IMC_Jogo" and mapa:
            lidas = {t: apertar(por_tecla[t], 1.0) for t in "WASD"}
            certo(lidas == {"W": (0, 1), "S": (0, -1), "A": (-1, 0), "D": (1, 0)}, f"WASD anda para o lado errado: {lidas}")
            certo(apertar(por_tecla["Gamepad_Left2D"], 0.12) == (0, 0) and apertar(por_tecla["Gamepad_Left2D"], 0.0, 0.6) == (0, 0.5), "zona morta do analógico")
            certo("Escape" in por_tecla and por_tecla["Escape"].p["action"].nome == "IA_Pausar", "Esc não pausa")
    certo(len(nomes) == len(set(nomes)) == 9, f"nomes da tela de controles repetidos ou faltando: {sorted(nomes)}")
    certo({a for linhas in CONTEXTOS.values() for a, *_ in linhas} == set(ACOES), "ação sem tecla, ou tecla de ação que não existe")
    if falhas:
        print("\n".join(f"FALHOU: {f}" for f in falhas))
        return 1
    print(f"ok: {len(ACOES)} ações e {len(CONTEXTOS)} contextos; WASD, zona morta, pausa e nomes conferidos fora da Unreal")
    return 0


if __name__ == "__main__":
    if "--teste" in sys.argv:
        sys.exit(testar())
    try:
        import unreal
    except ImportError:
        print(__doc__)
        sys.exit(0 if "--help" in sys.argv or "-h" in sys.argv else 1)
    criar(unreal)
