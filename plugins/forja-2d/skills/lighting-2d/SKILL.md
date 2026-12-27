---
name: lighting-2d
description: Dá clima e profundidade a jogo 2D com luz pontual, sombra projetada, normal map em sprite, parallax e cor por hora do dia. Use quando o jogo 2D parece chapado, a caverna é clara demais, falta clima, ou quando pedirem "luz 2D", "tocha", "parallax", "noite", "atmosfera" ou "sombra em 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Lighting 2D

As ideias dos vídeos 3D valem em 2D: luz com direção, planos separados pelo ar e uma cor que una tudo. A diferença é que aqui a profundidade é inventada, por camadas e contraste, e quase tudo custa pouco.

## Quando usar

- A arte está pronta e a cena parece um recorte sobre fundo liso.
- Caverna, noite, tocha, farol, clima.

**Não é esta skill:** os desenhos em si (`pixel-art`); brilho em volta da luz (`emissive-bloom`, com HDR 2D ligado).

## Peça assim

> Dê clima de **[caverna com tocha]** a **[fase 3]** no Godot 4.8: escurecer a cena para **[azul frio]**, tocha quente com alcance de **[160 px]**, tremor suave e sombra das paredes. Fundo em **[4]** camadas de parallax, cada uma mais clara e menos saturada. O jogador e os perigos continuam visíveis no ponto mais escuro. Mostre antes e depois.

## Como fazer

1. **Separe os planos por valor.** Longe: claro, pouco contraste, puxado para a cor do céu. Perto: escuro e saturado. Só isso já dá profundidade, sem nenhuma luz.
2. **Parallax:** 3 a 5 camadas, com velocidades de 0,1 a 0,8 da câmera, e uma na frente acima de 1.
3. **Escureça tudo e acenda o que importa.** A luz diz para onde ir.
4. **Luz quente, sombra fria,** ou o contrário. Nunca preto puro.
5. **Projete sombra só dos objetos grandes.** Cada luz com sombra redesenha os oclusores.
6. **Normal map em sprite** para pedra e metal grandes. Em sprite de 16 px não se nota.
7. **Dê vida:** tremor lento de energia (±10%), poeira, vaga-lumes.
8. **Garanta leitura:** luz fraca presa ao jogador, contorno nos inimigos.

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

```gdscript
var noite := CanvasModulate.new()                # um por cena
noite.color = Color(0.22, 0.26, 0.42)

var tocha := PointLight2D.new()
tocha.texture = degrade_radial                   # GradientTexture2D, FILL_RADIAL; sem textura não há luz
tocha.color = Color(1.0, 0.75, 0.45)
tocha.energy = 1.4
tocha.height = 24.0                              # altura para o normal map
tocha.shadow_enabled = true
tocha.shadow_filter = Light2D.SHADOW_FILTER_PCF5

var parede := LightOccluder2D.new()              # ou camada de oclusão no TileSet
parede.occluder = poligono

var arte := CanvasTexture.new()                  # cor e normal no mesmo sprite
arte.diffuse_texture = cor
arte.normal_texture = normal

func _process(_d):                               # tremor contínuo, sem sorteio por quadro
	tocha.energy = 1.4 + 0.1 * sin(Time.get_ticks_msec() * 0.007) + 0.05 * sin(Time.get_ticks_msec() * 0.019)
```

Parallax no 4.x: nó `Parallax2D`, com `scroll_scale` e `repeat_size`.

### Outras engines

- **Web:** desenhe as luzes em um canvas menor e misture com `globalCompositeOperation = 'multiply'`. No Phaser, `Light2D` ou máscara.
- **Unity:** URP com *2D Renderer* e *Light 2D*; mapas de normal em *Secondary Textures*.

## Verifique

- Em tons de cinza, jogador, perigo e chão continuam distintos.
- Pare no canto mais escuro. Dá para jogar?
- Conte luzes com sombra na tela: até umas 8 em celular.
- Ande: as camadas do fundo passam sem emenda.

## Armadilhas

- **Luz sem textura** no `PointLight2D` não aparece, e não há aviso.
- **Interface escurecida** pelo `CanvasModulate`. Ponha o HUD em um `CanvasLayer` separado.
- **Parallax com imagem mais estreita que a tela** mostra buraco em ultrawide.
- **Tudo com luz colorida** perde o foco. Uma cor dominante e um destaque.

## Skills vizinhas

`pixel-art` e `tilemaps` fazem a base. `particles` põe poeira na luz. `color-grading` une as fases.
