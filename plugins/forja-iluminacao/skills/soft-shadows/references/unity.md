# Soft shadows na Unity, em URP

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) até a 6.7 LTS (6000.7), com o pacote Universal RP. Na Unity 7, o alcance e as cascatas mudaram de lugar: veja o fim.

Na URP você não enquadra a câmera de sombra. Ela se refaz em volta da câmera do jogo a cada quadro, e você escolhe até onde vai (*Max Distance*) e como o mapa se reparte (*Cascade Count* e *Splits*). O resto é a mesma conta de texel da skill.

| Arquivo | O que faz | Onde vai |
|---|---|---|
| `Cascatas.cs` | a conta de texel e a divisão das cascatas | `Assets/Scripts`, classe comum, testada |
| `SombraDoSol.cs` | aplica no URP Asset e escreve no *Console* o texel de cada cascata | na *Directional Light* |
| `SombrasNoUrpAsset.cs` | liga as caixas que o código do jogo não consegue ligar | uma pasta `Editor` |

## Quanto o mapa rende

Com o mapa em 2048, a câmera a 60° em 16:9 e *Near* de 0,3 m, pela conta abaixo:

| Ajuste | Cascata 1 | Cascata 2 | Cascata 3 | Cascata 4 |
|---|---|---|---|---|
| 50 m, 1 cascata (URP Asset novo) | 50 m: 5,8 cm | | | |
| 50 m, 4 cascatas | 3,4 m: 0,8 cm | 10 m: 2,3 cm | 23 m: 5,4 cm | 50 m: 11,5 cm |
| 400 m, 4 cascatas | 27 m: 6,2 cm | 80 m: 18 cm | 187 m: 43 cm | 400 m: 92 cm |
| 80 m, pelo `SombraDoSol` | 7,8 m: 1,8 cm | 17 m: 3,9 cm | 37 m: 8,5 cm | 80 m: 18 cm |

Cada casa traz até onde a cascata vai e o tamanho do texel nela. Duas coisas surpreendem:

- **2048 não é por cascata.** Elas repartem o mesmo mapa: com 2, 3 ou 4 cascatas, cada uma fica com 1024. Os 36 m com 2048 da tabela da skill pedem mapa de 4096 na Unity.
- **O mapa cobre muito mais do que a distância.** Ele envolve a fatia da visão em uma esfera, para o texel não mudar quando a câmera gira. A 60° em 16:9, sombrear até 10 m gasta 24 m de mapa.

```csharp demo/unity/Cascatas.cs#cascatas
using UnityEngine;

/// Quanto chão cabe em cada texel da sombra do sol na URP. Distâncias em metros, contadas da câmera; fov é o vertical, em graus.
public static class Cascatas
{
    /// Tamanho do texel: largura coberta ÷ resolução.
    public static float Texel(float cobertura, int lado) => cobertura / lado;

    /// As cascatas repartem o mesmo mapa: 2048 com 2, 3 ou 4 cascatas dá 1024 para cada uma.
    public static int Lado(int resolucao, int cascatas) => cascatas > 1 ? resolucao / 2 : resolucao;

    /// Largura que o mapa cobre para sombrear o que a câmera vê entre perto e longe: o diâmetro da menor esfera em volta dessa fatia.
    public static float Cobertura(float perto, float longe, float fov, float aspecto)
    {
        float k2 = Canto2(fov, aspecto), centro = Mathf.Min((perto + longe) * 0.5f * (1f + k2), longe);
        return 2f * Mathf.Sqrt((longe - centro) * (longe - centro) + longe * longe * k2);
    }

    /// Onde a primeira cascata pode acabar para o texel ter o tamanho pedido.
    public static float AlcanceDe(float texel, int lado, float fov, float aspecto)
    {
        float k2 = Canto2(fov, aspecto);
        return texel * lado / (k2 < 1f ? 1f + k2 : 2f * Mathf.Sqrt(k2));
    }

    /// Fim de cada cascata em metros, menos a última: cada uma vai o mesmo número de vezes mais longe que a anterior.
    public static float[] Divisoes(float primeira, float alcance, int cascatas)
    {
        var fim = new float[cascatas - 1];
        for (int i = 0; i < fim.Length; i++) fim[i] = primeira * Mathf.Pow(alcance / primeira, i / (cascatas - 1f));
        return fim;
    }

    /// Normal Bias da regra (raio + 1) × texel. A URP já multiplica o valor pelo texel e pelo raio do filtro, então aqui sobra só a proporção.
    public static float NormalBias(float raioDoFiltro) => (raioDoFiltro + 1f) / raioDoFiltro;

    // Quadrado da distância do centro ao canto da imagem, a 1 m da câmera.
    static float Canto2(float fov, float aspecto) { float t = Mathf.Tan(fov * 0.5f * Mathf.Deg2Rad); return t * t * (1f + aspecto * aspecto); }
}
```

