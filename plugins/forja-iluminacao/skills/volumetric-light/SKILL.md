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

> Adicione névoa volumétrica em **[cena]**: densidade **[0,028 por metro]** no chão, caindo com a altura (escala de **[2,5 m]**), cor **[azul do céu no horizonte]**. Os **[dois faróis]** devem mostrar um facho de **[12°]** de abertura. Raymarch de **[32]** passos com início sorteado, em metade da resolução se passar de **[2 ms]**. O personagem a 10 m continua legível.

## Como fazer

1. **Comece pela névoa barata.** Névoa por distância e altura no próprio material custa quase nada e resolve a profundidade. Só faça raymarch se precisar de facho.
2. **Tire a cor da névoa do céu** na direção do horizonte. Névoa cinza neutra parece defeito.
3. **Concentre-a no chão.** Densidade que cai com a altura deixa o céu limpo.
4. **Escolha o facho:** cone de malha aditivo (barato, some se a câmera entra nele), raymarch (custo por pixel, correto) ou raio radial em tela a partir do sol (barato, só com o sol visível). No raymarch, multiplique cada luz pela função de fase e pela sombra.
5. **Sorteie o início do raio** por pixel. Com 32 passos regulares aparecem faixas; com sorteio aparece grão fino, que o olho aceita. Contra uma conta de 512 passos, o erro da demo cai de 7% para 1%.
6. **Atenue pelo caminho** (Beer-Lambert), em vez de só somar luz. Senão o fundo atravessa a névoa.
7. **Confira a leitura do jogo.** Inimigo escondido por névoa é decisão de design, não de clima.

## Código

### Three.js (testado na demo)

Desenhe a cena em um alvo HDR com `depthTexture` e percorra o raio até a profundidade. O passe completo está em [demo/demo.js](demo/demo.js), na constante `NEVOA`. O laço:

```glsl demo/demo.js#laco
float t = passo * ign(gl_FragCoord.xy);                    // início sorteado troca faixas por grão fino
for (int i = 0; i < N; i++, t += passo) {
  vec3 p = camPos + d * t;
  float dens = densidade * exp(-max(0., p.y) / altura);    // mais densa perto do chão
  vec3 l = corNevoa;
  for (int k = 0; k < 2; k++) {                            // cada farol
    vec3 v = p - farol[k]; float r = length(v); v /= r;
    float cone = smoothstep(cosCone, mix(cosCone, 1., .5), dot(v, dirFarol));
    l += corLuz * cone * fase(dot(v, -d)) * livre(k, p) / (1. + r * r * .12);
  }
  float a = 1. - exp(-dens * passo);
  luz += transm * a * l;                                   // luz que chega à câmera
  transm *= 1. - a;                                        // o que sobra do fundo (Beer-Lambert)
}
gl_FragColor = vec4(texture2D(cor, vUv).rgb * transm + luz, 1.);
```

O que o laço espera encontrar pronto:

- `d` é a direção do raio, unitária, e `camPos` a posição da câmera, em metros de mundo.
- `N` é o número de passos, 32 na demo. `passo` é a distância até a superfície dividida por `N`. Limite essa distância (a 60 m, na demo), senão a névoa apaga o céu inteiro.
- `transm` começa em 1 e `luz` em 0. `cor` é a imagem da cena e `vUv` a posição na tela, de 0 a 1.
- `densidade` e `altura` vêm da tabela abaixo; `corNevoa` é a cor do horizonte.
- `farol` guarda as posições dos faróis, `dirFarol` a direção unitária do facho, `corLuz` a cor já multiplicada pela força, e `cosCone` o cosseno do meio ângulo do facho (0,2 rad na demo).

As três funções que o laço chama. `ign` sorteia o início de cada raio; `fase` deixa o facho forte contra a luz e fraco de costas para ela; `livre` faz o poste cortar o facho:

```glsl demo/demo.js#funcoes
// Interleaved gradient noise: um número de 0 a 1 por pixel, sem textura.
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Henyey-Greenstein: a névoa desvia mais luz para a frente do que para os lados. g = 0 espalha igual em toda direção.
float fase(float cosAng) { const float g = .6; return (1. - g * g) / pow(1. + g * g - 2. * g * cosAng, 1.5); }
uniform sampler2DShadow sombra0, sombra1; uniform mat4 matSombra[2];
// Shadow map do farol k: 1 se a luz chega ao ponto p, 0 se algo está no caminho.
float livre(int k, vec3 p) { vec4 s = matSombra[k] * vec4(p, 1.); s.xyz /= s.w; return k == 0 ? texture(sombra0, s.xyz) : texture(sombra1, s.xyz); }
```

