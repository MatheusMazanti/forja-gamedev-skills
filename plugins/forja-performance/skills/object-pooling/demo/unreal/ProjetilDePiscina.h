// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ProjetilDePiscina.generated.h"

class APiscinaDeProjeteis;
class UNiagaraSystem;
class UProjectileMovementComponent;
class USphereComponent;

/** Tudo o que faz um projétil estar no ar ou guardado. Em rede, é só isto que viaja. */
USTRUCT()
struct FVooDoProjetil
{
    GENERATED_BODY()
    UPROPERTY() FVector Onde = FVector::ZeroVector;
    UPROPERTY() FRotator Giro = FRotator::ZeroRotator;
    UPROPERTY() int32 Vez = 0; // muda a cada tiro: dois tiros iguais em seguida ainda avisam o cliente
    UPROPERTY() bool bNoAr = false;
};

/** Projétil que volta para a piscina em vez de ser destruído. */
UCLASS()
class AProjetilDePiscina : public AActor
{
    GENERATED_BODY()
public:
    AProjetilDePiscina();
    virtual void Tick(float Dt) override;
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** No lugar de Destroy. */
    UFUNCTION(BlueprintCallable, Category = "Piscina") void Devolver();

    void Preparar(APiscinaDeProjeteis* InDona, int32 InVaga) { Dona = InDona; MinhaVaga = InVaga; }
    void Acordar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou);
    void Guardar();
    int32 Vaga() const { return MinhaVaga; }

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;
    /** A cada tiro, com o projétil já no lugar. Zere aqui o que o Blueprint guarda: cor, alvo, trilha, som. */
    UFUNCTION(BlueprintImplementableEvent, Category = "Piscina") void AoNascer();
    UFUNCTION(BlueprintImplementableEvent, Category = "Piscina") void AoGuardar();

    UPROPERTY(VisibleAnywhere, Category = "Projetil") TObjectPtr<USphereComponent> Esfera;
    UPROPERTY(VisibleAnywhere, Category = "Projetil") TObjectPtr<UProjectileMovementComponent> Movimento;
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Velocidade = 2000.f; // cm/s
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Vida = 0.5f;         // s
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") float Dano = 10.f;
    UPROPERTY(EditDefaultsOnly, Category = "Projetil") TObjectPtr<UNiagaraSystem> Impacto;

private:
    UFUNCTION() void AoBater(UPrimitiveComponent* Meu, AActor* Outro, UPrimitiveComponent* CorpoDoOutro, FVector Impulso, const FHitResult& Batida);
    UFUNCTION() void OnRep_Voo();

    UPROPERTY(ReplicatedUsing = OnRep_Voo) FVooDoProjetil Voo; // só viaja com Replicates no Blueprint ligado
    TWeakObjectPtr<APiscinaDeProjeteis> Dona;
    int32 MinhaVaga = INDEX_NONE;
    float Resta = 0.f;
};
// fim: cabecalho
