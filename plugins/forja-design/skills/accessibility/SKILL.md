---
name: accessibility
description: Torna o jogo jogável para mais gente, com contraste, daltonismo, legendas, remapeamento, redução de movimento e flashes, e traz um verificador de cores. Use em todo projeto antes do primeiro teste, ou quando pedirem "acessibilidade", "daltônico", "legenda", "epilepsia", "modo assistido" ou "tamanho da fonte".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Accessibility

Boa parte do que se chama acessibilidade ajuda qualquer pessoa: legenda no ônibus, botão remapeado no notebook, texto grande na TV da sala. Barata no começo e cara no fim, porque mexe em entrada, interface e cor ao mesmo tempo.

## Quando usar

- Ao definir a paleta, o HUD e os controles.
- Como lista de conferência antes de publicar.

**Não é esta skill:** ajustar a curva de dificuldade (`difficulty-balance`); decidir o HUD (`hud-ux`) e construir menus e opções (`game-ui`).

## Peça assim

> Audite **[jogo]** com a lista essencial abaixo e entregue uma tabela: item, situação, conserto, esforço. Rode `scripts/contraste.py` nas cores de **[inimigo, aliado, item, fundo]** e nos textos do HUD. Implemente primeiro remapeamento, legendas, redução de tremor e de flashes. As opções precisam estar acessíveis antes da primeira cena.

## Essencial

| Barreira | Faça |
|---|---|
| **Ver** | texto de uns 24 px ou mais em 1080p como ponto de partida, com opção de aumentar; contraste de 4,5:1 em texto e 3:1 em ícone; nunca informar só por cor |
| **Ouvir** | legendas ligadas por padrão, com quem fala e sons importantes; volumes separados; nada essencial só por som |
| **Mover** | remapear tudo; alternar no lugar de segurar; sem apertar rápido repetidas vezes; jogar com uma mão quando possível |
| **Processar** | pausar sempre; objetivo consultável; sem limite de tempo para ler |
| **Fotossensibilidade** | no máximo 3 flashes por segundo; opção de reduzir flashes e brilho |
| **Enjoo** | desligar tremor, borrão e balanço; FOV ajustável; ponto fixo na tela |

## Como fazer

1. **Escolha a paleta por brilho,** não só por matiz. Passe a cena para cinza: inimigo e aliado ainda se separam?
2. **Some forma ou ícone** a toda cor que informa.
3. **Rode o verificador:**

```bash
python3 scripts/contraste.py --texto "#ffffff" --fundo "#3a6ea5"            # texto comum: exige 4,5:1
python3 scripts/contraste.py --texto "#888888" --fundo "#ffffff" --grande   # texto grande ou ícone: exige 3:1
python3 scripts/contraste.py --paleta inimigo=#d03030 aliado=#30a040 item=#e0b020 fundo=#404850
```

Ele sai com código 1 quando reprova, então serve de portão no CI. No último exemplo reprova o par mais usado em jogos: vermelho e verde se confundem na deuteranopia, com distância 11, abaixo do mínimo de 20. Laranja e azul passam.

4. **Ofereça as opções no primeiro início,** com prévia.
5. **Assistências sem julgamento:** "receber menos dano", e não "modo bebê". Não bloqueie conquistas nem final.
6. **Teste com pessoas** que usam os recursos. A lista não substitui isso.

O mínimo de 20 é uma distância no espaço de cor Lab escolhida como ponto de partida; o contraste segue a fórmula da WCAG.

## Verifique

- `scripts/contraste.py` sai com 0 em cada texto, em cada ícone (com `--grande`) e nas cores que informam.
- Jogue 10 minutos sem som. Depois, com a tela em tons de cinza.
- Conclua a primeira fase usando só uma mão.
- Todas as opções persistem depois de fechar o jogo.

## Armadilhas

- **Filtro de daltonismo na tela toda** muda cores sem resolver. Troque as cores que informam.
- **Legenda minúscula sobre cena clara.** Ponha fundo.
- **Opção escondida** depois da cena que causa o problema.

## Skills vizinhas

`input-handling` implementa o remapeamento. `game-feel`, `motion-blur` e `emissive-bloom` precisam das opções de redução. `hud-ux` e `game-ui` usam os tamanhos.
