# Plano em 8 etapas

Meta: levar a Forja de 6,2 para perto de 9, na direção de "a biblioteca mais completa de criação de jogos, para todos os tipos e plataformas". Primeiro o que existe fica correto e bem testado. Depois ela cresce.

Este arquivo guarda o combinado e o ponto em que o trabalho está. **Quem retomar lê isto primeiro** e continua da linha "Agora".

## Estado

| Etapa | Situação |
|---|---|
| 1. Corrigir o que está errado | **pronta** em 30/12/2026 (commits `6cc50d5`, `4486df8`, `34db6da`; CI passou) |
| 2. Fazer os testes provarem o que o texto ensina | **pronta** em 30/12/2026: revisão independente feita, com os 87 achados tratados; CI verde (commit `db6ad9c`) |
| 3. Abrir espaço para todas as engines | **pronta** em 30/12/2026: revisada junto com a 4 |
| 4. Unity | **pronta** em 30/12/2026: 17 skills com C#, revisão independente feita, 65 achados consertados |
| 5. O que falta para todo mundo | **pronta**: onze skills novas, revisadas e consertadas |
| 6. Unreal | **pronta**: `forja-unreal`, 14 skills com C++ que compila, três revisões consertadas |
| 7. Outras engines e plataformas | **pronta**: `phaser-workflow`, `godot-csharp`, `roblox-workflow`, `xr-games` e `monetization-iap`, revisadas e consertadas |
| 8. Vitrine | **em andamento**: READMEs, CHANGELOG, ícones, roteiro de inscrição e três jogos prontos; faltam fechar as faltas que os jogos mostraram, a bateria final e a medida de ativação |

**Agora:** os três jogos de `examples/` estão prontos, e as faltas que os autores anotaram estão sendo fechadas nas skills. O limite de uso cortou às 16:53 UTC e voltou às 18:40. Roda `forja-faltas-terminar` (`wf_325f0322-43a`): carro, céu, efeitos, base 3D, fluxo do Godot, cartas, telas e som. Depois dela, a leva de revisão (`revisao-final.js`, no scratchpad), que revisa tudo o que as faltas mudaram e joga `cartas-godot` e `corrida-three`. Os guias, as listas de faltas e os registros dos agentes cortados estão no scratchpad (`GUIA9.md`, `faltas2-*.json`, `notas/corte3-*.log`). Depois: pedidos dos agentes; juiz às cegas no grupo `ajuste` e descrições; `trechos.py`, `gerar_catalogo.py`; números do README, do README em inglês e do CHANGELOG (`preencher.py` e os modelos no scratchpad, ou à mão); versões dos plugins; bateria (`bateria.sh completa`, no scratchpad); CI (com os jobs novos `navegador` e a parte dos jogos no `godot`); ativação com o `claude plugin eval` no grupo `reserva` (uma medida só, com teto, cerca de US$ 17); resumo da Etapa 8 e mensagem final. Defeito achado fora da avaliação usa código N01, N02... Lembrete de hora em hora desta sessão: `trig_01MEan3ru67NJHEwCrUWM3oG` (apagar no fim da Etapa 8).

## Decisões da pessoa

- **30/12/2026:** pode gastar com `claude plugin eval`. Uso sempre com teto (`--max-cost-usd`) e digo no resumo quanto custou.
- **30/12/2026:** pode apagar skill desnecessária. A `talos-engine` vira uma linha em `engine-choice` na Etapa 3. Se outra for apagada, o resumo diz qual e por quê.
- **30/12/2026:** pode inscrever os plugins em um diretório público, como o de plugins do Claude Code. Fica para a Etapa 8, com tudo pronto e testado. Se pedir login ou formulário na conta dela, deixo o texto pronto e aviso. Qualquer outra publicação fora do repositório continua precisando de um sim.

## Depende da pessoa

O que aparecer entra aqui, sem travar o resto:

