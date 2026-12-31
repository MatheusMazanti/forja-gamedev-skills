# HDRI sky no Godot

**Prova:** executado no Godot 4.8, em `demo/teste_render.gd`, nos três renderizadores: quanta luz o céu manda para o chão e para o metal, a troca da luz ambiente fixa e a direção do sol desenhado.

## Céu físico (testado em `demo/teste_render.gd`)

`env` é o `Environment` do `WorldEnvironment`, e `sol` a `DirectionalLight3D`:

```gdscript demo/teste_render.gd#ceu
var ceu := Sky.new()
ceu.sky_material = PhysicalSkyMaterial.new() # o sol do céu segue a DirectionalLight3D sozinho
env.background_mode = Environment.BG_SKY     # o fundo e o reflexo passam a vir do céu
env.sky = ceu
env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY # se havia uma cor fixa, sem isto ela continua e o céu não ilumina
sol.rotation_degrees = Vector3(-9, 40, 0)    # 9° acima do horizonte
sol.light_angular_distance = 0.5             # com 0, o padrão, o céu só clareia em volta: o disco do sol não é desenhado
```

No teste, o sol do céu cai a menos de 0,1° de onde a luz aponta, com o sol a 9° e a 35° do horizonte. Só o céu deixa o chão na sombra com 7% da luz que ele recebe ao sol; sem céu, a sombra é preta.

## Só no Godot

- **Compatibility:** ali o `PhysicalSkyMaterial` sai quase preto com sol baixo, e a 9° a sombra mediu zero. Use `ProceduralSkyMaterial`: no teste ele ilumina igual nos três renderizadores. O sol dele também segue a `DirectionalLight3D`. Em troca, o céu não muda de cor com a altura do sol: escolha as cores.
- **Arquivo `.hdr`:** use `PanoramaSkyMaterial` e a propriedade `panorama`. O sol da imagem não segue a luz: gire a luz à mão até a sombra concordar com ele.
- **Não esconda a luz para ver só o céu.** O céu físico precisa dela e fica preto junto. Para isso, `sol.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY` tira a luz da cena e mantém o céu.
