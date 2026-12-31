---
name: procedural-generation
description: Gera mapas, cidades, masmorras e fases a partir de uma semente, com regras, validação automática de que dá para jogar e o mesmo resultado em qualquer máquina. Use quando pedirem "procedural", "roguelike", "mapa infinito", "gerar fase", "seed" ou quando o build está grande porque o mundo inteiro foi salvo em arquivo.
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, script
---

# Procedural generation

O vídeo termina com "a cidade inteira agora é um número". É verdade: guarda-se a regra e a semente, e o jogo reconstrói o mapa. O arquivo encolhe, mas o custo muda de lugar. Agora é preciso tempo de geração, determinismo e, o que mais se esquece, uma prova de que toda fase gerada é jogável.

## Quando usar

- Rejogabilidade: roguelike, exploração, missão diária com a mesma semente para todos.
- O mapa pesa mais que as regras que o descrevem.

**Não é esta skill:** espalhar peças em um lugar já definido (`procedural-instancing`); variar a superfície (`procedural-noise`); uma fase única e autoral (`level-design`: faça à mão).

## Peça assim

> Gere **[cidade em grade de 48×48]** a partir de uma semente inteira. Regras: anel viário externo, quadras de até **[12]** células, prédios mais altos no centro, 8% das quadras viram praça. Valide: toda rua alcançável, rua entre 12% e 45% do mapa, pelo menos 8 quadras. Se reprovar, tente uma semente derivada. Teste 500 sementes sem abrir o jogo. Nenhum `Math.random()`.

## Como fazer

1. **Escreva o que é uma fase válida** antes do gerador: existe caminho do início ao fim, duração, densidade de inimigos, nada inalcançável.
2. **Escolha o método pelo formato:**

| Quer | Método |
|---|---|
| Quadras, salas retangulares | divisão recursiva (BSP), como no script |
| Cavernas | autômato celular |
| Terreno, bioma | ruído em camadas |
| Peças que se encaixam | wave function collapse ou tiles com regra de borda |
| Progressão com chave e porta | gere o grafo da missão primeiro, depois o espaço |

3. **Sorteie por célula, não em sequência.** `sorteio(semente, x, y)` dá o mesmo valor em qualquer ordem. É o que permite gerar o mundo em pedaços conforme o jogador anda.
4. **Separe os canais.** Altura, cor e loot com sorteios independentes: mudar o loot não pode mudar o mapa.
5. **Valide e refaça.** Reprovou, tente a semente derivada, com limite de tentativas.
6. **Teste centenas de sementes** sem gráfico, em segundos.
7. **Ponha a mão do autor.** Salas feitas à mão encaixadas pelo gerador vencem a geração total quase sempre.

## Script

[scripts/cidade.mjs](scripts/cidade.mjs) gera, valida e desenha no terminal. A demo importa o mesmo arquivo.

```bash
node scripts/cidade.mjs --semente 7            # mapa em texto
node scripts/cidade.mjs --semente 7 --json     # dados para a engine
node scripts/cidade.mjs --teste                # 500 sementes, determinismo, sorteio e validador
```

O sorteio por célula, para portar para qualquer linguagem com inteiros de 32 bits:

```js scripts/cidade.mjs#sorteio
export function sorteio(semente, x, y, canal = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((semente | 0) + 1013 * canal, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
```

Para conferir o porte, `sorteio(7, 6, 2)` precisa dar 0,9057366. Multiplicação que não corta em 32 bits, ou deslocamento que mantém o sinal, dá outro número e outra cidade.

## Verifique

- A mesma semente gera bytes idênticos duas vezes e em outra máquina.
- 500 sementes passam na validação. Anote quantas precisaram de nova tentativa; se forem muitas, a regra está ruim. No script, nenhuma em 500 com o mapa de 48×48; em 20×20, cerca de uma em cada quatro, porque faltam quadras.
- Quebre um mapa de propósito e confirme que o validador reprova: feche uma rua, encha o mapa de rua, tire quadras. O `--teste` faz os três.
- Meça o tempo de geração no aparelho mais fraco. Acima de um quadro, gere em partes ou atrás de uma transição.
- Olhe 20 mapas lado a lado. Se todos parecem o mesmo, falta variação de estrutura, não de enfeite.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs procedural-generation`.

## Armadilhas

- **Mudar o gerador muda os saves.** Guarde a versão do gerador junto da semente.
- **Funções como `sin` e `pow`** variam no último bit entre plataformas. Em decisão que afeta o mapa, use inteiros.
- **Tudo é aleatório, nada é memorável.** Reserve marcos: um por região, visível de longe.
- **Tamanho contra tempo:** um mundo de 1 número que leva 20 s para montar piora a primeira impressão.

## Skills vizinhas

`level-design` define o que é uma boa fase. `save-system` guarda semente e mudanças do jogador. `automated-playtest` joga as fases geradas.
