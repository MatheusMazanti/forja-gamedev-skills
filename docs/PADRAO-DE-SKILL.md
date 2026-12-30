# Padrão de skill

Toda skill da Forja segue este padrão. A referência viva é [`normal-maps`](../plugins/forja-materiais/skills/normal-maps/SKILL.md): na dúvida, faça como ela.

## Para quem você escreve

O leitor é um agente de IA competente, no meio de uma tarefa, que nunca viu esta conversa. Ele já sabe programar. O que falta a ele é o que não está óbvio: qual número usar, em que ordem fazer, qual detalhe falha em silêncio e como provar que funcionou. Escreva isso e corte o resto.

Uma pessoa também vai ler. Use português do Brasil direto, com o termo técnico da indústria em inglês quando é ele que aparece na engine.

## Pastas

```
plugins/<plugin>/skills/<nome-da-skill>/
├── SKILL.md              obrigatório, até 260 linhas
├── demo/demo.js          demo visual em three.js, com antes e depois
├── demo/antes-depois.jpg gerada por visual.mjs --gravar
├── demo/teste.gd         teste do código de Godot, sem janela (lógica, física, som, tempo)
├── demo/teste_render.gd  teste de Godot com janela (pixels, chamadas de desenho)
├── demo/godot-csharp/    projeto de Godot em C#; Testes.cs roda na engine, testes/ no dotnet test
├── demo/unity/*.cs       C# de references/unity.md; *Testes.cs testa a lógica
├── demo/unreal/*.h|*.cpp C++ de references/unreal.md; *Testes.cpp testa a lógica
├── demo/api.gd           confere só que a API existe, quando não dá para medir o efeito
├── demo/override.cfg     ajustes de projeto que o teste de Godot precisa
├── scripts/*.py|*.mjs    ferramentas que o agente executa; aceitam --teste
├── references/godot.md   código de cada engine: godot.md, web.md, unity.md, unreal.md
└── references/*.md       outro detalhe que só interessa a parte dos leitores
```

Só crie a pasta que a skill usa. Todo arquivo de `scripts/`, `references/` e `assets/` precisa ser citado no `SKILL.md`, dizendo quando abrir ou executar.

## Frontmatter

```yaml
---
name: nome-da-pasta
description: O que faz, em uma frase. Use quando <sintoma que a pessoa descreve>, ou quando pedirem "termo", "sinônimo", "erro típico".
metadata:
  forja-origem: reel            # reel | complementar
  forja-fontes: turbo, rally    # só para origem reel
  forja-verificacao: demo, godot # demo | godot | script | api | unity | unreal | luau | fonte | conhecimento
---
```

- `description` tem de 120 a 500 caracteres. É a única parte que o agente vê antes de decidir abrir a skill. Coloque nela as palavras que a pessoa digita, inclusive as leigas ("tá travando", "parece de plástico"). Não use dois-pontos seguido de espaço: quebra o YAML.
- `forja-verificacao` diz de onde vem a confiança. `demo`, `godot` e `script`: foi **executado**, e o teste reprova quando o código estraga. `api`: a propriedade ou a função existe no Godot 4.8, mas o efeito não foi medido (`demo/api.gd`). `unity`: o C# compila e a lógica foi testada, mas nada rodou no editor (`demo/unity/`). `unreal`: o mesmo, com C++ (`demo/unreal/`). `luau`: a lógica rodou no binário do Luau e o servidor rodou contra serviços falsos do Roblox, mas nada rodou no Studio (`assets/<projeto>/testes/rodar.luau`). `fonte`: conferido no código, no repositório ou no pacote oficial, com link e data na mesma seção ("aberta em 29/12/2026"). `conhecimento`: prática da área, sem prova executável nem fonte lida; trate como conselho.

## Seções, nesta ordem

