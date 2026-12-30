---
name: lighting-2d
description: Dá clima e profundidade a jogo 2D com luz pontual, sombra projetada, normal map em sprite, parallax e cor por hora do dia. Use quando o jogo 2D parece chapado, a caverna é clara demais, falta clima, ou quando pedirem "luz 2D", "tocha", "parallax", "noite", "atmosfera" ou "sombra em 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: demo, godot
---

# Lighting 2D

As ideias dos vídeos 3D valem em 2D: luz com direção, planos separados pelo ar e uma cor que una tudo. A diferença é que aqui a profundidade é inventada, por camadas e contraste, e quase tudo custa pouco.

## Quando usar

- A arte está pronta e a cena parece um recorte sobre fundo liso.
- Caverna, noite, tocha, farol, clima.

**Não é esta skill:** os desenhos em si (`pixel-art`, ou `sprite-animation-2d` para desenhar por código, com uma paleta por hora do dia); brilho em volta da luz (`emissive-bloom`, com HDR 2D ligado).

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

### Godot 4.8 (testado em `demo/teste_render.gd`)

O teste abre uma janela, fotografa a cena e mede os pixels no Forward+ e no Compatibility: a luz fica centrada na tocha, acaba no alcance pedido, a parede faz sombra de borda macia, o relevo acende o lado virado para a tocha, e duas tochas tremulam cada uma no seu ritmo. O nó fica em `demo/caverna.gd`.

```gdscript demo/caverna.gd#caverna
extends Node2D
# Clima de caverna: cena escura e fria, tocha quente que tremula, parede que faz sombra e relevo no sprite.

func escurecer(cor := Color(0.22, 0.26, 0.42)) -> void: # azul frio, nunca preto; um por cena
	var noite := CanvasModulate.new()
	noite.color = cor
	add_child(noite)

## Alcance em pixels: é onde a luz chega a zero.
func criar_tocha(alcance: float) -> PointLight2D:
	var brilho := GradientTexture2D.new()
	brilho.width = 256
	brilho.height = 256
	brilho.fill = GradientTexture2D.FILL_RADIAL
	brilho.fill_from = Vector2(0.5, 0.5) # o padrão é (0, 0): a luz sairia do canto da textura
	brilho.fill_to = Vector2(1.0, 0.5) # o raio vai do centro até a borda
	brilho.gradient = Gradient.new()
	brilho.gradient.set_color(0, Color.WHITE)
	brilho.gradient.set_color(1, Color.TRANSPARENT)
	var tocha := PointLight2D.new()
	tocha.texture = brilho
	tocha.texture_scale = alcance / 128.0 # metade da textura é o raio
	tocha.color = Color(1.0, 0.75, 0.45)
	tocha.energy = 1.4
	tocha.height = 24.0 # com 0, o padrão, sprite com normal map fica no escuro
	tocha.shadow_enabled = true
	tocha.shadow_filter = Light2D.SHADOW_FILTER_PCF5
	tocha.shadow_filter_smooth = 4.0 # com 0, o padrão, a borda da sombra continua dura
	tocha.add_to_group(&"tocha")
	add_child(tocha)
	return tocha

## Faz sombra, inclusive sobre o próprio desenho. Em mapa de blocos, use a camada de oclusão do TileSet.
func criar_parede(area: Rect2) -> void:
	var parede := LightOccluder2D.new()
	parede.occluder = OccluderPolygon2D.new()
	parede.occluder.polygon = PackedVector2Array([area.position, Vector2(area.end.x, area.position.y), area.end, Vector2(area.position.x, area.end.y)])
	add_child(parede)

## Junta cor e relevo em uma textura só, para usar em qualquer Sprite2D.
func com_relevo(cor: Texture2D, normal: Texture2D) -> CanvasTexture:
	var arte := CanvasTexture.new()
	arte.diffuse_texture = cor
	arte.normal_texture = normal
	return arte

func _process(_delta: float) -> void: # tremor contínuo: soma de senos, sem sorteio por quadro
	for tocha: PointLight2D in get_tree().get_nodes_in_group(&"tocha"):
		var t := Time.get_ticks_msec() * 0.001 + tocha.get_index() * 0.37 # cada uma fora de compasso com a vizinha
		tocha.energy = 1.4 + 0.1 * sin(t * 7.0) + 0.05 * sin(t * 19.0)
```

O alcance da luz é metade do lado da textura vezes `texture_scale`: `criar_tocha(160)` faz essa conta. A 90 px da tocha, a borda da sombra tem 1 px com `shadow_filter_smooth` em 0, 5 px com 4 e 9 px com 8, já com degraus visíveis. O `SHADOW_FILTER_PCF13` faz um degradê mais fino, e é o filtro mais lento.

Parallax no 4.x: nó `Parallax2D`, com `scroll_scale` e `repeat_size`.

### Canvas 2D, em qualquer jogo web (testado em `demo/demo.js`)

O código desenha as luzes em um canvas menor e o multiplica sobre o jogo. Chame `iluminar(ctx, luzes, paredes)` com a câmera do jogo ainda ligada no `ctx`: luzes e paredes ficam na mesma unidade do desenho. O tamanho da tela é conferido a cada quadro, e por isso o celular pode girar. Em `paredes` entram os pilares, o piso e as plataformas, alguns pixels menores que o desenho, com `w` e `h`. Os blocos de `lerFase`, de `level-design`, usam `l` e `a`, e sem converter a luz atravessa tudo, sem erro: `fase.blocos.filter((b) => !b.vazada).map((b) => ({ x: b.x + 2, y: b.y + 2, w: b.l - 4, h: b.a - 4 }))`. O arquivo é `demo/luz2d.js`, e o resultado está em `demo/antes-depois.jpg`.

