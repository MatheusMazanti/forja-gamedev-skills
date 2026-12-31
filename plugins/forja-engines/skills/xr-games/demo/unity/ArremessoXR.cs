// trecho: arremesso
using System.Collections.Generic;
using UnityEngine;

/// A velocidade do que a mão larga. Guarde a pose do objeto no espaço do XR Origin: teleporte e giro não entram na conta.
public sealed class ArremessoXR
{
    struct Amostra { public double t; public Vector3 p; public Quaternion q; }

    readonly float memoria, janela; // s de amostras guardadas, e s do trecho em que a velocidade é medida
    readonly List<Amostra> amostras = new List<Amostra>();

    public ArremessoXR(float memoria = 0.12f, float janela = 0.04f) { this.memoria = memoria; this.janela = janela; }

    public void Esquecer() => amostras.Clear();

    /// Uma vez por quadro, com o objeto na mão. t em segundos.
    public void Guardar(double t, Vector3 p, Quaternion q)
    {
        amostras.Add(new Amostra { t = t, p = p, q = q });
        while (t - amostras[0].t > memoria) amostras.RemoveAt(0);
    }

    /// O trecho mais rápido da memória: quando o dedo abre, a mão já está freando. Em m/s e rad/s.
    public void Soltar(out Vector3 velocidade, out Vector3 giro)
    {
        velocidade = giro = Vector3.zero;
        for (int i = 0; i < amostras.Count; i++)
        {
            int j = i + 1;
            while (j < amostras.Count && amostras[j].t - amostras[i].t < janela - 1e-6) j++;
            if (j >= amostras.Count) return;
            float dt = (float)(amostras[j].t - amostras[i].t);
            Vector3 v = (amostras[j].p - amostras[i].p) / dt;
            if (v.magnitude < velocidade.magnitude) continue;
            velocidade = v;
            giro = GiroEntre(amostras[i].q, amostras[j].q, dt);
        }
    }

    static Vector3 GiroEntre(Quaternion a, Quaternion b, float dt)
    {
        Quaternion d = b * Quaternion.Inverse(a);
        var eixo = new Vector3(d.x, d.y, d.z);
        float s = eixo.magnitude;
        if (s < 1e-5f) return Vector3.zero;
        return eixo * ((d.w < 0f ? -1f : 1f) * 2f * Mathf.Atan2(s, Mathf.Abs(d.w)) / s / dt); // q e -q são a mesma rotação: vá pelo lado curto
    }
}
// fim: arremesso
