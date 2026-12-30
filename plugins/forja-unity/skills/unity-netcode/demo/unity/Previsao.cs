// trecho: previsao
using System;
using System.Collections.Generic;
using UnityEngine;

/// O jogador local, no cliente: anda na hora, guarda os comandos sem confirmação e os refaz quando o estado oficial chega.
public sealed class Previsao
{
    public const int Reenvio = 25;          // comandos repetidos em cada pacote: 0,5 s
    const float Teleporte = 3f;             // m: correção maior que isto não desliza, pula

    readonly List<(sbyte x, sbyte z)> pendentes = new List<(sbyte x, sbyte z)>(Reenvio);
    int ultimo, visto;
    Vector3 anterior, erro;

    public Estado Atual { get; private set; }
    public bool SemResposta => pendentes.Count >= Reenvio;

    public Previsao(Estado inicial) { Atual = inicial; anterior = inicial.posicao; }

    /// Um passo com a entrada de agora. Devolve false, e não anda, depois de 0,5 s sem resposta do servidor.
    public bool Andar(Vector2 entrada, Func<Vector3, Vector3, Vector3> mover)
    {
        anterior = Atual.posicao;
        if (SemResposta) return false;      // andar às cegas acabaria em um puxão de muitos metros
        entrada = Vector2.ClampMagnitude(entrada, 1f);
        var c = (x: (sbyte)Mathf.RoundToInt(entrada.x * 127f), z: (sbyte)Mathf.RoundToInt(entrada.y * 127f));
        ultimo++;
        pendentes.Add(c);
        Atual = Movimento.Andar(Atual, c.x, c.z, mover); // com os mesmos bytes que o servidor vai receber
        return true;
    }

    /// Todos os comandos sem confirmação, em pares x e z, e o número do último. Um pacote perdido não vira buraco.
    public (int numero, sbyte[] eixos) Pacote()
    {
        var eixos = new sbyte[pendentes.Count * 2];
        for (int i = 0; i < pendentes.Count; i++) { eixos[2 * i] = pendentes[i].x; eixos[2 * i + 1] = pendentes[i].z; }
        return (ultimo, eixos);
    }

    /// Parte do estado oficial e refaz o que o servidor ainda não viu.
    public void Receber(int confirmado, Estado oficial, Func<Vector3, Vector3, Vector3> mover)
    {
        if (confirmado < visto) return;     // pacote velho, fora de ordem
        visto = confirmado;
        pendentes.RemoveRange(0, Mathf.Clamp(pendentes.Count - (ultimo - confirmado), 0, pendentes.Count));
        Vector3 antes = Atual.posicao;
        foreach (var c in pendentes) oficial = Movimento.Andar(oficial, c.x, c.z, mover);
        Atual = oficial;
        Vector3 mudou = Atual.posicao - antes;
        anterior += mudou;
        erro -= mudou;                      // a malha fica onde estava e desliza até o lugar certo
        if (erro.magnitude > Teleporte) erro = Vector3.zero;
    }

    /// Onde desenhar a malha. fracao: de 0 a 1, quanto do passo atual já passou.
    public Vector3 Mostrar(float fracao, float dt)
    {
        erro *= Mathf.Exp(-12f * dt);       // 95% da correção some em 0,25 s, em qualquer FPS
        return Vector3.Lerp(anterior, Atual.posicao, fracao) + erro;
    }
}
// fim: previsao
