---
name: volumetric-light
description: Torna visível a luz no ar com névoa baixa, facho de farol, raio de sol entre árvores e profundidade atmosférica. Use quando a cena não tem clima nem profundidade, o farol só ilumina o chão, a montanha ao longe parece perto, ou quando pedirem "névoa", "fog", "god rays", "volumetric light" ou "facho de luz".
metadata:
  forja-origem: reel
  forja-fontes: turbo, hover, rally
  forja-verificacao: demo, godot
---

# Volumetric light

Névoa e facho são o mesmo fenômeno: partículas no ar desviam luz para a câmera e apagam o que está atrás. O efeito resolve dois problemas juntos, porque dá clima e ainda separa os planos: perto escuro e nítido, longe claro e apagado.

## Quando usar

- Longe e perto têm o mesmo contraste, e a paisagem parece cenário de papelão.
- Farol, janela, holofote ou letreiro deveriam ser vistos no ar.

**Não é esta skill:** o próprio letreiro precisa brilhar em volta (`emissive-bloom`); fumaça, poeira e neve com forma própria (`particles`).

## Peça assim

> Adicione névoa em **[cena]**, calculada no material: densidade **[0,012 por metro]** no chão, caindo com a altura (escala de **[12 m]**), com a cor do céu no horizonte, inclusive do lado do sol. Os **[dois faróis]** e os **[postes]** mostram um facho de malha aditiva, que some no contorno, perto da câmera e junto do piso. Só use raymarch se o facho precisar ser cortado por **[postes e árvores]**. O personagem a 10 m continua legível. Mostre com e sem pós-processamento.

## Como fazer

1. **Comece pela névoa barata.** Névoa por distância e altura no próprio material custa quase nada e resolve a profundidade. Só faça raymarch se precisar de facho com sombra.
2. **Tire a cor da névoa do céu** na direção do horizonte, e mais quente do lado do sol. Névoa cinza neutra parece defeito, e cor única deixa uma linha onde o chão encontra o céu.
3. **Concentre-a no chão.** Densidade que cai com a altura deixa o céu limpo. Deixe uma parte pequena sem cair (15%), senão o topo da montanha distante sai nítido.
4. **Aplique antes do tone mapping,** junto da luz do material. Depois dele, a mesma névoa muda de cor quando o pós-processamento liga.
5. **Escolha o facho:**

| Facho | Custo | Limite |
|---|---|---|
| Cone de malha aditivo | uma chamada para todos os faróis | não faz sombra; visto bem de frente, quase some |
| Raymarch | um passe de tela, por pixel | precisa de shadow map |
| Raio radial em tela, a partir do sol | um passe de tela barato | só com o sol visível |

6. **No cone, faça a luz sumir** no contorno, na ponta, perto da câmera e junto do piso. Sem isso aparece a borda da malha, um risco no asfalto e um clarão quando a câmera o atravessa.
7. **No raymarch, sorteie o início do raio** por pixel e multiplique cada luz pela função de fase e pela sombra. Com 32 passos regulares aparecem faixas; com sorteio aparece grão fino, que o olho aceita. Contra uma conta de 512 passos, o erro da demo cai de 7% para 1%.
8. **Atenue pelo caminho** (Beer-Lambert), em vez de só somar luz. Senão o fundo atravessa a névoa.
9. **Confira a leitura do jogo.** Inimigo escondido por névoa é decisão de design, não de clima.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js): névoa por altura no material, facho de malha e raymarch com sombra | [references/web.md](references/web.md) | executado |
| Godot: névoa simples, névoa por altura, facho de malha e névoa volumétrica | [references/godot.md](references/godot.md) | executado |

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unreal:** *Exponential Height Fog* com *Volumetric Fog* ligado e *Volumetric Scattering Intensity* em cada luz.
- **Unity:** o HDRP traz névoa volumétrica no *Volume*. No URP, use névoa comum mais cone aditivo, ou um passe próprio. O shader do cone é o de [references/web.md](references/web.md): as contas são as mesmas.

## Valores de partida

| Clima | Densidade (por metro) | Escala de altura |
|---|---|---|
| Ar limpo, só profundidade | 0,002 a 0,005 | 50 m |
| Manhã úmida, chuva | 0,01 a 0,03 | 5 a 15 m |
| Névoa baixa de floresta | 0,03 a 0,06 | 2 a 4 m |

| Facho de malha | Comprimento | Metade da abertura | Força |
|---|---|---|---|
| Farol de carro | 14 m | 0,2 rad (11°) | 0,6 |
| Poste de rua | 6 m | 0,5 rad (29°) | 0,5 |

As forças são pontos de partida para a cor em linear, dentro de um composer. Desenhando direto na tela, use metade.

## Verifique

- Olhe onde o chão encontra o céu, para o lado do sol e para o lado oposto. Se há uma linha, a cor da névoa não é a do céu.
- Tire uma captura com e outra sem o pós-processamento, na mesma curva de tone mapping. A névoa não pode mudar de cor.
- Meça o contraste de um objeto a 10 m e outro a 50 m. O distante deve ter menos: com a densidade do raymarch da demo, passam 83% e 40%.
- Atravesse o facho com a câmera, devagar. Não pode haver clarão nem linha.
- No raymarch, olhe o facho de frente para o farol e depois de costas para ele. De costas ele enfraquece muito, mas não some de repente. Na demo, o mesmo trecho somou 0,65 de luz de frente e 0,03 de costas. Se os dois valores forem iguais, falta a função de fase. Ponha também um poste na frente do farol: o ar atrás dele fica escuro.
- Procure faixas concêntricas no céu escuro. Se houver, faltou o sorteio.
- Pixels estourados continuam abaixo de 2%.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs volumetric-light` e `node bancada/godot.mjs volumetric-light`.

## Armadilhas

- **Tudo cinza:** densidade alta sem queda por altura. A primeira versão desta demo reprovou por isso, com 0,045.
- **A névoa apagou o céu:** no Godot, `fog_sky_affect` nasce em 1. No raymarch, o raio vai ao infinito: limite o comprimento.
- **Objetos transparentes** não gravam profundidade e ficam sem a névoa do raymarch por cima. A névoa no material pega neles.

## Skills vizinhas

`hdri-sky` fornece a cor do horizonte. `soft-shadows` recorta o facho. `tone-mapping` entra depois da névoa, nunca antes.
