// trecho: cerebro
using System;
using UnityEngine;

public enum EstadoDoInimigo { Patrulha, Perseguir, Procurar, Aviso, Golpe, Descanso, Atordoado, Morto }

[Serializable]
public sealed class AjusteDoInimigo
{
    public float visao = 12f;        // m
    public float cone = 110f;        // graus, de ponta a ponta
    public float perto = 2.5f;       // m: daqui para dentro ele percebe de qualquer lado
    public float tempoNotar = 0.6f;  // s, e menos quando o jogador está na metade mais próxima
    public float memoria = 3f;       // s sem ver até parar de perseguir
    public float procura = 4f;       // s
    public float alcance = 1.8f;     // m
    public float arco = 120f;        // graus, de ponta a ponta, em que o golpe acerta
    public float aviso = 0.45f, golpe = 0.15f, descanso = 0.9f; // s
    public float andar = 1.5f, correr = 4f; // m/s
    public float pausa = 2f;         // s parado em cada ponto da patrulha
    public float paciencia = 30f;    // s tentando chegar a um ponto antes de desistir dele
}

/// O que a cena conta ao cérebro em cada passo.
public struct Sentidos
{
    public Vector3 posicao, frente;  // do inimigo
    public Vector3 jogador;
    public bool parede;              // há parede entre os olhos e o jogador
    public bool chegou;              // o caminho até Destino acabou
}

/// Decide o que o inimigo faz. Não move nada: diz para onde ir, a que velocidade e para onde olhar.
public sealed class CerebroDoInimigo
{
    readonly AjusteDoInimigo a;
    readonly VezDeAtacar vez;
    readonly Vector3[] rota;
    int ponto;
    float t, semVer, tonto, parado, viagem;
    bool viuAlguem, encarando;
    Vector3 ultimo; // onde viu o jogador pela última vez
    Vector3 posto;  // para onde olhava quando nasceu

    public EstadoDoInimigo Estado { get; private set; } = EstadoDoInimigo.Patrulha;
    public float Alerta { get; private set; }     // 0 a 1: mostre com som ou ícone
    public Vector3 Frente { get; private set; } = Vector3.forward;
    public Vector3 Destino { get; private set; }
    public event Action<EstadoDoInimigo> Mudou;   // troque a animação aqui
    public event Action Acertou;                  // tire a vida do jogador aqui

    public bool Atacando => Estado == EstadoDoInimigo.Aviso || Estado == EstadoDoInimigo.Golpe || Estado == EstadoDoInimigo.Descanso;
    /// true: o corpo fica parado e vira para Frente. false: ele olha para onde anda.
    public bool Encara => encarando || Atacando;
    public float Velocidade => Encara ? 0f : Estado == EstadoDoInimigo.Perseguir ? a.correr : Estado == EstadoDoInimigo.Patrulha || Estado == EstadoDoInimigo.Procurar ? a.andar : 0f;

    /// rota: os pontos da patrulha, com pelo menos um, que é o posto para onde ele volta.
    public CerebroDoInimigo(AjusteDoInimigo ajuste, VezDeAtacar vez, params Vector3[] rota) { a = ajuste; this.vez = vez; this.rota = rota; Destino = rota[0]; }

    public void Morrer() { if (Estado != EstadoDoInimigo.Morto) Mudar(EstadoDoInimigo.Morto); }
    /// Levou dano: conta como ver quem bateu, a qualquer distância. Não interrompe o golpe dele.
    public void Ferir(Vector3 deOnde)
    {
        if (Estado == EstadoDoInimigo.Morto) return;
        ultimo = deOnde; semVer = 0f; viuAlguem = true; Alerta = 1f;
        if (Estado == EstadoDoInimigo.Patrulha || Estado == EstadoDoInimigo.Procurar) Mudar(EstadoDoInimigo.Perseguir);
    }
    public void Atordoar(float segundos) { if (Estado != EstadoDoInimigo.Morto) { tonto = segundos; Mudar(EstadoDoInimigo.Atordoado); } } // interrompe o golpe

