# Soft shadows no Godot

**Prova:** executado no Godot 4.8, em `demo/teste_render.gd`, nos três renderizadores: largura da borda perto e longe do pé, comprimento da sombra, listras, alcance e cascatas.

## Ligar a sombra (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#sombra
sol.shadow_enabled = true
sol.directional_shadow_max_distance = 80.0  # em metros: a mesma textura de sombra se espalha por esta distância
sol.light_angular_distance = 0.5            # tamanho aparente do sol, em graus: a borda abre com a distância. Só no Forward+
```

As 4 cascatas já vêm ligadas, e o `shadow_normal_bias` já vem em 2. Largura da borda, de 10% a 90% da luz, medida com uma placa de 3 m de altura, o sol a 25° e a 5,5 m do pé. Da segunda linha em diante, `light_angular_distance` está em 0 e só um ajuste muda por vez:

| Ajuste | Forward+ | Mobile | Compatibility |
|---|---|---|---|
| Como no código acima | 6 cm (2 cm no pé) | 4 cm | 4 cm |
| `light_angular_distance` em 0, o padrão | 5 cm | 5 cm | 4 cm |
| `shadow_blur` em 3 | 11 cm | 11 cm | 4 cm, não muda |
| Alcance de 400 m | 16 cm | 16 cm | 13 cm |
| Sem cascatas (`SHADOW_ORTHOGONAL`) | 16 cm | 16 cm | 13 cm |

## Só no Godot

- **Encurte o alcance antes de mexer no resto.** É de graça, e a sombra ganha nitidez perto da câmera.
- **`light_angular_distance`** acima de zero liga o PCSS: a borda nasce fina no pé e abre com a distância. Pesa na GPU e só funciona no Forward+. No Mobile, alargue a borda com `shadow_blur`.
- **Não baixe o `shadow_normal_bias`.** Com 1, o Compatibility encheu de listras 45% do chão ao sol.
