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

> Ligue **[jogo]** ao `scripts/bot.mjs`: exporte `novo`, `acoes`, `passo`, `fim`, `conferir` e `resumo` sem importar nada visual. Em `conferir`, escreva **[5]** regras que nunca podem ser quebradas. Rode **[500]** partidas com cada bot, corrija o que aparecer e guarde as sementes dos defeitos como testes permanentes. No fim, um teste do build no navegador: abre, joga 10 s, sem erro no console.

## Como fazer

1. **Separe a simulação** (`game-architecture`). Sem isso, cada partida leva o tempo real.
2. **Escreva o que nunca pode acontecer:** vida acima do máximo, posição fora do mapa, moeda negativa, inimigo morto que ataca, número que virou `NaN`.
3. **Rode três tipos de bot.** O aleatório tenta o absurdo, o teimoso segura botões como gente, o parado mostra o que acontece sem jogador.
4. **Acrescente um bot que sabe jogar.** Se ele não termina a fase, ninguém termina.
5. **Guarde a semente** de todo defeito corrigido.
6. **Teste o pacote final** no navegador ou na engine. Erro de caminho e de asset só aparece ali.

## Script

```bash
node scripts/bot.mjs ./src/sim/jogo.mjs --partidas 500
```

```js
// jogo.mjs
export const novo = (semente) => novoEstado({ semente });
export const acoes = (e) => ['nada', 'esquerda', 'direita', 'pular', 'atacar']; // a primeira é não fazer nada
export const passo = (e, intencao, dt) => simular(e, intencao, dt);
export const fim = (e) => (e.venceu ? 'vitoria' : e.vida <= 0 ? 'derrota' : null);
export const conferir = (e) => (e.moedas < 0 ? 'moeda negativa' : Number.isNaN(e.x) ? 'posição NaN' : null);
export const resumo = (e) => `${e.fase} ${Math.round(e.x)} ${e.vida}`;
```

A saída agrupa problemas iguais e mostra o caso mais curto, com bot, semente e passo. Ele também joga as mesmas sementes duas vezes e avisa se o resultado mudou.

## Teste do build no navegador

```js
import { chromium } from 'playwright';
const b = await chromium.launch(), p = await b.newPage(), erros = [];
p.on('pageerror', (e) => erros.push(e.message));
p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
await p.goto(process.argv[2]);
await p.waitForFunction(() => window.__jogo?.estado, null, { timeout: 15000 });
await p.keyboard.press('Enter');
await p.keyboard.down('KeyD'); await p.waitForTimeout(3000); await p.keyboard.up('KeyD');
const e = await p.evaluate(() => window.__jogo.estado());
await b.close();
if (erros.length || !(e.pos[0] > 1)) { console.error(erros, e); process.exit(1); }
```

No Godot, o mesmo papel é de um `teste.gd` com `--headless --fixed-fps 60` (`godot-workflow`).

## Verifique

- Plante um defeito e confirme que o bot acha. O `--teste` do script faz isso com cinco.
- A rodada inteira leva menos de 1 minuto.
- Todas as fases são vencidas por algum bot.

## Armadilhas

- **Testar a implementação** ("a função foi chamada") em vez do resultado ("o inimigo morreu").
- **Esperas fixas** em teste de navegador falham em máquina lenta. Espere por condição.
- **Ignorar teste que falha às vezes.** Quase sempre é falta de determinismo, e é um defeito de verdade.

## Skills vizinhas

`ci-builds` roda a cada envio. `bug-hunting` parte da semente. `difficulty-balance` usa bots com habilidades diferentes.
