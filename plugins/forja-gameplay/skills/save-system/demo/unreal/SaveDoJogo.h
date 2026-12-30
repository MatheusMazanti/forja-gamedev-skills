// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Tasks/Task.h"
#include "ArquivoDoSave.h"
#include "SaveDoJogo.generated.h"

class UDadosDoSave;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FAvisoDoSave, const FText&, Mensagem);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FSalvando, bool, bSalvando);

/** Os slots da engine, que sabe onde cada plataforma guarda save. */
struct FSlotsDaEngine : public IDiscoDeSlots
{
    int32 Usuario = 0;
    virtual bool Existe(const FString& Slot) const override;
    virtual bool Ler(const FString& Slot, TArray<uint8>& Bytes) const override;
    virtual bool Gravar(const FString& Slot, const TArray<uint8>& Bytes) override;
    virtual bool Apagar(const FString& Slot) override;
};

/** Nasce com o jogo e atravessa as trocas de fase. Abre o save antes da primeira fase e grava sozinho. */
UCLASS()
class USaveDoJogo : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;
    virtual void Deinitialize() override;

    UFUNCTION(BlueprintPure, Category = "Save") UDadosDoSave* GetDados() const { return Dados; }

    /** Chame depois de mexer nos dados. Pedidos próximos viram uma gravação só. */
    UFUNCTION(BlueprintCallable, Category = "Save") void MarcarAlterado() { bAlterado = true; }

    /** Grava já e espera terminar. Use em "Salvar e sair". Devolve false se o progresso não está no disco. */
    UFUNCTION(BlueprintCallable, Category = "Save") bool GravarAgora();

    /** A corrida acabou, ou o jogador pediu para recomeçar. Devolve false se o save continua no disco. */
    UFUNCTION(BlueprintCallable, Category = "Save") bool Apagar();

    /** O último aviso. A tela que nasce depois do save lê aqui o que perdeu. */
    UFUNCTION(BlueprintPure, Category = "Save") FText GetUltimoAviso() const { return UltimoAviso; }

    UPROPERTY(BlueprintAssignable, Category = "Save") FAvisoDoSave AoAvisar;
    UPROPERTY(BlueprintAssignable, Category = "Save") FSalvando AoSalvar;

private:
    void Abrir();
    void Recomecar();
    bool Passo(float Dt);
    void IrParaOFundo();
    void Terminar(bool bGravou);
    void Avisar(const FText& Mensagem);

    UPROPERTY() TObjectPtr<UDadosDoSave> Dados;
    FSlotsDaEngine Disco;
    TUniquePtr<FArquivoDoSave> Arquivo;
    UE::Tasks::TTask<bool> Tarefa; // a gravação em segundo plano; nunca há duas
    FTSTicker::FDelegateHandle Relogio;
    FText UltimoAviso;
    bool bAlterado = false, bBloqueado = false;
    int32 Espera = 0; // s até o próximo autosave
};
// fim: cabecalho
