---
name: combat-system
description: Estrutura combate com quadros de preparo, ativo e recuperação, dano, defesa e atordoamento, e traz um analisador que aponta golpe sem resposta ou dominante. Use quando um golpe é o melhor sempre, o jogador morre sem entender, o combo prende para sempre, ou quando pedirem "combate", "dano", "hitbox", "combo", "parry" ou "TTK".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Combat system

Combate é uma conversa com turnos muito curtos: alguém se expõe, o outro responde. Cada golpe é definido por três tempos (preparo, ativo e recuperação), e é o tempo, mais que o dano, que cria decisão.

## Quando usar

- Corpo a corpo, tiro ou turnos: qualquer troca de dano.

**Não é esta skill:** o comportamento do inimigo (`enemy-ai`); o peso do impacto (`game-feel`); a curva ao longo do jogo (`difficulty-balance`); o motor de turnos, com reação e prévia (`turn-based-systems`).

## Peça assim

> Monte a tabela de golpes de **[espada]**: leve, médio, pesado e investida, com dano, alcance e, em quadros de 60 FPS, preparo, ativo, recuperação e atordoamento. Vida do inimigo **[100]**, para morrer em **[2 a 4 s]**. Rode `scripts/combate.py` e corrija até não haver golpe dominante nem prisão infinita. Diga em uma frase quando usar cada golpe.

## Como fazer

1. **Defina o tempo para matar** antes do dano. Inimigo comum em ação: 1 a 4 s. Chefe: 60 a 180 s.
2. **Dê um motivo a cada golpe:** leve interrompe, pesado quebra defesa, investida fecha distância.
3. **Troque risco por ganho.** Mais dano pede mais preparo ou mais recuperação.
4. **Garanta resposta.** Golpe que tira metade da vida precisa de pelo menos 15 quadros (250 ms) de preparo visível.
5. **Separe as formas:** a que acerta, a que recebe e a que ocupa espaço. A do jogador que recebe é menor que o desenho; a que acerta, maior.
6. **Acerte uma vez por golpe por alvo.** Guarde a lista de quem já levou.
7. **Dê invulnerabilidade curta** depois do dano: 0,5 a 1 s no jogador, quase nada no inimigo.
8. **Armadura com retorno estável:** `dano × 100 / (100 + armadura)`. Subtração simples zera golpes fracos.

## Script

```bash
python3 scripts/combate.py golpes.csv --vida 100 --armadura 20
```

```text
nome,dano,preparo,ativo,recuperacao,atordoa
leve,10,6,3,12,14
pesado,30,20,4,26,30
```

Se os golpes alcançam distâncias diferentes, acrescente a coluna `alcance`: ela é o que justifica a investida.

O script calcula acertos e segundos para matar, dano por segundo (DPS) e vantagem em quadros, e avisa quatro problemas:

| Aviso | Quando sai |
|---|---|
| mata sem dar tempo de reagir | menos de 15 quadros de preparo e até 2 acertos para matar |
| prende o alvo para sempre | a vantagem em quadros é maior que o preparo do próprio golpe |
| nunca vale a pena | outro golpe alcança igual ou mais, tem DPS igual ou maior e causa o mesmo dano, ou quase, em qualquer brecha de até 3 s |
| é dominante | em tabela com três golpes ou mais, um deles torna todos os outros inúteis pela regra acima |

Brecha é o tempo que o alvo fica aberto. A comparação é golpe a golpe e tem folga, porque diferença mínima não é motivo para usar um golpe pior:

- **Ser até 3 quadros mais rápido não conta.** Já uma vantagem em quadros mais de 3 acima da do outro conta, porque continua o combo, a menos que o outro tenha 1,5 vez o DPS.
- **Tirar até 15% a mais em uma brecha não conta.** Acima disso o golpe lento tem motivo, que é punir uma abertura longa, e sai sem aviso.

Os três números são ponto de partida e ficam no alto do script.

## Fluxo de um acerto

```text
golpe ativo → sobrepõe forma do alvo? → já acertou este alvo? → defesa ou invulnerável?
→ calcula dano → aplica → evento { alvo, dano, critico, posicao }
→ pausa, som, partícula, número, reação (todos escutam o evento)
```

## Verifique

- `python3 scripts/combate.py golpes.csv` não acusa nada, ou o aviso foi aceito por escrito. Um golpe pode ter um motivo que a tabela não mostra, como quebrar defesa.
- Grave 10 lutas: todos os golpes são usados.
- Pause no instante do acerto com as formas visíveis. O contato parece justo?
- Quem morreu sabe dizer por quê.
- `python3 scripts/combate.py --teste` compara acertos, tempo, vantagem e prisão infinita com uma luta jogada quadro a quadro, com e sem armadura, e confere cada folga dos dois lados do limite.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs combat-system`.

## Armadilhas

- **Projétil rápido atravessa o alvo** entre dois quadros. Use raio do ponto anterior ao atual. A conta e a varredura prontas estão em `physics-fundamentals`.
- **Dano em `OnTriggerStay`** aplica em todo quadro.
- **Atordoamento acumulado:** reduza a cada repetição, até a imunidade breve.
- **Crítico aleatório que decide a luta.** Prefira crítico por habilidade, como costas ou tempo exato.

## Skills vizinhas

`enemy-ai` usa os mesmos tempos. `game-feel` escuta o evento. `character-animation` casa os quadros com o clipe.
