// trecho: importar
using UnityEditor;
using UnityEngine;

/// Fica em uma pasta Editor. Toda imagem em Assets/Ceus entra pronta para o Skybox/Panoramic, com o brilho do sol limitado.
public sealed class CeuImportado : AssetPostprocessor
{
    const string Pasta = "Assets/Ceus/";
    const float BrilhoMaximo = 50f;

    public override uint GetVersion() => 1;                 // aumente ao mudar um número daqui, e a Unity importa tudo de novo

    void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith(Pasta)) return;
        var t = (TextureImporter)assetImporter;
        t.textureShape = TextureImporterShape.Texture2D;    // o Skybox/Panoramic lê a imagem aberta, e não um Cubemap
        t.mipmapEnabled = false;                            // com mipmap, aparece um risco vertical onde a imagem emenda
        t.wrapModeU = TextureWrapMode.Repeat;
        t.wrapModeV = TextureWrapMode.Clamp;
        t.npotScale = TextureImporterNPOTScale.None;
        t.maxTextureSize = 4096;                            // só o fundo usa a resolução alta. No celular, 2048
        t.textureCompression = TextureImporterCompression.CompressedHQ;
    }

    void OnPostprocessTexture(Texture2D textura)
    {
        if (!assetPath.StartsWith(Pasta)) return;
        Color[] px = textura.GetPixels();
        Exposicao.Limitar(px, BrilhoMaximo);
        textura.SetPixels(px);
    }
}
// fim: importar
