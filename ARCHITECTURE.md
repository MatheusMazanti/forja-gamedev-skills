# Arquitetura

Este documento explica como a Forja está organizada, por que está assim e como mudar sem quebrar.

## Visão geral

```mermaid
flowchart LR
    P["Pedido da pessoa"] --> D{"Descrições<br>sempre no contexto"}
    D -->|pedido amplo| F["forja<br>roteador"]
    D -->|sintoma vago| N["name-the-technique"]
    D -->|técnica clara| S["SKILL.md"]
    F --> S
    N --> S
    S -->|só quando preciso| R["demo/ scripts/ assets/"]
    S --> V["Verifique:<br>prova de que funcionou"]
```

O agente lê em três níveis, para gastar pouco contexto:

1. **Descrição** (cerca de 110 tokens por skill): sempre carregada. Decide se a skill abre.
2. **`SKILL.md`** (2 a 3 mil tokens): carregado quando a skill é usada.
3. **Arquivos da pasta:** abertos ou executados só se o passo pedir. Um script roda sem ocupar contexto com o próprio código.

## Pastas

```text
.claude-plugin/marketplace.json   lista os plugins para o Claude Code
plugins/
  forja-<área>/
    .claude-plugin/plugin.json    nome, versão e descrição do plugin; ao lado, o ícone
    README.md                     gerado de docs/vitrine.json e das skills
    skills/<nome>/
      SKILL.md                    a instrução
      references/                 o código de cada engine (godot.md, web.md, unity.md, unreal.md) e o detalhe
      demo/                       prova visual (demo.js), teste de Godot (teste.gd), C# da Unity (unity/) e C++ da Unreal (unreal/)
      scripts/                    ferramentas executáveis, com --teste
      assets/                     modelos para copiar
  forja-completa/                 sem skills: só depende de todos os outros
examples/                         jogos pequenos, completos, feitos só com as skills
bancada/                          executa e confere tudo o que o texto ensina, e guarda o registro de defeitos
scripts/                          validador e gerador do catálogo
docs/                             padrão de escrita, fontes, catálogo, defeitos, etapas e roteiro de inscrição
```

## Decisões

### Vários plugins, não um só

As descrições das 111 skills somam cerca de 12 mil tokens em toda sessão (medido com `/context` em 30/12/2026). O Claude Code reserva por padrão 1% do contexto para essa lista, e passa a esconder descrições quando ela estoura. Uma skill cuja descrição não aparece dificilmente é escolhida. Dividir por área deixa cada projeto carregar só o que usa: `forja-materiais` custa cerca de mil tokens.

### Pasta em português, skill com o termo da indústria

A pasta do plugin diz **para que serve** (`forja-iluminacao`). O nome da skill é o **termo técnico em inglês** (`soft-shadows`), porque é ele que aparece na engine, na documentação e nas buscas. É também a lição central dos vídeos: o nome certo já é metade do pedido.

### Um roteador, e não um agente central

A skill `forja` é um índice com caminhos prontos. Ela não chama as outras nem guarda estado. Se for apagada, tudo continua funcionando, só que sem a sugestão de ordem.

### A prova mora junto da skill

Cada técnica visual tem uma demo que renderiza a mesma cena sem e com ela. O `check` da demo mede o que a técnica promete:

- **Skill de efeito** reprova se a imagem não mudar do jeito esperado.
- **Skill de desempenho** reprova se a imagem mudar, ou se a contagem de chamadas, triângulos ou luzes não cair.

O tempo de quadro não entra em nenhum teste, porque a bancada desenha por software e o número não representaria uma placa de vídeo.

O modo `--mutante` desliga a técnica e exige que a demo reprove. Foi assim que descobrimos dois testes que passavam sempre.

### Confiança declarada

O campo `forja-verificacao` separa executado, lido na fonte e prática da área. O validador confere se o arquivo de prova existe. Isso evita que um conselho pareça um fato testado.

### Scripts sem dependências

Python 3.10+ e Node 20+, só com a biblioteca padrão. O agente executa no projeto da pessoa sem instalar nada. O preço é algum código repetido: o leitor de PNG existe em duas skills, porque uma skill instalada sozinha precisa funcionar sozinha.

## A bancada

