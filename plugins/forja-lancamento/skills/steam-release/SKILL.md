---
name: steam-release
description: Conduz o lançamento na Steam com prazos, página, envio do build, revisão, demo e lista final, contando os períodos obrigatórios de trás para a frente. Use quando pedirem "lançar na Steam", "Steamworks", "SteamPipe", "wishlist", "Next Fest" ou "quanto tempo leva para publicar".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Steam release

Publicar na Steam é simples e tem prazos que não se negociam. Quem descobre isso na semana do lançamento perde a data. A conta se faz de trás para a frente, e a página entra no ar meses antes do jogo.

## Quando usar

- O jogo tem fatia vertical pronta e destino comercial.

**Não é esta skill:** o conteúdo da página e do trailer (`store-page-trailer`); o que declarar sobre IA e licenças (`asset-licensing`); teste gratuito no navegador (`web-publish`).

## Peça assim

> Monte o calendário de trás para a frente para lançar **[jogo]** em **[15/10]**. Inclua taxa, dados fiscais, página, período mínimo como "Em breve", revisões com folga, demo e Next Fest. Confirme cada prazo na documentação atual do Steamworks e marque o que não conseguiu confirmar. Entregue uma lista por semana, com responsável.

## Prazos

| Etapa | Prazo | Situação |
|---|---|---|
| Taxa por jogo | US$ 100, recuperável depois de US$ 1.000 em receita ajustada | relatado por várias fontes |
| Espera depois de pagar | 30 dias; algumas fontes citam 21 | conflitante: planeje 30 |
| Página pública como "Em breve" | no mínimo 2 semanas | várias fontes |
| Revisão da página e do build | 3 a 5 dias úteis, às vezes mais | envie com 2 semanas de folga |
| Lançar | manual: alguém precisa apertar o botão | várias fontes |

Consulta por busca em 27/12/2026, sem acesso ao Steamworks. **Confirme em partner.steamgames.com antes de marcar a data.**

## Como fazer

1. **Abra a conta cedo.** Dados bancários e fiscais levam dias. No Brasil, converse com um contador antes de escolher pessoa física ou empresa.
2. **Publique a página assim que tiver imagens honestas do jogo.** É ela que junta lista de desejos.
3. **Faça demo.** Ela alimenta o Next Fest, do qual cada jogo participa uma vez: entre com a demo já testada.
4. **Envie o build** com SteamPipe:

```text
steamcmd +login <conta_de_build> +run_app_build ../scripts/app_build_<appid>.vdf +quit
```

Use uma conta só para build, com permissão mínima. A senha não entra no repositório.

5. **Use ramos:** `testes` com senha para a equipe, `default` para o público.
6. **Peça revisão** da página e do build com folga.
7. **Teste a instalação limpa,** em outra máquina, pela Steam.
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
- Todas as datas do calendário têm folga de pelo menos uma semana.

## Armadilhas

- **Página no ar uma semana antes** do lançamento: o jogo nasce sem público.
- **Prometer recurso** que não está no build. A revisão compara.
- **Lançar em acesso antecipado sem plano** de atualizações.
- **Comprar ou trocar avaliações** é proibido e pode derrubar a conta.

## Skills vizinhas

`store-page-trailer` prepara o material. `ci-builds` gera o build. `vertical-slice` reserva o tempo.
