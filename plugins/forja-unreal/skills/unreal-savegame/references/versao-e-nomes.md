# Versão, nomes e saves antigos

Abra antes de renomear classe, campo, enum ou módulo que já aparece no save de algum jogador. Os blocos desta página não foram executados aqui; confirme na sua versão, sempre com um save antigo de verdade.

## O que a engine resolve sozinha

Ela grava cada campo pelo nome. Ao abrir:

| Você mudou | O que acontece |
|---|---|
| Acrescentou um campo | fica com o valor inicial da classe |
| Apagou um campo | o valor é ignorado e some na próxima gravação |
| Mudou a ordem dos campos ou dos valores de um enum | nada |
| Mudou o nome de um campo | o valor antigo é ignorado, sem aviso. Precisa de Core Redirect |
| Mudou o nome de um valor de enum | idem |
| Mudou o tipo de um campo | entre números, a engine converte. No resto, o valor é descartado |
| Mudou o sentido de um campo, com o mesmo nome | o número velho é lido como se fosse novo. Precisa de versão |
| Mudou o valor inicial da classe | muda também para quem tinha o valor velho, em `USaveGame`. Não faça |
| Mudou o nome da classe do save, ou do módulo | pode não abrir. Veja abaixo |

As duas primeiras linhas estão na página de [versões](https://dev.epicgames.com/documentation/en-us/unreal-engine/versioning-of-assets-and-packages-in-unreal-engine); as de nome, na de [Core Redirects](https://dev.epicgames.com/documentation/en-us/unreal-engine/core-redirects-in-unreal-engine), abertas em 30/12/2026. O resto é conhecimento da área.

## Mudou o nome: Core Redirect

Em `Config/DefaultEngine.ini`. O nome vai sem a letra da frente (`FAtorSalvo` é `AtorSalvo`), e o do enum vai inteiro:

```ini
[CoreRedirects]
+ClassRedirects=(OldName="/Script/MeuJogo.Bau",NewName="/Script/MeuJogo.BauQueLembra")
+PropertyRedirects=(OldName="/Script/MeuJogo.PartidaSalva.Ouro",NewName="Moedas")
+StructRedirects=(OldName="/Script/MeuJogo.ItemSalvo",NewName="/Script/MeuJogo.AtorSalvo")
+EnumRedirects=(OldName="EArma",ValueChanges=(("Faca","Adaga")))
```

- **Não apague a linha.** A do asset pode sair depois de salvar todos os assets de novo. A do save fica para sempre: o arquivo do jogador só se atualiza quando ele joga.
- **`MatchSubstring`** faz o mesmo para vários nomes e deixa a abertura mais lenta. A Epic pede para usar só durante a mudança.
- **Não pegou?** Abra o jogo com `-DebugCoreRedirects` e leia o log.

## Mudou o sentido: custom version

É o caso do baú que contava em sacos de 10. Quatro passos:

1. Acrescente um nome em `FVersaoDaPartida`, acima de `UmaDepoisDaUltima`. Nunca no meio: o número já está nos saves.
2. No `Serialize` do ator, depois do `Super`, converta quando `Ar.CustomVer(FVersaoDaPartida::GUID)` for menor que o nome novo.
3. Campo de `FProgresso`: converta em `FProgresso::Converter`, que roda uma vez, ao abrir.
4. Ponha um save da versão velha na pasta de testes e abra.

O número vai junto com cada ator, em `FAtorSalvo::Versao`, e não uma vez por arquivo. Uma fase que ninguém visita há três versões continua com a dela, e converte quando o jogador voltar.

A engine tem duas classes que guardam sozinhas as versões usadas, as dela e as suas: `TVersionedWriter<FMemoryWriter>` e `TVersionedReader<FMemoryReader>`, em `Serialization/VersionedArchive.h` ([API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/TVersionedWriter), aberta em 30/12/2026). Valem a troca se os seus atores guardam tipos da engine que mudam de formato, como `FText`, e o jogo vai trocar de Unreal depois de publicado. `SaveGameToMemory` já faz isso no objeto inteiro.

## Mudou o nome da classe do save

O arquivo começa com o caminho da classe. Se `LoadGameFromSlot` devolver nulo mesmo com o redirect, pule o começo e leia dentro de um objeto da classe nova:

```cpp
TArray<uint8> Bytes;
if (UGameplayStatics::LoadDataFromSlot(Bytes, Slot, 0))
{
    FMemoryReader Leitor = UGameplayStatics::StripSaveGameHeader(Bytes); // Bytes precisa continuar vivo até o fim da leitura
    FObjectAndNameAsStringProxyArchive Ar(Leitor, true);
    UPartidaSalva* Partida = NewObject<UPartidaSalva>();
    Partida->Serialize(Ar);
}
```

Com o `ArquivoDoSave.h` da `save-system`, os bytes são os de `FArquivoDoSave::Ler().Dados`. `StripSaveGameHeader` devolve o leitor já no ponto certo e com as versões do arquivo ([UGameplayStatics](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics), aberta em 30/12/2026).

## Saves antigos no CI

Guarde um `.sav` de cada versão publicada, jogado de verdade: fase visitada, baú aberto, item largado. Um teste de automação copia o arquivo para `Saved/SaveGames/`, chama `LoadGameFromSlot` e confere três números. Rode antes de cada lançamento, no jogo empacotado também.
