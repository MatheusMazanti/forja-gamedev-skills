# Studio, MCP, arquivos e CI

Não executado aqui; confirme na sua versão. A exceção está dita: Rojo, `luau` e `luau-lsp` rodaram neste projeto em 30/12/2026.

O texto oficial está em [Roblox/creator-docs](https://github.com/Roblox/creator-docs), aberto em 30/12/2026. O arquivo `content/en-us/studio/mcp.md` é a página `create.roblox.com/docs/studio/mcp`, e o mesmo vale para os outros.

## O MCP da Roblox

Vem dentro do Studio, só no Windows e no macOS. Um agente na nuvem escreve Luau, mas não alcança o Studio.

1. No Claude Code: `/plugin`, busque "Roblox Studio" (o [plugin é da Roblox](https://github.com/Roblox/roblox-studio-agent-plugin), MIT) e instale.
2. No Studio: abra o **Assistant**, depois **… > Manage MCP Servers**, e ligue **Enable Studio as MCP server**.
3. Peça "liste os Studios abertos". O nome do lugar precisa aparecer.

Sem o plugin, no `.mcp.json`:

```json
{ "mcpServers": { "Roblox_Studio": { "command": "cmd.exe", "args": ["/c", "%LOCALAPPDATA%\\Roblox\\mcp.bat"] } } }
```

No macOS, `"command": "/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP"`, sem `args`.

| Para | Ferramenta |
|---|---|
| ler e mudar script | `script_read`, `script_grep`, `multi_edit` |
| olhar a árvore e um objeto | `search_game_tree`, `inspect_instance` |
| rodar Luau | `execute_luau`, dizendo onde: `Edit`, `Client` ou `Server` |
| jogar | `start_stop_play`, `character_navigation`, `user_keyboard_input`, `screen_capture` |
| ler erros | `get_console_output` |
| guardar versão, sem publicar | `save_place` |

- **Projeto com Rojo ou Script Sync:** mude o arquivo no disco, e não com `multi_edit`. No Rojo, a mudança feita no Studio some na próxima sincronização.
- **Toda chamada leva `studio_id`.** Com dois Studios abertos, confira o nome antes. O número muda quando o lugar fecha.
- **O alcance é maior que o lugar aberto:** o cliente MCP pode abrir e mudar qualquer lugar da conta.
- **Dinheiro e jogadores:** o MCP também chama o Open Cloud, e cada jogo começa no nível **Balanced**. Escopos que publicam, vendem ou punem ficam desligados até a tarefa pedir. As permissões ficam em **MCP > MCP Permissions**, no canto do Studio.
- **DataStore por `execute_luau` é o do jogo publicado.** Faça isso em um jogo de teste.
- **Várias pessoas:** `start_stop_play` abre um cliente. Para dois ou mais, veja `StudioTestService`, em [publicar.md](publicar.md).

Fontes, abertas em 30/12/2026: [MCP do Studio](https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/mcp.md), [Open Cloud pelo MCP](https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/mcp-open-cloud.md) e o [aviso no servidor antigo](https://github.com/Roblox/studio-rust-mcp-server).

## Só no Studio ou no painel

- Terreno, mapa, iluminação e `MeshPart`: o Rojo não sincroniza malha.
- Ajustes que script não muda: `StreamingEnabled` e os outros de streaming, `SignalBehavior`, `PlayerCharacterDestroyBehavior`.
- Produtos, passes, preços, público, questionário de idade e reinício de servidores: painel em `create.roblox.com`.

Quando a tarefa cair aqui, entregue uma lista com o caminho do menu e o valor de cada campo.

## Qual fluxo escolher

| Situação | Fluxo |
|---|---|
| um lugar, menos de cinco pessoas | Studio com Script Sync: scripts no disco e no Git, resto no Studio |
| vários lugares, ou cinco pessoas ou mais | Rojo parcial: o Git manda no código; arte e mapa ficam no lugar |
| revisão até de modelo e imagem | Rojo completo, com CI. Dá trabalho, e poucos precisam |

O limite de cinco pessoas é da [comparação oficial](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/file-based-workflows.md), aberta em 30/12/2026.

**Script Sync.** No Explorer, botão direito na pasta, **Script Sync > Sync with Directory…**. Dê ao diretório o nome do serviço, como `src/ReplicatedStorage/`: é por ele que o `conferir_roblox.py` sabe onde o script mora. Ele ignora tudo que não é script nem pasta, e perde atributo e etiqueta de script: use etiqueta em peça, e não em script.

**Rojo.** `rojo plugin install`, depois `rojo serve`, e **Connect** no plugin do Studio. Trave as versões para a equipe com o Rokit, em `rokit.toml`:

```text
[tools]
rojo = "rojo-rbx/rojo@7.8.1"
luau-lsp = "JohnnyMorganz/luau-lsp@1.71.0"
```

Dois campos do `*.project.json` evitam desastre:

```json
{
  "name": "MeuJogo",
  "servePlaceIds": [111111],
  "tree": {
    "$className": "DataModel",
    "ReplicatedStorage": {
      "Jogo": { "$path": "src/ReplicatedStorage" },
      "Arte": { "$className": "Folder", "$ignoreUnknownInstances": true }
    }
  }
}
```

`servePlaceIds` impede sincronizar no jogo errado. `$ignoreUnknownInstances` guarda o que o artista criou: dentro de um `$path`, o padrão é apagar. Um lugar que já existe vira projeto com `rojo syncback`, da 7.7 em diante.

Fontes, abertas em 30/12/2026: [Script Sync](https://github.com/Roblox/creator-docs/blob/main/content/en-us/scripting/sync.md), [Rojo](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/rojo/index.md), [Rojo parcial](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/rojo/partially-managed.md) e o [registro de mudanças do Rojo](https://github.com/rojo-rbx/rojo/blob/v7.8.1/CHANGELOG.md).

## `require` que roda dentro e fora do Studio

`require("./Sessao")` procura ao lado do script nos dois mundos: é por isso que os testes rodam no `luau`. `../` sobe um nível, `@self/` é o próprio script e `@game/` parte da raiz do jogo. Por texto, o `require` não espera o módulo chegar: no cliente, módulo que pode demorar pede `WaitForChild`.

O `luau` puro não conhece `game`, `task` nem `Instance`. Um módulo que use isso só é testável se receber de fora, como faz `Perfis.luau`.

[Referência do `require`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/globals/LuaGlobals.yaml), aberta em 30/12/2026.

## Na integração contínua

Uma máquina Linux faz tudo menos jogar:

1. `python3 conferir_roblox.py .`
2. `luau testes/rodar.luau`
3. `rojo sourcemap` e `luau-lsp analyze`. Ele sai com 0 quando só acha API obsoleta: reprove também se a saída tiver `DeprecatedApi`.
4. `rojo build -o jogo.rbxl`.
5. Publicar no **jogo de teste**: `rojo upload`, ou a API de lugares. Desde a 7.8.0, o Rojo pede a permissão `universe:publish`, em chave de **pessoa**, e não de grupo. Pela API, sem `"published": true` o envio vira só uma versão guardada.

A API não atualiza `SurfaceAppearance`, `PartOperation`, `EditableImage`, `EditableMesh` nem `BaseWrap`: mudou um deles, publique pelo Studio.

No Windows ou no macOS com o Studio instalado, dá para rodar um script dentro do lugar e sair:

```bash
RobloxStudio.exe --task RunScript --localPlaceFile jogo.rbxl --runScriptFile C:\jogo\fumaca.luau --outputFile saida.log --quitAfterExecution
```

Fontes, abertas em 30/12/2026: [publicação por API](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud/guides/usage-place-publishing.md) e [linha de comando do Studio](https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/cli.md).
