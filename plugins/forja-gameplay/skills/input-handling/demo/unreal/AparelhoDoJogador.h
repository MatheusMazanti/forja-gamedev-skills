// trecho: aparelho
#pragma once
#include "CoreMinimal.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "Subsystems/LocalPlayerSubsystem.h"
#include "AparelhoDoJogador.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FAparelhoMudou);

/** Um por jogador local, criado pela engine. Diz que botões desenhar e avisa quando é hora de pausar sozinho. */
UCLASS()
class UAparelhoDoJogador : public ULocalPlayerSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;
    virtual void Deinitialize() override;

    UPROPERTY(BlueprintAssignable, Category = "Aparelho") FAparelhoMudou AoMudar;  // refaça os rótulos com Familia
    UPROPERTY(BlueprintAssignable, Category = "Aparelho") FAparelhoMudou AoSumir;  // abra o menu: o controle em uso caiu, ou o jogo perdeu o foco
    UPROPERTY(BlueprintReadOnly, Category = "Aparelho") FName Familia;             // teclado, xbox, ps, nintendo ou toque

private:
    UFUNCTION() void AoTrocar(const FPlatformUserId Quem, const FInputDeviceId Qual);
    void AoLigarOuDesligar(EInputDeviceConnectionState Estado, FPlatformUserId Quem, FInputDeviceId Qual);
    void AoMudarOFoco(const bool bAtivo);
};
// fim: aparelho
