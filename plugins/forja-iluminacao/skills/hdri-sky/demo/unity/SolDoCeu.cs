// trecho: sol
using System.Collections.Generic;
using UnityEngine;

/// Lê um céu equiretangular como o shader Skybox/Panoramic o desenha. Os pixels vêm de Texture2D.GetPixels: a linha de baixo primeiro.
public static class SolDoCeu
{
    public static float Luminancia(Color c) => 0.2126f * c.r + 0.7152f * c.g + 0.0722f * c.b;

    /// Direção no mundo do ponto (u, v) da imagem, com Rotation em 0. O meio da imagem é +X, e +Z fica a 1/4 da borda esquerda.
    public static Vector3 Direcao(float u, float v)
    {
        float giro = (0.5f - u) * 2f * Mathf.PI, lat = (v - 0.5f) * Mathf.PI;
        return new Vector3(Mathf.Cos(lat) * Mathf.Cos(giro), Mathf.Sin(lat), Mathf.Cos(lat) * Mathf.Sin(giro));
    }

    /// Direção até o sol: o meio da mancha em volta do pixel mais claro. Devolve zero se a imagem é preta.
    public static Vector3 Achar(Color[] px, int largura, int altura)
    {
        int claro = 0;
        for (int n = 1; n < px.Length; n++) if (Luminancia(px[n]) > Luminancia(px[claro])) claro = n;
        float minimo = Luminancia(px[claro]) * 0.5f;
        var visto = new bool[px.Length];
        var fila = new Stack<int>();
        fila.Push(claro);
        Vector3 soma = Vector3.zero;
        while (fila.Count > 0) // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
        {
            int n = fila.Pop();
            if (n < 0 || n >= px.Length || visto[n] || !(Luminancia(px[n]) > minimo)) continue;
            visto[n] = true;
            int x = n % largura, linha = n - x;
            fila.Push(n - largura); fila.Push(n + largura);
            fila.Push(linha + (x + 1) % largura); fila.Push(linha + (x + largura - 1) % largura); // a imagem emenda nos lados
            float v = (n / largura + 0.5f) / altura;
            soma += Direcao((x + 0.5f) / largura, v) * Mathf.Cos((v - 0.5f) * Mathf.PI); // perto do topo, o pixel cobre menos céu
        }
        return soma.normalized;
    }

    /// O que o Rotation do material faz com uma direção da imagem. O sentido é o contrário do Rotation Y do Transform.
    public static Vector3 Girar(Vector3 daImagem, float rotation) => Quaternion.AngleAxis(-rotation, Vector3.up) * daImagem;

    /// Rotation do material que põe o sol no azimute pedido, em graus: 0 é +Z e 90 é +X, como no Transform.
    public static float RotationPara(Vector3 daImagem, float azimute) => Mathf.Repeat(Mathf.Atan2(daImagem.x, daImagem.z) * Mathf.Rad2Deg - azimute, 360f);

    /// Rotação da luz direcional: ela olha para onde a luz vai, e não para o sol.
    public static Quaternion RotacaoDaLuz(Vector3 paraOSol) => Quaternion.LookRotation(-paraOSol);
}
// fim: sol
