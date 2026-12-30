// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "EstadoDaPartida.h"
#include "PartidaSalva.h"
#include "Partida.generated.h"

class UIdDeSave;

UENUM(BlueprintType)
enum class EResultadoDoSave : uint8 { Gravou, NaoGravou, NaoAbriu, VersaoMaisNova };

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FResultadoDaPartida, EResultadoDoSave, Resultado);

/** A partida em andamento. Mora no Game Instance: é o único lugar que sobrevive à troca de fase. */
UCLASS()
class UPartida : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    static UPartida* De(const AActor& Ator);
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;

    UFUNCTION(BlueprintCallable, Category = "Save") void Comecar(const FString& NomeDoSlot, FName PrimeiraFase);
    UFUNCTION(BlueprintCallable, Category = "Save") void Gravar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Carregar(const FString& NomeDoSlot);
    /** Abre a fase da partida que já está na memória. Carregar chama sozinho. */
    UFUNCTION(BlueprintCallable, Category = "Save") void Continuar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Apagar(const FString& NomeDoSlot);

    /** Chame no Event BeginPlay do Game Mode de toda fase: recria o que nasceu durante o jogo e põe o jogador no lugar. */
    UFUNCTION(BlueprintCallable, Category = "Save") void ChegarNaFase();

    /** Do mais novo para o mais velho. O primeiro é o do botão "Continuar". */
    UFUNCTION(BlueprintPure, Category = "Save") TArray<FResumoDoSlot> GetSlots() const { return Lista->Slots; }

    UPROPERTY(BlueprintAssignable, Category = "Save") FResultadoDaPartida AoTerminar;

    /** Passa para a partida o estado de todos os atores vivos e do jogador. */
    void Fotografar();
    /** Troca a partida em andamento. O arquivo pode vir de outro lugar: veja "Junto com a save-system". */
    void Usar(UPartidaSalva* Outra) { Atual = Outra; bChegando = true; }

    // Para o UIdDeSave.
    bool Entrar(UIdDeSave& Quem);
    void Sair(UIdDeSave& Quem, bool bDestruido);
    FGuid IdDeQuemNasceu(const AActor& Ator);

private:
    void AoGravar(const FString& NomeDoSlot, const int32 Usuario, bool bDeuCerto);
    void AoCarregar(const FString& NomeDoSlot, const int32 Usuario, USaveGame* Lido);
    bool TrocandoDePartida() const { return MundoVelho.IsValid() && GetWorld() == MundoVelho.Get(); }

    UPROPERTY() TObjectPtr<UPartidaSalva> Atual;
    UPROPERTY() TObjectPtr<UListaDeSaves> Lista;
    TMap<FGuid, TWeakObjectPtr<UIdDeSave>> Vivos;
    TMap<const AActor*, FGuid> Recriados; // só a chave: vale entre criar o ator e o BeginPlay dele
    TWeakObjectPtr<UWorld> MundoVelho;    // o mundo que estava aberto quando outra partida foi carregada
    FFilaDeGravacao Fila;
    FResumoDoSlot EmCurso; // o da gravação que ainda não terminou
    FString Slot;
    bool bChegando = false; // o jogador vai para o lugar salvo uma vez, ao carregar; andando de uma fase para outra, vale o Player Start
};
// fim: cabecalho
