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

> Crie o `assets.csv` de **[projeto]** com arquivo, autor, licença, origem e uso de IA. Rode `scripts/creditos.py`, liste o que não tem origem e o que não pode ser vendido. Não invente autor nem link: marque como desconhecido e eu resolvo. Depois gere o CREDITOS.md e a lista do que precisa ser declarado na Steam.

## Como fazer

1. **Registre ao baixar,** com o link da página e não do arquivo. Guarde uma cópia da licença e a data.
2. **Entenda a licença:**

| Licença | Vender o jogo | Obrigação |
|---|---|---|
| CC0, domínio público | sim | nenhuma |
| CC-BY | sim | crédito com autor e link |
| CC-BY-SA | com cuidado | derivados na mesma licença |
| qualquer uma com NC | **não** | – |
| qualquer uma com ND | sem modificar | crédito |
| MIT, Apache, BSD (código) | sim | manter o aviso |
| GPL (código) | exige abrir o código do que for combinado | leia antes de embutir |
| OFL (fontes) | sim, dentro do jogo | não vender a fonte sozinha |
| "Grátis" sem licença | **não** | peça permissão por escrito |

3. **Leia os termos de lojas e bancos.** "Livre de royalties" não quer dizer livre de regras: muitas proíbem redistribuir o arquivo, e repositório público conta.
4. **Rode o script no CI.** Asset sem registro reprova.
5. **Marca, personagem e música conhecidos** ficam de fora, mesmo em homenagem. Carro real também: modelo e logotipo têm dono.

## Script

```bash
python3 scripts/creditos.py assets --registro assets.csv --saida CREDITOS.md
```

```text
arquivo,autor,licenca,origem,ia
heroi.png,Ana,propria,,nao
sons/*.wav,Kenney,CC0,https://kenney.nl,nao
fundo.png,Ana,propria,gerado em <ferramenta> 2026-12,sim
```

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

`steam-release` usa a declaração. `sculta` traz um caso de ferramenta GPL. `ci-builds` roda a conferência.
