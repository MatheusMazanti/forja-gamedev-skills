// trecho: corte
using System;
using UnityEngine;

public static class CorteDeFolha
{
    /// Retângulos da grade, na ordem de leitura. Na textura da Unity, y conta de baixo para cima: a primeira linha é a mais alta.
    public static Rect[] Grade(int largura, int altura, Vector2Int quadro, int margem = 0, int espaco = 0)
    {
        int colunas = Quantos(largura, quadro.x, margem, espaco), linhas = Quantos(altura, quadro.y, margem, espaco);
        var r = new Rect[colunas * linhas];
        for (int i = 0; i < r.Length; i++)
            r[i] = new Rect(margem + i % colunas * (quadro.x + espaco), altura - margem - quadro.y - i / colunas * (quadro.y + espaco), quadro.x, quadro.y);
        return r;
    }

    static int Quantos(int total, int lado, int margem, int espaco)
    {
        int util = total - 2 * margem, n = (util + espaco) / (lado + espaco), sobra = util - n * (lado + espaco) + espaco;
        if (n < 1 || (sobra != 0 && sobra != espaco)) throw new ArgumentException($"a grade não fecha: em {total} px cabem {n} quadros de {lado} e sobram {sobra}. Confira tamanho, margem e espaço");
        return n;
    }

    /// O pivô do sprite, de 0 a 1 e com y para cima. ancora é o pé, em pixels, contado do canto de cima à esquerda do quadro.
    public static Vector2 Pivo(Vector2Int quadro, Vector2 ancora) => new Vector2(ancora.x / quadro.x, 1f - ancora.y / quadro.y);

    public static Sprite[] Cortar(Texture2D folha, Vector2Int quadro, Vector2 ancora, float pixelsPorUnidade, int margem = 0, int espaco = 0)
    {
        Rect[] cortes = Grade(folha.width, folha.height, quadro, margem, espaco);
        Vector2 pivo = Pivo(quadro, ancora);
        return Array.ConvertAll(cortes, c => Sprite.Create(folha, c, pivo, pixelsPorUnidade, 0, SpriteMeshType.FullRect));
    }
}
// fim: corte
