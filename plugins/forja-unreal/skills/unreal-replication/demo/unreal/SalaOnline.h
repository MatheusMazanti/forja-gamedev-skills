// trecho: sala
#pragma once
#include "CoreMinimal.h"
#include "Engine/Engine.h"
#include "Interfaces/OnlineSessionInterface.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Templates/Function.h"
#include "SalaOnline.generated.h"

USTRUCT(BlueprintType)
struct FSalaAchada
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Sala") FString Dono;
    UPROPERTY(BlueprintReadOnly, Category = "Sala") int32 VagasLivres = 0;
    UPROPERTY(BlueprintReadOnly, Category = "Sala") int32 Ping = -1; // ms. -1 em lobby: o Steam só sabe depois de entrar
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAoAcharSalas, const TArray<FSalaAchada>&, Salas);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAoFalharSala, const FString&, Motivo);

/** Abrir, procurar, entrar e sair, pelo Online Subsystem. Vive no Game Instance: atravessa a troca de fase e a queda da conexão. */
UCLASS()
class USalaOnline : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Collection) override;
    virtual void Deinitialize() override;

    UFUNCTION(BlueprintCallable, Category = "Sala") void Abrir(FName Fase, int32 Vagas = 4, bool bRedeLocal = false);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Procurar(bool bRedeLocal = false);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Entrar(int32 Qual);
    UFUNCTION(BlueprintCallable, Category = "Sala") void Sair();

    UPROPERTY(BlueprintAssignable, Category = "Sala") FAoAcharSalas AoAchar;
    UPROPERTY(BlueprintAssignable, Category = "Sala") FAoFalharSala AoFalhar;
    /** O menu lê ao abrir: quem caiu da partida chega nele depois do evento. */
    UPROPERTY(BlueprintReadWrite, Category = "Sala") FString UltimoMotivo;

private:
    void SemSalaVelha(TFunction<void()> Fazer);
    void EntrarEm(FOnlineSessionSearchResult Sala);
    void Falhar(const FString& Motivo);

    void AoCriar(FName Nome, bool bDeuCerto);
    void AoDestruir(FName Nome, bool bDeuCerto);
    void AoTerminarBusca(bool bDeuCerto);
    void AoEntrar(FName Nome, EOnJoinSessionCompleteResult::Type Resultado);
    void AoAceitarConvite(const bool bDeuCerto, const int32 Jogador, FUniqueNetIdPtr Quem, const FOnlineSessionSearchResult& Sala);
    void AoCair(UWorld* Mundo, UNetDriver* Rede, ENetworkFailure::Type Tipo, const FString& Detalhe);

    IOnlineSessionPtr Sessoes;
    TSharedPtr<FOnlineSessionSearch> Busca;
    TFunction<void()> Depois; // o que fazer quando a sala velha terminar de fechar
    FName FaseDaSala;
};
// fim: sala
