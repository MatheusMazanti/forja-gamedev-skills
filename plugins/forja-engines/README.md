# forja-engines

Escolha de engine e fluxo de trabalho do agente em Godot, C#, three.js, Phaser, Unity, Unreal, Roblox e realidade virtual.

*In English:* Engine choice and agent workflow for Godot (GDScript and C#), three.js, Phaser, Unity, Unreal, Roblox and VR/AR. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Quero fazer um jogo de celular e nunca programei. Qual engine eu uso?"
- "Mexi no arquivo da cena do Godot e agora ela não abre."
- "Meu jogo em Phaser 3 quebrou quando atualizei para o 4."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`engine-choice`](skills/engine-choice/SKILL.md) | Escolhe a engine ou biblioteca do jogo (Godot, Unity, Unreal, three.js, Phaser ou outra) pelo tipo de jogo, plataforma, licença e pelo quanto um agente consegue trabalhar nela. |
| [`godot-csharp`](skills/godot-csharp/SKILL.md) | Guia o Godot 4.8 em C#, do SDK do .NET 10 ao jogo exportado, com as falhas que a engine não acusa. |
| [`godot-workflow`](skills/godot-workflow/SKILL.md) | Mostra como um agente cria, roda e testa jogos no Godot 4 pela linha de comando, sem quebrar cenas e sem inventar API antiga. |
| [`phaser-workflow`](skills/phaser-workflow/SKILL.md) | Monta, conserta e prova jogos 2D em Phaser 4 ou 3, do projeto com Vite à troca de cena, ao celular e ao build. |
| [`roblox-workflow`](skills/roblox-workflow/SKILL.md) | Orienta jogos de Roblox em Luau, no Studio com MCP ou com Rojo, e traz projeto pronto de remote, DataStore e compra com Robux. |
| [`threejs-workflow`](skills/threejs-workflow/SKILL.md) | Mostra como um agente estrutura, roda e confere jogos three.js no navegador, com a API da versão instalada, laço de passo fixo, descarte de memória e captura por Playwright. |
| [`unity-workflow`](skills/unity-workflow/SKILL.md) | Orienta o agente em projetos Unity 6, com o que editar por texto e o que fazer pelo editor, Unity CLI, .asmdef, APIs de cada versão e cuidados com GUID e .meta. |
| [`unreal-workflow`](skills/unreal-workflow/SKILL.md) | Orienta o agente em projetos Unreal Engine 5, com comandos de compilar, testar e empacotar, divisão entre C++ e Blueprint e o MCP oficial da Epic. |
| [`xr-games`](skills/xr-games/SKILL.md) | Faz jogos em VR e AR que não enjoam, com teleporte, giro em passos, vinheta, escala real, pegar e arremessar, menu legível e teste sem headset, em WebXR, Godot e Unity. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-engines@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
