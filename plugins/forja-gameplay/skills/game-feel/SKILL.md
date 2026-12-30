---
name: game-feel
description: Dá peso às ações com pausa no golpe, tremor de câmera controlado, mola de escala, som e partículas no mesmo quadro, na dose certa. Use quando bater, atirar, pular ou coletar parece fraco, "sem peso", "sem graça", ou quando pedirem "juice", "game feel", "hit stop", "screen shake" ou "impacto".
metadata:
  forja-origem: complementar
  forja-verificacao: script, unity
---

# Game feel

O mesmo dano parece um tapa ou uma marretada, dependendo do que acontece nos 100 ms seguintes. O efeito vem da soma no mesmo instante: o alvo reage, o tempo segura, o som ataca. Dose importa: se tudo treme, nada tem peso.

## Quando usar

- A mecânica funciona, e apertar o botão não dá prazer.

**Não é esta skill:** o controle atrasa (`input-handling`, `character-controller`: conserte antes, porque efeito não esconde atraso); o golpe não é justo (`combat-system`).

## Peça assim

> Dê peso a **[acertar o inimigo]** em **[jogo]**. Um evento só, `impacto(nivel, posicao, direcao)`, com 3 níveis. No nível médio: alvo pisca por 2 quadros e recua, pausa de **[0,06 s]**, som em 2 camadas com variação de altura, 8 partículas na direção do golpe, tremor de **[0,3]** de trauma. Opção de tremor de 0 a 100% e de reduzir flashes. Tudo no mesmo quadro do acerto.

## Como fazer

1. **Arrume a resposta primeiro:** reação visível em até 2 quadros do botão.
2. **Comece pelo alvo.** Piscar e recuar comunicam mais que qualquer efeito na tela.
3. **Some nesta ordem:** reação, som, pausa, partícula, tremor. Pare quando estiver bom.
4. **Use três níveis** e distribua:

| Nível | Pausa | Trauma | Partículas | Exemplos |
|---|---|---|---|---|
| leve | – | 0,1 | 3 | passo, moeda, tiro fraco |
| médio | 0,05 a 0,07 s | 0,3 | 8 | golpe, pouso alto, dano |
| forte | 0,1 a 0,15 s | 0,7 | 25 | morte de chefe, explosão, defesa perfeita |

5. **Tremor pelo quadrado do trauma,** com ruído contínuo, e nunca por sorteio a cada quadro.
6. **Mola em vez de animação fixa:** responde a golpes seguidos e não depende do FPS.
7. **Prepare e termine.** 2 a 4 quadros de encolher antes do salto; mola assentando depois.
8. **Aprove sem som e depois sem imagem.** Cada canal precisa funcionar sozinho.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js, Canvas) | [scripts/impacto.mjs](scripts/impacto.mjs), explicado abaixo | executado |
| Unity, com e sem Cinemachine | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Outra | porte as três classes de [scripts/impacto.mjs](scripts/impacto.mjs): são cerca de 20 linhas de conta pura | a conta, executada; a ligação com a engine, não executada aqui |

### Navegador (testado em `scripts/impacto.mjs`)

[scripts/impacto.mjs](scripts/impacto.mjs) traz `Tremor`, `Pausa` e `Mola`, e esta função, que liga as três:

```js scripts/impacto.mjs#ligar
export function criarImpacto({ camera, alvos, simular, moverBase = () => {} }) {
  const tremor = new Tremor(), pausa = new Pausa(), base = { x: camera.position.x, y: camera.position.y };
  function impacto(nivel, alvo) {
    tremor.bater([0.1, 0.3, 0.7][nivel]); pausa.bater([0, 0.06, 0.12][nivel]);
    alvo.mola.chute([-2, -5, -9][nivel]);
  }
  function quadro(dtReal) { // todo quadro, com o tempo real
    simular(dtReal * pausa.escala(dtReal));
    moverBase(base, dtReal);
    const t = tremor.passo(dtReal);
    // Atribui, nunca +=: somado sobre si mesmo, o tremor empurra a câmera a cada golpe.
    camera.position.x = base.x + t.x; camera.position.y = base.y + t.y;
    camera.rotation.z = t.giro;
    for (const alvo of alvos) { const m = alvo.mola.passo(dtReal); alvo.scale.set(m.xz, m.y, m.xz); } // conserva o volume
  }
  return { impacto, quadro, tremor }; // tremor.forca é a opção do menu: 0 desliga, 1 é o normal
}
```

