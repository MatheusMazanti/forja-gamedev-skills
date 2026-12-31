---
name: age-rating-compliance
description: Prepara a classificação indicativa e as regras para menores, com Brasil primeiro, loot box, chat, anúncio e dados de criança, e um script que lista riscos e perguntas ao advogado. Use quando pedirem "classificação indicativa", "questionário IARC", "ECA Digital", "COPPA" ou "meu jogo pode ter gacha?".
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte, conhecimento
---

# Age rating and minors

**Isto não substitui advogado.** Serve para chegar à loja e à consulta jurídica com o jogo descrito direito. Se o jogo mira menores, vende sorteio ou guarda dado de criança, a consulta vem antes do lançamento.

A nota de idade não se escolhe: ela sai das respostas sobre o que o jogo tem, e resposta errada derruba a página. No Brasil, desde 2026, também conta o que as pessoas podem **fazer** nele: comprar, sortear, conversar e publicar.

Lemos as páginas da Apple e do developer.android.com citadas aqui; a data está em cada seção. As do governo e as de support.google.com não abriram na rede em que esta skill foi escrita: **(busca)** marca o que veio só do resultado da busca, em 30/12/2026. Abra o link antes de decidir. O resto é prática da área.

## Quando usar

- Antes de desenhar loja, sorteio, chat ou anúncio, quando mudar ainda é barato.
- Ao preencher o questionário da loja, e a cada atualização que mexe no conteúdo.

**Não é esta skill:** quais eventos medir (`game-telemetry`); licença de arte, som e IA (`asset-licensing`); prazos e envio na Steam (`steam-release`) e nas lojas de celular (`mobile-release`); preço e ritmo de recompensa (`economy-progression`).

## Peça assim

> Prepare a classificação de **[jogo]** para **[Google Play, App Store]** em **[Brasil, Estados Unidos]**. Gere o arquivo com `scripts/levantamento.py --modelo`, responda só o que você consegue provar no código, nos textos e nas cenas, e deixe `?` no resto: eu respondo. Depois de cada "sim", descreva a cena mais forte e diga em que arquivo ela está. Entregue o relatório, a lista de mudanças que baixam o risco sem piorar o jogo e as perguntas para o advogado. Não diga qual vai ser a nota e não cite artigo de lei sem o link.

## Como fazer

