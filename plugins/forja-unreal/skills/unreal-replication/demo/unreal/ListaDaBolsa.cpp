// trecho: lista-corpo
#include "BolsaEmRede.h"

// A lista fica fora de BolsaEmRede.cpp para o teste não precisar do componente.

void FListaDaBolsa::Novo(FName Tipo, int32 Quantos, int32 Casa)
{
    FItemDaBolsa& Item = Itens[Itens.Add(FItemDaBolsa())];
    Item.Tipo = Tipo; Item.Quantos = Quantos; Item.Casa = Casa;
    MarkItemDirty(Item);
}

int32 FListaDaBolsa::Guardar(FName Tipo, int32 Quantos, int32 Pilha, int32 Casas)
{
    if (Tipo.IsNone() || Quantos <= 0) { return 0; }
    for (FItemDaBolsa& Item : Itens) // primeiro completa as pilhas
    {
        const int32 Cabe = Item.Tipo == Tipo ? FMath::Clamp(Pilha - Item.Quantos, 0, Quantos) : 0;
        if (Cabe == 0) { continue; }
        Item.Quantos += Cabe; Quantos -= Cabe;
        MarkItemDirty(Item);
    }
    for (int32 Casa = 0; Casa < Casas && Quantos > 0; Casa++)
    {
        if (Na(Casa)) { continue; }
        const int32 Cabe = FMath::Min(Pilha, Quantos);
        Novo(Tipo, Cabe, Casa);
        Quantos -= Cabe;
    }
    return Quantos;
}

int32 FListaDaBolsa::Tirar(int32 Casa, int32 Quantos)
{
    const int32 Lugar = Itens.IndexOfByPredicate([Casa](const FItemDaBolsa& I) { return I.Casa == Casa; });
    if (Lugar == INDEX_NONE || Quantos <= 0) { return 0; } // quantidade negativa criaria itens
    const int32 Saem = FMath::Min(Quantos, Itens[Lugar].Quantos);
    Itens[Lugar].Quantos -= Saem;
    if (Itens[Lugar].Quantos > 0) { MarkItemDirty(Itens[Lugar]); }
    else { Itens.RemoveAtSwap(Lugar); MarkArrayDirty(); } // quem sai não pode ser marcado: marca-se a lista
    return Saem;
}

void FListaDaBolsa::CopiarDe(const FListaDaBolsa& Outra)
{
    Itens.Empty();
    MarkArrayDirty();
    for (const FItemDaBolsa& Item : Outra.Itens) { Novo(Item.Tipo, Item.Quantos, Item.Casa); }
}
// fim: lista-corpo
