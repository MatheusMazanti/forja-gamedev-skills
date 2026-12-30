---
name: automated-playtest
description: Põe bots para jogar milhares de partidas sem tela e devolve a semente de cada travamento, regra quebrada ou beco sem saída, e testa o build real no navegador. Use quando pedirem "testar o jogo sozinho", "bot", "teste automatizado", "QA", "Playwright", ou antes de publicar qualquer versão.
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Automated playtest

Gente testa se o jogo é bom. Máquina testa se ele aguenta. Um bot que aperta botões ao acaso por mil partidas encontra o que ninguém pensou em tentar, e entrega o número que repete o erro exatamente.

## Quando usar

- A cada mudança, no CI, e antes de publicar.
- Um defeito raro que ninguém reproduz.

**Não é esta skill:** saber se é divertido (`human-playtest`); comparar imagens (`visual-regression`); investigar a causa (`bug-hunting`).

## Peça assim

> Ligue **[jogo]** ao `scripts/bot.mjs`: exporte `novo`, `acoes`, `passo`, `fim`, `conferir`, `resumo` e `fase` sem importar nada visual, e em `bots` um que saiba jogar. Em `conferir`, escreva **[5]** regras que nunca podem ser quebradas. Rode **[500]** partidas com cada bot, corrija o que aparecer e guarde as sementes dos defeitos como testes permanentes. No fim, teste no navegador os dois builds: o de teste, jogando, e o publicado, sem erro no console e sem `window.__jogo`.

## Como fazer

1. **Separe a simulação** (`game-architecture`). Sem isso, cada partida leva o tempo real.
2. **Escreva o que nunca pode acontecer:** vida acima do máximo, posição fora do mapa, moeda negativa, inimigo morto que ataca, número que virou `NaN`.
3. **Rode três tipos de bot.** O aleatório tenta o absurdo, o teimoso segura botões como gente, o parado mostra o que acontece sem jogador.
4. **Acrescente um bot que sabe jogar,** em `bots`. Ele recebe o estado. Os outros três raramente vencem uma fase de verdade, e o script reprova a fase que ninguém venceu.
5. **Guarde a semente** de todo defeito corrigido.
6. **Teste o pacote final** no navegador ou na engine. Erro de caminho e de asset só aparece ali.

## Script

```bash
node scripts/bot.mjs ./src/sim/jogo.mjs --partidas 500
```

O módulo segue este formato. O exemplo está inteiro em [assets/jogo.mjs](assets/jogo.mjs) e roda como está, com `node scripts/bot.mjs assets/jogo.mjs`:

```js assets/jogo.mjs#jogo
// jogo.mjs: o estado é um objeto ou uma lista
export const novo = (semente) => ({ fase: semente % 2 ? 'ponte' : 'caverna', x: 0, vida: 3, moedas: 0, buraco: 5 + (semente % 4) });
export const acoes = (e) => ['nada', 'esquerda', 'direita', 'pular']; // a primeira é não fazer nada
export const passo = (e, intencao, dt) => { // devolve o estado novo, ou altera o que recebeu
  const x = Math.max(0, e.x + ({ esquerda: -3, direita: 6, pular: 90 }[intencao] ?? 0) * dt);
  const caiu = Math.abs(x - e.buraco) < 0.06;
  return { ...e, x: caiu ? 0 : x, vida: caiu ? e.vida - 1 : e.vida };
};
export const fim = (e) => (e.x >= 12 ? 'vitoria' : e.vida <= 0 ? 'derrota' : null);
export const conferir = (e) => (e.moedas < 0 ? 'moeda negativa' : Number.isNaN(e.x) ? 'posição NaN' : null);
export const resumo = (e) => `${e.fase} ${Math.round(e.x)} ${e.vida}`;
export const fase = (e) => e.fase; // cada fase precisa de uma vitória
export const bots = { esperto: (sorteio) => (acoes, e) => (Math.abs(e.x - e.buraco) < 0.2 ? 'pular' : 'direita') }; // recebe o estado e sabe jogar
```

Em 500 partidas de cada bot, o esperto vence todas, e o teimoso perde uma em cada cinco no buraco. `conferir`, `resumo`, `fase` e `bots` são opcionais, mas sem os três primeiros o script não acha regra quebrada, jogo travado nem fase impossível.

A saída agrupa problemas iguais e mostra o caso mais curto, com bot, semente e passo. O script sai com erro quando encontra:

