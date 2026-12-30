---
name: steam-release
description: Conduz o lançamento na Steam com prazos, página, envio do build, revisão, demo e lista final, contando os períodos obrigatórios de trás para a frente. Use quando pedirem "lançar na Steam", "Steamworks", "SteamPipe", "wishlist", "Next Fest" ou "quanto tempo leva para publicar".
metadata:
  forja-origem: complementar
  forja-verificacao: fonte
---

# Steam release

Publicar na Steam é simples e tem prazos que não se negociam. Quem descobre isso na semana do lançamento perde a data. A conta se faz de trás para a frente, e a página entra no ar meses antes do jogo.

## Quando usar

- O jogo tem fatia vertical pronta e destino comercial.

**Não é esta skill:** o conteúdo da página e do trailer (`store-page-trailer`); o que declarar sobre IA e licenças (`asset-licensing`); teste gratuito no navegador (`web-publish`); celular (`mobile-release`); faixa etária, menores e loot box (`age-rating-compliance`).

## Peça assim

> Monte o calendário de trás para a frente para lançar **[jogo]** em **[15/10]**. Inclua taxa, dados fiscais, página, período mínimo como "Em breve", revisões com folga, demo e Next Fest. Confirme cada prazo na documentação atual do Steamworks e marque o que não conseguiu confirmar. Entregue uma lista por semana, com responsável.

## Prazos

| Etapa | Prazo da Valve | Planeje |
|---|---|---|
| Dados bancários, fiscais e identidade | [15 a 30 dias](https://partner.steamgames.com/steamdirect) para quem é novo | 2 meses antes de tudo |
| Taxa por jogo | [US$ 100, devolvidos](https://partner.steamgames.com/doc/gettingstarted/appfee) depois de US$ 1.000 de receita ajustada | pague cedo: a taxa abre a contagem abaixo |
| Espera depois de pagar | [21 dias](https://partner.steamgames.com/doc/gettingstarted/onboarding) até poder lançar | 30 dias |
| Revisão da página | [3 a 5 dias úteis](https://partner.steamgames.com/doc/store/releasing); envie [pelo menos 7 dias úteis antes](https://partner.steamgames.com/doc/store/coming_soon) | 3 semanas |
| Página pública como "Em breve" | [no mínimo 2 semanas](https://partner.steamgames.com/doc/store/coming_soon) | meses: é ela que junta lista de desejos |
| Revisão do build (jogo e demo) | normal de 3 a 5 dias úteis; [em 03/11/2026 a Valve avisou que levava até 12](https://store.steampowered.com/news/group/4145017/view/696528162820984745) | **4 semanas de folga** |
| Lançar | manual: [alguém precisa apertar o botão](https://partner.steamgames.com/doc/store/releasing) | |

Páginas da Valve abertas em 29/12/2026. A coluna "Planeje" é ponto de partida desta skill: 12 dias úteis são duas semanas e meia, e um pedido de ajuste leva a outra revisão. **Os prazos mudam: abra os links antes de marcar a data.**

## Como fazer

1. **Abra a conta cedo.** Dados bancários e fiscais levam dias. No Brasil, converse com um contador antes de escolher pessoa física ou empresa.
2. **Publique a página assim que tiver imagens honestas do jogo.** É ela que junta lista de desejos.
3. **Faça demo.** Ela alimenta o Next Fest, do qual cada jogo participa uma vez: entre com a demo já testada. A demo também passa por revisão. A edição de fevereiro de 2027 foi [cancelada](https://store.steampowered.com/news/group/4145017/view/696530069632320391), e a próxima está prevista para junho.
4. **Envie o build** com SteamPipe:

```text
steamcmd +login <conta_de_build> +run_app_build ../scripts/app_build_<appid>.vdf +quit
```

Use uma conta só para build, com permissão mínima. A senha não entra no repositório.

5. **Use ramos:** `testes` com senha para a equipe, `default` para o público.
6. **Teste pela Steam antes de pedir revisão.** Instale em uma máquina que nunca teve o jogo, abra pelo botão *Jogar* e jogue pelo menos 5 minutos. A lista de conferência exige esse tempo de jogo, feito nos últimos 7 dias, ou desde o último build se ele for mais antigo. Quem abre só o executável não vê erro de depósito nem de opção de inicialização.
7. **Peça a revisão** da página primeiro e a do build depois, porque a Valve só aceita nessa ordem. Envie o build com 4 semanas de folga.
8. **Lance no começo da semana,** longe de promoção grande, e fique disponível por 3 dias.

## Integrações que valem

Salvar na nuvem (*Auto-Cloud*, sem código), controle com ícones corretos, conquistas (10 a 30) e teste em Steam Deck: texto legível, sem lançador, abre só com controle.

## Lista final

- [ ] Abre sem internet e sem conta de terceiros.
- [ ] Idiomas marcados na página existem no jogo.
- [ ] Requisitos mínimos testados em máquina parecida.
- [ ] Questionário de conteúdo e de IA preenchido com a verdade.
- [ ] Preço regional revisado.
- [ ] Plano de correção para o primeiro dia, com alguém acordado.

## Verifique

- Uma pessoa de fora instala pela Steam e joga 30 minutos sem ajuda.
- O build do ramo público tem o mesmo número do commit que passou no CI.
- O calendário tem 4 semanas entre o pedido de revisão do build e o lançamento, e o teste pela Steam vem antes do pedido.
- Cada prazo do calendário traz o link da página da Valve e o dia em que ela foi aberta.

## Armadilhas

- **Página no ar uma semana antes** do lançamento: o jogo nasce sem público.
- **Prometer recurso** que não está no build. A revisão compara, e o ajuste passa por outra revisão.
- **Marcar Steam Cloud sem testar.** A lista exige um save gravado na nuvem por alguém da equipe, e a opção "só para desenvolvedores" precisa estar desligada.
- **Lançar em acesso antecipado sem plano** de atualizações.
- **Comprar ou trocar avaliações** é proibido e pode derrubar a conta.

## Skills vizinhas

`store-page-trailer` prepara o material. `ci-builds` gera o build. `vertical-slice` reserva o tempo.