- **Liberar páginas oficiais na rede do ambiente** (pede aprovação na tela, então não dá para fazer sem ela): `support.google.com`, `play.google.com`, `www.planalto.gov.br`, `www.gov.br`, `www.globalratings.com`, `docs.phaser.io` e `www.blender.org`. `developer.android.com` e `developer.apple.com` abrem, e as skills já usam essas páginas. O que depende das outras em `mobile-release` e `age-rating-compliance` (Etapa 5) está marcado como visto em busca. Com a rede liberada, falta abrir cada página, corrigir e trocar o selo para `fonte`.
- **Colar a descrição e os tópicos do GitHub** e **inscrever os plugins no diretório do Claude**, que pede login: o passo a passo está em [INSCRICAO.md](INSCRICAO.md).
- **Levar a branch para o `main`** (pull request ou merge), porque o diretório e a instalação leem o `main`.
- **Jogar e escutar:** os jogos de `examples/` foram jogados por robô e olhados em captura, e o som foi medido, não ouvido.
- **Testar em aparelho e editor de verdade:** Unity, Unreal, Roblox Studio, celular, headset e compra em loja.

## Regras do trabalho

- As etapas vão em sequência, sem parar entre elas. Ao fim de cada uma: todos os testes, commit, envio à branch e este arquivo atualizado. Pergunta só o que for de suma importância e imprevisto: anotar em "Depende da pessoa" e seguir com o que der.
- Reproduzir antes de corrigir. A avaliação pode errar. Se um defeito não se repetir, dizer isso e pular.
- Todo defeito corrigido ganha um teste que falha antes da correção e passa depois.
- Não copiar texto nem código de outras bibliotecas. Usar a documentação oficial, escrever com as próprias palavras e provar na bancada.
- Não inventar API, número, preço, prazo ou lei. Sem fonte aberta e datada, marcar como conhecimento.
- Nunca marcar como testado o que não rodou. Unity e Unreal não rodam na bancada: usar o aviso padrão.
- Cuidar do espaço das descrições (o Claude Code reserva 1% do contexto). Se couber em `references/` de uma skill que já existe, não criar skill nova. Referência: 28.675 caracteres, cerca de 12,7 mil tokens, em 30/12/2026.
- Subir a `version` no `plugin.json` de cada plugin alterado e rodar `python3 scripts/gerar_catalogo.py`.
- Perguntar antes de publicar algo fora do repositório que não esteja em "Decisões da pessoa".
- O limite de uso de 5 horas pode cortar agentes no meio. Commit de segurança antes de cada leva grande, levas de até 8 agentes, e um lembrete de hora em hora nesta sessão para retomar sozinho.
- Trabalhar na branch `claude/tender-gates-kpt4xy`. Não abrir pull request sem pedido.

Ao fim de cada etapa, o resumo diz: o que mudou, em linguagem simples; o resultado de cada teste; o que não deu para fazer ou conferir; quantos tokens as descrições somam; o que vem na próxima.

## Etapa 1: corrigir o que está errado

D01 a D145, G04 (Jolt) e G05 (favicon), sem criar skill nova. Pronto quando cada defeito está corrigido com teste, ou listado com o motivo. Resultado em [DEFEITOS.md](DEFEITOS.md).

## Etapa 2: fazer os testes provarem o que o texto ensina

1. O bloco de código do `SKILL.md` marcado como testado sai de um trecho marcado na demo ou no teste. O validador reprova se os dois divergirem (G02).
2. Os testes de Godot que só gravam e leem um valor passam a medir o efeito: pixels, física, tempo ou chamadas de desenho. Criar `--mutante` em `godot.mjs`. Onde não der para medir, usar um selo separado para "a API existe" (G03).
3. As instruções que usam `bancada/` avisam que ela só existe no repositório, e "Verifique" começa por algo que funciona no projeto da pessoa (G01).
4. O validador cobra link e data no selo `fonte`, e o aviso de "não executado" em trechos de Unity e Unreal (G07 e G08).
5. Criar um conjunto de pedidos em português para medir se a skill certa abre: pelo menos três por skill, mais pedidos parecidos que devem abrir a vizinha e pedidos que não devem abrir nenhuma. Reservar parte deles sem usar para ajustar descrições (G09).
6. O CI instala os plugins em ambiente limpo, roda `claude plugin validate`, testa os scripts também no Windows e confere links uma vez por semana (G10).

Pronto quando: um teste vazio ou um trecho adulterado reprova.

## Etapa 3: abrir espaço para todas as engines