1. **Abertura** (sem título): duas ou três frases sobre o que muda para quem joga e o limite da técnica.
2. **Quando usar**: sintomas. Termina com `**Não é esta skill:**`, apontando a skill certa para cada confusão comum.
3. **Peça assim**: um prompt pronto, em citação, com os parâmetros entre `**[colchetes]**`. Diz a técnica, o alvo, os números, o que não mexer e como provar.
4. **Como fazer**: passos numerados, cada um com o motivo.
5. **Código**: uma subseção por engine, dizendo se foi testado. Opcional em skills sem código.
6. **Valores de partida**: tabela com números concretos. Opcional.
7. **Verifique**: checagens que alguém consegue executar e que podem reprovar. A primeira funciona no projeto da pessoa: uma captura, um número da engine, um script da própria skill. A bancada vem por último, sempre assim: *No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs normal-maps`.*
8. **Armadilhas**: erros reais, com a causa e a correção.
9. **Skills vizinhas**: o que vem antes, depois ou junto.

São obrigatórias, com esse título exato: Quando usar, Peça assim, Como fazer, Verifique, Armadilhas, Skills vizinhas. Outras seções podem entrar no meio.

## Camadas: a técnica no SKILL.md, a engine em references/

Quem trabalha em Unity não precisa carregar GDScript. A skill se divide em duas camadas:

| Onde | O que tem |
|---|---|
| `SKILL.md` | a técnica, a ordem, os números, como verificar e as armadilhas que valem em qualquer engine |
| `references/godot.md`, `web.md`, `unity.md`, `unreal.md` | o código, os nomes de menu e as armadilhas daquela engine |

- **Quando separar:** com código de uma ou duas engines, ele pode ficar no `SKILL.md`. Ao ganhar a terceira, todo código de engine vai para `references/`. Referência nova de Unity ou Unreal nasce direto em `references/`.
- **O `SKILL.md` aponta o caminho** em uma tabela curta, na seção "Código": *Sua engine | Abra | Prova*. A coluna "Prova" repete a primeira linha da referência.
- **A primeira linha depois do título diz a prova**, com uma destas frases:
  - `**Prova:** executado no Godot 4.8` (ou three.js 0.188), com o nome do teste;
  - `**Prova:** compila e a lógica foi testada; não rodou no editor`, mais o aviso "não executado aqui; confirme na sua versão";
  - `**Prova:** não executado aqui; confirme na sua versão`.
- **A referência funciona sozinha:** versão mínima da engine, o que ligar no projeto, o código completo, como conferir no editor e as armadilhas só dela. Os números ficam no `SKILL.md`, e a referência os usa sem repetir a explicação.
- **O agente abre só a da engine do projeto.** `ProjectSettings/` indica Unity, `project.godot` indica Godot, `*.uproject` indica Unreal e `package.json` com `three` ou `phaser` indica web. É o que a skill `forja` ensina.
- O catálogo monta a tabela de cobertura por engine a partir desses blocos.

O exemplo é `character-controller`.

## Código

- **O bloco testado sai do arquivo testado.** Marque o pedaço no código que roda e aponte para ele na cerca do bloco:

  ````text
  # trecho: spray                     no demo/spray.gd (// trecho: em JavaScript e GLSL)
  ...
  # fim: spray

  ```gdscript demo/spray.gd#spray     no SKILL.md; o conteúdo vem do arquivo
  ```
  ````

  `python3 scripts/trechos.py` escreve o conteúdo dos blocos, e o validador reprova se alguém mexer em só um dos lados. O mesmo nome em mais de um pedaço junta todos, na ordem do arquivo.
- Seção com "testado" ou "executado" no título só aceita bloco com origem. Bloco sem origem precisa de "não executado aqui" antes dele. Comando de terminal, JSON e texto não contam.
- O trecho precisa ser usado de verdade: a bancada reprova linha publicada de JavaScript que não rodou no teste, e o validador pede pelo menos um mutante dentro de cada trecho de Godot.
- Versões de referência: three.js 0.188 e Godot 4.8.
- Código e menus de Unity e Unreal não rodam na bancada. Toda seção que dá instrução dessas engines traz "não executado aqui; confirme na sua versão", ou a abertura da skill avisa por todas. Só escreva "conferido na documentação" se você abriu a página, com link e data.
- Identificadores em português ou inglês, desde que consistentes no arquivo. Nomes de API como são.
- Comentário explica o motivo, não a sintaxe.

## Demos visuais

`demo/demo.js` exporta:

| Export | Papel |
|---|---|
| `meta` | `{ titulo, legendaAntes, legendaDepois, frames?, dt? }` |
| `setup(ctx)` | monta a cena "antes" e devolve o estado |
| `apply(ctx, estado)` | aplica a técnica, e só ela |
| `update(ctx, estado, t, dt)` | opcional, para cenas que se mexem |
| `measure(ctx, estado)` | opcional, devolve números extras; em `paineis: { nome: dataURL }`, outras fotos, que `--gravar` salva em `demo/<nome>.jpg` |
| `check({ antes, depois, dif, pxAntes, pxDepois, width, height })` | devolve `[{ nome, ok, detalhe }]` |

`ctx` traz `THREE`, `renderer`, `scene`, `camera`, `width`, `height`, `rng` (com semente), `addon('postprocessing/EffectComposer.js')`, `util` (ruído, texturas, normal e céu HDR procedurais, em `bancada/util.js`) e `render`, que você troca para usar um composer. As métricas já trazem `luzMedia`, `luzDesvio`, `luzMax`, `fracEstourada`, `fracPreta`, `saturacao`, `chamadas`, `triangulos`, `texturas` e `programas`.

- O antes e o depois usam a mesma câmera e a mesma cena. Se duas coisas mudam, a imagem não prova nada.
- O `check` precisa reprovar se a técnica não funcionar. Teste isso: comente a linha principal do `apply` e veja a falha.
- Tempo de quadro medido aqui não vale como prova de desempenho, porque a bancada usa GPU por software. Compare chamadas de desenho, triângulos, memória ou bytes.
- Use `ctx.rng`, nunca `Math.random()`. Não baixe nada da internet: gere texturas e malhas no código. Arquivo binário só quando ele é o assunto (um KTX2, um OGG), pequeno e feito por você.
- Olhe a imagem gerada. Se a diferença não salta aos olhos, a cena está ruim.

## Testes de Godot

`teste.gd` e `teste_render.gd` estendem `SceneTree`, imprimem `OK` ou `FALHOU: <o quê>` e chamam `quit(0)` ou `quit(1)`. A bancada também reprova se a engine imprimir uma linha `ERROR:`.

- **Meça o efeito**, não a propriedade. Gravar um valor e ler o mesmo valor passa até com o efeito invisível. A linha `# mede: ...` do teste diz o que ele mede: pixels, chamadas, física, tempo, som, arquivo ou entrada. O validador confere se a chamada que mede está lá.
- Compare com e sem a técnica, na mesma cena: o teste precisa mostrar que a diferença vem dela.
- **Não deu para medir?** Use `demo/api.gd`, que só prova que a propriedade existe. A skill leva o selo `api`, e o título da seção diz "só a API foi conferida".
- `teste.gd` roda sem janela e não desenha nada. Use para física, tempo, som, entrada e arquivos.
- `teste_render.gd` abre uma janela e serve para contar pixels e chamadas de desenho. A primeira linha pode escolher os métodos: `# render: forward_plus, mobile, gl_compatibility`. Sem ela, roda só no Forward+. No Linux sem tela, precisa dos pacotes `xvfb` e `mesa-vulkan-drivers`.
- Se a técnica depende de um ajuste de projeto, ponha em `demo/override.cfg`. O Godot lê esse arquivo por cima do `project.godot`.

