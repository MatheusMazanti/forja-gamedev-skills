---
name: hud-ux
description: Projeta HUD, menus e fluxo de telas que se leem de relance e funcionam com controle, toque e teclado em qualquer resolução. Use quando a interface está poluída, ninguém vê a vida baixa, o menu não funciona no controle, o texto corta em outro idioma, ou quando pedirem "HUD", "menu", "UI", "interface" ou "inventário".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# HUD and UX

O jogador olha para o centro da tela e percebe o resto de canto de olho. Uma boa interface aceita isso: informação urgente chega ao centro, informação calma fica na borda, e o que não muda decisão nenhuma sai da tela.

## Quando usar

- Vai criar ou reformar HUD, menu, inventário, loja ou pausa.

**Não é esta skill:** contraste, tamanho e daltonismo em detalhe (`accessibility`); ensinar a jogar (`onboarding-tutorial`).

## Peça assim

> Projete o HUD de **[ação em terceira pessoa]**. Liste cada informação, quando ela importa e o que o jogador decide com ela; corte o que não muda decisão. Vida e munição lidas em **[0,2 s]** sem tirar o olho do centro. Menus navegáveis só com controle, com foco sempre visível. Teste em 1280×720, 3440×1440 e celular, com texto 40% maior. Entregue o fluxo de telas e o protótipo.

## Como fazer

1. **Pergunte de cada elemento: que decisão muda?** Sem resposta, corte.
2. **Classifique:**

| Urgência | Onde | Como |
|---|---|---|
| agora (levei dano, sem bala) | perto da mira, na tela toda | movimento, som, cor |
| em breve (vida, recarga) | canto fixo | forma e tamanho, não só número |
| quando eu quiser (mapa, missão) | sob comando | texto |

3. **Prefira mostrar no mundo:** munição na arma, dano no personagem, objetivo no cenário.
4. **Esconda o que está cheio ou parado.** Vida completa não precisa de barra.
5. **Desenhe o fluxo das telas.** Do ícone ao jogo em até 3 toques; tentar de novo em 1.
6. **Foco antes de mouse.** Se funciona com direcional, funciona com tudo. Todo menu abre com algo focado, e voltar devolve o foco anterior.
7. **Ancore e respeite a área segura:** 5% de margem em TV e o recorte do celular.
8. **Responda em 100 ms** a todo toque, com som e movimento.

## Implementação

- **Web:** HTML e CSS sobre o canvas são mais nítidos e acessíveis que texto dentro do WebGL. Use `pointer-events: none` no HUD.
- **Godot:** `Control` com âncoras e contêineres; `grab_focus()` ao abrir; `Theme` único.
- **Unity:** UI Toolkit ou uGUI com *Canvas Scaler* em *Scale With Screen Size*.
- **Unreal:** UMG com CommonUI, para foco e ícones por dispositivo.

## Verifique

- Mostre uma captura por meio segundo. A pessoa diz quanto de vida havia.
- Desligue o mouse e percorra todas as telas.
- Troque o idioma por textos 40% mais longos: nada corta.
- Reduza a captura a 25%: o importante ainda se destaca.

## Armadilhas

- **Animar números com atraso:** a vida real já é zero e a barra ainda desce. Mostre o valor real na hora e anime um rastro.
- **Confirmar com botão diferente** em cada tela.
- **HUD com tone mapping e bloom.** Desenhe-o depois do pós-processamento.
- **Interface atualizada por quadro** gera lixo e lentidão. Atualize quando o valor muda.

## Skills vizinhas

`accessibility` completa. `input-handling` cuida do foco e dos ícones. `game-feel` dá resposta aos botões.
