// trecho: emprestimos
#pragma once
#include "CoreMinimal.h"
#include "Emprestimos.generated.h"

UENUM(BlueprintType)
enum class EFaltaNaPiscina : uint8 { Crescer, Recusar, ReciclarMaisAntigo };

/** Regras da piscina, por número de vaga: quem está em uso, o que fazer quando acaba e quanto foi usado de verdade. */
class FEmprestimos
{
public:
    void Comecar(int32 InTamanho, EFaltaNaPiscina InQuandoFalta)
    {
        *this = FEmprestimos();
        Tamanho = InTamanho;
        QuandoFalta = InQuandoFalta;
        Vagas.SetNum(Tamanho);
        for (int32 i = Tamanho - 1; i >= 0; i--) { Livres.Add(i); }
    }

    /** Vivos ao mesmo tempo = nascimentos por segundo × vida, mais 20% de folga. */
    static int32 TamanhoPara(float NascemPorSegundo, float VidaEmSegundos) { return ComFolga(FMath::CeilToInt(NascemPorSegundo * VidaEmSegundos)); }
    /** Para acertar o campo depois de jogar com Crescer. Nas outras duas políticas o pico não passa do tamanho: olhe as faltas. */
    int32 TamanhoSugerido() const { return ComFolga(Pico); }

    /** INDEX_NONE quando a política é Recusar e acabou. Em ReciclarMaisAntigo, o objeto da vaga ainda está em jogo: quem reusa zera tudo. */
    int32 Pegar()
    {
        if (NumEmUso >= Tamanho)
        {
            Faltas++;
            if (QuandoFalta == EFaltaNaPiscina::Recusar) { return INDEX_NONE; }
            if (QuandoFalta == EFaltaNaPiscina::ReciclarMaisAntigo) { Devolver(MaisAntiga()); } // com todas presas, cresce
        }
        const int32 i = Livres.IsEmpty() ? Vagas.Add(FVaga()) : Livres.Pop();
        Vagas[i].bEmUso = true;
        Vagas[i].Vez = ++Saidas;
        Pico = FMath::Max(Pico, ++NumEmUso);
        return i;
    }

    /** Presa até a devolução: não é reciclada. É para quem está no meio da própria batida, porque o dano pode pedir outro objeto desta piscina. */
    void Prender(int32 i) { if (Vagas.IsValidIndex(i)) { Vagas[i].bPresa = true; } }

    /** Só devolve se estava em uso: a bala que toca dois alvos no mesmo passo devolve duas vezes. */
    bool Devolver(int32 i)
    {
        if (!Vagas.IsValidIndex(i) || !Vagas[i].bEmUso) { return false; }
        Vagas[i].bEmUso = Vagas[i].bPresa = false;
        Livres.Add(i);
        NumEmUso--;
        return true;
    }

    /** Número deste empréstimo. Quem guarda referência a um objeto da piscina guarda este número junto. */
    int32 Vez(int32 i) const { return Vagas[i].Vez; }
    /** Falso se o objeto voltou para a piscina, mesmo que já tenha saído outra vez como outro inimigo. */
    bool Vale(int32 i, int32 QualVez) const { return Vagas.IsValidIndex(i) && Vagas[i].bEmUso && Vagas[i].Vez == QualVez; }

    int32 Criadas() const { return Vagas.Num(); }
    int32 EmUso() const { return NumEmUso; }
    int32 PicoDeUso() const { return Pico; }
    int32 NumFaltas() const { return Faltas; }

private:
    struct FVaga { bool bEmUso = false, bPresa = false; int32 Vez = 0; };

    static int32 ComFolga(int32 Vivos) { return Vivos + (Vivos + 4) / 5; }
    int32 MaisAntiga() const // percorre todas, e só quando falta: com 360 vagas, não aparece no Profiler
    {
        int32 Melhor = INDEX_NONE;
        for (int32 i = 0; i < Vagas.Num(); i++) { if (Vagas[i].bEmUso && !Vagas[i].bPresa && (Melhor == INDEX_NONE || Vagas[i].Vez < Vagas[Melhor].Vez)) { Melhor = i; } }
        return Melhor;
    }

    TArray<FVaga> Vagas;
    TArray<int32> Livres; // pilha: a última que voltou é a primeira a sair
    EFaltaNaPiscina QuandoFalta = EFaltaNaPiscina::Crescer;
    int32 Tamanho = 0, NumEmUso = 0, Saidas = 0, Pico = 0, Faltas = 0;
};
// fim: emprestimos
