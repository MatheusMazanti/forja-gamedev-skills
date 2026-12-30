---
name: unreal-workflow
description: Orienta o agente em projetos Unreal Engine 5, com divisão entre C++ e Blueprint, macros de reflexão, testes por linha de comando e a integração oficial da Epic com agentes. Use em projeto com .uproject, erro de UHT ou de link, Blueprint que o agente não consegue ler, crash por ponteiro, ou build lento.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento, fonte
---

# Unreal workflow

Blueprints e mapas são binários: o agente não os lê nem escreve por texto. O caminho produtivo é C++ para sistemas, com pontos de ajuste expostos, e Blueprint para montar e afinar. Para mexer no que está dentro do editor, a Epic oferece hoje um servidor MCP próprio.

Os comandos e o código desta página não foram executados aqui: confirme na sua versão. O comando dos testes segue a documentação da 5.9, e a integração com agentes, o repositório oficial da Epic. O resto é prática da área.

## Quando usar

- Projeto com arquivo `.uproject`.

**Não é esta skill:** projeto pequeno ou 2D (`engine-choice`); segurança e configuração de MCP (`engine-mcp`).

## Peça assim

> Projeto Unreal **[5.x]**. Crie **[um componente de vida]** em C++ (`UActorComponent`), com `UPROPERTY` ajustável no editor e evento para Blueprint ao morrer. Siga as convenções de prefixo e `TObjectPtr`. Compile, rode os testes de automação e liste exatamente o que eu preciso ligar no editor, passo a passo.

## Comandos

```bash
# compilar (Linux; no Windows, Build.bat)
Engine/Build/BatchFiles/Linux/Build.sh MeuJogoEditor Linux Development -project=/caminho/MeuJogo.uproject
# testes, sem janela e sem GPU
UnrealEditor-Cmd MeuJogo.uproject -ExecCmds="Automation RunTest MeuJogo;Quit" -unattended -nosplash -nullrhi -stdout -ReportExportPath=relatorio
# empacotar
Engine/Build/BatchFiles/RunUAT.sh BuildCookRun -project=/caminho/MeuJogo.uproject -platform=Linux -clientconfig=Shipping -build -cook -stage -pak -archive -archivedirectory=saida
```

## Como fazer

1. **Divida:** regra, dado e custo alto em C++; valores, montagem, efeito e interface em Blueprint.
2. **Exponha de propósito.** `EditDefaultsOnly` para ajuste, `BlueprintAssignable` para evento, `BlueprintCallable` para ação.
3. **Declare tudo à coleta de lixo.** Ponteiro para `UObject` sem `UPROPERTY()` some da memória e derruba o jogo depois. Use `TObjectPtr<T>`.
4. **Feche o editor ao mudar cabeçalho.** Live Coding serve para corpo de função; alterar `UPROPERTY` ou construtor com ele corrompe valores.
5. **Use o que já existe:** Enhanced Input, Gameplay Ability System (para jogo com muitas habilidades), State Tree ou Behavior Tree, Niagara, Lumen e Nanite.
6. **Rodar `stat unit` antes de otimizar.** Game, Draw ou GPU: o maior manda.

## Integração oficial com agentes

A Epic publica um plugin de skills para Claude Code que controla o editor por MCP: atores, Blueprints, materiais, Niagara, Sequencer e testes. O README pede os plugins **ModelContextProtocol** e **AllToolsets** ativos, o editor aberto e o servidor ligado com `ModelContextProtocol.StartServer` no console.

```text
/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official
```

Prefira este a servidores da comunidade. Buscas de dezembro de 2026 o descrevem como experimental: faça commit antes de cada sessão.

## Verifique

- Compila sem avisos do UHT, e o editor abre sem erro no *Output Log*.
- O relatório de testes existe e lista os testes esperados. "0 testes" não é sucesso.
- O jogo empacotado roda. Muita coisa só falha depois do cook, como asset não referenciado.

## Armadilhas

- **`GENERATED_BODY()` ausente ou include do `.generated.h` fora do fim** gera erros sem relação aparente.
- **Lógica no construtor** roda também no editor. Use `BeginPlay`.
- **Referência direta entre Blueprints** carrega meio jogo na memória. Use interface ou `TSoftObjectPtr`.
- **Binário no Git comum** trava o repositório. Use Git LFS com bloqueio de arquivo, ou Perforce.
- **Alterar Blueprint por script sem salvar:** marque o pacote como modificado e salve.

## Skills vizinhas

`engine-mcp` trata do risco de dar o editor ao agente. `game-architecture` para a divisão dos sistemas. `level-of-detail` e `light-baking` explicam quando Nanite e Lumen substituem técnicas antigas.

Fontes, abertas em 30/12/2026: [testes de automação](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine) e [unreal-engine-skills-for-claude-code-plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin).