    public void Passo(in Sentidos s, float dt)
    {
        if (Estado == EstadoDoInimigo.Morto) return;
        t += dt;
        if (!Atacando) Frente = NoPlano(s.frente); // do aviso ao fim do descanso, a direção fica travada
        if (posto == Vector3.zero) posto = Frente;
        bool ve = Ve(s);
        if (!vez.Renovar(this) && (Estado == EstadoDoInimigo.Aviso || Estado == EstadoDoInimigo.Golpe)) Mudar(EstadoDoInimigo.Perseguir); // ficou parado e a vez foi para outro: volta para a fila
        float d = Vector3.Distance(s.jogador, s.posicao);
        // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
        Alerta = Mathf.Clamp01(Alerta + (ve ? dt / a.tempoNotar * (d < a.visao / 2f ? 1.6f : 1f) : -dt / 2f));
        if (ve) { ultimo = s.jogador; semVer = 0f; viuAlguem = true; } else semVer += dt;
        encarando = false;

        switch (Estado)
        {
            case EstadoDoInimigo.Patrulha:
                if (Alerta >= 1f) Mudar(EstadoDoInimigo.Perseguir); else Patrulhar(s.chegou, dt);
                break;
            case EstadoDoInimigo.Perseguir:
                if (semVer > a.memoria) { Mudar(EstadoDoInimigo.Procurar); break; }
                Destino = ultimo; // onde viu por último, e não onde o jogador está: é o que permite despistar
                if (d > a.alcance || !ve) break;
                encarando = true;
                Vector3 rumo = NoPlano(s.jogador - s.posicao);
                if (rumo != Vector3.zero) Frente = rumo; // vira antes do aviso; daqui até o fim do golpe a direção não muda
                if (vez.Pedir(this, dt)) Mudar(EstadoDoInimigo.Aviso);
                break;
            case EstadoDoInimigo.Procurar:
                Destino = ultimo; // de novo: depois de um atordoamento longo, ele chega aqui sem ter perseguido
                if (Alerta >= 1f && ve) Mudar(EstadoDoInimigo.Perseguir);
                else if (t > a.procura && (s.chegou || t > a.paciencia)) Mudar(EstadoDoInimigo.Patrulha);
                break;
            case EstadoDoInimigo.Aviso: // animação de preparo: o jogador lê e reage
                if (t >= a.aviso) Mudar(EstadoDoInimigo.Golpe);
                break;
            case EstadoDoInimigo.Golpe:
                if (t < a.golpe) break;
                bool pegou = !s.parede && d <= a.alcance * 1.1f && NaFrente(s, a.arco); // distância não basta: rolar para as costas salva
                Mudar(EstadoDoInimigo.Descanso);
                if (pegou) Acertou?.Invoke();
                break;
            case EstadoDoInimigo.Descanso: // janela para o jogador revidar
                if (t >= a.descanso) Mudar(EstadoDoInimigo.Perseguir);
                break;
            case EstadoDoInimigo.Atordoado:
                if (t >= tonto) Mudar(viuAlguem ? EstadoDoInimigo.Perseguir : EstadoDoInimigo.Patrulha);
                break;
        }
    }

    public bool Ve(in Sentidos s)
    {
        float d = Vector3.Distance(s.jogador, s.posicao);
        return !s.parede && d <= a.visao && (d < a.perto || NaFrente(s, a.cone));
    }

    void Patrulhar(bool chegou, float dt)
    {
        Destino = rota[ponto];
        if (chegou) parado += dt; else viagem += dt;
        if (chegou && rota.Length == 1 && parado > 0.3f) { encarando = true; Frente = posto; return; } // guarda: de volta ao posto, vigia o mesmo lado de antes
        if (parado < a.pausa && viagem < a.paciencia) return;
        parado = viagem = 0f;
        ponto = (ponto + 1) % rota.Length;
        Destino = rota[ponto];
    }

    /// Toda troca de estado passa por aqui: sair do ataque, por qualquer motivo, devolve a vez.
    void Mudar(EstadoDoInimigo novo)
    {
        Estado = novo;
        t = parado = viagem = 0f;
        if (!Atacando) vez.Soltar(this);
        Mudou?.Invoke(novo);
    }

    bool NaFrente(in Sentidos s, float graus) => Vector3.Angle(Frente, NoPlano(s.jogador - s.posicao)) <= graus / 2f;
    static Vector3 NoPlano(Vector3 v) => Vector3.ProjectOnPlane(v, Vector3.up).normalized;
}
// fim: cerebro