| Problema | Ajuste, se for normal no seu jogo |
|---|---|
| exceção, regra de `conferir` quebrada, nenhuma ação possível | – |
| `resumo` igual por 30 s: jogo travado | – |
| partida sem fim: chegou a 7.200 passos (120 s) sem vitória nem derrota | `--passos 20000`, ou `--sem-fim parado,aleatorio` para os bots que podem ficar perdidos |
| fase que nenhum bot venceu | `--sem-vitoria`, em jogo de sobrevivência |
| laço infinito: o jogo não responde por 5 s | `--espera 20` |
| a mesma semente não se repete | – |

O último caso é a falta de determinismo. Cada partida é jogada duas vezes, e o estado inteiro é comparado: a cada passo nas 20 primeiras sementes de cada bot; nas outras, a cada 60 passos e no fim. Estado grande, como um mapa de 200×200 blocos, é comparado em passos mais espaçados, para a rodada não travar. Quando algo difere, o script estreita o trecho até o passo exato, e o relatório diz o passo e o campo, como `estado.inimigos[n].x`. Guarde tudo no estado como dado, inclusive o sorteio: o que fica dentro de função ou de campo privado (`#x`) não é comparado.

## Teste do build no navegador

O teste lê o estado por `window.__jogo`, o gancho de `agent-build-loop`. Ele existe no build de teste, que é o mesmo código minificado, e some do build publicado. Por isso são dois builds, com Vite:

```bash
npx vite build --mode teste --outDir dist-teste
npx vite build
node testes/build.mjs dist-teste
node testes/build.mjs dist --publicado
```

```js bancada
// testes/build.mjs
import { chromium } from 'playwright';
import { preview } from 'vite';
const [outDir, publicado] = process.argv.slice(2), erros = [];
const site = await preview({ build: { outDir }, logLevel: 'error' });
const b = await chromium.launch(), p = await b.newPage();
p.on('pageerror', (e) => erros.push(e.message));
p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
await p.goto(site.resolvedUrls.local[0]);
const gancho = await p.waitForFunction(() => window.__jogo?.estado, null, { timeout: publicado ? 5000 : 15000 }).then(() => true, () => false);
if (publicado && gancho) erros.push('window.__jogo foi parar no build publicado');
if (!publicado && !gancho) erros.push('sem window.__jogo: construa com vite build --mode teste');
if (!publicado && gancho) {
  await p.keyboard.press('Enter');
  await p.keyboard.down('KeyD');
  await p.waitForFunction(() => window.__jogo.estado().pos[0] > 1, null, { timeout: 15000 }).catch(() => erros.push('a tecla D não moveu o jogador'));
}
await b.close();
await site.close();
if (erros.length) { console.error(erros.join('\n')); process.exit(1); }
console.log('ok');
```

Conferido aqui com Vite 8.4.6, Playwright 1.66 e um jogo mínimo em three.js.

No Godot, o mesmo papel é de um `teste.gd` com `--headless --fixed-fps 60` (`godot-workflow`).

## Verifique

- Plante um defeito e confirme que o bot acha. O `--teste` do script faz isso com onze.
- A rodada inteira leva menos de 1 minuto. Medido aqui: 1.500 partidas com 60 inimigos, cada uma jogada duas vezes, em 8 a 18 s, conforme a carga da máquina (4 núcleos). Com um mapa de 200×200 no estado, 17 s. Achar o passo de um `Math.random()` em 30 de 300 partidas de 2.000 passos, com cada bloco do mapa em um objeto, levou a rodada de 4 para 11 s. Cenário que não muda durante a partida pode ficar fora do estado: a rodada fica mais rápida e a comparação, mais fina.
- Todas as fases são vencidas por algum bot, sem `--sem-vitoria`.
- O build de teste passa sem `--publicado` e o publicado passa com ele. Troque os dois: os dois reprovam.

## Armadilhas

- **Testar a implementação** ("a função foi chamada") em vez do resultado ("o inimigo morreu").
- **Esperas fixas** em teste de navegador falham em máquina lenta. Espere por condição.
- **Ignorar teste que falha às vezes.** Quase sempre é falta de determinismo, e é um defeito de verdade.

## Skills vizinhas

`ci-builds` roda a cada envio. `bug-hunting` parte da semente. `difficulty-balance` usa bots com habilidades diferentes.
