// trecho: bolsa
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Net/Serialization/FastArraySerializer.h"
#include "BolsaEmRede.generated.h"

class AItemEmRede;

USTRUCT(BlueprintType)
struct FItemDaBolsa : public FFastArraySerializerItem
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") FName Tipo;        // a linha da sua Data Table
    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") int32 Quantos = 0;
    UPROPERTY(BlueprintReadOnly, Category = "Bolsa") int32 Casa = 0;    // o lugar na tela: a ordem da lista muda de uma máquina para outra
};

/** A lista que viaja. Só o item que mudou vai pela rede, e só se alguém o marcar: por isso ninguém mexe em Itens fora daqui. */
USTRUCT()
struct FListaDaBolsa : public FFastArraySerializer
{
    GENERATED_BODY()

    /** Devolve o que não coube. */
    int32 Guardar(FName Tipo, int32 Quantos, int32 Pilha, int32 Casas);
    /** Devolve quantos saíram. */
    int32 Tirar(int32 Casa, int32 Quantos);
    void CopiarDe(const FListaDaBolsa& Outra);
    const FItemDaBolsa* Na(int32 Casa) const { return Itens.FindByPredicate([Casa](const FItemDaBolsa& I) { return I.Casa == Casa; }); }
    const TArray<FItemDaBolsa>& Todos() const { return Itens; }

    bool NetDeltaSerialize(FNetDeltaSerializeInfo& Info) { return FFastArraySerializer::FastArrayDeltaSerialize<FItemDaBolsa, FListaDaBolsa>(Itens, Info, *this); }

private:
    void Novo(FName Tipo, int32 Quantos, int32 Casa);

    UPROPERTY() TArray<FItemDaBolsa> Itens;
};

/** Sem isto, a engine não chama NetDeltaSerialize. */
template <>
struct TStructOpsTypeTraits<FListaDaBolsa> : public TStructOpsTypeTraitsBase2<FListaDaBolsa>
{
    enum { WithNetDeltaSerializer = true };
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FAoMudarBolsa);

/** Mora no Player State: sobrevive à morte do corpo, e só o dono recebe a lista. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UBolsaEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UBolsaEmRede();
    virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    /** Só no servidor. Devolve o que não coube. */
    int32 Guardar(FName Tipo, int32 Quantos);
    void CopiarDe(const UBolsaEmRede& Outra);

    /** O botão da tela chama. O servidor confere tudo de novo. */
    UFUNCTION(BlueprintCallable, Category = "Bolsa") void Largar(int32 Casa, int32 Quantos);
    UFUNCTION(BlueprintCallable, Category = "Bolsa") TArray<FItemDaBolsa> Itens() const { return Lista.Todos(); }
    UPROPERTY(BlueprintAssignable, Category = "Bolsa") FAoMudarBolsa AoMudar;

protected:
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") int32 Casas = 12;
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") int32 Pilha = 20;
    UPROPERTY(EditDefaultsOnly, Category = "Bolsa") TSubclassOf<AItemEmRede> NoChao; // o Blueprint do item largado

private:
    UFUNCTION(Server, Reliable) void ServerLargar(int32 Casa, int32 Quantos);
    UFUNCTION() void OnRep_Lista();
    void Mudou();

    UPROPERTY(ReplicatedUsing = OnRep_Lista) FListaDaBolsa Lista;
};
// fim: bolsa
