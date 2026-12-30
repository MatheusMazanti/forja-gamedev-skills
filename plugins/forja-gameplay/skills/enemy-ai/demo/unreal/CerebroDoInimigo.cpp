// trecho: corpo
#include "CerebroDoInimigo.h"

void FCerebroDoInimigo::Comecar(const FAjusteDoInimigo& InAjuste, FVezDeAtacar& InVez, const TArray<FVector>& InRota)
{
    Sair();
    *this = FCerebroDoInimigo();
    A = InAjuste;
    Vez = &InVez;
    Rota = InRota;
    Alvo = Rota[0];
}

void FCerebroDoInimigo::Ferir(const FVector& DeOnde)
{
    if (E == EEstadoDoInimigo::Morto) { return; }
    Ultimo = DeOnde; SemVer = 0.f; bViuAlguem = true; Medidor = 1.f;
    if (E == EEstadoDoInimigo::Patrulha || E == EEstadoDoInimigo::Procurar) { Mudar(EEstadoDoInimigo::Perseguir); }
}

void FCerebroDoInimigo::Atordoar(float Segundos)
{
    if (E != EEstadoDoInimigo::Morto) { Tonto = Segundos; Mudar(EEstadoDoInimigo::Atordoado); }
}

void FCerebroDoInimigo::Passo(const FSentidosDoInimigo& S, float Dt)
{
    bAcertou = false;
    if (!Vez || E == EEstadoDoInimigo::Morto) { return; }
    T += Dt;
    if (!Atacando()) { Olhar = S.Frente.GetSafeNormal2D(); } // do aviso ao fim do descanso, a direção fica travada
    if (Posto.IsZero()) { Posto = Olhar; }
    const bool bVe = Ve(S);
    if (!Vez->Renovar(this) && (E == EEstadoDoInimigo::Aviso || E == EEstadoDoInimigo::Golpe)) { Mudar(EEstadoDoInimigo::Perseguir); } // ficou parado e a vez foi para outro: volta para a fila
    const double D = FVector::Dist(S.Jogador, S.Posicao);
    // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
    Medidor = FMath::Clamp(Medidor + (bVe ? Dt / A.TempoNotar * (D < A.Visao / 2.f ? 1.6f : 1.f) : -Dt / 2.f), 0.f, 1.f);
    if (bVe) { Ultimo = S.Jogador; SemVer = 0.f; bViuAlguem = true; } else { SemVer += Dt; }
    bEncarando = false;

    switch (E)
    {
    case EEstadoDoInimigo::Patrulha:
        if (Medidor >= 1.f) { Mudar(EEstadoDoInimigo::Perseguir); } else { Patrulhar(S.bChegou, Dt); }
        break;
    case EEstadoDoInimigo::Perseguir:
        if (SemVer > A.Memoria) { Mudar(EEstadoDoInimigo::Procurar); break; }
        Alvo = Ultimo; // onde viu por último, e não onde o jogador está: é o que permite despistar
        if (D > A.Alcance || !bVe) { break; }
        bEncarando = true;
        if (const FVector Rumo = (S.Jogador - S.Posicao).GetSafeNormal2D(); !Rumo.IsZero()) { Olhar = Rumo; } // vira antes do aviso; daqui até o fim do golpe a direção não muda
        if (Vez->Pedir(this, Dt)) { Mudar(EEstadoDoInimigo::Aviso); }
        break;
    case EEstadoDoInimigo::Procurar:
        Alvo = Ultimo; // de novo: depois de um atordoamento longo, ele chega aqui sem ter perseguido
        if (Medidor >= 1.f && bVe) { Mudar(EEstadoDoInimigo::Perseguir); }
        else if (T > A.Procura && (S.bChegou || T > A.Paciencia)) { Mudar(EEstadoDoInimigo::Patrulha); }
        break;
    case EEstadoDoInimigo::Aviso: // animação de preparo: o jogador lê e reage
        if (T >= A.Aviso) { Mudar(EEstadoDoInimigo::Golpe); }
        break;
    case EEstadoDoInimigo::Golpe:
        if (T < A.Golpe) { break; }
        bAcertou = !S.bParede && D <= A.Alcance * 1.1f && NaFrente(S, A.Arco); // distância não basta: rolar para as costas salva
        Mudar(EEstadoDoInimigo::Descanso);
        break;
    case EEstadoDoInimigo::Descanso: // janela para o jogador revidar
        if (T >= A.Descanso) { Mudar(EEstadoDoInimigo::Perseguir); }
        break;
    case EEstadoDoInimigo::Atordoado:
        if (T >= Tonto) { Mudar(bViuAlguem ? EEstadoDoInimigo::Perseguir : EEstadoDoInimigo::Patrulha); }
        break;
    case EEstadoDoInimigo::Morto:
        break;
    }
}

void FCerebroDoInimigo::Patrulhar(bool bChegou, float Dt)
{
    Alvo = Rota[Ponto];
    (bChegou ? Parado : Viagem) += Dt;
    if (bChegou && Rota.Num() == 1 && Parado > 0.3f) { bEncarando = true; Olhar = Posto; return; } // guarda: de volta ao posto, vigia o mesmo lado de antes
    if (Parado < A.Pausa && Viagem < A.Paciencia) { return; }
    Parado = Viagem = 0.f;
    Ponto = (Ponto + 1) % Rota.Num();
    Alvo = Rota[Ponto];
}

/** Toda troca de estado passa por aqui: sair do ataque, por qualquer motivo, devolve a vez. */
void FCerebroDoInimigo::Mudar(EEstadoDoInimigo Novo)
{
    E = Novo;
    NumTrocas++;
    T = Parado = Viagem = 0.f;
    if (!Atacando()) { Sair(); }
}

float FCerebroDoInimigo::Velocidade() const
{
    if (Encara()) { return 0.f; }
    if (E == EEstadoDoInimigo::Perseguir) { return A.Correr; }
    return E == EEstadoDoInimigo::Patrulha || E == EEstadoDoInimigo::Procurar ? A.Andar : 0.f;
}

bool FCerebroDoInimigo::Ve(const FSentidosDoInimigo& S) const
{
    const double D = FVector::Dist(S.Jogador, S.Posicao);
    return !S.bParede && D <= A.Visao && (D < A.Perto || NaFrente(S, A.Cone));
}

bool FCerebroDoInimigo::NaFrente(const FSentidosDoInimigo& S, float Graus) const
{
    const FVector Rumo = (S.Jogador - S.Posicao).GetSafeNormal2D();
    return Rumo.IsZero() || FVector::DotProduct(Olhar, Rumo) >= FMath::Cos(FMath::DegreesToRadians(Graus / 2.f));
}
// fim: corpo
