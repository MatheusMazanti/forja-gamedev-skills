// trecho: maos
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "RegrasDoPedido.h"
#include "MaosEmRede.generated.h"

class AObjetoDeUso;

/** No corpo do jogador, que é dele: por isso o pedido chega ao servidor. */
UCLASS(ClassGroup = (Rede), meta = (BlueprintSpawnableComponent))
class UMaosEmRede : public UActorComponent
{
    GENERATED_BODY()
public:
    UMaosEmRede();

    /** A tecla de usar chama, na máquina de quem joga. */
    UFUNCTION(BlueprintCallable, Category = "Uso") void Usar();
    /** O que está na frente agora. Serve também para mostrar o aviso na tela. */
    UFUNCTION(BlueprintCallable, Category = "Uso") AObjetoDeUso* NaFrente() const;

private:
    UFUNCTION(Server, Reliable) void ServerUsar(AObjetoDeUso* Objeto);

    FCadencia Ritmo{0.2, 0.}; // um botão martelado não enche a fila de RPC confiável
    FCadencia RitmoNoServidor{0.2, 0.15};
};
// fim: maos
