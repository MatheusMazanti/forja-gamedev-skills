---
name: onboarding-tutorial
description: Ensina o jogo jogando, com a primeira ação em segundos, uma regra por vez e sem parede de texto. Use quando as pessoas não entendem o que fazer, pulam o tutorial, desistem nos primeiros minutos, ou quando pedirem "tutorial", "primeiros minutos", "onboarding" ou "explicar os controles".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Onboarding tutorial

Os primeiros cinco minutos decidem se haverá um sexto. Ninguém lê instrução antes de querer jogar, e ninguém lembra de sete controles mostrados de uma vez. O melhor tutorial é uma situação em que a única saída é fazer a coisa certa.

## Quando usar

- Alguém novo precisa de ajuda sua para começar.
- A maior perda acontece antes da segunda fase.

**Não é esta skill:** a regra é confusa por si (`core-loop`: simplifique em vez de explicar); interface poluída (`hud-ux`).

## Peça assim

> Redesenhe os primeiros **[3 minutos]** de **[jogo]**. Primeira ação útil em até **[10 s]** depois de abrir. Liste as regras que o jogador precisa saber, em ordem de necessidade, e crie uma situação para cada uma, sem texto acima de **[6 palavras]**. Ajuda só aparece se a pessoa travar por **[8 s]**. Tudo pode ser pulado.

## Como fazer

1. **Liste o mínimo.** O que é impossível jogar sem saber? O resto fica para depois.
2. **Ordene pelo uso.** Ensine o ataque quando aparece o primeiro inimigo, não antes.
3. **Construa a situação em três toques:** só (sem risco), com pressão leve, combinada.
4. **Deixe errar barato.** Buraco raso antes do buraco mortal.
5. **Mostre o botão no momento e no lugar,** com o ícone do dispositivo em uso.
6. **Ajude quem travou,** e só quem travou.
7. **Confirme com festa pequena:** som e brilho quando a pessoa faz certo.
8. **Comece dentro do jogo.** Menu, conta, idioma e aceite ficam para o mínimo legal.

## Exemplo

| Regra | Ruim | Bom |
|---|---|---|
| pular | "Pressione A para pular" em tela cheia | muro baixo no caminho e o ícone ao lado dele |
| pulo longo | texto sobre segurar o botão | duas moedas, uma alta e uma baixa |
| dano por trás | janela de dica | inimigo de costas, comendo, na primeira sala |
| recarregar | lista de controles | a arma começa com 1 bala |

## Verifique

- Dê o jogo a 5 pessoas novas e fique em silêncio. Anote cada "o que eu faço?".
- Todas fazem a primeira ação útil em 10 segundos.
- Pergunte no dia seguinte como se joga. O que esqueceram não foi ensinado.
- Quem já jogou consegue pular tudo em menos de 5 segundos.

## Armadilhas

- **Tirar o controle** para mostrar algo. Cada interrupção custa atenção.
- **Tutorial em mundo separado,** cinza e sem graça: a primeira impressão fica sendo ele.
- **Ensinar por cima de uma cena de ação.**
- **Dica que repete** depois de a pessoa já ter acertado.

## Skills vizinhas

`level-design` constrói as situações. `input-handling` informa o dispositivo. `game-telemetry` mostra em que segundo as pessoas saem.
