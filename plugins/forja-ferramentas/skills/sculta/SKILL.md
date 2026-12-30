---
name: sculta
description: Avalia e usa o Sculta, motor de modelagem 3D em Rust feito para agentes, para gerar por texto peças rígidas como caixas, engrenagens, armas e props mecânicos em GLB. Use quando pedirem "Sculta", "modelar 3D por código", "gerar prop", "alternativa ao bpy" ou quando o script de Blender do agente quebra.
metadata:
  forja-origem: reel
  forja-fontes: sculta
  forja-verificacao: fonte
---

# Sculta

O Sculta troca o script longo de Blender por uma linha encadeada (`box | bevel | cut`) e recusa malha aberta. Para um agente, isso importa: ele seleciona "arestas verticais" em vez de adivinhar o índice do vértice. O projeto é real e ativo, mas novo, e parte dos números do vídeo já não vale.

## Quando usar

- Props rígidos: caixote, peça de máquina, móvel, arma, placa, engrenagem, kit modular.
- Muitas variações paramétricas da mesma peça.

**Não é esta skill:** personagem, criatura, roupa, planta (`asset-pipeline-3d`, com escultura ou gerador); rig e animação (`character-animation`); embutir a ferramenta dentro do jogo (veja a licença da versão que você usa).

## Peça assim

> Modele **[um caixote de munição]** com o Sculta, em metros, eixo Z para cima: **[1,2 × 0,6 × 0,5 m]**, quinas verticais chanfradas em 4 cm, tampa separada, alças laterais e 6 parafusos. Peças nomeadas e materiais por peça. Exporte GLB com a cena inteira e um PNG de 4 vistas. Olhe a imagem, corrija proporções e repita até 3 vezes. Informe triângulos e dimensões.

## O que o vídeo diz e o que encontramos