Os testes estão em [CascatasTestes.cs](../demo/unity/CascatasTestes.cs). A cobertura foi comparada com a menor esfera achada por força bruta, e a tabela acima sai deles. A Unity pode cobrir um pouco mais do que a menor esfera, então trate o número como piso.

## O componente

```csharp demo/unity/SombraDoSol.cs#sombra
using System.Text;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/// Ajusta a sombra do sol no URP Asset ativo para o texel pedido perto da câmera, e escreve no Console o que cada cascata cobre.
[RequireComponent(typeof(Light))]
public sealed class SombraDoSol : MonoBehaviour
{
    [SerializeField] Camera cameraDoJogo;         // vazio: a MainCamera
    [SerializeField] float alcance = 80f;         // m da câmera: depois disto não há sombra
    [SerializeField] float texelPerto = 0.018f;   // m, na primeira cascata
    [SerializeField, Range(1, 4)] int cascatas = 4;
    [SerializeField] int resolucao = 2048;        // 1024, 2048 ou 4096: o mapa inteiro, que as cascatas repartem
    [SerializeField] SoftShadowQuality qualidade = SoftShadowQuality.Medium; // Low no celular
    [SerializeField, Range(0.3f, 1.5f)] float ajusteDoBias = 1f; // 1 segue a regra; desça até 0,7 se a sombra descolar do pé

    void Start() => Aplicar();

    /// Chame de novo se o jogo mudar o nível de qualidade, o alcance ou o campo de visão da câmera.
    [ContextMenu("Aplicar e conferir")]
    public void Aplicar()
    {
        Camera cam = cameraDoJogo != null ? cameraDoJogo : Camera.main;
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (cam == null || urp == null) { Debug.LogError("SombraDoSol: falta uma câmera com a tag MainCamera, ou este nível de qualidade não usa URP.", this); return; }
        if (cam.orthographic) { Debug.LogError("SombraDoSol: a conta vale para câmera em perspectiva. Na ortográfica, use Cascade Count 1 e Max Distance só até o chão mais longe que aparece.", cam); return; }
        if (!urp.supportsMainLightShadows || !urp.supportsSoftShadows)
            Debug.LogWarning("SombraDoSol: ligue no URP Asset Lighting > Main Light > Cast Shadows e Shadows > Soft Shadows. O código do jogo só consegue ler os dois.", urp);

        float longe = Mathf.Min(alcance, cam.farClipPlane); // a URP também para no far da câmera
        float primeira = Cascatas.AlcanceDe(texelPerto, Cascatas.Lado(resolucao, cascatas), cam.fieldOfView, cam.aspect);
        int quantas = primeira < longe ? cascatas : 1;      // se a primeira já alcança tudo, as outras só gastam
        float[] fim = Cascatas.Divisoes(primeira, longe, quantas);
        urp.mainLightShadowmapResolution = resolucao;
        urp.shadowDistance = longe;
        urp.shadowCascadeCount = quantas;
        if (quantas == 2) urp.cascade2Split = fim[0] / longe;
        if (quantas == 3) urp.cascade3Split = new Vector2(fim[0], fim[1]) / longe;
        if (quantas == 4) urp.cascade4Split = new Vector3(fim[0], fim[1], fim[2]) / longe;

        Light sol = GetComponent<Light>();
        UniversalAdditionalLightData dados = sol.GetUniversalAdditionalLightData();
        RenderSettings.sun = sol;                 // é a Main Light: a única direcional que faz sombra na URP
        sol.shadows = LightShadows.Soft;
        dados.softShadowQuality = qualidade;
        dados.usePipelineSettings = false;        // Bias em Custom, só nesta luz
        sol.shadowBias = urp.shadowDepthBias;     // o Depth Bias continua o do projeto
        sol.shadowNormalBias = ajusteDoBias * Cascatas.NormalBias(qualidade == SoftShadowQuality.Low ? 1.5f : qualidade == SoftShadowQuality.High ? 3.5f : 2.5f);
        Debug.Log(Relatorio(cam, fim, longe), this);
    }

    string Relatorio(Camera cam, float[] fim, float longe)
    {
        int lado = Cascatas.Lado(resolucao, fim.Length + 1);
        float perto = cam.nearClipPlane;
        var texto = new StringBuilder($"Sombra do sol: mapa de {resolucao}, {lado} por cascata.");
        for (int i = 0; i <= fim.Length; i++)
        {
            float ate = i < fim.Length ? fim[i] : longe, cobre = Cascatas.Cobertura(perto, ate, cam.fieldOfView, cam.aspect);
            texto.Append($"\n  até {ate:F1} m da câmera: cobre {cobre:F0} m, texel de {Cascatas.Texel(cobre, lado) * 100f:F1} cm");
            perto = ate;
        }
        return texto.ToString();
    }
}
```

