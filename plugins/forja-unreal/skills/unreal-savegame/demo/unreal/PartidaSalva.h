// trecho: salva
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "Misc/DateTime.h"
#include "EstadoDaPartida.h"
#include "VersaoDaPartida.h"
#include "PartidaSalva.generated.h"

/** O que não pertence a nenhum ator: missões, moedas, escolhas. Troque os campos pelos do seu jogo. */
USTRUCT(BlueprintType)
struct FProgresso
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadWrite, Category = "Save") int32 Moedas = 0;
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Missoes; // as que já terminaram

    /** Leva o que foi lido até o jeito de hoje, como o Serialize do baú faz com os campos dele. */
    void Converter(int32 De) { if (De < FVersaoDaPartida::MoedasSoltas) { Moedas *= 10; } }
};

/** Um arquivo de save. */
UCLASS()
class UPartidaSalva : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 Versao = 0;
    UPROPERTY() FLugarDoJogador Jogador;
    UPROPERTY() FEstadoDaPartida Estado;
    UPROPERTY(BlueprintReadWrite, Category = "Save") FProgresso Progresso;
};

/** Uma linha do menu "Continuar". Não abre a partida para saber o que mostrar. */
USTRUCT(BlueprintType)
struct FResumoDoSlot
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Save") FString Slot;
    UPROPERTY(BlueprintReadOnly, Category = "Save") FName Fase;
    UPROPERTY(BlueprintReadOnly, Category = "Save") FDateTime Quando;
};

/** A lista de slots, em um arquivo só dela: nem toda plataforma sabe listar os saves que tem. */
UCLASS()
class UListaDeSaves : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() TArray<FResumoDoSlot> Slots;

    static void Esquecer(TArray<FResumoDoSlot>& Lista, const FString& Slot) { Lista.RemoveAll([&Slot](const FResumoDoSlot& R) { return R.Slot == Slot; }); }

    /** Troca a linha daquele slot e deixa a lista do mais novo para o mais velho. */
    static void Anotar(TArray<FResumoDoSlot>& Lista, const FResumoDoSlot& Novo)
    {
        Esquecer(Lista, Novo.Slot);
        Lista.Add(Novo);
        Lista.Sort([](const FResumoDoSlot& A, const FResumoDoSlot& B) { return A.Quando > B.Quando; });
    }
};
// fim: salva
