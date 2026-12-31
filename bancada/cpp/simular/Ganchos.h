#pragma once
// Primeira parte do motor de mentira: entra antes do código da skill.
// As assinaturas de ../Assinaturas compilam e não fazem nada. Aqui, as que são template ganham um corpo que funciona, sem mudar nenhuma delas.
// O "requires true" é o que faz esta versão valer: entre dois templates iguais, o C++ escolhe o que tem uma restrição.
#include "UObject.h"
#include "Async/Async.h"
#include "Delegates/Delegate.h"
#include "Tasks/Task.h"

// ---------- Quem ouve um evento
template <class... P> struct TOuvintes
{
    struct FOuvinte { const void* Quem; std::function<void(P...)> Chamar; };
    std::vector<FOuvinte> Lista;
    template <class U> void Ligar(U* Quem, void (U::*Funcao)(P...)) { Lista.push_back({Quem, [=](P... p) { (Quem->*Funcao)(p...); }}); }
    void Soltar(const void* Quem) { std::erase_if(Lista, [=](const FOuvinte& O) { return O.Quem == Quem; }); }
    void Avisar(P... p) const { for (const FOuvinte& O : std::vector(Lista)) { O.Chamar(p...); } } // em uma cópia: quem ouve pode soltar outro
};

template <class... P> requires true class TMulticastDelegate<void(P...)>
{
public:
    template <class U> void AddUObject(U* Quem, void (U::*Funcao)(P...)) { Ouvintes.Ligar(Quem, Funcao); }
    void RemoveAll(const void* Quem) { Ouvintes.Soltar(Quem); }
    TOuvintes<P...> Ouvintes;
};

template <class... P> requires true class FForjaDelegado<P...> // o que o Blueprint ouve
{
public:
    template <class U> void Forja_Ligar(U* Quem, void (U::*Funcao)(P...)) { Ouvintes.Ligar(Quem, Funcao); }
    void Broadcast(P... p) const { Ouvintes.Avisar(p...); }
    TOuvintes<P...> Ouvintes;
};

template <class R, class... P> requires true class TDelegate<R(P...)>
{
public:
    template <class U> void BindUObject(U* Quem, R (U::*Funcao)(P...)) { Chamar = [=](P... p) { return (Quem->*Funcao)(p...); }; }
    std::function<R(P...)> Chamar;
};

// ---------- As outras threads
// Um trabalho só anda quando a simulação manda. A ordem ruim, que na engine aparece uma vez em mil, aqui acontece sempre.
struct FTrabalho
{
    std::function<void()> Fazer;
    bool bFeito = false;
    void Terminar() { if (!bFeito) { bFeito = true; Fazer(); } }
};
std::shared_ptr<FTrabalho> PorNaEspera(std::function<void()> Fazer);
std::shared_ptr<FTrabalho> PorNoDisco(std::function<void()> Gravar); // conta quantas gravações estão abertas ao mesmo tempo

template <class F> requires true void Async(EAsyncExecution Onde, F&& Fazer) { PorNaEspera(Fazer); } // volta para a thread do jogo em outro quadro

namespace UE::Tasks
{
    template <class R> requires true class TTask<R>
    {
    public:
        bool IsValid() const { return Trabalho != nullptr; }
        bool Wait() const { Trabalho->Terminar(); return true; }
        std::shared_ptr<FTrabalho> Trabalho;
    };
    template <class F> requires true auto Launch(const TCHAR* Nome, F&& Fazer)
    {
        TTask<decltype(Fazer())> Tarefa;
        Tarefa.Trabalho = PorNoDisco([Fazer]() { Fazer(); });
        return Tarefa;
    }
}

// ---------- O que a engine devolve
// Nas assinaturas, estes templates devolvem nada. O corpo de cada um está no Motor.h.
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "TimerManager.h"
#include "UObject/SoftObjectPath.h"
class UPartida;
class UWorldPartitionSubsystem;
template <> UPartida* UGameInstance::GetSubsystem() const;
template <> UWorldPartitionSubsystem* UWorld::GetSubsystem() const;
template <> AActor* UWorld::SpawnActorDeferred(UClass*, const FTransform&, AActor*, APawn*, ESpawnActorCollisionHandlingMethod);
template <> UGameInstance* AActor::GetGameInstance() const;
template <> UClass* FSoftClassPath::TryLoadClass<AActor>() const;
template <> void FTimerManager::SetTimer(FTimerHandle&, UPartida*, void (UPartida::*)(), float, bool, float);

// No editor, o GUID do ator existe. No jogo empacotado, não: a assinatura liga WITH_EDITOR, e aqui dá para desligar.
#ifdef JOGO_EMPACOTADO
#undef WITH_EDITOR
#define WITH_EDITOR 0
#endif
