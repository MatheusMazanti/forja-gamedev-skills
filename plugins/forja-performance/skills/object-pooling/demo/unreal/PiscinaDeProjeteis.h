// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Emprestimos.h"
#include "ProjetilDePiscina.h"
#include "PiscinaDeProjeteis.generated.h"

/** Uma por Blueprint de projétil, colocada na fase. Chame Pegar no lugar de SpawnActor. */
UCLASS()
class APiscinaDeProjeteis : public AActor
{
    GENERATED_BODY()
public:
    /** Nulo quando a política é Recusar e acabou, ou quando esta máquina não enche a piscina. */
    UFUNCTION(BlueprintCallable, Category = "Piscina") AProjetilDePiscina* Pegar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou);
    void Devolver(AProjetilDePiscina* Item) { if (Uso.Devolver(Item->Vaga())) { Item->Guardar(); } }
    void Prender(const AProjetilDePiscina* Item) { Uso.Prender(Item->Vaga()); }
    void Esquecer(const AProjetilDePiscina* Item) { Uso.Devolver(Item->Vaga()); }
    const FEmprestimos& Emprestimos() const { return Uso; }

    UPROPERTY(EditAnywhere, Category = "Piscina") TSubclassOf<AProjetilDePiscina> Classe;
    UPROPERTY(EditAnywhere, Category = "Piscina") int32 Tamanho = 360; // 600 por segundo que vivem 0,5 s, mais 20%
    UPROPERTY(EditAnywhere, Category = "Piscina") EFaltaNaPiscina QuandoFalta = EFaltaNaPiscina::ReciclarMaisAntigo;
    /** Em rede, para arma rápida: cada máquina enche a sua e desenha o tiro. O projétil fica sem Replicates e com Dano em 0. */
    UPROPERTY(EditAnywhere, Category = "Piscina") bool bSoDesenho = false;

protected:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;

private:
    void Criar(int32 Vaga);

    UPROPERTY() TArray<TObjectPtr<AProjetilDePiscina>> Itens; // um por vaga
    FEmprestimos Uso;
    bool bCheia = false;
};
// fim: cabecalho