Crie uma vez, `const { impacto, quadro, tremor } = criarImpacto({ camera, alvos, simular, moverBase })`. Chame `impacto(nivel, alvo)` no acerto, com nível 0, 1 ou 2, e `quadro(dtReal)` uma vez por quadro, antes de desenhar. A opção de tremor do menu escreve em `tremor.forca`, de 0 a 1. Você passa:

- `alvos`: o que deforma ao apanhar. Cada um tem `scale`, como os objetos do three.js, e `mola = new Mola()`.
- `simular(dt)`: a sua função que avança o jogo. Na pausa do golpe, ela recebe 5% do tempo.
- `moverBase(base, dt)`: a sua função que leva `base.x` e `base.y` para onde a câmera deve estar. Em câmera fixa, não passe. Com a mola de `camera-systems`, é `base.x = seguir(base.x, jogador.x, mola, 0.2, dt)`.

`base` é onde a câmera estaria sem tremor. Leia e mova a base, nunca `camera.position`, que já tem o tremor. A função move a câmera em x e y, como em jogo 2D ou visto de lado. Em câmera que gira para seguir, use dois nós: o pai segue e aponta, e a câmera, filha dele, vai para `criarImpacto` sem `moverBase`. No three.js, comece com `camera.rotation.y = Math.PI`: o `lookAt` de um grupo aponta o +Z, e a câmera olha para −Z.

### O que esperar

Um golpe de cada nível, medido com os valores padrão a 60 FPS:

| Nível | Maior tremor | O jogo segura | O alvo achata até |
|---|---|---|---|
| leve | 0,001 unidade | 0 | 94% da altura |
| médio | 0,02 unidade | 0,06 s | 85% |
| forte | 0,12 unidade | 0,13 s | 73% |

O golpe leve sozinho não treme nada que se veja; ele só aparece quando vários se somam. Se a sua tela mostra 10 unidades de altura em 1080 px, o médio move 2 px e o forte, 13.

O teste confere esses números, e também que golpes seguidos não somam pausas, que o tempo volta a 1, que a mola dá o mesmo resultado a 30 e 144 FPS e que a câmera volta exatamente para a base, em posição e giro, depois de 20 golpes.

## Verifique

- Grave antes e depois e mostre a alguém sem contexto: "qual bate mais forte?".
- Jogue 10 minutos seguidos. O que era bom ainda é, ou cansou?
- Com tremor em 0% e flashes reduzidos, o acerto ainda se entende.
- `node scripts/impacto.mjs --teste` confere a tabela medida e a volta da câmera para a base.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs game-feel`.

## Armadilhas

- **Tremor somado na própria posição** (`camera.position.x += t.x`). Em câmera fixa ou em nó filho, cada golpe deixa um resto: depois de 20 golpes fortes, a câmera parou a 0,30 unidade do lugar. Atribua `base + tremor` a cada quadro.
- **Escala de tempo com dois donos** (pausa do menu e pausa do golpe) deixa o jogo congelado. Um lugar só controla.
- **Escalar a forma de colisão** junto com o desenho. Escale só o visual.
- **Pausa em multiplayer** desincroniza. Congele a animação local, não a simulação.
- **Flash branco em tela cheia** repetido mais de 3 vezes por segundo é risco de convulsão.

## Skills vizinhas

`particles`, `audio-synthesis` e `camera-systems` executam cada parte. `accessibility` define as opções. `combat-system` emite o evento.