Os números do projeto vêm do [README](https://github.com/wrong-nebula/sculta) e da página de [medidas](https://github.com/wrong-nebula/sculta/blob/main/docs/BENCHMARKS.md), abertos em 30/12/2026. As medidas são de versões até a 0.5.0, e o autor avisa que não as refez na 0.6.0. O que executamos aqui está em *Exemplo*.

| Alegação do vídeo | Situação |
|---|---|
| 1,7 MB contra 953 MB do Blender | **Desatualizada.** O README atual fala em menos de 9 MB para cada programa nativo e 3 MB em WebAssembly. Continua muito menor. |
| ~80 vezes mais rápido para abrir e exportar | Declarada pelo projeto: 15,3 ms contra 1.306,8 ms, no conjunto de testes dele. |
| 3,5 vezes menos tokens | Declarada pelo projeto, média de 12 modelos. |
| Claude Haiku de 4/6 para 6/6 | Bate com a página de medidas, e pede contexto. Na primeira medição, o Haiku acertou de primeira 4 de 6 com bpy e **3 de 6** com Sculta. A ferramenta foi então corrigida e testada de novo nas mesmas 6 peças: 6 de 6. É pouca amostra, e a correção foi feita olhando para ela. |
| Memória de 223 para 14 MB | Compatível com o que o projeto declara (6 a 14 MB). |
| Grátis | Sim. A licença mudou: até a 0.5.1 era **GPL-3.0 ou posterior**; a 0.6.0, de 28/12/2026, é **MIT**. |
| 18 mil estrelas em 10 dias | Não confirmada. |

Os testes de desempenho da tabela são do próprio autor. Trate como promissores, não como provados.

**Licença.** Vale a do arquivo que você tem na mão, não a do site. Gerar modelos é o uso comum do programa, nas duas licenças. Colocar o motor (binário ou WASM) dentro do jogo é outra coisa: na 0.6.0 (MIT), mantenha o aviso de licença; na 0.5.1 ou antes (GPL), isso pode obrigar a abrir o código do jogo. Se for esse o plano, consulte alguém da área jurídica.

## Como fazer

1. **Use só o repositório oficial**, `wrong-nebula/sculta`, e o pacote `sculta-3d` no npm. Há dezenas de cópias com o mesmo nome.
2. **Fixe a versão** (`sculta-3d@0.6.0`). O projeto muda toda semana.
3. **Restrinja a pasta.** No servidor MCP, passe `--root` com a pasta do projeto.
4. **Não peça ao agente para executar o instalador direto da internet** (`curl | sh`). Baixe, leia e só então rode.
5. **Descreva em peças reais**, com medidas, material por peça e nome.
6. **Repita olhando.** Malha fechada não quer dizer bonita: renderize, veja, corrija.
7. **Confira o eixo pelo formato.** O Sculta modela com Z para cima. O GLB já sai convertido para Y para cima, como Godot e three.js esperam: não gire a peça. O OBJ e o STL saem com Z para cima e precisam de conversão.

## Exemplo (executado fora da bancada)

Um caixote aberto, em `caixote.sculta`:

```text
caixote = box(1.2, 0.6, 0.5, z0=0)
  | bevel(vertical, 0.04, segs=2)
  | shell(0.02, open_top=true)
  | mat("madeira_pintada", color=(0.30, 0.36, 0.22), metallic=0.0, roughness=0.8)
```

```bash
npx -y -p sculta-3d@0.6.0 sculta eval --scene --out caixote.glb --render caixote.png caixote.sculta
```

Executado em 30/12/2026, com o pacote [sculta-3d 0.6.0 do npm](https://www.npmjs.com/package/sculta-3d) (WebAssembly) e Node 22, em Linux. A 0.5.1 deu a mesma malha:

| Medida | Resultado |
|---|---|
| Instalar o pacote | 0,6 s, 3,5 MB em disco |
| Gerar o GLB | 0,09 s, mediana de 11 execuções; com o PNG de 4 vistas, 0,37 s |
| Malha | fechada (`WT=ok`), 92 triângulos, 7,9 kB |
| Tamanho no GLB | 1,20 m em X, 0,50 m em Y (altura) e 0,60 m em Z, com a base em Y = 0 |
| Tamanho no OBJ e no STL | altura em Z |

São tempos de uma peça pequena em uma máquina só. Eles provam que o exemplo funciona, não a comparação com o Blender.

Para o agente chamar a ferramenta sem linha de comando, use o servidor MCP. Aqui ele respondeu com as ferramentas `eval`, `inspect`, `tx` e `export`, e recusou gravar fora da pasta de `--root`. Crie a pasta antes: sem ela, o servidor não abre.

```json
{ "mcpServers": { "sculta": { "command": "npx",
  "args": ["-y", "-p", "sculta-3d@0.6.0", "sculta-mcp", "--root", "./modelos"] } } }
```

Regras que a documentação destaca: faça o `bevel` antes do `shell`; o cortador precisa ser mais alto que a peça; sem a opção de cena (`--scene` ou `scene: true`), só a última peça é exportada.

## Alternativas

- **bpy** (Blender por script): cobre tudo, inclusive orgânico, UV e animação. Para o agente errar menos, selecione por posição ou nome, nunca por índice, e valide a malha no fim.
- **Geometria por código na engine:** para até umas 20 peças simples, veja `high-poly-hero`.

## Verifique

- Dimensões do GLB na engine iguais às pedidas, em metros, com a altura em Y.
- Malha fechada, com as normais para fora, e contagem de triângulos dentro do orçamento.
- UV: se a peça vai receber textura desenhada, confira antes de aprovar.
- O modelo não é uma pilha de primitivas: compare a silhueta com uma foto de referência.

## Armadilhas

- **Parar na primeira malha válida.** Fechada e feia ainda é feia.
- **Colisão com a malha visual.** Gere uma forma simples separada.
- **Depender de um projeto de poucas semanas** no caminho crítico. Guarde os GLB gerados, não só o script.

## Skills vizinhas

`asset-pipeline-3d` recebe o GLB. `engine-mcp` trata de segurança em servidores MCP. `trim-sheets` dá textura às peças.