No editor, o que ele escreve no URP Asset fica gravado, mesmo depois de sair do *Play*. Cada nível de qualidade pode ter um URP Asset, e ele ajusta só o ativo.

Se a cena também usa o `VisualURP`, de `hdri-sky`, ponha `alcanceDaSombra` dele em 0. Dois donos do mesmo ajuste brigam.

## As caixas do URP Asset

`supportsMainLightShadows` e `supportsSoftShadows` só têm leitura no código do jogo. No editor, dá para ligar pelo campo gravado:

```csharp demo/unity/SombrasNoUrpAsset.cs#asset
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/// Fica em uma pasta Editor. Liga as três caixas de sombra que o código do jogo só consegue ler, no URP Asset do nível de qualidade ativo.
public static class SombrasNoUrpAsset
{
    [MenuItem("Forja/Ligar sombras no URP Asset")]
    public static void Ligar()
    {
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (urp == null) { Debug.LogError("Este nível de qualidade não usa URP."); return; }
        var dados = new SerializedObject(urp);
        foreach (string campo in new[] { "m_MainLightShadowsSupported", "m_SoftShadowsSupported", "m_AdditionalLightShadowsSupported" })
        {
            SerializedProperty caixa = dados.FindProperty(campo);
            if (caixa == null) Debug.LogError($"O URP desta versão não tem {campo}: ligue a caixa no Inspector.", urp);
            else caixa.boolValue = true;
        }
        dados.ApplyModifiedProperties();
        AssetDatabase.SaveAssets();
    }
}
```

À mão: *Project Settings → Quality* mostra qual URP Asset cada nível usa. Nele, ligue *Lighting → Main Light → Cast Shadows* e *Shadows → Soft Shadows*. Em jogo de celular, tire `m_AdditionalLightShadowsSupported` da lista.

## Pontos de partida

| Cena | `resolucao` | `cascatas` | `alcance` | `texelPerto` | A primeira cascata vai até |
|---|---|---|---|---|---|
| Terceira pessoa, corrida | 2048 | 4 | 80 m | 0,018 | 7,8 m |
| O mesmo, com folga de GPU | 4096 | 4 | 80 m | 0,018 | 15,7 m |
| Sala, arena pequena | 1024 | 1 | 9 m | 0,02 | cobre tudo |
| Celular deitado (19,5:9) | 2048 | 2 | 25 m | 0,024 | 8,9 m |
| Celular em pé | 1024 | 1 | 17 m | 0,024 | cobre tudo |

**No celular, corte nesta ordem:** alcance, número de cascatas, qualidade da borda, resolução. Encurtar o alcance é de graça e ainda deixa a sombra mais nítida. Cada cascata a mais redesenha quem faz sombra, e 2 cascatas em 2048 ocupam só meio mapa (2048 × 1024). *Soft Shadows* pesa mais nas GPUs de celular: use *Low* (4 amostras), ou desligue e compare.

**Câmera alta (estratégia, isométrica em perspectiva):** as distâncias contam da câmera, então as primeiras cascatas ficam no ar vazio entre ela e o chão. Use `cascatas` em 1 e `alcance` só até o chão mais longe que aparece.

## Largura da borda

A borda tem largura fixa em texels: pela conta do filtro, uns 2,8 em *Medium* e 3,9 em *High*. Com texel de 1,8 cm, dá 5 e 7 cm. Longe, o texel cresce e a borda alarga junto. A URP não abre a borda com a distância do objeto, como o Godot faz no Forward+. Para uma penumbra larga em todo lugar, aumente `texelPerto`, e não a resolução.

## Bias: o número da Unity já vem em texels

A URP multiplica *Normal Bias* pelo texel da cascata e pelo raio do filtro (1,5, 2,5 ou 3,5 texels em *Low*, *Medium* e *High*). Por isso, 0,08 m do three.js não se copia. A regra (raio + 1) × texel vira 1,7, 1,4 e 1,3. O padrão é 1.

- **Listras (acne):** o `SombraDoSol` já põe o valor da regra. Se sobrar listra, encurte o alcance, que diminui o texel, e só depois suba o *Depth Bias*.
- **Sombra descolada (peter-panning):** baixe `ajusteDoBias` até 0,7, que dá o *Normal Bias* padrão da URP, e só depois o *Depth Bias*.
- **Poste ou cabo sem sombra ao longe:** com texel de 18 cm, o *Normal Bias* encolhe o objeto em mais de 60 cm de cada lado. Diminua o alcance.
- **Unity 6.7:** projeto novo vem com *Depth Bias Mode* em *Slope-Scale Depth Bias* (*Project Settings → Graphics → URP → Shadows*). O *Depth Bias* passa a ir de 0 a 1, com 0,1 de partida. O componente não mexe nele, só copia o do projeto.

