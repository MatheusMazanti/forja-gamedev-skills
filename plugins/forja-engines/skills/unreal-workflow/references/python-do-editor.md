# Python do editor: montar fase e assets sem abrir binário

O agente não lê `.uasset` nem `.umap`. Ele escreve um script, a Unreal executa e grava o arquivo certo. Os nomes da API foram conferidos na referência da 5.9; nada desta página rodou no editor: não executado aqui, confirme na sua versão. O script de fase tem autoteste em um editor de mentira.

## Ligar

No `.uproject`, em `Plugins`, ou em *Edit > Plugins*:

```json
{ "Name": "PythonScriptPlugin", "Enabled": true },
{ "Name": "EditorScriptingUtilities", "Enabled": true }
```

O Python vem dentro da engine. O manual fala em 3.11.8 e as notas da 5.9 em 3.13.17: confira com `import sys; print(sys.version)` antes de usar algo recente. Python só existe no editor: nada dele vai para o jogo.

## Rodar

| Jeito | Quando | Comando |
|---|---|---|
| Commandlet | no terminal e no CI; não abre fase sozinho | `-run=pythonscript -script="C:/caminho/script.py argumentos"` |
| Editor inteiro | o script precisa da fase inicial carregada | `-ExecutePythonScript="C:/caminho/script.py"` |
| Editor aberto | experimentar | no console, `py "C:/caminho/script.py"` |
| MCP | o agente já está ligado ao editor | `execute_python` |

Não use `py` dentro de `-ExecCmds`: o script roda antes de o editor estar pronto. O comando completo de cada sistema está em [comandos.md](comandos.md).

## Uma fase a partir de um desenho

O script [montar_fase.py](../scripts/montar_fase.py) lê um arquivo de texto e monta a fase. O desenho entra no Git, e a mudança aparece no *diff*:

```text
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
```

```bash
python3 montar_fase.py praia.txt    # sem a Unreal: acha letra errada e linha torta em um segundo
"$UE/Engine/Binaries/Linux/UnrealEditor-Cmd" "$P" -run=pythonscript -script="$PWD/montar_fase.py $PWD/praia.txt"
```

- **Uma fase nova nasce vazia:** sem chão, o jogador cai, e sem luz ele não vê nada. As quatro linhas com nome põem uma peça só, no centro. O cubo tem 100 cm, então a escala do chão é o número de linhas e de colunas vezes a célula, dividido por 100. O script avisa quando falta chão, luz ou *Player Start*.
- **Rodar de novo não refaz a fase.** Peça que continua no mesmo lugar é o mesmo ator, com o que você ajustou nele e com o GUID que o save usa. O que você pôs à mão fica.
- **Caminho de asset errado** para antes de tocar na cena.
- **Classe da engine ou sua, em C++:** `/Script/Modulo.Classe`, sem a letra da frente. **Blueprint e malha:** `/Game/...`, sem extensão.
- **Pasta com espaço no nome:** se a engine entregar o caminho do desenho partido, o script junta. No caminho do próprio script, evite.
- Com o editor aberto em outra fase, salve antes: criar uma fase nova fecha a atual.

## Escrever o seu

```python
import unreal

# Um material diferente para cada cor, a partir de um pai
ferramentas = unreal.AssetToolsHelpers.get_asset_tools()
pai = unreal.load_asset("/Game/Materiais/M_Base")
for nome, cor in {"Vermelho": (0.8, 0.1, 0.1), "Azul": (0.1, 0.2, 0.8)}.items():
    caminho = f"/Game/Materiais/MI_{nome}"
    if unreal.EditorAssetLibrary.does_asset_exist(caminho):
        continue
    mi = ferramentas.create_asset(f"MI_{nome}", "/Game/Materiais", unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    unreal.MaterialEditingLibrary.set_material_instance_parent(mi, pai)
    unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(mi, "Cor", unreal.LinearColor(*cor, 1.0))
    unreal.EditorAssetLibrary.save_loaded_asset(mi)
```

1. **Faça de um jeito que dê para rodar duas vezes:** confira se o asset existe antes de criar.
2. **Mude valor com `set_editor_property`,** e não direto no objeto: é o que dispara as mesmas correções do painel *Details*.
3. **Salve o que mudou.** Asset alterado e não salvo some quando o commandlet termina.
4. **Mover ou renomear asset é com a API,** nunca com `os.rename`: os outros assets apontam para o caminho.
5. **Agrupe com `unreal.ScopedEditorTransaction("nome")`** quando rodar com o editor aberto. Um *Ctrl+Z* desfaz tudo.
6. **Erro é exceção.** Commandlet com exceção termina com código diferente de zero, e o CI vê.
7. **Função sua em C++ aparece no Python** com `UFUNCTION(BlueprintCallable)`, ou `meta = (PythonCallable)` se não deve aparecer no Blueprint. O nome vira minúsculo com `_`.

A referência inteira da sua instalação, com os plugins do projeto, está em `Intermediate/PythonStub/unreal.py`, que `unreal.generate_stub_file()` escreve. Procure nela antes de adivinhar um nome.

## Armadilhas

- **`load_level` sem dizer o que fazer com mudança não salva.** O manual diz que ele recusa, a referência da 5.9 diz que ele descarta. Passe `unreal.LevelEditorUnsavedChangesPolicy.FAIL`. Antes da 5.9 esse parâmetro não existe, e a mudança se perde.
- **World Partition:** `get_all_level_actors` só vê o que está carregado.
- **Blueprint que o script lê como tipo novo.** Na 5.9, um Blueprint aparece com o próprio tipo, `BP_Bau_C`. Script da 5.8 que compara `type(x)` com a classe C++ para de casar. Use `isinstance`.
- **O gráfico do Blueprint não é o forte do Python.** Para mudar nós, use o MCP, ou escreva a lógica em C++.

Fontes, abertas em 30/12/2026: [Python no editor](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python), [notas da 5.9](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes) e a referência de [`LevelEditorSubsystem`](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LevelEditorSubsystem?application_version=5.9), [`EditorActorSubsystem`](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorActorSubsystem?application_version=5.9), [`EditorAssetSubsystem`](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorAssetSubsystem?application_version=5.9), [`AssetTools`](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetTools?application_version=5.9) e do [módulo `unreal`](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/module/unreal?application_version=5.9).