1. **Decida o público antes da arte.** O que vale é quem provavelmente vai jogar, e não o que a página declara (busca, no [guia da ANPD](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-guia-que-esclarece-quem-deve-cumprir-e-quais-sao-as-responsabilidades-das-plataformas-na-protecao-de-criancas-e-adolescentes)). Mascote fofo com regra de adulto é o pior dos dois mundos.
2. **Levante com o script,** e não de memória. São 31 perguntas, e cada "sim" pede a cena mais forte.
3. **Junte a prova:** vídeo curto da pior cena de cada tema, lista de palavrões por idioma, tela de compra, tela de denúncia. Se a loja questionar a nota, você responde no mesmo dia.
4. **Responda pelo pior caso.** Contam a skin rara, o evento de Halloween, a música de fundo, o nome que um jogador pode escrever e o que a IA pode dizer.
5. **Corte o que sobe a nota e não ajuda o jogo.** Um palavrão solto, sangue que podia ser faísca, cigarro no canto da arte, sorteio que podia ser venda direta.
6. **Responda nas lojas.** O questionário do [IARC](https://support.google.com/googleplay/android-developer/answer/9859655), usado pelo Google Play e outras lojas digitais, devolve de uma vez a nota de vários países (busca). A Apple tem [o dela](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) (aberta em 30/12/2026), que só deixa subir a nota calculada, e não baixar. A Steam também tem.
7. **Leve ao advogado** a lista que o script monta, com o vídeo do jogo.
8. **Refaça a cada atualização.** Guarde as respostas de cada versão e rode com `--anterior`: cena mais forte, público ou país novo também conta. Chat novo com questionário velho é declaração falsa.

## O que muda a nota

| Tema | O que perguntam | O que costuma baixar |
|---|---|---|
| Violência | contra quem, com que realismo, se é premiada, se há sofrimento | alvo que não é gente, inimigo que some, sem gemido |
| Sangue | quantidade, cor, se fica na cena, desmembramento | faísca ou fumaça; opção de desligar ajuda, mas o pior caso conta |
| Sexo e nudez | insinuação, roupa, câmera, ato | câmera neutra; conferir skins e arte da loja |
| Drogas | mostrar, usar, ganhar vantagem por usar | poção sem nome real; ninguém fumando |
| Linguagem | força e frequência, em cada idioma | revisar a tradução: o palavrão entra nela |
| Aposta | tema de cassino, sorteio pago, dinheiro de verdade | mecânica sem ficha, roleta ou caça-níquel |
| Compra | se existe, e se há sorteio | venda direta: a pessoa vê o que leva |
| Interação | conversa livre, localização, conteúdo de usuário | frase pronta, amigos aprovados, chat desligado para menores |

## Brasil: a nota

- **Faixas:** livre, 6, 10, 12, 14, 16 e 18. A de 6 veio com a [Portaria MJSP 1.048/2025](https://bibliotecadigital.mj.gov.br/bitstream/1/15993/2/PRT_GM_2025_1048.pdf), que também criou o eixo de interatividade (busca). Na autoclassificação, o símbolo leva a letra A, como [A10](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) (aberta em 30/12/2026).
- **Jogo só digital** se autoclassifica pelo IARC, e o Ministério da Justiça confere por amostra. **Cópia física** passa por análise prévia (busca).
- **O que a interatividade já fez com jogos,** no [balanço do governo](https://agenciagov.ebc.com.br/noticias/202604/classificacao-indicativa-principais-mudancas-no-primeiro-mes-do-eca-digital) e em [notícia sobre o guia](https://telaviva.com.br/18/11/2025/novo-guia-da-classificacao-indicativa-inclui-faixa-etaria-de-seis-anos-e-classificacao-de-aplicativos/) (busca):

| Recurso | Onde apareceu |
|---|---|
| anúncio, ou desafio com prêmio sem dinheiro | 12 |
| compra, ou conversa sem conferir idade nem pedir autorização ao responsável | 14 |
| engajamento contínuo e recomendação por algoritmo (Roblox, Fortnite, Free Fire) | 16 |
| sorteio pago, aposta, relacionamento | 18 |

São exemplos, e não a regra inteira. Recurso bloqueado de verdade para menores [saiu da conta](https://www.gov.br/mj/pt-br/assuntos/noticias-1/mjsp-reclassifica-ifood-para-14-anos-apos-plataforma-comprovar-bloqueio-de-acesso-de-criancas-e-adolescentes-a-produtos-para-adultos) em um caso, e idade só declarada não serviu (busca).

**Na App Store do Brasil** a conta é outra, e a [tabela é pública](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) (aberta em 30/12/2026). Vale o item mais alto:

| O jogo tem | Mínimo |
|---|---|
| conteúdo de jogador que muita gente vê, violência de desenho rara | A6 |
| anúncio, conversa, violência realista rara, cassino de mentira raro | A12 |
| localização compartilhada, feed social, navegador aberto | A16 |
| **sorteio pago**, relacionamento, cassino de mentira frequente, aposta (que também pede licença da SPA) | A18 |

- Desde 24/02/2026 a Apple [só deixa baixar app 18+ no Brasil](https://developer.apple.com/news/?id=f5zj08ey) quem ela confirmou como adulto. O [questionário é um só](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) para o app inteiro: sorteio ligado apenas em outro país também dá A18 aqui. E a Apple avisa que a trava dela não substitui a conferência que a lei pede de você.
- Localização e relacionamento são perguntas novas: já valem em cada atualização, e [para todos até 12/01/2027](https://developer.apple.com/news/?id=yxkh08us). Relacionamento inclui personagem virtual romântico.
- Acha que a nota devia ser menor? O pedido é ao Ministério da Justiça, e a Apple troca a dela pela oficial.

## Brasil: menores de idade

O ECA Digital ([Lei 15.211/2025](https://www2.camara.leg.br/legin/fed/lei/2025/lei-15211-17-setembro-2025-797997-normaatualizada-pl.html), regulamentada pelo [Decreto 12.880/2026](https://www2.camara.leg.br/legin/fed/decret/2026/decreto-12880-18-marco-2026-798813-publicacaooriginal-178481-pe.html)) vale desde 17/03/2026 para produto digital dirigido a crianças e adolescentes, ou de acesso provável por eles. Quem fiscaliza é a ANPD. Tudo nesta tabela é **(busca)**, os números de artigo também, menos o que traz data de leitura.

| Tema | O que apareceu | No jogo |
|---|---|---|
| **Sorteio pago** (loot box, gacha) | proibido nesses jogos (art. 20 da lei). O decreto dá três saídas (art. 23): conferir a idade e bloquear, ter versão sem sorteio, ou desligar por padrão no Brasil. [Aviso, chances publicadas e nota 18 não bastam](https://www.gov.br/mj/pt-br/assuntos/noticias-1/mjsp-pede-a-anpd-que-monitore-jogos-eletronicos-com-caixas-de-recompensa-que-nao-implementaram-verificacao-de-idade) | venda direta no Brasil é a saída mais barata |
| **Conferir idade** | nem todo jogo precisa ([perguntas da ANPD](https://www.gov.br/mj/pt-br/assuntos/sua-protecao/sedigi/eca-digital/perguntas_respostas_eca_digital_30072026.pdf)). Onde precisa, a palavra da pessoa não basta. Até [17/03/2027](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-guia-sobre-mecanismos-de-afericao-de-idade-e-estende-prazo-para-plataformas-se-adaptarem-a-implantacao-dessas-solucoes) vai só o prazo para adaptar o método; o resto da lei, inclusive o sorteio pago, já vale | o sinal da loja vem se a pessoa ou o responsável aceitar, e diz a origem (páginas abertas em 30/12/2026). [No Google](https://developer.android.com/google/play/age-signals/understand-age-signals-responses), `TIER_A` é a idade que a pessoa informou, `TIER_B` a do responsável; as conferidas, `TIER_C` e `TIER_D`, só voltam onde a conferência é obrigatória, e o exemplo da página é o Texas: não conte com elas no Brasil. [Na Apple](https://developer.apple.com/support/age-assurance/), o Brasil pede iOS 27.1 ou mais novo, e idade conferida vem como `confirmed`. Guarde faixa e origem, e não documento. **Idade só declarada, ou origem desconhecida: o recurso fica desligado** |
| **Conversa e conteúdo** | interação limitada por padrão, com consentimento do responsável (art. 21 da lei), e as salvaguardas do art. 16 do [Marco Legal dos Games](https://planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14852.htm) (Lei 14.852/2024): moderação, proteção contra contato prejudicial, controle do responsável | chat de menor desligado até o responsável autorizar, denúncia em dois toques, alguém que responde |
| **Compra** | bloqueada por padrão para criança, com consentimento do responsável (art. 17 da Lei 14.852) | a loja do jogo só abre depois da autorização, e com limite de gasto |
| **Design manipulativo** | a ANPD deve coibir prática manipulativa, enganosa ou coercitiva (art. 10 do decreto). O governo publicou um [guia](https://www.gov.br/mj/pt-br/assuntos/sua-protecao/sedigi/publicacoes/guia-de-seguranca-por-design.pdf) que trata de padrões obscuros em jogos | para menor, nada de contagem regressiva em oferta nem perda por não entrar no dia; na dúvida, advogado |
| **Conta** | até 16 anos, ligada à do responsável. As fontes oficiais falam de rede social, e um [texto jurídico](https://www.migalhas.com.br/depeso/461777/verificacao-de-idade-obrigatoria-nos-games-e-agora) estende a jogos | pergunte ao advogado; jogar sem conta evita o problema |
| **Anúncio** | não pode usar perfil de menor para direcionar | personalização desligada até saber que é adulto. Na categoria Kids da Apple, nem anúncio nem analytics de terceiro, com poucas exceções ([1.3](https://developer.apple.com/app-store/review/guidelines/), aberta em 30/12/2026) |
| **Punição** | advertência; multa de até 10% do faturamento no Brasil ou, sem faturamento, de R$ 10 a R$ 1.000 por usuário cadastrado, com teto de R$ 50 milhões por infração; suspensão e [proibição de exercer a atividade](https://modeloinicial.com.br/lei/L-15211-2025/sancoes-@____XV) (art. 35) | não faturar não livra da multa |

**Dados (LGPD).** O artigo 14 pede o melhor interesse da criança e do adolescente. Para criança, consentimento de um dos pais ou do responsável, com [entendimento da ANPD](https://www.gov.br/participamaisbrasil/enunciado-criancas-e-adolescentes) de que outras bases legais podem valer; e o jogo não pode exigir mais dado do que precisa para funcionar (busca). Na prática: sem telemetria com identificador antes de saber a idade, e nada de nome, foto ou contato.

Fora do Brasil (COPPA, GDPR, PEGI, ESRB e sorteio por país): [references/fora-do-brasil.md](references/fora-do-brasil.md). Abra quando for vender lá.

## Script

```bash
python3 scripts/levantamento.py --perguntas
python3 scripts/levantamento.py --modelo > respostas-1.0.json
python3 scripts/levantamento.py respostas-1.0.json --saida CLASSIFICACAO.md
python3 scripts/levantamento.py respostas-1.1.json --anterior respostas-1.0.json
```

```json
{
  "nome": "Arena de Cartas",
  "publico": ["adolescente", "adulto"],
  "paises": ["BR", "US"],
  "lojas": ["google", "apple"],
  "violencia": "sim: monstros caem e somem, sem sangue",
  "compra": "sim: moedas, de R$ 5 a R$ 100",
  "item_aleatorio_pago": "sim: pacote de 5 cartas, pago com a moeda comprada",
  "chat": "sim: texto livre entre adversários",
  "publicidade": "sim: AdMob, entre partidas",
  "anuncio_personalizado": "sim: ajuste de fábrica do SDK",
  "coleta_dados": "sim: identificador de publicidade e telemetria"
}
```

Com "nao" no resto, este exemplo sai com 3 riscos altos e 7 perguntas para o advogado. O relatório traz o que falta responder, respostas que se contradizem ("mostra anúncio" com "não coleta dado"), riscos, provas a juntar e perguntas. Ele não calcula a nota. Sai com código 1 enquanto houver pendência ou risco alto, e serve para travar o CI. Em `paises`, use a sigla, `Brasil`, `Estados Unidos` ou `mundo`.

Resolver um risco é mudar o jogo e depois a resposta: `"versao_sem_caixa": "sim: no Brasil a loja vende a carta direto"`, por exemplo.

## Verifique

- `python3 scripts/levantamento.py respostas.json` sai com código 0, ou cada risco alto tem dono, data e a resposta do advogado.
- Crie uma conta brasileira de 12 anos e tente comprar um sorteio, falar com um desconhecido e publicar um nome ofensivo. Grave a tela: os três precisam falhar.
- Olhe a rede com essa conta: nenhum identificador de publicidade sai antes de a idade ser conhecida, e nenhum anúncio de aposta ou bebida aparece.
- Uma pessoa que não fez o jogo assiste aos vídeos e responde o questionário sozinha. Onde ela divergir de você, releia a pergunta.
- A nota que aparece na loja, no trailer e no site é a mesma.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs age-rating-compliance`.

## Armadilhas

- **"É só para adultos", na descrição.** A página não decide o público: arte, tema e divulgação decidem.
- **Moeda no meio do caminho.** Vender gema e sortear com gema continua sendo sorteio pago para as lojas. A Apple exige [a chance de cada tipo de item antes da compra](https://developer.apple.com/app-store/review/guidelines/) (3.1.1, aberta em 30/12/2026), e isso não resolve a lei do Brasil. Se a gema também se ganha jogando, leve a dúvida ao advogado.
- **Rede de anúncio que ignora a nota do jogo.** O anúncio de cassino aparece no seu jogo livre. Configure categoria e idade no painel da rede, e não só no código.
- **"Você tem mais de 18 anos?"** ensina a resposta. Pergunte o ano de nascimento, sem dizer o que libera, e não deixe tentar de novo na hora.
- **Arte da loja mais forte que o jogo.** Ícone e trailer também são avaliados.
- **Responder para baixo.** A loja refaz a nota ou tira o jogo do ar, e a atualização trava junto.
- **Guardar documento para provar idade.** Você troca um problema de classificação por um de vazamento.
- **Classificação não é acessibilidade.** Aviso de flash e de tema pesado ajuda todo mundo: veja `accessibility`.

**De novo: não substitui advogado.** As regras brasileiras têm menos de um ano e estão mudando. Leia os textos nos links antes de lançar.

## Skills vizinhas

`mobile-release` e `steam-release` usam as respostas no envio. `game-telemetry` coleta pouco e pede permissão. `asset-licensing` cuida de direitos e da declaração de IA. `monetization-iap` desenha a loja. `accessibility` traz avisos e opções.
