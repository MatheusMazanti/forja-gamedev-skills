// trecho: dois-ossos
using UnityEngine;

/// IK de dois ossos em 3D (perna ou braço): onde ficam a junta do meio e a ponta.
public static class DoisOssos
{
    /// dica: um ponto na frente do joelho. a, b: comprimento da coxa e da canela, em metros.
    public static (Vector3 meio, Vector3 ponta) Resolver(Vector3 raiz, Vector3 alvo, Vector3 dica, float a, float b)
    {
        Vector3 reta = alvo - raiz, eixo = reta.normalized;
        // Nunca estica 100%: com a perna quase reta, 1 mm no pé gira o joelho mais de 5 graus, e ele estala.
        float d = Mathf.Clamp(reta.magnitude, Mathf.Abs(a - b) + 1e-4f, (a + b) * 0.9995f);
        Vector3 lado = Vector3.ProjectOnPlane(dica - raiz, eixo).normalized;
        float cos = Mathf.Clamp((a * a + d * d - b * b) / (2f * a * d), -1f, 1f);
        return (raiz + a * (cos * eixo + Mathf.Sqrt(1f - cos * cos) * lado), raiz + d * eixo);
    }
}
// fim: dois-ossos