| Executor | O que faz | Reprova quando |
|---|---|---|
| `visual.mjs` | serve o repositório, abre Chromium sem janela, monta a cena, captura antes e depois | um `check` falha, há erro no console ou de shader, ou a demo não tem `check` |
| `scripts.mjs` | roda cada script com `--teste` | código de saída diferente de zero, mais de 60 s, ou trecho publicado que não rodou |
| `godot.mjs` | copia a demo para um projeto limpo e roda `teste.gd` (sem janela) e `teste_render.gd` (com janela, para contar pixels e chamadas de desenho) | saída diferente de zero, qualquer linha `ERROR:` da engine ou erro de sintaxe |
| `godot-csharp.mjs` | compila o projeto de `demo/godot-csharp/` com o Godot.NET.Sdk, roda `dotnet test` e o `Testes.cs` na engine, sem janela | não compila, dá aviso do compilador, um teste falha ou a engine imprime `ERROR` |
| `csharp.mjs` | compila o C# das skills contra assinaturas mínimas da Unity e roda os testes da lógica com `dotnet test`; **não roda o editor** | não compila em C# 9, usa nome inventado ou API obsoleta em alguma versão de 6000.0 a 6000.7, ou um teste falha |
| `cpp.mjs` | lê as macros como o UHT, compila o C++ das skills contra assinaturas mínimas da Unreal e roda os testes da lógica; **não roda o editor** | não compila em C++20, sombreia variável, usa nome inventado, quebra uma regra do UHT ou da replicação, ou um teste falha |
| `luau.mjs` | roda os testes de Luau dos projetos de `assets/`, o servidor contra serviços falsos do Roblox e, com Rojo e luau-lsp, a montagem e os tipos; **não roda o Studio** | um teste falha, o servidor falso reprova, ou um nome não existe na API |
| `estragar.mjs`, e `--mutante` em `godot.mjs` e `scripts.mjs` | estragam o código em uma cópia, com as trocas de `bancada/mutantes/` | o teste passa com o código estragado, ou reprova por outro motivo |
| `ativacao.mjs` | confere os pedidos em português de `bancada/ativacao/` e monta a medição às cegas ou no `claude plugin eval` | uma skill tem menos de três pedidos, ou um pedido copia a descrição |
| `instalar.mjs` | instala cada plugin em uma pasta de usuário vazia e roda os scripts de lá | falta skill, o plugin não valida, ou um script não roda fora do repositório |
| `defeitos.mjs` | confere o registro de defeitos em `bancada/defeitos/`; com `--desfazer`, recoloca cada um em uma cópia do repositório | um defeito não tem teste nem motivo, ou o teste passa com o defeito de volta |

```mermaid
sequenceDiagram
    participant V as visual.mjs
    participant P as pagina.js
    participant D as demo.js
    V->>P: rodar(url da demo)
    P->>D: setup(ctx)
    P->>P: desenha e mede "antes"
    P->>D: apply(ctx) ou cada passo
    P->>P: desenha e mede "depois"
    P->>D: check(antes, depois, diferença)
    P-->>V: imagens, métricas e resultado
```

Regras que mantêm o resultado estável: sorteio sempre com semente, um quadro de aquecimento antes de contar, nada baixado da internet e versões fixas (three.js 0.188, Playwright 1.66, Godot 4.8).

## Integração contínua

`.github/workflows/ci.yml` roda em cada envio à `main`, em cada pull request e à mão: validador, catálogo em dia, scripts, registro de defeitos, testes da própria bancada, Godot (com e sem janela), demos, mutantes, scripts no Windows e instalação limpa dos plugins. Toda segunda-feira confere também links e versões. As imagens geradas ficam guardadas por 14 dias, para comparar a olho.

## Como mudar

**Nova skill**

1. Leia [docs/PADRAO-DE-SKILL.md](docs/PADRAO-DE-SKILL.md) e copie a estrutura de `normal-maps`.
2. Crie `plugins/<área>/skills/<nome>/`. O nome é único em todo o repositório.
3. Acrescente o nome na linha do plugin, em `plugins/forja-nucleo/skills/forja/SKILL.md`. O validador cobra.
4. Rode `python3 scripts/validar.py` e `python3 scripts/gerar_catalogo.py`.

**Novo plugin:** pasta com `plugin.json`, entrada em `marketplace.json` com a mesma descrição e o nome nas dependências de `forja-completa`.

**Nova versão do three.js:** mude em `bancada/package.json`, rode todas as demos e procure nos textos a versão antiga. As demos apontam o que quebrou.

**Publicar:** suba `version` no `plugin.json` dos plugins alterados. É assim que quem instalou recebe a atualização.

## O que ficou de fora

Lacunas conhecidas, em ordem de utilidade provável:

- Publicação em Google Play e App Store.
- Roblox, Phaser, Bevy e outras engines.
- Localização e tradução em detalhe.
- Realidade virtual.
- Guias por gênero (roguelike, metroidvania, terror, idle).
- Personagens com modelo de linguagem dentro do jogo.
- Avaliação com agentes independentes: medir, com e sem cada skill, quanto o resultado melhora.
