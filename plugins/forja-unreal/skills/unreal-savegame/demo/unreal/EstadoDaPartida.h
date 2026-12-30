// trecho: estado
#pragma once
#include "CoreMinimal.h"
#include "Misc/Guid.h"
#include "UObject/SoftObjectPath.h"
#include "EstadoDaPartida.generated.h"

/** Duas cópias da mesma sala, cada uma carregada como um nível, trazem os mesmos identificadores. O lugar em que a sala foi posta separa uma da outra. */
inline FGuid IdNaSala(const FGuid& Id, const FTransform& Sala)
{
    const FVector L = Sala.GetLocation();
    const auto Inteiro = [](double V) { return uint32(FMath::RoundToInt(V)); }; // cm e graus
    return FGuid(Id.A ^ Inteiro(Sala.Rotator().Yaw), Id.B ^ Inteiro(L.X), Id.C ^ Inteiro(L.Y), Id.D ^ Inteiro(L.Z));
}

/** O que o save lembra de um ator. */
USTRUCT()
struct FAtorSalvo
{
    GENERATED_BODY()

    UPROPERTY() int32 Versao = 0;       // a FVersaoDaPartida de quando os campos foram gravados
    UPROPERTY() TArray<uint8> Campos;   // os UPROPERTY(SaveGame) do ator
    UPROPERTY() bool bTemLugar = false;
    UPROPERTY() FTransform Lugar;
    UPROPERTY() bool bSumiu = false;    // foi recolhido, quebrado ou morto
    UPROPERTY() FSoftClassPath Classe;  // só de quem nasceu durante o jogo: ao voltar, é preciso criar de novo
};

USTRUCT()
struct FFaseSalva
{
    GENERATED_BODY()

    UPROPERTY() TMap<FGuid, FAtorSalvo> Atores;
};

/** O estado de todas as fases já visitadas. Vai inteiro para o save. */
USTRUCT()
struct FEstadoDaPartida
{
    GENERATED_BODY()

    UPROPERTY() TMap<FName, FFaseSalva> Fases;

    const FAtorSalvo* Achar(FName Fase, const FGuid& Id) const
    {
        const FFaseSalva* F = Fases.Find(Fase);
        return F ? F->Atores.Find(Id) : nullptr;
    }

    void Guardar(FName Fase, const FGuid& Id, const FAtorSalvo& Ator)
    {
        const FAtorSalvo* Antes = Achar(Fase, Id);
        if (Antes && Antes->bSumiu) { return; } // quem foi recolhido não volta porque alguém tirou outra foto
        Fases.FindOrAdd(Fase).Atores.Add(Id, Ator);
    }

    /** O ator saiu do jogo de vez. Quem estava na fase deixa uma marca, porque o arquivo da fase vai trazê-lo de novo. Quem nasceu no jogo é só esquecido. */
    void Sumiu(FName Fase, const FGuid& Id, bool bNasceuNoJogo)
    {
        FFaseSalva& F = Fases.FindOrAdd(Fase);
        F.Atores.Remove(Id);
        if (!bNasceuNoJogo) { FAtorSalvo Marca; Marca.bSumiu = true; F.Atores.Add(Id, Marca); }
    }

    /** Os atores que a fase não traz sozinha. */
    TArray<FGuid> ParaCriar(FName Fase) const
    {
        TArray<FGuid> Ids;
        if (const FFaseSalva* F = Fases.Find(Fase)) { for (const auto& Par : F->Atores) { if (!Par.Value.Classe.IsNull()) { Ids.Add(Par.Key); } } }
        return Ids;
    }
};

/** Onde o jogador volta ao carregar. */
USTRUCT()
struct FLugarDoJogador
{
    GENERATED_BODY()

    UPROPERTY() FName Fase;
    UPROPERTY() bool bSeguro = false; // falso: vale o Player Start
    UPROPERTY() FTransform Lugar;

    /** No meio de um pulo ou de uma queda, fica o último lugar salvo com o pé no chão. */
    void Anotar(FName FaseAtual, const FTransform& Onde, bool bNoChao)
    {
        if (Fase != FaseAtual) { Fase = FaseAtual; bSeguro = false; }
        if (bNoChao) { Lugar = Onde; bSeguro = true; }
    }
};

enum class EPassoDoDisco : uint8 { Gravar, Lista, Apagar, Comecar, Carregar };

struct FPassoDoDisco
{
    EPassoDoDisco Qual = EPassoDoDisco::Gravar;
    FString Slot;
    FName Fase; // só para Comecar

    bool operator==(const FPassoDoDisco& O) const { return Qual == O.Qual && Slot == O.Slot && Fase == O.Fase; }
};

/** Tudo que mexe no save passa por aqui, um por vez e na ordem do pedido. A engine não garante a ordem de duas gravações assíncronas: a foto velha poderia chegar por último e ficar. */
struct FFilaDoDisco
{
    FPassoDoDisco Agora; // o que está em curso

    /** Pedido igual ao último da espera não entra: quando chegar a vez dele, vai o estado mais novo. */
    void Pedir(EPassoDoDisco Qual, const FString& Slot = FString(), FName Fase = FName())
    {
        FPassoDoDisco P;
        P.Qual = Qual; P.Slot = Slot; P.Fase = Fase;
        if (Espera.IsEmpty() || !(Espera.Last() == P)) { Espera.Add(P); }
    }

    /** Passa o próximo para Agora. Devolve false se há um em curso ou se não falta nenhum. */
    bool Comecar()
    {
        if (bOcupada || Espera.IsEmpty()) { return false; }
        bOcupada = true;
        Agora = Espera[0];
        Espera.RemoveAt(0);
        return true;
    }

    void Terminar(bool bDeuCerto)
    {
        bOcupada = false;
        bFalhou = bFalhou || !bDeuCerto;
        bGravou = bGravou || Agora.Qual == EPassoDoDisco::Gravar || Agora.Qual == EPassoDoDisco::Lista;
    }

    /** Devolve true uma vez, quando a última gravação terminou e não falta nada. Antes disso, fechar o jogo perde alguma coisa. */
    bool Acabou(bool& bTudoCerto)
    {
        if (bOcupada || !Espera.IsEmpty() || !bGravou) { return false; }
        bTudoCerto = !bFalhou;
        bGravou = bFalhou = false;
        return true;
    }

    /** Com um pedido em curso, o próximo só anda depois. */
    bool Ocupada() const { return bOcupada; }

    /** Outra partida está na espera: o que se gravar agora iria para o slot errado. */
    bool VaiTrocar() const { return Espera.ContainsByPredicate([](const FPassoDoDisco& P) { return P.Qual == EPassoDoDisco::Comecar || P.Qual == EPassoDoDisco::Carregar; }); }

private:
    TArray<FPassoDoDisco> Espera;
    bool bOcupada = false, bGravou = false, bFalhou = false;
};
// fim: estado
