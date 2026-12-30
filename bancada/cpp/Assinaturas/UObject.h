#pragma once
// Objeto, ator, componente e mundo: só assinaturas. Um método daqui não faz nada; o que se testa é a lógica.
#include "CoreMinimal.h"
class UClass; class UWorld; class AActor; class AController; class APawn; class APlayerController; class UGameInstance; class AGameModeBase; class AGameStateBase; class UActorComponent; class USceneComponent; class UPrimitiveComponent; class UInputComponent; class FObjectPreSave; class FTimerManager;

class UObjectBase { public: virtual ~UObjectBase() = default; };
class FObjectInitializer;
class UObject : public UObjectBase // doc: Runtime/CoreUObject/UObject + Runtime/CoreUObject/UObjectBase + Runtime/CoreUObject/UObjectBaseUtility + guia:multiplayer-programming-quick-start-for-unreal-engine
{
public:
    UObject() = default;
    explicit UObject(const FObjectInitializer& ObjectInitializer);
    virtual UWorld* GetWorld() const;
    virtual void BeginDestroy();
    virtual void Serialize(class FArchive& Ar);
    virtual void PreSave(class FObjectPreSaveContext SaveContext);
    FString GetName() const;
    FName GetFName() const;
    uint32 GetUniqueID() const;
    UClass* GetClass() const;
    UObject* GetOuter() const;
    bool IsTemplate() const;
    virtual void GetLifetimeReplicatedProps(TArray<class FLifetimeProperty>& OutLifetimeProps) const;
    template <class T> T* CreateDefaultSubobject(FName Nome, bool bTransiente = false);
    static UClass* StaticClass();
};
class UStruct : public UObject {};
class UClass : public UStruct {};

class FObjectInitializer { public: template <class T> const FObjectInitializer& SetDefaultSubobjectClass(FName Nome) const { return *this; } static const FObjectInitializer& Get(); }; // doc: Runtime/CoreUObject/FObjectInitializer
template <class T> bool IsValid(const T* O) { return O != nullptr; }
template <class T> struct TObjectPtr // doc: guia:object-pointers-in-unreal-engine
{
    TObjectPtr(T* p = nullptr) : P(p) {}
    template <class U> requires std::is_convertible_v<U*, T*> TObjectPtr(const TObjectPtr<U>& O) : P(O.Get()) {}
    T* operator->() const { return P; }
    T& operator*() const { return *P; }
    operator T*() const { return P; }
    T* Get() const { return P; }
private:
    T* P;
};
template <class T> bool IsValid(const TObjectPtr<T>& O) { return O.Get() != nullptr; }
template <class T> class TWeakObjectPtr // doc: Runtime/CoreUObject/FWeakObjectPtr + guia:object-pointers-in-unreal-engine
{
public:
    TWeakObjectPtr(T* p = nullptr) : P(p) {}
    friend bool operator==(const TWeakObjectPtr& A, const TWeakObjectPtr& B) { return A.P == B.P; } // serve de chave de TMap
    T* Get() const { return P; }
    bool IsValid() const { return P != nullptr; }
    void Reset() { P = nullptr; }
    T* operator->() const { return P; }
private:
    T* P;
};
template <class T> class TSubclassOf // doc: guia:object-pointers-in-unreal-engine + Runtime/CoreUObject/UClass
{
public:
    TSubclassOf(UClass* C = nullptr) : P(C) {}
    operator UClass*() const { return P; }
    UClass* Get() const { return P; }
private:
    UClass* P;
};
template <class T> class TSoftObjectPtr { public: TSoftObjectPtr() = default; explicit TSoftObjectPtr(const struct FSoftObjectPath& ObjectPath) {} bool IsNull() const { return true; } T* Get() const { return nullptr; } T* LoadSynchronous() const; }; // doc: Runtime/CoreUObject/FSoftObjectPtr + guia:object-pointers-in-unreal-engine
template <class T> class TScriptInterface { public: UObject* GetObject() const; T* GetInterface() const; }; // doc: Runtime/CoreUObject/FScriptInterface + guia:interfaces-in-unreal-engine
template <class T, class U> T* Cast(U* O) { return dynamic_cast<T*>(O); }
template <class T, class U> const T* Cast(const U* O) { return dynamic_cast<const T*>(O); }
template <class T, class U> T* Cast(const TObjectPtr<U>& O) { return dynamic_cast<T*>(O.Get()); }
template <class T> T* NewObject(UObject* Dono = nullptr, UClass* Classe = nullptr);
template <class T> T* DuplicateObject(const TObjectPtr<T>& SourceObject, UObject* Outer, const FName Name = NAME_None); // função: conferida à mão em Runtime/CoreUObject/DuplicateObject

