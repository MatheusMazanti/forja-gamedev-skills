// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "CerebroDoInimigo.h"
#include "InimigoPatrulheiro.generated.h"

/** O corpo do inimigo: ajustes, vida e o que a animação precisa saber. Quem decide é o ControladorDoInimigo. */
UCLASS()
class AInimigoPatrulheiro : public ACharacter
{
    GENERATED_BODY()
public:
    AInimigoPatrulheiro();
    virtual float TakeDamage(float Quanto, FDamageEvent const& Evento, AController* Autor, AActor* Causador) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
    void Mostrar(EEstadoDoInimigo Novo);

    UPROPERTY(EditAnywhere, Category = "Inimigo") FAjusteDoInimigo Ajuste;
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Vida = 100.f;
    UPROPERTY(EditAnywhere, Category = "Inimigo") float Dano = 10.f;
    UPROPERTY(EditAnywhere, Category = "Inimigo") FName Grupo = TEXT("Todos"); // quem tem o mesmo nome divide a vez de atacar
    UPROPERTY(EditAnywhere, Category = "Inimigo") int32 AtacamJuntos = 2;
    UPROPERTY(EditAnywhere, Category = "Inimigo") bool bDesenhar = false;      // cone, arco e linha de visão, com o jogo rodando
    /** Target Points da fase. Vazio: fica de guarda onde nasceu, e volta para lá. */
    UPROPERTY(EditInstanceOnly, Category = "Inimigo") TArray<TObjectPtr<AActor>> Patrulha;

    /** Para o Animation Blueprint. */
    UPROPERTY(BlueprintReadOnly, ReplicatedUsing = OnRep_Estado, Category = "Inimigo") EEstadoDoInimigo Estado = EEstadoDoInimigo::Patrulha;

protected:
    /** Montage, som e luz do aviso, em Blueprint. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Inimigo") void AoMudarEstado(EEstadoDoInimigo Novo);

private:
    UFUNCTION() void OnRep_Estado();
};
// fim: cabecalho
