---
name: light-baking
description: Calcula a luz do cenário uma vez e guarda em textura, trocando dezenas de luzes dinâmicas por nenhuma. Use em túnel, interior, cidade à noite e celular quando muitas lâmpadas derrubam o FPS, ou quando pedirem "lightmap", "bake", "luz assada" ou "iluminação estática".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Light baking

Uma luz dinâmica é calculada em cada pixel que ela alcança, em todo quadro. Se a lâmpada e a parede nunca se mexem, a conta dá sempre o mesmo resultado, e pode ser guardada em uma textura. No túnel da demo, 24 lâmpadas e a luz ambiente viraram zero luzes, com 0,03% de diferença na imagem, e ainda ganharam sombra.

## Quando usar

- Cenário parado com muitas fontes: túnel, corredor, loja, rua à noite.
- Celular, VR e web, onde luz dinâmica é cara.
- Quer luz rebatida (a parede vermelha tinge o chão) sem custo em jogo.

**Não é esta skill:** ciclo de dia e noite, luz que o jogador acende, cenário destrutível (`hdri-sky` e poucas luzes dinâmicas).

## Peça assim

> Asse a luz das **[24]** lâmpadas fixas do **[túnel]** em lightmaps com cerca de **[4 texels por metro]**, em HDR, incluindo a luz ambiente. Remova as luzes dinâmicas do cenário. Mantenha **[1]** luz dinâmica para os faróis e sondas de luz para os carros que passam. Compare capturas antes e depois: diferença média abaixo de 2%.

## Como fazer

1. **Separe o que se mexe.** Cenário estático recebe lightmap. Personagem e carro recebem sondas (amostras de luz no espaço).
2. **Crie uma segunda UV sem sobreposição.** A UV comum repete textura; no lightmap, cada ponto precisa do próprio texel. Deixe 2 a 4 texels de margem entre ilhas.
3. **Escolha a densidade:** 2 a 5 texels por metro em parede grande, 10 a 20 onde há sombra nítida.
4. **Guarde em HDR** (half float, RGBM ou BC6H). Em 8 bits, a área perto da lâmpada estoura.
5. **Asse com o motor da engine ou no Blender (Cycles)** quando quiser luz rebatida. A conta por código, como na demo, faz luz direta e sombra de caixas.
6. **Desligue as luzes assadas.** Em material que ainda calcula luz, elas somam ao lightmap: no teste, uma luz igual à assada deixou o painel 103% mais claro.

## Código

### Three.js (testado na demo)

O addon `three/addons/utils/unwrapUVs.js` cria a segunda UV (`geometry.attributes.uv1`) para um grupo inteiro, medida em metros:

```js demo/demo.js#assar
/** Troca as luzes por um lightmap. cenario: grupo com as malhas paradas. Devolve os dados do atlas. */
export function assarCenario(THREE, unwrapUVs, scene, cenario, luzes, amb, sombra) {
  const n = 1024, texels = 6; // lado do atlas e texels por metro
  const atlas = unwrapUVs(cenario, { attribute: 'uv1', resolution: n, padding: 4, texelsPerUnit: texels }); // cria uv1 sem sobreposição
  if (!(atlas?.texelsPerUnit >= texels)) throw new Error(`não cabe a ${texels} texels por metro: aumente n ou divida o cenário`); // o addon só avisa no console e borra a sombra
  const ambiente = amb.color.toArray().map((c) => c * amb.intensity);
  const malhas = []; cenario.traverse((o) => { if (o.isMesh) malhas.push(o); }); // inclui as que estão em subgrupos, como em todo GLB
  const lightMap = assarLuz(THREE, malhas, luzes, ambiente, n, sombra);
  lightMap.channel = 1; // lê uv1; 0 leria a UV comum, que repete a textura
  const assado = ({ color, map, side, alphaTest }) => new THREE.MeshBasicMaterial({ color, map, side, alphaTest, lightMap }); // nenhuma conta de luz no shader
  for (const m of malhas) m.material = Array.isArray(m.material) ? m.material.map(assado) : assado(m.material);
  scene.remove(amb, ...luzes); // o material assado as ignora, mas os materiais comuns que sobraram na cena ainda pagariam por elas
  return atlas;
}
```

Copie junto `assarLuz` e `encherMargem`, de [demo/demo.js](demo/demo.js). Elas percorrem os texels de cada triângulo em `uv1`, somam as lâmpadas com a mesma queda do `PointLight`, multiplicam pela função `sombra` e repetem a borda de cada ilha por 3 texels. O túnel da demo tem uma abóbada curva e 14 caixas: 89 ilhas a 6 texels por metro cabem em 1024×1024.

- `luzes` são `PointLight` com `decay` 2, o padrão, presas direto na cena. `amb` é a `AmbientLight`.
- Se o cenário não cabe na densidade pedida, o `unwrapUVs` só avisa no console e baixa a densidade: a sombra sai borrada. A linha do `throw` transforma isso em erro.
- O cenário pode ter subgrupos, como todo GLB, malha sem textura e malha com vários materiais. O material novo guarda cor, textura, lado e recorte por alfa; `emissive` se perde.
- `InstancedMesh` e `BatchedMesh` não entram: o `unwrapUVs` os pula. Troque por malhas comuns antes de assar.

Para luz rebatida, asse no Blender e exporte. Os addons trazem `three/addons/lighting/LightMapper.js`, que só funciona com `WebGPURenderer`; leia o arquivo da sua versão antes de contar com ele.