```js demo/luz2d.js#luz2d
/**
 * Escurece a cena e acende as luzes. Chame depois de desenhar o jogo e antes do HUD, que precisa ficar de fora.
 * luzes: [{ x, y, alcance, cor }], paredes: [{ x, y, w, h }], na unidade em que ctx está desenhando: com a câmera e o zoom ligados, são as do mundo.
 * Luz dentro de uma parede não ilumina nada.
 */
export function criarLuz2D(tela, { noite = '#38426b', escala = 0.5 } = {}) {
  const novo = () => document.createElement('canvas').getContext('2d');
  const soma = novo(), uma = novo();

  /** Pinta de preto a parede e o que ela esconde da luz: cada aresta é esticada para longe. */
  function sombrear(g, luz, p) {
    const cantos = [[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h]];
    const longe = ([x, y]) => {
      const d = Math.hypot(x - luz.x, y - luz.y) || 1, k = luz.alcance * 2 / d;
      return [x + (x - luz.x) * k, y + (y - luz.y) * k];
    };
    const entre = (v, a, b) => Math.max(Math.min(a, b), Math.min(v, Math.max(a, b)));
    g.fillRect(p.x, p.y, p.w, p.h);
    cantos.forEach((a, i) => {
      const b = cantos[(i + 1) % 4];
      const pe = [entre(luz.x, a[0], b[0]), entre(luz.y, a[1], b[1])]; // o ponto da aresta mais perto da luz: sem ele, um piso largo cortaria a sombra dentro do alcance
      g.beginPath();
      for (const q of [a, b, longe(b), longe(pe), longe(a)]) g.lineTo(...q);
      g.fill();
    });
  }

  return function iluminar(ctx, luzes, paredes) {
    const l = Math.ceil(tela.width * escala), a = Math.ceil(tela.height * escala); // metade da resolução: luz é suave, e isto roda todo quadro
    for (const { canvas: c } of [soma, uma]) if (c.width !== l || c.height !== a) { c.width = l; c.height = a; } // medido todo quadro: o celular gira, e a janela muda
    const m = ctx.getTransform();
    soma.globalCompositeOperation = 'source-over';
    soma.fillStyle = noite; soma.fillRect(0, 0, l, a);
    soma.globalCompositeOperation = 'lighter'; // as luzes se somam
    for (const luz of luzes) {
      uma.resetTransform(); uma.fillStyle = '#000'; uma.fillRect(0, 0, l, a);
      uma.scale(escala, escala); uma.transform(m.a, m.b, m.c, m.d, m.e, m.f); // a mesma câmera do jogo
      const brilho = uma.createRadialGradient(luz.x, luz.y, 0, luz.x, luz.y, luz.alcance);
      brilho.addColorStop(0, luz.cor); brilho.addColorStop(1, '#000');
      uma.fillStyle = brilho; uma.fillRect(luz.x - luz.alcance, luz.y - luz.alcance, luz.alcance * 2, luz.alcance * 2);
      uma.fillStyle = '#000';
      for (const p of paredes) sombrear(uma, luz, p);
      soma.drawImage(uma.canvas, 0, 0);
    }
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(soma.canvas, 0, 0, tela.width, tela.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(m);
  };
}
```

### Outras engines

Não executado aqui; confirme na sua versão.

- **Phaser 4:** `this.lights.enable()` na cena, `this.lights.addLight(x, y, raio)` e `sprite.setLighting(true)` em cada objeto. Só funciona em WebGL (conferido no código do pacote 4.3.0). No Phaser 3, o objeto usa `setPipeline('Light2D')`, que o 4 removeu.
- **Unity:** URP com *2D Renderer* e *Light 2D*; mapas de normal em *Secondary Textures*.

## Verifique

- Em tons de cinza, jogador, perigo e chão continuam distintos.
- Pare no canto mais escuro. Dá para jogar?
- Conte luzes com sombra na tela: até umas 8 em celular, como ponto de partida.
- Ande: as camadas do fundo passam sem emenda.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs lighting-2d` e `node bancada/godot.mjs lighting-2d`.

## Armadilhas

- **Luz sem textura** no `PointLight2D` não aparece, e não há aviso.
- **Luz fora do centro:** `GradientTexture2D` radial nasce com `fill_from` em (0, 0), o canto da textura. Ponha o centro em (0,5, 0,5) e `fill_to` na borda.
- **Sprite com normal map no escuro:** a `height` da luz é 0 por padrão. Medido ao lado da tocha: com 0, o sprite fica igual à cena sem luz.
- **Sombra dura mesmo com filtro:** o `shadow_filter` sozinho quase não muda a borda. Suba também o `shadow_filter_smooth`.
- **Parede toda preta:** o oclusor também faz sombra sobre o próprio desenho. Faça-o alguns pixels menor, para a face virada para a luz acender.
- **Interface escurecida** pelo `CanvasModulate`. Ponha o HUD em um `CanvasLayer` separado: no teste, ele ficou com a cor original.
- **Canvas auxiliar medido uma vez só.** Quando o celular gira ou a janela muda, a luz some da parte nova da tela. Compare o tamanho a cada quadro, como em `luz2d.js`.
- **Parallax com imagem mais estreita que a tela** mostra buraco em ultrawide.
- **Tudo com luz colorida** perde o foco. Uma cor dominante e um destaque.

## Skills vizinhas

`pixel-art` e `tilemaps` fazem a base. `particles` põe poeira na luz. `color-grading` une as fases.