## C# para a Unity

A Unity não roda na bancada, mas quase todo erro de agente aparece antes de abrir o editor: nome inventado, API obsoleta, conta errada. `node bancada/csharp.mjs <skill>` pega esses.

- **Separe a conta do componente.** A lógica fica em classe comum, sem nada da Unity ou só com `Mathf`, `Vector3` e `Quaternion`, que funcionam na bancada. O `MonoBehaviour` fica fino: lê a entrada, chama a lógica e aplica o resultado.
- **Um arquivo por classe** em `demo/unity/`, com o nome dela. O `references/unity.md` publica cada um por trecho.
- **`demo/unity/*Testes.cs`** testa a lógica com NUnit, o mesmo da Unity: a pessoa pode copiar para o Edit Mode dela.
- **Assinatura que falta** vai em `bancada/csharp/Assinaturas/`, no arquivo do assunto, escrita à mão a partir da documentação. Depois rode `python3 bancada/csharp/conferir_api.py --abrir`, que procura cada nome na página oficial. O que ficou obsoleto leva `[Obsolete]`, e usar reprova.
- **C# 9 e .NET Standard 2.1**, como na Unity 6.
- A conferência olha nomes, e não o comportamento. Por isso o texto continua com "não executado aqui; confirme na sua versão".

## C++ para a Unreal

`node bancada/cpp.mjs <skill>` faz pela Unreal o que a bancada de C# faz pela Unity, com as mesmas regras: conta separada da classe de jogo, texto com "não executado aqui; confirme na sua versão".

