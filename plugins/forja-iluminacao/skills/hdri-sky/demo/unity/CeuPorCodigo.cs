// trecho: codigo
using System.IO;
using UnityEditor;
using UnityEngine;

/// Fica em uma pasta Editor. Para quem não tem um .hdr: pinta um céu limpo de fim de tarde e grava em Assets/Ceus, já selecionado para o outro menu.
public static class CeuPorCodigo
{
    const float AlturaDoSol = 10f; // graus acima do horizonte. De 5 a 15, sombra longa e luz quente

    [MenuItem("Forja/Criar céu por código")]
    public static void Criar()
    {
        const int largura = 2048, altura = 1024;
        const string caminho = "Assets/Ceus/ceu-por-codigo.exr";
        var imagem = new Texture2D(largura, altura, TextureFormat.RGBAHalf, false, true);
        imagem.SetPixels(Pintar(largura, altura, AlturaDoSol));
        Directory.CreateDirectory("Assets/Ceus");
        File.WriteAllBytes(caminho, imagem.EncodeToEXR(Texture2D.EXRFlags.CompressZIP));
        Object.DestroyImmediate(imagem);
        AssetDatabase.Refresh();
        Selection.activeObject = AssetDatabase.LoadAssetAtPath<Texture2D>(caminho);
    }

    /// Sol no meio da imagem, horizonte claro, alto azul e chão escuro. A linha de baixo vem primeiro, como em SetPixels.
    public static Color[] Pintar(int largura, int altura, float alturaDoSol)
    {
        float h = alturaDoSol * Mathf.Deg2Rad;
        var sol = new Vector3(Mathf.Cos(h), Mathf.Sin(h), 0f);
        Color horizonte = Color.Lerp(new Color(1.5f, 0.75f, 0.4f), new Color(0.9f, 1.05f, 1.2f), alturaDoSol / 40f), alto = new Color(0.16f, 0.25f, 0.55f), chao = new Color(0.35f, 0.33f, 0.36f);
        var px = new Color[largura * altura];
        for (int n = 0; n < px.Length; n++)
        {
            Vector3 d = SolDoCeu.Direcao((n % largura + 0.5f) / largura, (n / largura + 0.5f) / altura);
            float perto = Mathf.Max(0f, Vector3.Dot(d, sol));
            float brilho = d.y < 0f ? 0f : 0.8f * Mathf.Pow(perto, 24f) + 50f * Mathf.Clamp01((perto - 0.9996f) / 0.0002f); // clarão em volta e disco de uns 1,5°
            Color c = d.y < 0f ? chao : Color.Lerp(horizonte, alto, Mathf.Sqrt(d.y));
            px[n] = new Color(c.r + brilho, c.g + 0.7f * brilho, c.b + 0.45f * brilho);
        }
        return px;
    }
}
// fim: codigo
