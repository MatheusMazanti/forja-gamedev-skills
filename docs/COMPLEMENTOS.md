# O que instalar junto com a Forja

A Forja ensina técnica, números e método, e prova o que ensina em Godot e three.js. Ela não substitui a ferramenta oficial de cada engine. Esta página diz o que somar, sob qual licença e com que cuidado.

**Como ler:** li o README e a licença de cada repositório em 30/12/2026. Não instalei nenhum, salvo quando a linha diz. Os comandos são os que o próprio projeto publica. Confira a página antes de rodar.

## Por engine

| Engine | Instale junto | Licença | Comando no Claude Code |
|---|---|---|---|
| **Unity** | [unity-agent-plugin](https://github.com/Unity-Technologies/unity-agent-plugin), oficial | Unity Companion License | `/plugin marketplace add Unity-Technologies/unity-agent-plugin`<br>`/plugin install unity@unity-agent-plugin` |
| **Unity**, para o agente mexer no editor | [Unity CLI](https://docs.unity.com/en-us/unity-cli), oficial; editor aberto pede a Unity 6.0 ou mais nova | não conferimos a licença | veja `unity-workflow` |
| **Unity** antes da 6.0, ou cliente sem terminal | [unity-mcp](https://github.com/CoplayDev/unity-mcp), da CoplayDev; de Unity 2021.3 em diante | MIT | pelo menu da Unity: veja `engine-mcp` |
| **Unreal** | [plugin da Epic](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin), oficial | MIT | `/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official` |
| **Unreal**, em C++ | [unreal-engine-skills](https://github.com/quodsoler/unreal-engine-skills), da comunidade | MIT | `npx skills add quodsoler/unreal-engine-skills` |
| **Godot** | nada é obrigatório. Para testes do jogo, [gdUnit4](https://github.com/godot-gdunit-labs/gdUnit4); para conversa, [Dialogue Manager](https://github.com/nathanhoad/godot_dialogue_manager) | MIT | complementos do Godot, pela AssetLib |
| **Phaser** | [skills do Phaser](https://github.com/phaserjs/skills), oficiais; há uma cópia por versão | MIT | `/plugin marketplace add phaserjs/skills`<br>`/plugin install phaser@phaserjs` |
| **Roblox** | [plugin da Roblox](https://github.com/Roblox/roblox-studio-agent-plugin), oficial | MIT | `/plugin`, busque "Roblox Studio" |
| **Roblox**, em Luau | [roblox-skills](https://github.com/EL4CTEO/roblox-skills), da comunidade | MIT | `/plugin marketplace add EL4CTEO/roblox-skills`<br>`/plugin install roblox-skills@roblox-skills` |
| **Roblox**, para dados de jogador | [ProfileStore](https://github.com/MadStudioRoblox/ProfileStore), da comunidade | Apache-2.0 | copie o módulo para o projeto; veja `roblox-workflow` |
| **Realidade virtual no Quest** | [agentic-tools](https://github.com/meta-quest/agentic-tools), da Meta | Apache-2.0 | `/plugin marketplace add meta-quest/agentic-tools`<br>`/plugin install meta-vr@meta-vr` |

## Para arte e publicação

| Para | Instale junto | Licença | Observação |
|---|---|---|---|
| Modelar no Blender com o agente | [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender) | GPL-3.0 | o servidor abriu aqui em 29/12/2026, sem o Blender conectado; veja `engine-mcp` |
| Desenhar sprites | [aseprite-ai-artist](https://github.com/with-pebbly/aseprite-ai-artist) | MIT | o Aseprite é pago |
| Build e teste de Unity no GitHub | [GameCI](https://github.com/game-ci/unity-builder) | MIT | precisa de uma licença da Unity ativada, e a ação recebe a senha da conta: use uma conta só para isso |
| Enviar para Google Play e App Store | [fastlane](https://github.com/fastlane/fastlane) | MIT | |
| Projeto Roblox em arquivos de texto | [Rojo](https://github.com/rojo-rbx/rojo) | MPL-2.0 | |
| Conferir tipos de Luau fora do Studio | [luau-lsp](https://github.com/JohnnyMorganz/luau-lsp) | veja no repositório | rodou aqui em 30/12/2026, versão 1.71.0; veja `roblox-workflow` |
| Escrever diálogo ramificado | [Ink](https://github.com/inkle/ink) | MIT | |

## Cuidados

- **Espaço das descrições.** O Claude Code reserva [1% da janela de contexto](https://code.claude.com/docs/en/skills) para a lista de skills e esconde o que não cabe. Instale o plugin da sua engine e os da Forja que o projeto usa, não tudo. O da Unity ajuda nisso: traz [uma skill só](https://github.com/Unity-Technologies/unity-agent-plugin), que abre as outras.
- **MCP mexe no seu projeto.** Um servidor ligado ao editor cria, muda e apaga coisas, e nem tudo tem desfazer. Faça commit antes. A skill `engine-mcp` diz como limitar o estrago.
- **Licença do que você copia.** Usar um plugin para trabalhar não muda a licença do seu jogo. Copiar arquivos dele para dentro do jogo pode mudar: a Unity Companion License vale só para projetos que dependem da Unity, e a GPL do `mcp-for-blender` cobre o código dele, e não os modelos que você faz.
- **Dois roteadores brigam.** Não instale outra biblioteca geral de criação de jogos junto da Forja, como a [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills): há nomes de skill iguais, e as duas disputam o mesmo pedido. Pegue dela só a skill avulsa que falta (Apache-2.0).
- **Isto não é orientação jurídica.** Em dúvida de licença, leia o texto dela ou pergunte a quem entende.
