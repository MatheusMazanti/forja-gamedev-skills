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
├── demo/override.cfg     ajustes de projeto que o teste de Godot precisa
├── scripts/*.py|*.mjs    ferramentas que o agente executa; aceitam --teste
└── references/*.md       detalhe que só interessa a parte dos leitores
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
  forja-verificacao: demo, godot # demo | godot | script | fonte | conhecimento
---
```

- `description` tem de 120 a 500 caracteres. É a única parte que o agente vê antes de decidir abrir a skill. Coloque nela as palavras que a pessoa digita, inclusive as leigas ("tá travando", "parece de plástico"). Não use dois-pontos seguido de espaço: quebra o YAML.
- `forja-verificacao` diz de onde vem a confiança. `demo`, `godot` e `script`: foi **executado**, e o arquivo correspondente existe. `fonte`: conferido no código, no repositório ou no pacote oficial. `conhecimento`: prática da área, sem prova executável nem fonte lida; trate como conselho.

## Seções, nesta ordem

1. **Abertura** (sem título): duas ou três frases sobre o que muda para quem joga e o limite da técnica.
2. **Quando usar**: sintomas. Termina com `**Não é esta skill:**`, apontando a skill certa para cada confusão comum.
3. **Peça assim**: um prompt pronto, em citação, com os parâmetros entre `**[colchetes]**`. Diz a técnica, o alvo, os números, o que não mexer e como provar.
4. **Como fazer**: passos numerados, cada um com o motivo.
5. **Código**: uma subseção por engine, dizendo se foi testado. Opcional em skills sem código.
6. **Valores de partida**: tabela com números concretos. Opcional.
7. **Verifique**: checagens que alguém consegue executar e que podem reprovar.
8. **Armadilhas**: erros reais, com a causa e a correção.
9. **Skills vizinhas**: o que vem antes, depois ou junto.

São obrigatórias, com esse título exato: Quando usar, Peça assim, Como fazer, Verifique, Armadilhas, Skills vizinhas. Outras seções podem entrar no meio.

## Código

- Todo código de three.js do `SKILL.md` precisa ter rodado na demo. Todo GDScript precisa ter passado pelo `teste.gd`. Versões de referência: three.js 0.188 e Godot 4.8.
- Código e menus de Unity e Unreal não rodam na bancada. Marque o trecho com "não executado aqui; confirme na sua versão". Só escreva "conferido na documentação" se você abriu a página.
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
| `measure(ctx, estado)` | opcional, devolve números extras |
| `check({ antes, depois, dif, pxAntes, pxDepois, width, height })` | devolve `[{ nome, ok, detalhe }]` |

`ctx` traz `THREE`, `renderer`, `scene`, `camera`, `width`, `height`, `rng` (com semente), `addon('postprocessing/EffectComposer.js')`, `util` (ruído, texturas, normal e céu HDR procedurais, em `bancada/util.js`) e `render`, que você troca para usar um composer. As métricas já trazem `luzMedia`, `luzDesvio`, `luzMax`, `fracEstourada`, `fracPreta`, `saturacao`, `chamadas`, `triangulos`, `texturas` e `programas`.

- O antes e o depois usam a mesma câmera e a mesma cena. Se duas coisas mudam, a imagem não prova nada.
- O `check` precisa reprovar se a técnica não funcionar. Teste isso: comente a linha principal do `apply` e veja a falha.
- Tempo de quadro medido aqui não vale como prova de desempenho, porque a bancada usa GPU por software. Compare chamadas de desenho, triângulos, memória ou bytes.
- Use `ctx.rng`, nunca `Math.random()`. Não baixe nada da internet: gere texturas e malhas no código. Arquivo binário só quando ele é o assunto (um KTX2, um OGG), pequeno e feito por você.
- Olhe a imagem gerada. Se a diferença não salta aos olhos, a cena está ruim.

## Testes de Godot

`teste.gd` e `teste_render.gd` estendem `SceneTree`, imprimem `OK` ou `FALHOU: <o quê>` e chamam `quit(0)` ou `quit(1)`. A bancada também reprova se a engine imprimir uma linha `ERROR:`.

- **Meça o efeito**, não a propriedade. Gravar um valor e ler o mesmo valor passa até com o efeito invisível.
- `teste.gd` roda sem janela e não desenha nada. Use para física, tempo, som, entrada e arquivos.
- `teste_render.gd` abre uma janela e serve para contar pixels e chamadas de desenho. A primeira linha pode escolher os métodos: `# render: forward_plus, mobile, gl_compatibility`. Sem ela, roda só no Forward+. No Linux sem tela, precisa dos pacotes `xvfb` e `mesa-vulkan-drivers`.
- Se a técnica depende de um ajuste de projeto, ponha em `demo/override.cfg`. O Godot lê esse arquivo por cima do `project.godot`.

## Scripts

Biblioteca padrão de Python 3.10+ ou de Node 20+, sem dependências, salvo motivo forte declarado em `compatibility`. `--help` explica o uso. `--teste` roda um autoteste rápido, sem rede, e sai com código diferente de zero se algo falhar.

## Honestidade

- Número vem com origem: medido na demo, documentação oficial, ou "ponto de partida, ajuste olhando".
- Se uma alegação de vídeo ou de propaganda não foi confirmada, a skill diz isso.
- Não invente API, opção de linha de comando, link ou estatística. Na dúvida, corte.
- Escreva com as suas palavras. Não copie texto de outras bibliotecas de skills.

## Defeito corrigido

Todo defeito corrigido ganha um teste que reprova com o defeito de volta. Em `bancada/defeitos/<plugin>.json`, registre o que acontecia, a correção, o caso de teste e, em `desfazer`, a troca de texto que recoloca o erro. `node bancada/defeitos.mjs --desfazer <código>` faz essa troca em uma cópia e exige que o teste reprove.

## Antes de entregar

```bash
python3 scripts/validar.py
node bancada/visual.mjs <skill> --gravar
node bancada/scripts.mjs <skill>
GODOT=/caminho/do/godot node bancada/godot.mjs <skill>
```