## Conferir no editor

- **Console:** com 2048, 4 cascatas e 80 m, o aviso traz *até 7.8 m da câmera: cobre 18 m, texel de 1.8 cm* na primeira linha.
- **Onde cada cascata acaba:** *Window → Analysis → Rendering Debugger → Lighting → Lighting Debug Mode → Shadow Cascades*. As cores mudam perto de 8, 17 e 37 m da câmera.
- **Texel de verdade:** ponha *Shadow Type* em *Hard Shadows*, gire um cubo 45° perto da câmera e olhe os degraus na borda da sombra. Com texel de 1,8 cm, um cubo de 10 cm ao lado serve de régua: cabem 5 ou 6 degraus nele, na direção que cruza o sol. Se couberem 1 ou 2, outro URP Asset está ativo.
- **Comprimento:** com o sol a 25°, um cubo de 1 m faz 2,14 m de sombra. Aceite de 1,9 a 2,15 m: o *Normal Bias* come uns 20 cm.
- **Custo:** no *Frame Debugger*, conte as chamadas do passe da sombra da luz principal com 4 e com 2 cascatas.

## Só na Unity

- **Nenhuma sombra na cena.** Confira nesta ordem: *Shadow Type* da luz; as duas caixas do URP Asset; se é esse o asset do nível de qualidade ativo; *Render Shadows* na câmera; *Cast Shadows* no *Mesh Renderer*; material com *Surface Type* em *Opaque*, porque o *Transparent* do *URP/Lit* não faz sombra.
- **A sombra some a certa distância:** é o *Max Distance*, ou o *Far* da câmera, se ele for menor. Some aos poucos por causa do *Last Border*.
- **A sombra some no canto da tela:** ligue *Conservative Enclosing Sphere* (no menu ⋮ do URP Asset, *Show All Advanced Properties*). Asset novo já vem com ele; asset antigo, não.
- **Luz adicional sem sombra:** falta *Additional Lights → Cast Shadows*, que vem desligado. Só *Spot* e *Point* fazem sombra ali: uma segunda *Directional* nunca faz. Cada *Point* gasta seis mapas do mesmo *Shadow Atlas*.
- **A sombra vem da luz errada:** a principal é a que está em *Lighting → Environment → Sun Source*. Sem ela, é a direcional mais forte.
- **A borda ferve com o sol andando.** Girar a luz muda a grade de texels inteira. Em jogo com dia e noite, gire a cada poucos segundos, e não a cada quadro (ponto de partida).
- **HDRP:** alcance e cascatas ficam em um *Volume*, e não em um asset. Este código não serve lá.

## Unity 7

`SombraDoSol` não compila na 7.0, ainda beta: dá erro CS1061 em `shadowDistance`. Lá, `shadowDistance`, `shadowCascadeCount` e `cascade4Split` saem do URP Asset e vão para um override de *Volume*, `ShadowsVolumeOverride`, com `maxShadowDistance`, `cascadeCount` e `cascadeSplit0` a `cascadeSplit2`. `Cascatas.cs` continua valendo: as divisões são as mesmas frações do alcance.

A página de API com o número 17.7 já descreve a versão nova. No código da 6.7, que também é 17.7, os ajustes ainda estão no URP Asset.

## Fontes

Páginas da Unity abertas em 30/12/2026: [URP Asset](https://docs.unity.com/en-us/engine/6000.3/manual/render-pipelines/universal-render-pipeline/urp-reference/universalrp-asset), [resolução de sombra na URP](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/lighting/shadows-in-urp/shadow-resolution-urp), [otimizar sombras](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/lighting/shadows-in-urp/shadows-optimization), [defeitos de sombra](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/shadows/shadow-performance), [ver as cascatas](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/lighting/shadows-in-urp/shadow-cascades-visualize), [componente Light](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/lighting/light-component), [Depth Bias Mode na 6.7](https://docs.unity.com/en-us/engine/6000.7/manual/render-pipelines/universal-render-pipeline/urp-reference/urp-global-settings), [UniversalRenderPipelineAsset](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.3/api/UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset.html) e [ShadowsVolumeOverride](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.7/api/UnityEngine.Rendering.Universal.ShadowsVolumeOverride.html). A partilha do mapa, a escala do bias e a escolha da luz principal foram lidas no [código da URP 17.3](https://github.com/Unity-Technologies/Graphics/blob/6000.3/staging/Packages/com.unity.render-pipelines.universal/Runtime/ShadowUtils.cs), no mesmo dia.
