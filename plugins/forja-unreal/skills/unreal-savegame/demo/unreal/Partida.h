// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Engine/EngineBaseTypes.h"
#include "TimerManager.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Tasks/Task.h"
#include "EstadoDaPartida.h"
#include "PartidaSalva.h"
#include "Partida.generated.h"

class AActor;
class UIdDeSave;
class UWorld;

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
    virtual void Deinitialize() override;

    // Os quatro entram em uma fila só, e AoTerminar diz quando ela esvaziou.
    UFUNCTION(BlueprintCallable, Category = "Save") void Comecar(const FString& NomeDoSlot, FName PrimeiraFase);
    UFUNCTION(BlueprintCallable, Category = "Save") void Gravar();
    UFUNCTION(BlueprintCallable, Category = "Save") void Carregar(const FString& NomeDoSlot);
    UFUNCTION(BlueprintCallable, Category = "Save") void Apagar(const FString& NomeDoSlot);

    /** Chame no Event BeginPlay do Game Mode de toda fase: recria o que nasceu durante o jogo e põe o jogador no lugar. */
    UFUNCTION(BlueprintCallable, Category = "Save") void ChegarNaFase();

    /** Moedas, missões e o resto do Progresso: leia e escreva direto aqui. */
    UFUNCTION(BlueprintPure, Category = "Save") UPartidaSalva* GetPartida() const { return Atual; }

    /** Do mais novo para o mais velho. O primeiro é o do botão "Continuar". */
    UFUNCTION(BlueprintPure, Category = "Save") TArray<FResumoDoSlot> GetSlots() const { return Lista->Slots; }

    /** Gravou: o save e a lista estão no disco, e não falta nada. Os outros três são aviso para a tela. */
    UPROPERTY(BlueprintAssignable, Category = "Save") FResultadoDaPartida AoTerminar;

    // Para o UIdDeSave.
    bool Entrar(UIdDeSave& Quem);
    void Sair(UIdDeSave& Quem, bool bDestruido);
    FGuid IdDeQuemNasceu(const AActor& Ator);

private:
    void Andar();
    void Escrever(USaveGame* Objeto, const FString& Nome);
    void AoEscrever(const FString& Nome, const int32 Usuario, bool bDeuCerto);
    void AnotarNaLista(const FString& Nome);
    void Abrir(const FString& Nome);
    void Trocar(UPartidaSalva* Nova, const FString& Nome);
    void AoFalharAViagem(UWorld* Mundo, ETravelFailure::Type Motivo, const FString& Texto);
    void IrParaOFundo();
    void Fotografar();
    FAtorSalvo FotoDe(const UIdDeSave& Quem) const;
    void SeguirOChao();
    void Segurar(bool bSegura);
    bool TrocandoDePartida() const;

    UPROPERTY() TObjectPtr<UPartidaSalva> Atual;
    UPROPERTY() TObjectPtr<UPartidaSalva> Anterior; // volta a valer se a fase da nova não abrir
    UPROPERTY() TObjectPtr<UPartidaSalva> NaEspera; // o que o próximo Gravar da fila leva para o disco
    UPROPERTY() TObjectPtr<UListaDeSaves> Lista;
    TMap<FGuid, TWeakObjectPtr<UIdDeSave>> Vivos;
    TMap<FGuid, FTransform> ComChao;      // o último lugar firme de quem nasceu durante o jogo
    TMap<TWeakObjectPtr<const AActor>, FGuid> Recriados; // vale entre criar o ator e o BeginPlay dele
    TSet<FGuid> SemClasse;                // já avisou que não consegue criar
    TWeakObjectPtr<UWorld> MundoVelho;    // o mundo que estava aberto quando outra partida foi carregada
    FFilaDoDisco Fila;
    FTimerHandle Relogio;
    UE::Tasks::TTask<bool> Tarefa; // só com o arquivo da save-system
    FString Slot, SlotAnterior;
    bool bChegando = false;  // o jogador vai para o lugar salvo uma vez, ao carregar; andando de uma fase para outra, vale o Player Start
    bool bSegurando = false; // o corpo está parado, à espera do chão
};
// fim: cabecalho
