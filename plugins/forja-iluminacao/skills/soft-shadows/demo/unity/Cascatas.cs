// trecho: cascatas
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
// fim: cascatas
