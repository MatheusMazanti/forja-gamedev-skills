// trecho: personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "PersonagemDaPartida.generated.h"

class UArmaEmRede;
class UDamageType;
class UMaosEmRede;
class UVidaEmRede;

/** Se o projeto já tem o APersonagemEmRede de unreal-character-input, troque ACharacter por ele aqui e no construtor. */
UCLASS()
class APersonagemDaPartida : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemDaPartida();
    virtual void FellOutOfWorld(const UDamageType& Tipo) override;

protected:
    virtual void BeginPlay() override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UVidaEmRede> Vida;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UArmaEmRede> Arma;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Rede") TObjectPtr<UMaosEmRede> Maos;

private:
    UFUNCTION() void AoMudarVida(float Agora, float Antes);
    void Cair();
};
// fim: personagem
