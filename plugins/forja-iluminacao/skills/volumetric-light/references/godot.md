# Volumetric light no Godot

**Prova:** executado no Godot 4.8, em `demo/teste_render.gd`, nos três renderizadores: a névoa simples, o céu atrás dela, a névoa que afina com a altura, o facho de malha e a névoa volumétrica com a sombra da parede.

`env` é o `Environment` do `WorldEnvironment`, e `farol` um `SpotLight3D`.

## Névoa simples (testado em `demo/teste_render.gd`)

Funciona nos três renderizadores:

```gdscript demo/teste_render.gd#simples
env.fog_enabled = true
env.fog_light_color = Color(0.5, 0.58, 0.72) # a cor do céu no horizonte
env.fog_density = 0.028                      # por metro de distância
env.fog_height = 1.5                         # topo da névoa baixa. Com 0, o padrão, nada acima de y = 0 muda
env.fog_height_density = 0.2                 # por metro abaixo do topo, a qualquer distância da câmera
env.fog_sky_affect = 0.0                     # com 1, o padrão, o céu inteiro vira a cor da névoa
env.fog_sun_scatter = 0.1                    # puxa a névoa para a cor do sol, do lado dele
```

- **`fog_sky_affect` nasce em 1 e apaga o céu.** O azul do alto vira a cor da névoa, como o resto. Com 0, o céu não muda e o horizonte continua batendo, porque `fog_light_color` é a cor dele.
- **`fog_sun_scatter` é a cor do lado do sol.** Soma a cor da `DirectionalLight3D`, já com a energia dela. É forte: com 0,1 e energia 1, o vermelho da névoa passou de 0,21 para 0,50 na direção do sol.
- **Não conte com `fog_aerial_perspective` para acertar o horizonte.** Ele troca a cor da névoa pela do céu atrás de cada ponto, mas borrada: em teste à parte, a 60 m da câmera, ela saiu com um quinto da luz do céu ao lado. No Compatibility, a propriedade não faz nada.
- **A `fog_density` não afina com a altura:** a 60 m, o pé e o topo de um morro somem igual. A `fog_height` é outra conta, que cobre igualmente o que está aos pés da câmera e o que está longe. Névoa que afina subindo, no `Environment`, não há: ela vem de um nó, na próxima seção, e só no Forward+.

## Névoa que afina com a altura, só no Forward+ (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#altura
var ar := FogMaterial.new()
ar.density = 0.0102                 # por metro, na altura do nó. Acima dele, diminui
ar.height_falloff = 0.12            # cai pela metade a cada 1 / 0,12 = 8 m
ar.edge_fade = 0.0                  # com 0,1, o padrão, chega só 65% da densidade pedida
var baixa := FogVolume.new()
baixa.shape = RenderingServer.FOG_VOLUME_SHAPE_WORLD # a cena inteira. Para um vale só, use a caixa e o size
baixa.material = ar
root.add_child(baixa)               # deixe o nó na altura do chão
env.volumetric_fog_enabled = true   # só existe no Forward+
env.volumetric_fog_density = 0.0018 # a parte que não diminui, por metro
env.volumetric_fog_length = 200.0   # até onde a névoa existe, em metros
```

- **`edge_fade` tira densidade sem avisar.** Ele suaviza a borda de uma caixa, mas age também na névoa da cena inteira. No teste, a 60 m, passou 55% do que está no pé de um morro e 73% do que está no topo, a 25 m; a conta dá 52% e 69%.
- **Densidade abaixo de 0,001 some.** Em teste à parte, com 0,003 no chão, já não havia névoa 17 m acima. A parte que vale para toda altura fica em `volumetric_fog_density`.
- **Os números são os da névoa do three.js** desta skill: 0,012 por metro no chão, 15% sem cair, e a queda de 12 m, que aqui se escreve como 0,12.

## Facho de malha (testado em `demo/teste_render.gd`)

No Mobile e no Compatibility não há névoa volumétrica, e o facho é um cone que soma luz. Salve o shader e ajuste o caminho no `load`:

```gdshader demo/facho.gdshader#facho
shader_type spatial;
render_mode unshaded, blend_add, cull_front, depth_draw_never, shadows_disabled, fog_disabled; // cull_front: só a parede de trás, para a luz não contar em dobro

