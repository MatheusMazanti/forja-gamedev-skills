// trecho: dados
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "DadosDoSave.generated.h"

/** O que o jogo salva: números, textos e identificadores. Nenhum ponteiro para ator ou asset. */
USTRUCT(BlueprintType)
struct FDadosDoJogo
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadWrite, Category = "Save") int32 Moedas = 0;
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Fases;   // identificadores das fases vencidas
    UPROPERTY(BlueprintReadWrite, Category = "Save") TArray<FName> Objetos; // o que já foi aberto ou recolhido

    // Campos de versões antigas. Só a migração mexe neles. Não apague nem mude o nome: é por ele que o valor chega aqui.
    UPROPERTY() int32 Ouro = 0;            // versão 1
    UPROPERTY() bool bPassouFase1 = false; // versões 1 e 2
};

/** O objeto que a engine transforma em bytes. Mudar o nome desta classe esconde os saves antigos: veja "Só na Unreal". */
UCLASS()
class UDadosDoSave : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY(BlueprintReadWrite, Category = "Save") FDadosDoJogo Jogo;
};
// fim: dados
