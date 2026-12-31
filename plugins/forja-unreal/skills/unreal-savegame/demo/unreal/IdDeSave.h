// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Misc/Guid.h"
#include "IdDeSave.generated.h"

struct FAtorSalvo;

/** Ponha em todo ator que o save precisa lembrar: baú, porta, item, inimigo. No ator, marque os campos com UPROPERTY(SaveGame). */
UCLASS(ClassGroup = (Save), meta = (BlueprintSpawnableComponent))
class UIdDeSave : public UActorComponent
{
    GENERATED_BODY()
public:
    /** Ligue em caixa, veículo e tudo que sai do lugar. */
    UPROPERTY(EditAnywhere, Category = "Save") bool bGuardarLugar = false;

    const FGuid& GetId() const { return IdAqui; }
    bool NasceuNoJogo() const { return bNasceuNoJogo; }
    FAtorSalvo Fotografar() const;
    void Aplicar(const FAtorSalvo& Foto);

    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Motivo) override;
#if WITH_EDITOR
    virtual void PreSave(FObjectPreSaveContext Contexto) override;
#endif

private:
    UPROPERTY(VisibleAnywhere, Category = "Save") FGuid Id; // o que está no arquivo da fase
    FGuid IdAqui;                                           // o que vale no save
    bool bNasceuNoJogo = false;
};
// fim: cabecalho
