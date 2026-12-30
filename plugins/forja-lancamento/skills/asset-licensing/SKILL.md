---
name: asset-licensing
description: Controla a origem de cada imagem, som, fonte, modelo e conteúdo de IA, aponta licença incompatível e gera os créditos do jogo. Use quando baixar asset, usar gerador de IA, antes de vender ou publicar, ou quando perguntarem "posso usar isso?", "CC-BY", "licença", "direitos autorais" ou "declarar IA na Steam".
metadata:
  forja-origem: complementar
  forja-verificacao: script, conhecimento
---

# Asset licensing

Descobrir na semana do lançamento que ninguém sabe de onde veio a música custa caro. Registrar na hora custa 10 segundos. Esta skill organiza a informação e aponta riscos conhecidos; não substitui orientação jurídica.

## Quando usar

- Ao acrescentar o primeiro asset que não foi feito por você.
- Antes de qualquer publicação, mesmo gratuita.

**Não é esta skill:** defeitos técnicos do arquivo (`asset-pipeline-3d`).

## Peça assim

> Crie o `assets.csv` de **[projeto]** com arquivo, autor, licença, origem, uso de IA e o que foi modificado. Rode `scripts/creditos.py`, liste o que não tem origem, o que não pode ser vendido e o que precisa que eu leia a licença. Não invente autor nem link, e não preencha `confirmado` por mim: marque como desconhecido e eu resolvo. Depois gere o CREDITOS.md e a lista do que precisa ser declarado na Steam.

## Como fazer

1. **Registre ao baixar,** com o link da página e não do arquivo. Guarde uma cópia da licença e a data.
2. **Entenda a licença:**

| Licença | Vender o jogo | Obrigação |
|---|---|---|
| CC0, domínio público | sim | nenhuma |
| CC BY | sim | crédito com autor, link da obra, link da licença e o que você mudou |
| CC BY-SA | leia antes | igual à CC BY, e a versão modificada sai na mesma licença |
| qualquer uma com NC | **não** | – |
| qualquer uma com ND | **não**, na prática | só vale sem mexer, e música sincronizada com imagem já conta como obra adaptada |
| MIT, Apache, BSD (código) | sim | manter o aviso: ponha o texto da licença junto dos créditos |
| GPL, LGPL, AGPL (código) | leia antes | pode exigir abrir o código do que for combinado |
| OFL (fontes) | sim, dentro do jogo | não vender a fonte sozinha |
| "Grátis" sem licença | **não** | peça permissão por escrito |

A linha da CC BY segue a seção 3(a) do [texto legal da versão 4.0](https://creativecommons.org/licenses/by/4.0/legalcode), e a da música, a seção 1(a), lidas em 29/12/2026.

3. **Leia os termos de lojas e bancos.** "Livre de royalties" não quer dizer livre de regras: muitas proíbem redistribuir o arquivo, e repositório público conta.
4. **Rode o script no CI.** Reprova asset sem registro, licença NC ou ND e tudo o que ele não reconhece.
5. **Marca, personagem e música conhecidos** ficam de fora, mesmo em homenagem. Carro real também: modelo e logotipo têm dono.

## Script

```bash
python3 scripts/creditos.py assets --registro assets.csv --saida CREDITOS.md
```

```text
arquivo,autor,licenca,origem,ia,modificado,confirmado
heroi.png,Ana,propria,,nao,,
sons/*.wav,Kenney,CC0-1.0,https://kenney.nl,nao,,
tema.ogg,Beto,CC-BY-4.0,https://exemplo.org/tema,nao,cortado para 30 s,
arvore.glb,Caio,CC-BY-SA-4.0,https://exemplo.org/arvore,nao,nao,Ana 2026-12-29
fundo.png,Ana,propria,gerado em <ferramenta> 2026-12,sim,,
```

- **`licenca`:** o identificador da [lista SPDX](https://spdx.org/licenses/) ou a grafia do site, como `Attribution 4.0 International`. O script conhece CC0, CC BY, CC BY-SA, MIT, MIT-0, Apache-2.0, BSD-2-Clause, BSD-3-Clause, 0BSD, ISC, Zlib, BSL-1.0, OFL-1.1, Unlicense, WTFPL, GPL, LGPL, AGPL e MPL. O resto da lista ele reprova: leia a licença e escreva `termos: EPL-2.0`, por exemplo. Para asset pago use `comprada`; para autorização por escrito, `permissao`; para banco com regra própria, `termos: nome do banco`. Na dúvida, escreva `?`, que reprova até alguém resolver.
- **`modificado`:** `nao`, ou o que você mudou. É obrigatório nas CC BY e sai nos créditos.
- **`confirmado`:** quem leu a licença e quando. Libera CC BY-SA, GPL, `comprada`, `permissao` e `termos:`. Quem preenche é uma pessoa, não o agente. NC e ND não têm liberação: troque o asset ou consiga permissão.

O script cobra registro de imagem, som, fonte, modelo e vídeo, pelas extensões da lista `ASSETS`. Código não é cobrado, mas pode ser registrado para sair nos créditos.

O arquivo pode ser salvo pelo Excel em português: ponto e vírgula, BOM e acentos em cp1252 são aceitos.

## Conteúdo de IA

- **Direito autoral:** em vários países, obra gerada só por IA pode não ter proteção. Outra pessoa poderia usar a sua. Trabalho humano por cima fortalece a posição. A regra varia e está mudando.
- **Termos da ferramenta:** confira se o seu plano permite uso comercial, e guarde a data.
- **Steam:** o formulário pede declaração do conteúdo de IA que chega ao jogador, separando o que foi gerado antes do que é gerado durante o jogo. Reportagens de 2026 dizem que ferramentas de desenvolvimento, como assistente de código, ficaram fora dessa exigência. Conteúdo gerado durante o jogo pede descrição das proteções. Confirme no Steamworks ao preencher.
- **Não imite** artista vivo, voz de pessoa real nem personagem de terceiros.

## Verifique

- O script termina com 0 erros.
- Sorteie 5 assets: em 1 minuto você mostra a página de origem.
- Os créditos abrem dentro do jogo.
- A declaração de IA bate com a coluna `ia`.

## Armadilhas

- **Asset extraído de outro jogo,** republicado por alguém como "grátis".
- **Licença que mudou depois.** Vale a da data em que você baixou; por isso, a cópia.
- **Pacote com itens de licenças diferentes** dentro.
- **Código copiado de fórum** também tem licença.

## Skills vizinhas

`steam-release` usa a declaração. `sculta` traz um caso de licença que mudou de GPL para MIT de uma versão para outra. `ci-builds` roda a conferência.
