# Unreal MCP: o agente dentro do editor

Na Unreal 5.9 o servidor vem com a engine. Esta página foi escrita a partir da documentação da Epic, listada no fim; não executado aqui, confirme na sua versão. O recurso é experimental: nomes e formatos mudam entre versões. O risco de qualquer MCP e a comparação com as outras engines estão na `engine-mcp`.

## Vale a pena?

| Tarefa | Caminho |
|---|---|
| C++, `Build.cs`, `.ini`, testes, empacotar | arquivos e terminal. O MCP não ajuda |
| Criar muitos assets, montar fase a partir de dados | [Python do editor](python-do-editor.md): repete igual e roda no CI |
| Ler ou mudar um Blueprint, um material, um widget | MCP. É o que o arquivo binário esconde |
| Ver a cena, medir quadro, achar o ator selecionado | MCP |

## Ligar, na 5.9

1. *Edit > Plugins*: **Unreal MCP** (por dentro, `ModelContextProtocol`) já vem ligado. Ligue **All Toolsets** e reinicie. Sem ele, o servidor abre e não oferece ferramenta nenhuma. Quer menos? Ligue só os *toolsets* que vai usar.
2. O servidor sobe com o editor, em `http://127.0.0.1:8000/mcp`. Para conferir: *Edit > Editor Preferences > Agentic Workflows > Model Context Protocol*, opção *Auto Start Server*. O *Output Log* mostra o endereço, ou o motivo de não ter subido.
3. Escolha como o agente entra:

**No terminal.** No console do editor:

```text
ModelContextProtocol.GenerateClientConfig ClaudeCode
```

Também aceita `Cursor`, `VSCode`, `Gemini`, `Codex` e `All`. O arquivo sai assim:

```json
{ "mcpServers": { "unreal-mcp": { "type": "http", "url": "http://127.0.0.1:8000/mcp" } } }
```

| Sua engine | Onde o `.mcp.json` nasce |
|---|---|
| Instalada (Launcher ou `.zip`) | na raiz do projeto |
| Compilada do código-fonte | na raiz da **engine**, mesmo com o projeto em outro lugar. Copie a entrada para o `.mcp.json` do projeto |

Abra o agente **na pasta do arquivo**, com o editor já aberto. No Claude Code, rode `/mcp`: `unreal-mcp` precisa aparecer conectado. Depois peça "liste os atores da fase aberta" e compare com o *Outliner*. Rodar o comando de novo atualiza a porta e mantém as outras entradas; o `.codex/config.toml` é a exceção, que só é escrito uma vez.

**No painel, sem arquivo nenhum.** *Window > Unreal Assistant* roda Claude Code, Codex, Cursor, OpenCode ou Antigravity dentro do editor, com a sua conta:

1. `npm install -g @agentclientprotocol/claude-agent-acp`, com esse nome inteiro. Pacote sem o `@agentclientprotocol/` é de outra pessoa.
2. Reinicie o editor. No macOS, abra o editor pelo Terminal, senão ele não acha o Node.
3. *Editor Preferences > General > Unreal Assistant > External Agent*: escolha o agente, ligue *Use External Agent* e aprove.

No painel, o agente compila C++ com Live Coding e não consegue fechar e abrir o editor. Mudou cabeçalho? Use o terminal.

## Na 5.8

O plugin existe, com mais passos: ligue os dois plugins no `.uproject` e suba o servidor à mão com `ModelContextProtocol.StartServer`. O [guia do plugin de skills da Epic](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin/blob/main/skills/unreal-mcp/references/setup.md), lido em 30/12/2026, ainda descreve esse caminho. As skills da Epic ensinam o Claude Code a usar as ferramentas:

```text
/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official
```

## Como o agente usa

Por padrão, a lista traz quatro ferramentas, e não centenas:

| Ferramenta | Para |
|---|---|
| `list_toolsets` | o que há |
| `describe_toolsets` | as ferramentas de um conjunto |
| `describe_tools` | os parâmetros de uma |
| `call_tool` | chamar |

- **Uma chamada por vez.** Elas rodam na thread do jogo. Trabalho dependente vai em sequência.
- **Muitas edições? Um script.** `execute_python`, do *PythonScriptingTools*, faz em uma chamada o que seriam cinquenta. Os `import` ficam no começo, e o resultado é a última expressão.
- **O Claude Code desiste depois de uns 120 s.** Divida cozimento, varredura de assets e testes longos.
- **Confira qual editor respondeu.** O `initialize` devolve o nome do projeto e o número do processo, e o Claude Code não mostra. Nele, peça o nome da fase aberta.
- **Ferramenta nova não aparece?** `ModelContextProtocol.RefreshTools`, e reconecte o agente.

## Vários editores

Cada editor tem o seu servidor e precisa de uma porta. Agente que abre o próprio editor:

```bash
UnrealEditor MeuJogo.uproject -ModelContextProtocolPort=8001
```

Depois, uma entrada com outro nome no `.mcp.json`, escrita à mão: o gerador sempre usa `unreal-mcp`. Sem a porta, o segundo editor não sobe o servidor, e o agente fala com o primeiro achando que é o dele.

## Sem janela

Commandlet não liga o servidor sozinho. Passe `-ModelContextProtocolStartServer`. A mesma opção vale em jogo empacotado, onde só aparecem as ferramentas marcadas com `AIRuntimeCallable`: confira a lista antes de publicar.

## Segurança

- **Não há senha.** Qualquer programa da máquina, e qualquer página servida de `localhost`, chama as ferramentas. Só use em computador seu.
- **Nunca abra para a rede.** Por padrão ele só escuta a própria máquina. Projeto que muda `DefaultBindAddress` de `[HTTPServer.Listeners]` para `any` expõe o editor junto.
- **`execute_python` é acesso total** ao projeto e ao disco. Deixe com confirmação.
- **Commit antes de cada sessão.** Nem toda edição entra no *Undo*.
- **Instruções da equipe** ficam em *Project Settings > Agentic Workflows > Model Context Protocol > Instructions*, e vão no `DefaultGame.ini`: pasta que não se mexe, prefixos, fase de teste.

## Console e linha de comando

| Comando | Faz |
|---|---|
| `ModelContextProtocol.StartServer [porta]` | sobe o servidor |
| `ModelContextProtocol.StopServer` | para e fecha as sessões |
| `ModelContextProtocol.RefreshTools` | lê as ferramentas de novo |
| `ModelContextProtocol.GenerateClientConfig <cliente>` | escreve a configuração |
| `Log LogModelContextProtocol Verbose` | mostra tudo no *Output Log* |
| `-ModelContextProtocolStartServer` | sobe junto com o editor, commandlet ou jogo |
| `-ModelContextProtocolPort=N` | troca a porta |

Fontes, abertas em 30/12/2026: [Unreal MCP](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor), [agentes no Unreal Assistant](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-external-ai-agents-in-the-unreal-assistant-panel-in-unreal-engine), [Python com agentes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-python-with-ai-agents-in-unreal-engine) e o [README do plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin). O README diz que o servidor aceita chamadas ao mesmo tempo e organiza a fila; o manual pede uma por vez. Siga o manual.