// Eventos: DECLARE_... cria o tipo, e AddDynamic e Broadcast precisam combinar com ele.
template <class... P> class FForjaDelegado
{
public:
    template <class U> void Forja_Ligar(U*, void (U::*)(P...)) {}
    template <class U> void Forja_Soltar(U*, void (U::*)(P...)) {}
    void Broadcast(P...) const {}
    bool IsBound() const { return false; }
    void RemoveAll(const void*) {}
};
#define AddDynamic(Objeto, Funcao) Forja_Ligar(Objeto, Funcao)
#define AddUniqueDynamic(Objeto, Funcao) Forja_Ligar(Objeto, Funcao)
#define RemoveDynamic(Objeto, Funcao) Forja_Soltar(Objeto, Funcao)
#define DECLARE_DYNAMIC_MULTICAST_DELEGATE(Nome) using Nome = FForjaDelegado<>
#define DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(Nome, T1, N1) using Nome = FForjaDelegado<T1>
#define DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(Nome, T1, N1, T2, N2) using Nome = FForjaDelegado<T1, T2>
#define DECLARE_DYNAMIC_MULTICAST_DELEGATE_ThreeParams(Nome, T1, N1, T2, N2, T3, N3) using Nome = FForjaDelegado<T1, T2, T3>
#define DECLARE_MULTICAST_DELEGATE(Nome) using Nome = FForjaDelegado<>
#define DECLARE_MULTICAST_DELEGATE_OneParam(Nome, T1) using Nome = FForjaDelegado<T1>

template <class E> struct TEnumAsByte { TEnumAsByte(E e = E(0)) : V(e) {} operator E() const { return V; } E GetValue() const { return V; } private: E V; }; // doc: Runtime/Core/TEnumAsByte
struct FQuat { double X = 0, Y = 0, Z = 0, W = 1; FRotator Rotator() const; static const FQuat Identity; }; // doc: Runtime/Core/TQuat
enum ETickingGroup : int { TG_PrePhysics, TG_StartPhysics, TG_DuringPhysics, TG_EndPhysics, TG_PostPhysics, TG_PostUpdateWork, TG_LastDemotable, TG_NewlySpawned, TG_MAX }; // doc: Runtime/Engine/ETickingGroup
struct FTickFunction { TEnumAsByte<ETickingGroup> TickGroup; bool bCanEverTick = false; bool bStartWithTickEnabled = true; float TickInterval = 0.f; }; // doc: Runtime/Engine/FTickFunction
struct FActorTickFunction : FTickFunction {};
struct FActorComponentTickFunction : FTickFunction {};
enum ELevelTick : int { LEVELTICK_TimeOnly, LEVELTICK_ViewportsOnly, LEVELTICK_All, LEVELTICK_PauseTick };
namespace EEndPlayReason { enum Type : int { Destroyed, LevelTransition, EndPlayInEditor, RemovedFromWorld, Quit }; }
enum ENetRole : int { ROLE_None, ROLE_SimulatedProxy, ROLE_AutonomousProxy, ROLE_Authority, ROLE_MAX };
