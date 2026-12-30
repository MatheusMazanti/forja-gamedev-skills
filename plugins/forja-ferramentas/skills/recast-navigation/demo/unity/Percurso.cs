// trecho: percurso
using System;
using UnityEngine;

public enum Situacao { Calculando, Andando, Chegou, SemAcesso, SemCaminho, Travou }

/// O que se lê do NavMeshAgent em um quadro.
public struct Leitura
{
    public Vector3 posicao, alvo;
    public float resta;                          // remainingDistance: metros que faltam pelo caminho
    public bool pendente, parcial, semCaminho;
}

/// Decide quando pedir outro caminho e diz se o agente chegou, travou ou não tem como chegar.
[Serializable]
public sealed class Percurso
{
    public float raio = 0.5f;           // m, o do agente
    public float chegada = 0.6f;        // m que ainda podem faltar
    public float folga = 0.3f;          // m a mais para voltar a andar: sem ela, ele treme na borda da chegada
    public float intervalo = 0.25f;     // s entre dois caminhos
    public float semAcesso = 1f;        // s entre dois caminhos quando não há como chegar: essa busca percorre o mapa inteiro
    public float alvoAndou = 0.5f;      // m que o alvo anda até valer um caminho novo
    public float paciencia = 1f;        // s sem sair do lugar até contar como travado
    public int grupo = 10;              // quantos vão para o mesmo alvo

    public Situacao Agora { get; private set; }
    /// Raio do círculo que o grupo parado ocupa em volta do alvo, com 30% de chão vazio: 4,2 m para 50 agentes.
    public float EmVolta => Mathf.Max(chegada, raio * Mathf.Sqrt(grupo / 0.7f));

    Vector3 pedido, ancora;
    float relogio, desdePedido, parado, parouCom;
    bool pediu, esperando;

    /// Espalha os pedidos no tempo: cem agentes criados juntos não calculam no mesmo quadro.
    public void Comecar(int indice)
    {
        relogio = (float)(indice * 0.618034 % 1.0) * intervalo;
        parado = 0f;
        pediu = esperando = false;
        Agora = Situacao.Calculando;
    }

    /// Chame uma vez por quadro. Devolve true quando é hora de SetDestination(l.alvo).
    public bool Passo(in Leitura l, float dt)
    {
        Agora = Avaliar(l, dt);
        desdePedido += dt;
        relogio += dt;
        if (relogio < intervalo) return false;
        relogio %= intervalo;
        if (l.pendente || !Precisa(l)) return false; // pedir de novo no meio da conta a recomeça, e o caminho nunca sai
        if (!pediu) ancora = l.posicao;
        if (!pediu || Mudou(l)) parouCom = chegada; // alvo em outro lugar: quem estava na fila tenta chegar mais perto
        pedido = l.alvo;
        desdePedido = 0f;
        return pediu = esperando = true;
    }

    bool Precisa(in Leitura l)
    {
        if (!pediu) return true;
        if (l.parcial || l.semCaminho || Agora == Situacao.Travou) return desdePedido >= semAcesso;
        return Mudou(l) || (Agora == Situacao.Chegou && Saiu(l)); // o alvo andou, ou empurraram quem já tinha chegado
    }

    Situacao Avaliar(in Leitura l, float dt)
    {
        if (!pediu) return Situacao.Calculando;
        if (l.pendente) return Agora;            // durante a conta, resta vale 0 ou é do caminho velho
        bool resposta = esperando, estava = Agora == Situacao.Chegou || Agora == Situacao.SemAcesso;
        esperando = false;
        if (l.semCaminho && (resposta || !estava)) return Situacao.SemCaminho;
        if (l.resta > (estava ? parouCom + folga : chegada))
        {
            if (Saiu(l)) { ancora = l.posicao; parado = 0f; return Situacao.Andando; }
            parado += dt;
            if (parado < paciencia) return Agora == Situacao.Travou ? Situacao.Travou : Situacao.Andando;
            if (l.resta > EmVolta) return Situacao.Travou;
            parouCom = l.resta;                  // parou na fila de quem já chegou: vale como chegada
        }
        if (!estava || resposta) ancora = l.posicao;
        parado = 0f;
        return l.parcial ? Situacao.SemAcesso : Situacao.Chegou;
    }

    bool Mudou(in Leitura l) => Vector3.Distance(l.alvo, pedido) > alvoAndou;
    bool Saiu(in Leitura l) => Vector3.ProjectOnPlane(l.posicao - ancora, Vector3.up).magnitude > raio;
}
// fim: percurso
