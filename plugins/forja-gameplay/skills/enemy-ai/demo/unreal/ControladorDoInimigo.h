// trecho: cabecalho
#pragma once
#include "CoreMinimal.h"
#include "AIController.h"
#include "CerebroDoInimigo.h"
#include "ControladorDoInimigo.generated.h"

class AInimigoPatrulheiro;

/** Liga o cérebro à engine: raio de visão, caminho, giro e golpe. Em rede, só existe no servidor. */
UCLASS()
class AControladorDoInimigo : public AAIController
{
    GENERATED_BODY()
public:
    AControladorDoInimigo() { PrimaryActorTick.bCanEverTick = true; }
    virtual void Tick(float Dt) override;
    void Ferir(const FVector& DeOnde) { Cerebro.Ferir(DeOnde); }
    void Atordoar(float Segundos) { Cerebro.Atordoar(Segundos); }
    void Morrer();
    float Alerta() const { return Cerebro.Alerta(); } // 0 a 1, para o ícone em cima da cabeça

protected:
    virtual void OnPossess(APawn* Corpo) override;
    virtual void OnUnPossess() override;
    /** Quem ele caça, ou nulo se não há ninguém vivo. Com vários jogadores, devolva o mais próximo. */
    virtual APawn* EscolherAlvo() const;

private:
    void Mover(float Dt);
    void Mostrar();
    void Desenhar(const APawn* Alvo) const;

    UPROPERTY() TObjectPtr<AInimigoPatrulheiro> Inimigo;
    FCerebroDoInimigo Cerebro;
    FVector Pedido = FVector::ZeroVector;
    float ProximaVista = 0.f, ProximoPedido = 0.f; // s que faltam
    int32 TrocasVistas = 0;
    bool bPediu = false, bParede = true, bAvisou = false;
};
// fim: cabecalho
