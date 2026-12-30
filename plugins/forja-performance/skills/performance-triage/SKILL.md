---
name: performance-triage
description: Descobre por que o jogo está lento antes de otimizar, separando CPU, GPU, memória, engasgos e tamanho de build, e aponta a técnica certa. Use sempre primeiro quando disserem "tá travando", "lag", "FPS baixo", "engasga", "esquenta o celular", "demora para carregar" ou "o build está enorme".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Performance triage

"Corrija o lag" não diz nada para uma IA nem para uma pessoa, e aplicar doze técnicas às cegas também não resolve. Cada uma ataca um gargalo específico, e só o gargalo atual muda o FPS. Dez minutos de medição economizam dias.

## Quando usar

- Antes de qualquer otimização, sem exceção.
- Depois de cada otimização, para achar o próximo gargalo.

**Não é esta skill:** o problema já foi medido e tem nome (vá direto à técnica na tabela abaixo); build ou memória demais em projeto Unity (`unity-addressables-build-size`).

## Peça assim

> O jogo roda a **[25 FPS]** em **[aparelho]** na cena **[X]**. Não otimize ainda. Grave **[30 s]** de tempos de quadro, rode `scripts/quadros.py`, faça os testes de CPU contra GPU e me diga: qual é o gargalo, quantos milissegundos faltam cortar, qual técnica ataca isso e quanto espera ganhar. Uma mudança por vez, com medida antes e depois.

## Como fazer

1. **Fixe o cenário:** mesmo aparelho, build de lançamento, mesma cena, mesmo caminho de câmera. Medir no editor engana.
2. **Trabalhe em milissegundos.** 60 FPS são 16,7 ms por quadro; 30 FPS são 33,3 ms. Ir de 60 para 50 FPS custa 3,3 ms; de 20 para 15 custa 16,7 ms.
3. **Olhe o p99, não a média.** Média de 60 FPS com engasgos parece pior que 40 constantes.
4. **Rode o script** nos tempos gravados. Ele separa cinco casos: lento o tempo todo (mediana acima do orçamento), lento em parte do tempo (p95), picos (p99), engasgos e piora gradual.
5. **Descubra quem segura o quadro** com testes que levam segundos:

| Teste | Se o tempo cair muito | Gargalo |
|---|---|---|
| Renderizar com metade da resolução | sim | GPU, pixels |
| Mesma resolução, esconder metade dos objetos | sim | CPU (chamadas) ou vértices |
| Trocar todos os materiais por cor lisa | sim | shader ou textura |
| Desligar sombras | sim | segunda passada da cena |
| Desligar pós-processamento | sim | passes de tela |
| Pausar a lógica, manter o desenho | sim | CPU, código do jogo |
| Nenhum muda | | espera por VSync, rede ou disco |

6. **Aplique uma técnica**, meça de novo e registre.

## Qual técnica usar

| Sintoma medido | Skill |
|---|---|
| Chamadas de desenho demais (mais de 1 a 2 mil no PC, 100 a 300 em celular) | `draw-call-batching`, `procedural-instancing` |
| Desenha o que está fora da tela | `frustum-culling` |
| Desenha o que está atrás de parede | `occlusion-culling` |
| Triângulos menores que pixels ao longe | `level-of-detail`, `billboard-impostors` |
| Muitas luzes dinâmicas em cenário fixo | `light-baking` |
| Engasgo toda vez que cria objetos | `object-pooling` |
| Engasgo só na primeira vez que um efeito aparece | shader compilado na hora: desenhe um de cada efeito atrás da tela de carregamento (veja `object-pooling`) |
| Memória de vídeo estourada | `texture-compression` |
| Malhas pesadas no download | `mesh-quantization` |
| JavaScript grande | `tree-shaking` |
| Muitas imagens únicas | `trim-sheets` |
| Áudio ou mapa pesados | `audio-synthesis`, `procedural-generation` |

Os limites de chamadas são pontos de partida; dependem do aparelho e do custo de cada uma.

## Medição

### Three.js e o script (testados)

Copie as duas funções para o jogo e rode no aparelho alvo, em build de produção. Elas vêm de [scripts/gravar.mjs](scripts/gravar.mjs):

```js scripts/gravar.mjs#gravar
/** Grava o tempo de cada quadro por alguns segundos. jogo(t) é o seu laço: atualiza e desenha. */
export function gravarTempos(renderer, jogo, segundos = 30) {
  return new Promise((pronto) => {
    const tempos = []; let inicio, antes;
    renderer.setAnimationLoop((t) => {
      jogo(t);
      const agora = performance.now();
      if (antes === undefined) inicio = agora; // o primeiro quadro só marca a largada: o tempo dele teria a carga dentro
      else tempos.push(agora - antes);
      antes = agora;
      if (agora - inicio < segundos * 1000) return;
      renderer.setAnimationLoop(jogo);
      pronto(tempos);
    });
  });
}

export function baixar(tempos, nome = 'tempos.csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([tempos.map((ms) => ms.toFixed(2)).join('\n')]));
  a.download = nome;
  a.click();
}
```

Troque `renderer.setAnimationLoop(jogo)` por `gravarTempos(renderer, jogo).then((tempos) => baixar(tempos))`. O navegador baixa `tempos.csv` depois de 30 s, e o jogo continua. Anote também `renderer.info.render` e `renderer.info.memory`. Depois:

```bash
python3 scripts/quadros.py tempos.csv --alvo 60
```

Com VSync, os tempos vêm em múltiplos do intervalo do monitor (16,7 ms a 60 Hz): o quadro perdido aparece, a folga não. O script aceita 0,5 ms acima do orçamento, para não chamar de lento um jogo cravado em 60 FPS. Se a mediana e a média estão as duas coladas no orçamento, ele aceita 21% do orçamento, no máximo 3,5 ms, porque é a oscilação normal do VSync: um quadro atrasado é seguido de um adiantado (em 895 quadros do Chromium a 60 Hz, o p99 ficou 2,4 ms acima). Isso dá 3,5 ms a 60 FPS e 1,75 ms a 120; acima de 60 Hz, a fatia é ponto de partida. Com a mediana colada, o script avisa que não dá para ver a folga: meça-a no profiler da engine.

### Outras engines (não executado aqui; confirme na sua versão)

- **Godot:** *Debugger → Profiler* e *Monitors*, ou `Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)`.
- **Unity:** Profiler em build de desenvolvimento no aparelho e Frame Debugger para as chamadas.
- **Unreal:** `stat unit` mostra Game, Draw e GPU; o maior é o gargalo. Detalhe com Unreal Insights.

## Verifique

- O relatório diz gargalo, número antes, número depois e aparelho.
- O ganho aparece no p99, não só na média.
- A imagem não piorou: compare capturas (`visual-regression`).

## Armadilhas

- **Otimizar o que é fácil** em vez do que é o gargalo. Cortar triângulos não ajuda quando o limite são os pixels.
- **Medir com ferramentas abertas ou em máquina de desenvolvimento.** O jogador não tem essa placa.
- **Celular esquenta** e reduz a frequência depois de alguns minutos. Meça 10 minutos, não 10 segundos.
- **Copiar números de vídeo.** "16 para 60 FPS" vale para aquela cena e aquele aparelho.

## Skills vizinhas

Todas as de `forja-performance` partem daqui. `automated-playtest` repete o caminho de medição a cada versão.
