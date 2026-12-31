---
name: game-telemetry
description: Mede onde os jogadores param, morrem e desistem com poucos eventos, respeitando privacidade, e traz um analisador de funil. Use quando perguntarem "por que as pessoas param de jogar", "quantos chegam ao fim", ou pedirem "analytics", "telemetria", "métricas", "retenção" ou "mapa de mortes".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Game telemetry

Observar cinco pessoas diz por quê. Medir quinhentas diz onde. Com quatro tipos de evento já se responde quase tudo que importa no começo, e quanto menos se coleta, menor o risco com a lei e com a confiança do jogador.

## Quando usar

- Demo pública, teste aberto ou jogo lançado.

**Não é esta skill:** menos de umas 30 pessoas (`human-playtest` rende mais); medir FPS (`performance-triage`); conta de receita, conversão e retenção por dia (`monetization-iap`).

## Peça assim

> Acrescente telemetria mínima a **[demo web]**: sessão anônima e aleatória, etapas **[inicio, fase_1, fase_2, chefe, fim]**, morte com causa e posição, e erro, tudo com a versão do jogo. Sem nome, e-mail, IP guardado ou identificador do aparelho. Pergunte antes, e o jogo funciona igual se a pessoa recusar. Envie em lote, sem travar o jogo se a rede cair. Depois rode `scripts/funil.py`.

## Como fazer

1. **Escreva a pergunta antes do evento.** "Onde desistem da fase 2?" gera dois eventos, não vinte.
2. **Comece com quatro:** `etapa`, `morte`, `opcao` (configuração alterada) e `erro`.
3. **Um formato só:**

```json
{"sessao":"k3f9","t":132.5,"evento":"morte","nome":"serra","x":120,"y":40,"versao":"0.4.1"}
```

4. **Envie em lote** a cada 20 s e ao fechar (`navigator.sendBeacon` no navegador). Falhou, descarte.
5. **Marque a versão** em todo evento. Dado de versões misturadas não responde nada.
6. **Analise:**

```bash
python3 scripts/funil.py eventos.jsonl --etapas inicio,fase_1,fase_2,chefe,fim
```

Mostra quantos chegam a cada etapa, o tempo entre elas, a maior perda e as causas de morte mais comuns. Sai um funil por versão do jogo, da mais antiga para a mais nova; `--versao 0.4.1` mostra só uma.

7. **Mude uma coisa e compare** o funil da versão nova com o da anterior.
8. **Desenhe as mortes no mapa.** Um amontoado em um ponto só é defeito de fase.

## Privacidade

- Colete o mínimo, diga o que é e para quê, e peça permissão. LGPD, no Brasil, e GDPR, na Europa, tratam identificador persistente como dado pessoal.
- Sem dado de criança sem orientação jurídica: há regras próprias. Veja `age-rating-compliance`.
- Defina prazo para apagar, e cumpra.
- Ferramenta de terceiros também coleta. Leia o que ela envia.

## Verifique

- Jogue uma partida e confira cada evento com o que você fez.
- Desligue a internet: o jogo não percebe.
- Recuse a coleta: nada é enviado (veja na aba de rede).
- A mudança feita por causa do dado melhorou aquele número na versão seguinte.

## Armadilhas

- **Número sem causa.** 40% saem na fase 2, e só vendo alguém jogar se entende o motivo.
- **Sua própria equipe nos dados.** Filtre builds de desenvolvimento.
- **Otimizar o que é fácil de medir.** Mais tempo de jogo pode ser frustração.
- **Chave de escrita exposta no jogo:** alguém vai mandar lixo. Valide e limite no servidor.

## Skills vizinhas

`human-playtest` explica o porquê. `difficulty-balance` recebe as taxas reais. `web-publish` é onde a coleta costuma começar.