`MeshBasicMaterial` com `lightMap` é o mais barato, mas ignora toda luz: o farol do carro não aparece nele. Onde o farol bate, use `MeshLambertMaterial` com o mesmo `lightMap`. Se quiser reflexo por cima, use `MeshStandardMaterial` com `scene.environment` e passe o material por `soReflexo`. O three.js soma ao lightmap também a luz difusa do environment, e o bake já tem a luz ambiente: no painel de teste da demo, isso deixou a superfície 108% mais clara. Com `soReflexo`, sobraram os 4% do reflexo.

```js demo/demo.js#so-reflexo
/** Tira do material a luz difusa do environment, que já está no lightmap, e deixa só o reflexo. */
export function soReflexo(THREE, material) {
  const alvo = 'irradiance += getIBLIrradiance( geometryNormal );', trecho = THREE.ShaderChunk.lights_fragment_maps;
  if (!trecho.includes(alvo)) throw new Error('esta versão do three mudou lights_fragment_maps');
  const anterior = material.onBeforeCompile, chave = material.customProgramCacheKey(); // não perde outra técnica no mesmo material
  material.onBeforeCompile = (shader, renderer) => {
    anterior.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', trecho.replace(alvo, ''));
  };
  material.customProgramCacheKey = () => `${chave}|so-reflexo`;
}
```

### Godot 4 (testado em `demo/teste_render.gd`)

Em malha importada, a segunda UV vem de *Meshes → Light Baking = Static Lightmaps*. Em malha criada por código, peça com `add_uv2`. O cenário já nasce no modo estático; quem muda é o que se mexe (`bola`, o personagem do teste):

```gdscript demo/teste_render.gd#malhas
for malha: MeshInstance3D in [chao, caixa]:
	malha.mesh.add_uv2 = true  # malha importada: Meshes > Light Baking = Static Lightmaps
bola.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC  # o que se mexe fica fora do lightmap e recebe a luz das sondas
```

```gdscript demo/teste_render.gd#luz
lampada.light_bake_mode = Light3D.BAKE_STATIC  # depois de assada, sai da conta dos objetos que têm lightmap
var gi := LightmapGI.new()
gi.quality = LightmapGI.BAKE_QUALITY_LOW
```

`BAKE_QUALITY_LOW` serve para testar; na versão final, use `MEDIUM` ou mais. Dois ajustes do `LightmapGI` não entraram no teste, e estão na [documentação dele](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/LightmapGI.xml), aberta em 30/12/2026: `texel_scale` multiplica a densidade (2.0 dobra os texels por metro) e `bounces` é o número de rebatidas da luz (o padrão é 3).

A lâmpada assada e acesa não ilumina de novo o cenário, mas continua iluminando em tempo real o que se mexe: no teste, a bola ficou com brilho 0,51 com ela e 0,17 só com as sondas do `LightmapGI`. Para não pagar nenhuma luz, chame `hide()` nas lâmpadas ao carregar a fase e aceite o personagem mais escuro, ou deixe acesas só as mais próximas dele.

O bake só existe no editor, no botão *Bake Lightmaps* do nó `LightmapGI`, e exige uma placa com Vulkan, Direct3D 12 ou Metal. Para pôr no roteiro de build, copie a pasta [demo/assar_lightmap](demo/assar_lightmap/assar_lightmap.gd) para `addons/`, ative o plugin em *Project Settings → Plugins* e rode:

```bash
godot --editor --path . -- --assar=res://fase.tscn
```

O plugin abre a cena, aperta o botão, salva e fecha o editor com código 0. Sai com 1 se a cena não abriu ou se o bake falhou, mesmo que ela já tivesse um lightmap antigo. Com várias fases, rode uma vez para cada cena. Em máquina sem tela, use `xvfb-run -a godot --editor --rendering-method gl_compatibility ...`. Foi assim que o teste rodou no 4.8, com Vulkan por software, em cerca de 6 s por cena: com a lâmpada escondida, o chão claro ficou com brilho 0,67, a sombra da caixa com 0,25, e sem o lightmap tudo virou preto.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** luz em modo *Baked* ou *Mixed*, objetos com *Contribute GI*, *Generate Lightmap UVs* na importação e *Light Probe Group* ou *Adaptive Probe Volumes* para os móveis.
- **Unreal:** luz *Static* e GPU Lightmass. Com Lumen ligado, o lightmap é ignorado: escolha um dos dois.

## Verifique

- Esconda as lâmpadas assadas: o cenário não pode mudar. Tire o lightmap: ele precisa ficar preto.
- Compare capturas no mesmo ponto: diferença média abaixo de 2%.
- Passe o personagem por uma zona clara e uma escura. Ele precisa escurecer junto.
- Mostre só o lightmap. Costura visível indica margem curta entre ilhas.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs light-baking` e `node bancada/godot.mjs light-baking`.

## Armadilhas

- **Manchas e listras:** UV2 sobreposta ou margem pequena.
- **Vazamento de luz** por baixo da parede: geometria fina, com uma face só. Dê espessura.
- **Peso no download:** cada lightmap de 1024² em half float tem 8 MB crus. Comprima e reaproveite a densidade.
- **Mudou o cenário, esqueceu de assar.** Coloque o bake no roteiro de build. No Godot, há um plugin pronto acima.
- **Cena clara demais com `MeshStandardMaterial`:** o environment somou luz difusa ao lightmap. Veja `soReflexo`.

## Skills vizinhas

`ambient-occlusion` já vem embutida no bake com luz indireta. `texture-compression` reduz os mapas. `emissive-bloom` mantém a lâmpada com cara de acesa.