uniform vec3 cor : source_color = vec3(1.0, 0.88, 0.69);
uniform float forca = 0.6;
uniform float chao = 0.0;  // altura do piso no mundo
uniform float perto = 4.0; // metros da câmera em que o facho chega à força inteira
uniform float comprimento = 14.0;
uniform float abre = 0.21; // tangente da metade da abertura
varying vec3 local;
varying vec3 olho_local;
varying float alto;

void vertex() {
	local = VERTEX; // o CylinderMesh fica em pé, com a boca em cima
	olho_local = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz;
	alto = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y;
}

void fragment() {
	vec3 olho = olho_local - local;
	vec3 normal = normalize(vec3(normalize(local.xz), abre).xzy);
	float longe = length(olho);
	float frente = dot(normal, olho / longe);
	float resta = local.y / comprimento + 0.5;
	float luz = frente * frente * resta * resta; // some no contorno e na ponta, sem linha
	luz *= smoothstep(0.0, perto, longe);        // some perto da câmera: sem isto, pisca quando ela atravessa o facho
	luz *= smoothstep(0.0, 0.5, alto - chao);    // some no meio metro acima do piso, em vez de riscar o asfalto
	luz *= forca;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	luz = pow(luz, 1.0 / 2.2); // ali o ALBEDO é em sRGB: sem isto, o facho sai com um sétimo da luz
#endif
	ALBEDO = cor * luz;
}
```

```gdscript demo/teste_render.gd#facho-barato
## Cone aditivo na frente de um farol ou poste. Funciona nos três renderizadores e não faz sombra.
func por_facho(farol: SpotLight3D, comprimento := 14.0, boca := 0.1) -> MeshInstance3D:
	var abre := tan(deg_to_rad(farol.spot_angle))
	var cone := CylinderMesh.new()
	cone.height = comprimento
	cone.top_radius = boca
	cone.bottom_radius = boca + abre * comprimento
	cone.cap_top = false
	cone.cap_bottom = false
	var facho := MeshInstance3D.new()
	facho.mesh = cone
	var material := ShaderMaterial.new()
	material.shader = load("res://demo/facho.gdshader") # o caminho no seu projeto
	material.set_shader_parameter("comprimento", comprimento)
	material.set_shader_parameter("abre", abre)
	material.set_shader_parameter("cor", farol.light_color)
	facho.material_override = material
	facho.rotation_degrees.x = 90            # o cone nasce em pé; o SpotLight3D aponta para -Z
	facho.position.z = -comprimento / 2.0
	farol.add_child(facho)
	return facho
```

- **Ele não faz sombra e atravessa parede.** Encurte `comprimento` se houver uma na frente.
- **`chao` é a altura do piso no mundo.** Em ladeira, atualize com a do piso embaixo do farol.

## Névoa volumétrica, só no Forward+ (testado em `demo/teste_render.gd`)

```gdscript demo/teste_render.gd#facho
farol.shadow_enabled = true                # sem sombra, o facho atravessa paredes. Ligue antes da névoa ou junto com ela
farol.light_volumetric_fog_energy = 4.0    # quanto este farol aparece no ar
env.volumetric_fog_enabled = true          # só existe no Forward+
env.volumetric_fog_density = 0.028         # por metro
env.volumetric_fog_albedo = Color(0.7, 0.78, 0.92)
env.volumetric_fog_anisotropy = 0.6        # facho forte contra a luz, fraco de costas para ela
```

- **Ligue a sombra antes da névoa, ou no mesmo quadro.** Se a primeira sombra de `SpotLight3D` da cena aparece com a névoa já na tela, o facho atravessa a parede sem aviso. No teste, sobrou 100% da luz atrás dela. Desligar a névoa por alguns quadros e religar conserta.
- **O corte da sombra é gradual.** Na ordem certa, 4 m atrás da parede ainda sobram 27% do facho.
- **`anisotropy` é uma troca.** Com 0,6, o facho visto de frente fica 30 vezes mais claro que de costas, mas de lado perde metade do brilho que teria com 0,2, o padrão. Se a câmera vê o farol de perfil, baixe.
- **Além de `volumetric_fog_length` a névoa para de crescer.** Com os 64 m do padrão, um objeto a 100 m fica tão visível quanto um a 64 m. Aumente em cena aberta.
- **A cor vem da luz.** Onde nenhuma luz chega, essa névoa só escurece o fundo. `volumetric_fog_ambient_inject`, que nasce em 0, soma a luz ambiente (não medido aqui).
- Para névoa só em um vale ou beco, use um nó `FogVolume`.
