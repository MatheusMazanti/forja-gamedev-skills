# forja-lancamento

Do projeto à loja: build automático, web, Steam, Google Play, App Store, compra dentro do app, classificação indicativa, página de loja, licenças e telemetria.

*In English:* Release: web, Steam, Google Play and App Store, in-app purchases, age rating, CI builds, store page, asset licenses and telemetry. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "A Apple recusou meu jogo. E agora?"
- "No meu computador o jogo abre, mas para os amigos a página fica em branco."
- "Quero gerar o build sozinho a cada envio de código."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`age-rating-compliance`](skills/age-rating-compliance/SKILL.md) | Prepara a classificação indicativa e as regras para menores, com Brasil primeiro, loot box, chat, anúncio e dados de criança, e um script que lista riscos e perguntas ao advogado. |
| [`asset-licensing`](skills/asset-licensing/SKILL.md) | Controla a origem de cada imagem, som, fonte, modelo e conteúdo de IA, aponta licença incompatível e gera os créditos do jogo. |
| [`ci-builds`](skills/ci-builds/SKILL.md) | Automatiza teste, exportação e entrega do jogo a cada envio, com modelos de GitHub Actions para web e Godot e orientação para Unity e Unreal. |
| [`game-telemetry`](skills/game-telemetry/SKILL.md) | Mede onde os jogadores param, morrem e desistem com poucos eventos, respeitando privacidade, e traz um analisador de funil. |
| [`mobile-release`](skills/mobile-release/SKILL.md) | Leva o jogo pronto ao Google Play e à App Store, com conta, teste fechado, assinatura, privacidade, calendário e um script que reprova o pacote errado antes do envio. |
| [`monetization-iap`](skills/monetization-iap/SKILL.md) | Vende dentro do jogo sem perder nem duplicar compra, com Google Play Billing, StoreKit, Steam, assinatura e anúncio com prêmio. |
| [`steam-release`](skills/steam-release/SKILL.md) | Conduz o lançamento na Steam com prazos, página, envio do build, revisão, demo e lista final, contando os períodos obrigatórios de trás para a frente. |
| [`store-page-trailer`](skills/store-page-trailer/SKILL.md) | Prepara página de loja, capsule, capturas e trailer que mostram o jogo em segundos, com os tamanhos aceitos pela Steam. |
| [`web-publish`](skills/web-publish/SKILL.md) | Publica jogo no navegador, em itch.io ou site próprio, com build que abre rápido, caminhos certos, compressão, tela de carregamento e verificação automática. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-lancamento@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