`livre` lê o shadow map, que vem desligado. Ligue `renderer.shadowMap.enabled = true` e ponha `castShadow = true` nos faróis e em cada objeto que corta o facho. Sem isso, `farol.shadow.map` é `null` e o código para com erro. Mantenha o tipo `PCFShadowMap`, o padrão: com outro, o `sampler2DShadow` não funciona e a tela sai preta. Passe `farol.shadow.matrix` em `matSombra` e `farol.shadow.map.depthTexture` em `sombra0` e `sombra1`. O mapa só existe depois do primeiro render, então atribua a cada quadro, logo depois de desenhar a cena.

No `WebGPURenderer`, `three/addons/tsl/display/GodraysNode.js` traz o raymarch com sombra pronto, mas só aceita luz direcional e pontual (lido no arquivo da 0.188). Serve para o sol entre as árvores ou para uma lâmpada. O farol é `SpotLight`: use o laço acima.

Só profundidade, sem facho: `scene.fog = new THREE.FogExp2(cor, 0.02)`.

### Godot 4 (testado em `demo/teste_render.gd`)

A névoa volumétrica só existe no Forward+. `env` é o `Environment` do `WorldEnvironment`, e `farol` um `SpotLight3D`:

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
- **A cor vem da luz.** Onde nenhuma luz chega, essa névoa só escurece o fundo.

No Mobile e no Compatibility, use a névoa simples. Ela não mostra o facho, mas funciona nos três:

```gdscript demo/teste_render.gd#simples
env.fog_enabled = true
env.fog_light_color = Color(0.5, 0.58, 0.72) # a cor do céu no horizonte
env.fog_density = 0.028                      # por metro de distância
env.fog_height = 1.5                         # topo da névoa baixa. Com 0, o padrão, nada acima de y = 0 muda
env.fog_height_density = 0.2                 # por metro abaixo do topo, a qualquer distância da câmera
```

A `fog_density` cresce com a distância, e a parte baixa não: ela cobre igualmente o que está aos pés da câmera e o que está longe.

Para névoa só em um vale ou beco, use um nó `FogVolume`.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unreal:** *Exponential Height Fog* com *Volumetric Fog* ligado e *Volumetric Scattering Intensity* em cada luz.
- **Unity:** o HDRP traz névoa volumétrica no *Volume*. No URP, use névoa comum mais cone aditivo, ou um passe próprio.

## Valores de partida

| Clima | Densidade (por metro) | Escala de altura |
|---|---|---|
| Ar limpo, só profundidade | 0,002 a 0,005 | 50 m |
| Manhã úmida, chuva | 0,01 a 0,03 | 5 a 15 m |
| Névoa baixa de floresta | 0,03 a 0,06 | 2 a 4 m |

## Verifique

- Meça o contraste de um objeto a 10 m e outro a 50 m. O distante deve ter menos: com a densidade da demo, passam 83% e 40%.
- Olhe o facho de frente para o farol e depois de costas para ele. De costas ele enfraquece muito, mas não some de repente. Na demo, o mesmo trecho somou 0,67 de luz de frente e 0,03 de costas. Se os dois valores forem iguais, falta a função de fase.
- Ponha um poste na frente do farol. O ar atrás dele fica escuro.
- Procure faixas concêntricas no céu escuro. Se houver, faltou o sorteio.
- Pixels estourados continuam abaixo de 2%.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs volumetric-light` e `node bancada/godot.mjs volumetric-light`.

## Armadilhas

- **Tudo cinza:** densidade alta sem queda por altura. A primeira versão desta demo reprovou por isso, com 0,045.
- **Objetos transparentes** não gravam profundidade e ficam sem névoa por cima. Aplique névoa no material deles.
- **Céu sem limite de distância:** o raio vai ao infinito e o céu some. Limite o comprimento.

## Skills vizinhas

`hdri-sky` fornece a cor do horizonte. `soft-shadows` recorta o facho. `tone-mapping` entra depois da névoa, nunca antes.