- **A lógica fica em `struct` ou classe comum**, que só inclui `CoreMinimal.h`. `FMath`, `FVector`, `TArray` e `FRandomStream` funcionam na bancada, como na engine. O `AActor` ou o componente fica fino.
- **`demo/unreal/*Testes.cpp`** usa `IMPLEMENT_SIMPLE_AUTOMATION_TEST`, o formato da engine: o mesmo arquivo roda no *Session Frontend*.
- **Dê valor inicial a todo `FVector` e `FRotator`.** Na engine, eles nascem com o que havia na memória; na bancada, com NaN, para o teste acusar.
- **Nomes únicos, até em namespace anônimo:** a Unreal junta os `.cpp` de um módulo ao compilar. Cada arquivo de teste usa um nome próprio (`SinaisDoPulo`), e nenhum arquivo repete o nome de outro. A bancada compila tudo junto para conferir.
- **Um mini-UHT lê as macros** e reprova o que o UHT, a coleta de lixo ou a replicação cobrariam depois: `GENERATED_BODY()` ausente, `.generated.h` fora do fim, ponteiro sem `UPROPERTY()`, RPC sem `Reliable`, variável replicada sem `DOREPLIFETIME`, `Super` esquecido em `GetLifetimeReplicatedProps`, réplica nunca ligada, `UFUNCTION` declarada e nunca escrita, e `BlueprintReadOnly` em `private`.
- **Classe de jogo que guarda a parte difícil** (fila, thread, troca de fase) pode rodar inteira no motor de mentira de `bancada/cpp/simular/`, com um teste em `bancada/testes/` e a lista de estragos dele. O modelo é `unreal-save.test.mjs`.
- **Assinatura que falta** vai em `bancada/cpp/Assinaturas/`, no caminho do `#include` de verdade, com `// doc: Runtime/Engine/AActor` na linha do tipo. Depois rode `python3 bancada/cpp/conferir_api.py --abrir`.

## Luau para o Roblox

`node bancada/luau.mjs <skill>` prova um projeto de `assets/` que tenha `testes/rodar.luau`: roda os testes no binário do Luau, roda o Script do servidor inteiro contra os serviços falsos de `bancada/luau/roblox-falso.luau` e, com Rojo e luau-lsp, monta o projeto e confere cada nome contra os tipos do Roblox.

- **O projeto é um projeto de Rojo de verdade,** para a pessoa copiar inteiro. A regra fica em módulo que não cita `game`, `task` nem `Instance`: o que é do Roblox entra por parâmetro.
- **`--!strict` em todo arquivo:** sem ele, o analisador deixa passar nome de API inventado.
- **Mutante** com `"tipo": "luau"`. O caso que está no servidor falso usa `"arquivo": "/bancada/luau/roblox-falso.luau"`.
- O texto continua com "não executado aqui; confirme na sua versão" para tudo que depende do Studio.

## Scripts

Biblioteca padrão de Python 3.10+ ou de Node 20+, sem dependências, salvo motivo forte declarado em `compatibility`. `--help` explica o uso. `--teste` roda um autoteste rápido, sem rede, e sai com código diferente de zero se algo falhar.

## Honestidade

- Número vem com origem: medido na demo, documentação oficial, ou "ponto de partida, ajuste olhando".
- Se uma alegação de vídeo ou de propaganda não foi confirmada, a skill diz isso.
- Não invente API, opção de linha de comando, link ou estatística. Na dúvida, corte.
- Escreva com as suas palavras. Não copie texto de outras bibliotecas de skills.

## O teste do teste

Todo `teste.gd`, `teste_render.gd` e script precisa de pelo menos um **mutante**: uma troca de texto que estraga o código e faz o teste reprovar. Sem ela, um teste vazio ganharia o selo. Registre em `bancada/mutantes/<plugin>.json`, no mesmo formato dos defeitos:

```json
{ "skill": "particles", "tipo": "godot", "arquivo": "demo/teste_render.gd", "caso": "as partículas aparecem na tela",
  "desfazer": [{ "arquivo": "demo/spray.gd", "de": "p.draw_pass_1 = malha", "para": "pass" }] }
```

O `caso` é o texto que aparece no arquivo do teste e na linha de falha. A troca mexe no código ensinado: estragar a condição do próprio teste não conta, a não ser que ele meça uma tabela do texto (`"tabela": true`). Em cada trecho de Godot publicado, ao menos um mutante mexe dentro dele. `godot.mjs --mutante` e `scripts.mjs --mutante` provam todos em uma cópia do repositório; nas demos, `visual.mjs --mutante` desliga a técnica inteira e `estragar.mjs` prova as trocas registradas.

## Defeito corrigido

Todo defeito corrigido ganha um teste que reprova com o defeito de volta. Em `bancada/defeitos/<plugin>.json`, registre o que acontecia, a correção, o caso de teste e, em `desfazer`, a troca de texto que recoloca o erro. `node bancada/defeitos.mjs --desfazer <código>` faz essa troca em uma cópia e exige que o teste reprove.

## Antes de entregar

```bash
python3 scripts/trechos.py
python3 scripts/validar.py
python3 scripts/gerar_catalogo.py
node bancada/visual.mjs <skill> --gravar
node bancada/scripts.mjs <skill>
GODOT=/caminho/do/godot node bancada/godot.mjs <skill>
node bancada/godot.mjs <skill> --mutante      # e scripts.mjs, visual.mjs
```
