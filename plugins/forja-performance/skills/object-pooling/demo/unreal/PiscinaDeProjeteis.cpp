// trecho: corpo
#include "PiscinaDeProjeteis.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"

void APiscinaDeProjeteis::BeginPlay()
{
    Super::BeginPlay();
    if (IsNetMode(NM_Client)) { return; } // em rede, quem cria é o servidor, e os projéteis chegam replicados
    Uso.Comecar(Tamanho, QuandoFalta);
    for (int32 i = 0; i < Tamanho; i++) { Criar(i); }
}

void APiscinaDeProjeteis::Criar(int32 Vaga)
{
    FActorSpawnParameters Opcoes;
    Opcoes.Owner = this;
    Opcoes.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
    if (Vaga >= Itens.Num()) { Itens.SetNum(Vaga + 1); }
    Itens[Vaga] = GetWorld()->SpawnActor<AProjetilDePiscina>(Classe, GetActorLocation(), FRotator::ZeroRotator, Opcoes);
    if (Itens[Vaga]) { Itens[Vaga]->Preparar(this, Vaga); }
}

AProjetilDePiscina* APiscinaDeProjeteis::Pegar(const FVector& Onde, const FRotator& Giro, APawn* QuemAtirou)
{
    const int32 Vaga = Uso.Pegar();
    if (Vaga == INDEX_NONE) { return nullptr; }
    if (!Itens.IsValidIndex(Vaga) || !IsValid(Itens[Vaga])) { Criar(Vaga); } // cresceu, ou alguém destruiu o guardado
    AProjetilDePiscina* Item = Itens[Vaga];
    if (!Item) { Uso.Devolver(Vaga); return nullptr; } // falta escolher a Classe
    Item->Acordar(Onde, Giro, QuemAtirou);
    return Item;
}

void APiscinaDeProjeteis::EndPlay(const EEndPlayReason::Type Motivo)
{
    UE_LOG(LogTemp, Display, TEXT("%s: pico de %d em %d, %d faltas; tamanho sugerido %d"), *GetName(), Uso.PicoDeUso(), Tamanho, Uso.NumFaltas(), Uso.TamanhoSugerido());
    Super::EndPlay(Motivo);
}
// fim: corpo
