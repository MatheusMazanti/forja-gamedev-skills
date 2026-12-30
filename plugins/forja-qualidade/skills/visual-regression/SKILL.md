---
name: visual-regression
description: Compara capturas de tela com imagens aprovadas e aponta a região que mudou, para o visual não piorar sem ninguém notar. Use quando uma mudança estraga outra tela, depois de atualizar a engine ou otimizar, ou quando pedirem "comparar screenshots", "teste visual" ou "golden image".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Visual regression

O agente conserta a sombra de uma fase e apaga a de outra. Nenhum teste de lógica percebe. A solução é guardar uma foto aprovada de cada cena importante e comparar a cada mudança. Serve também para provar que uma otimização não mexeu na imagem.

## Quando usar

- Mais de duas telas ou fases.
- Antes e depois de otimizar, atualizar engine ou trocar assets.

**Não é esta skill:** decidir se ficou bonito (`visual-upgrade-ladder`); testar regras (`automated-playtest`).

## Peça assim

> Crie testes visuais para **[6]** cenas de **[jogo]**: menu, HUD com vida baixa, cada fase no ponto de partida e a cena mais pesada. Congele semente, tempo, câmera e partículas. Guarde as imagens aprovadas em `testes/visual/interface` e `testes/visual/3d`. Compare com `scripts/comparar.py`: interface no limite padrão de **[20 pixels]**, 3D com `--limite` **[0.5]**, e gere a imagem das diferenças. Mudança intencional: mostre as duas e espere eu aprovar.

## Como fazer

1. **Escolha poucas cenas,** as que mais cobrem.
2. **Congele tudo:** semente, relógio, câmera, resolução, densidade de pixels, fonte carregada. Avance um número exato de quadros e capture.
3. **Capture sempre na mesma máquina.** Placas diferentes geram pixels diferentes. No CI, renderize por software.
4. **Aprove a referência com uma pessoa olhando.**
5. **Compare:**

```bash
python3 scripts/comparar.py testes/visual/interface atual/interface --saida diferencas/interface
python3 scripts/comparar.py testes/visual/3d atual/3d --limite 0.5 --tolerancia 12 --saida diferencas/3d
```

Ele mostra quantos pixels mudaram, a caixa que contém a mudança e grava um mapa com os pixels diferentes em rosa. Sai com erro se passar do limite. O padrão conta pixels, e não porcentagem: um botão deslocado é defeito em tela de qualquer tamanho.

6. **Trate cada falha:** ou é defeito, ou a referência nova é aprovada no mesmo commit, com o motivo.

## Limites de partida

| Cena | Opções |
|---|---|
| Interface, pixel art, menu | nenhuma: 20 pixels, tolerância 4 |
| 3D sem pós-processamento | `--limite 0.5 --tolerancia 12` |
| 3D com bloom, névoa, antialias temporal | `--limite 2 --tolerancia 20` |

Os limites de 3D são pontos de partida, e **não enxergam interface**: capture o HUD também em uma tela própria, sobre fundo liso, e compare no limite padrão. O padrão foi medido em telas de 1280×720 no Chromium, com tolerância 4:

| O que mudou | Pixels | Porcentagem |
|---|---|---|
| nada, tela capturada de novo | 0 | 0,00% |
| botão liso de 160×44, 1 px para o lado | 88 | 0,01% |
| ícone de 24×24, 3 px para o lado | 212 | 0,02% |
| um dígito do placar | 215 | 0,02% |
| botão liso de 160×44, 3 px para o lado | 264 | 0,03% |
| ícone de 24×24 que sumiu | 484 | 0,05% |

A biblioteca Forja usa a mesma ideia: as demos de otimização reprovam se a imagem mudar, e as de efeito reprovam se ela não mudar.

## Verifique

- Rode duas vezes sem mudar nada: 0 pixels na interface.
- Mova um botão 3 pixels: o teste reprova e aponta o lugar. O `--teste` do script faz isso com um botão liso, um botão quase da cor do fundo e um ícone de 24×24.
- O conjunto inteiro leva menos de 2 minutos.

## Armadilhas

- **Limite frouxo** para calar falha intermitente. Ache o que não está congelado.
- **Aprovar tudo com um comando** sem olhar: o defeito vira a referência.
- **Porcentagem esconde defeito pequeno.** Um ícone de 40×40 que some em 4K é 0,02%. Com `--limite`, leia a região impressa mesmo quando o resultado é `ok`.
- **Imagens grandes no Git:** 1280×720 em PNG basta.

## Skills vizinhas

`agent-build-loop` usa as capturas no dia a dia. `ci-builds` executa. `performance-triage` exige imagem igual depois de otimizar.