1. Definir em `docs/PADRAO-DE-SKILL.md` o formato em camadas. O `SKILL.md` ensina a técnica e os números; `references/unity.md`, `unreal.md`, `godot.md` e `web.md` trazem o código de cada engine, abertos só quando preciso.
2. O roteador `forja` descobre a engine pelos arquivos do projeto (`ProjectSettings/`, `project.godot`, `.uproject`, `package.json`) e abre o caminho dela. Criar caminhos para Unity, Unreal, celular, multiplayer e os gêneros comuns.
3. O catálogo gera uma tabela de cobertura por engine: código executado, código não executado, só orientação ou nada.
4. Criar `docs/COMPLEMENTOS.md` com o que instalar junto em cada engine, a licença e o cuidado de cada um. Citar o plugin oficial da Unity em `unity-workflow`, `engine-mcp` e no README.
5. Transformar `talos-engine` em uma linha de `engine-choice` (apagar já foi autorizado).

Pronto quando: o total de tokens das descrições não cresceu e uma skill de exemplo já tem as quatro referências.

## Etapa 4: Unity

1. Criar uma bancada de C#: lógica pura testada com `dotnet test` e componentes compilados contra assinaturas mínimas da Unity, com API obsoleta tratada como erro. O selo novo diz com clareza: "compila e a lógica foi testada; não rodou no editor".
2. Reescrever `unity-workflow` com a versão LTS atual, tabela de APIs por versão, Unity CLI, `.asmdef`, script de editor e o que fica com o plugin oficial da Unity.
3. Escrever `references/unity.md` com código em `character-controller` (2D e 3D), `camera-systems`, `input-handling`, `save-system`, `enemy-ai`, `recast-navigation`, `character-animation`, `object-pooling`, `game-feel`, `hdri-sky`, `soft-shadows` e `adaptive-music`.
4. Criar o plugin `forja-unity` só com o que é exclusivo da engine: `unity-tests-ci` (com GameCI), `unity-addressables-build-size` e `unity-netcode`.

Pronto quando: os 12 pedidos abaixo têm resposta com código em C#: personagem em terceira pessoa; plataforma 2D; inventário; inimigo com NavMesh; save com migração; Animator com blend tree; visual em URP; celular travando; Addressables; Netcode; testes com CI; publicação. Inventário e publicação em celular podem ficar para a Etapa 5.

## Etapa 5: o que falta para todo mundo

Criar, com código testado em Godot e web sempre que der: `game-ui`, `inventory-items`, `localization`, `genre-recipes` (uma skill com uma ficha por gênero em `references/`), `mobile-release`, `age-rating-compliance`, `turn-based-systems`, `dialogue-quests`, `sprite-animation-2d`, `physics-fundamentals` e `blender-automation`.

- `mobile-release` cobre Google Play e App Store. Abrir as páginas oficiais: regra de testadores, nível de API, assinatura, dados e classificação.
- `age-rating-compliance` cobre ECA Digital (Lei 15.211/2025), ClassInd, IARC e LGPD para menores, com link, data e o aviso de que não substitui advogado.

Pronto quando: cada skill passa nos testes de ativação sem tirar pedidos das vizinhas.

## Etapa 6: Unreal

Repetir o molde da Unity. Reescrever `unreal-workflow` com comandos para Windows, versão mínima e a ligação completa do MCP da Epic. Testar a lógica em C++ puro com g++. Escrever `references/unreal.md` nas skills de gameplay e criar `forja-unreal` com `unreal-character-input`, `unreal-ai`, `unreal-replication` e `unreal-savegame`.

## Etapa 7: outras engines e plataformas

`phaser-workflow` primeiro, porque roda inteira na bancada. Depois `godot-csharp`, `roblox-workflow`, `xr-games` e `monetization-iap`. Para Bevy, Defold, LÖVE, pygame, GameMaker, RPG Maker e Ren'Py, só uma tabela em `engine-choice` dizendo para onde ir.

## Etapa 8: vitrine

README com tabela "Sua engine", seção "Primeira vez" para leigos e instalação com `npx skills add` conferida. CHANGELOG, CONTRIBUTING, modelos de issue, README em inglês e dois ou três jogos pequenos em `examples/`, feitos com as próprias skills. Escrever a descrição e os tópicos do GitHub para a pessoa colar.
