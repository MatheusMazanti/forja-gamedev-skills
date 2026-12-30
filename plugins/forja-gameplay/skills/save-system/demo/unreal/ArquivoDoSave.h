// trecho: arquivo
#pragma once
#include "CoreMinimal.h"
#include "Misc/Crc.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"

enum class EEstadoDoSave : uint8 { Pronto, NaoExiste, Corrompido, VersaoNova };

struct FSaveLido
{
    EEstadoDoSave Estado = EEstadoDoSave::NaoExiste;
    int32 Versao = 0;
    int64 Ordem = 0;      // cresce a cada gravação: entre dois saves bons, vale o maior
    TArray<uint8> Dados;  // só quando está Pronto
    FString Slot;
};

/** O que envolve os dados: marca, soma, versão, ordem e tamanho. Este formato nunca muda, porque é por ele que uma versão antiga do jogo reconhece um save do futuro. */
struct FEnvelopeDoSave
{
    static constexpr uint32 Marca = 0x56534A46;
    static constexpr int32 ForaDaSoma = 8; // bytes da marca e da própria soma

    static TArray<uint8> Fechar(TArray<uint8> Dados, int32 Versao, int64 Ordem)
    {
        TArray<uint8> Bytes;
        FMemoryWriter Ar(Bytes);
        uint32 Inicio = Marca, Soma = 0;
        Ar << Inicio << Soma << Versao << Ordem << Dados;
        Soma = SomaDe(Bytes);
        Ar.Seek(4);
        Ar << Soma;
        return Bytes;
    }

    static FSaveLido Abrir(const TArray<uint8>& Bytes, int32 VersaoDoJogo)
    {
        FSaveLido Lido;
        Lido.Estado = EEstadoDoSave::Corrompido;
        if (Bytes.Num() < ForaDaSoma) { return Lido; }
        FMemoryReader Ar(Bytes);
        uint32 Inicio = 0, Soma = 0;
        Ar << Inicio << Soma;
        if (Inicio != Marca || Soma != SomaDe(Bytes)) { return Lido; }
        Ar << Lido.Versao << Lido.Ordem;
        if (Lido.Versao > VersaoDoJogo) { Lido.Estado = EEstadoDoSave::VersaoNova; return Lido; }
        Ar << Lido.Dados;
        if (!Ar.IsError()) { Lido.Estado = EEstadoDoSave::Pronto; }
        return Lido;
    }

private:
    static uint32 SomaDe(const TArray<uint8>& Bytes) { return FCrc::MemCrc32(Bytes.GetData() + ForaDaSoma, Bytes.Num() - ForaDaSoma); }
};

/** Onde os bytes moram. No jogo, os slots da engine; no teste, um disco que falha quando mandam. */
struct IDiscoDeSlots
{
    virtual ~IDiscoDeSlots() = default;
    virtual bool Existe(const FString& Slot) const = 0;
    virtual bool Ler(const FString& Slot, TArray<uint8>& Bytes) const = 0;
    virtual bool Gravar(const FString& Slot, const TArray<uint8>& Bytes) = 0;
    virtual bool Apagar(const FString& Slot) { return false; } // não é "= 0": o disco escrito antes desta função continua compilando, e quem apaga fica sabendo que não apagou
};

/** Um save em dois slots. Cada gravação vai para o slot que não tem o save bom, então nada que aconteça no meio dela perde o anterior. */
class FArquivoDoSave
{
public:
    /** Os dois slots de um save. Quem apaga o save apaga os dois. */
    static TArray<FString> Partes(const FString& Nome) { return {Nome + TEXT("_a"), Nome + TEXT("_b")}; }

    FArquivoDoSave(IDiscoDeSlots& InDisco, const FString& Nome, int32 InVersao) : Disco(InDisco), SlotA(Partes(Nome)[0]), SlotB(Partes(Nome)[1]), Versao(InVersao) {}

    FSaveLido Ler() const
    {
        const FSaveLido A = LerUm(SlotA), B = LerUm(SlotB);
        // Vem antes do save bom: abrir o mais velho em silêncio faria o jogador achar que perdeu horas.
        if (A.Estado == EEstadoDoSave::VersaoNova) { return A; }
        if (B.Estado == EEstadoDoSave::VersaoNova) { return B; }
        const bool bA = A.Estado == EEstadoDoSave::Pronto, bB = B.Estado == EEstadoDoSave::Pronto;
        if (bA && (!bB || A.Ordem > B.Ordem)) { return A; }
        if (bB) { return B; }
        FSaveLido Nenhum;
        if (A.Estado == EEstadoDoSave::Corrompido || B.Estado == EEstadoDoSave::Corrompido) { Nenhum.Estado = EEstadoDoSave::Corrompido; }
        return Nenhum;
    }

    /** Devolve false quando não gravou, e nesse caso o save anterior está inteiro. */
    bool Gravar(const TArray<uint8>& Dados)
    {
        const FSaveLido Atual = Ler();
        // Quem voltou para uma versão antiga do jogo perderia o progresso em dois autosaves, um em cada slot.
        if (Atual.Estado == EEstadoDoSave::VersaoNova) { return false; }
        const FString& Alvo = Atual.Estado == EEstadoDoSave::Pronto && Atual.Slot == SlotA ? SlotB : SlotA;
        const TArray<uint8> Bytes = FEnvelopeDoSave::Fechar(Dados, Versao, Atual.Ordem + 1);
        TArray<uint8> Volta;
        return Disco.Gravar(Alvo, Bytes) && Disco.Ler(Alvo, Volta) && Volta == Bytes;
    }

    /** Apaga os dois slots. Só com um apagado, Ler() abre o outro, e a partida perdida volta. Devolve false se sobrou algum. */
    bool Apagar()
    {
        const FSaveLido Atual = Ler();
        if (Atual.Estado == EEstadoDoSave::VersaoNova) { return false; } // a mesma recusa de Gravar()
        const bool bNoA = Atual.Slot == SlotA;
        const FString& Velho = bNoA ? SlotB : SlotA; // sai primeiro: se o jogo morre no meio, sobra o save de agora, e não o antigo
        const FString& Novo = bNoA ? SlotA : SlotB;
        return (!Disco.Existe(Velho) || Disco.Apagar(Velho)) && (!Disco.Existe(Novo) || Disco.Apagar(Novo));
    }

private:
    FSaveLido LerUm(const FString& Slot) const
    {
        FSaveLido Lido;
        TArray<uint8> Bytes;
        if (Disco.Existe(Slot))
        {
            if (Disco.Ler(Slot, Bytes)) { Lido = FEnvelopeDoSave::Abrir(Bytes, Versao); }
            else { Lido.Estado = EEstadoDoSave::Corrompido; }
        }
        Lido.Slot = Slot;
        return Lido;
    }

    IDiscoDeSlots& Disco;
    FString SlotA, SlotB;
    int32 Versao;
};
// fim: arquivo
