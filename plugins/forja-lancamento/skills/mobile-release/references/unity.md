# Unity para Android e iOS

**Prova:** não executado aqui; confirme na sua versão. Os menus foram lidos no manual da Unity 6.3 (6000.3), aberto em 30/12/2026.

Páginas: [requisitos do Google Play](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/building-and-delivering/distribution/google-play), [compatibilidade do Android](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/introducing/requirements-and-compatibility), [ajustes do Android](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/getting-started/class-player-settings), [ajustes do iOS](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/getting-started/class-player-settings-ios) e [manifesto de privacidade](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/ios-building-and-delivering/apple-privacy-manifest-policy).

## Android

Em *File > Build Profiles*, escolha Android e abra *Player Settings*.

| Onde | Ajuste | Por quê |
|---|---|---|
| *Other Settings > Configuration* | *Scripting Backend* em IL2CPP, e ARM64 em *Target Architectures* | ARM64 só aparece com IL2CPP; sem ele, a loja recusa |
| *Other Settings > Identification* | *Target API Level* fixo em 36 ou mais | em automático, vale o SDK instalado em cada máquina |
| *Other Settings > Identification* | nome do pacote e *Bundle Version Code* | o padrão traz `DefaultCompany`; o código sobe a cada envio |
| *Publishing Settings* | *Custom Keystore*, com a chave de envio | sem ele, a Unity assina com a chave de depuração, e a loja recusa |
| *Publishing Settings* | *Split Application Binary* | separa cenas e assets do módulo base; pede atenção acima de 100 MB |
| *Build Profiles > Platform Settings* | *Build App Bundle (Google Play)* ligado, *Development Build* desligado | AAB de release. A primeira opção some se *Export Project* estiver ligado |

- **Páginas de 16 KB:** use a última correção da sua versão, atualize o pacote Burst e os SDKs. O editor avisa quando um plugin traz `.so` alinhado em 4 KB. O aviso passa rápido no Console: rode `scripts/conferir_pacote.py` no AAB, que lê o resultado. Se ele avisar sobre RELRO em `libil2cpp.so`, atualize: o [registro da Unity](https://issuetracker.unity.com/issues/25790) dá a correção na 6000.3.28f1 (visto em busca em 30/12/2026, página não conferida).
- **Senha da chave:** a Unity não a guarda por segurança. Depois de reabrir o editor, digite de novo; no CI, passe por segredo (`unity-tests-ci`).
- **Tamanho:** com *Texture Compression Formats* em mais de um formato, a loja entrega só o do aparelho, e os assets da primeira cena saem do módulo base. Para achar o que pesa, veja `unity-addressables-build-size`.

## iOS

A Unity gera um projeto do Xcode, e quem compila, assina e envia é o Xcode, em um Mac.

| Onde | Ajuste |
|---|---|
| *Other Settings > Identification* | *Signing Team ID* e *Automatically Sign*; *Build* sobe a cada envio |
| *Other Settings > Configuration* | *Target minimum iOS Version*; textos de uso de câmera, microfone e local só do que o jogo usa |

**Privacidade.** A Unity já declara os motivos do motor: data de arquivo, `UserDefaults` por causa do `PlayerPrefs`, tempo desde o boot e espaço em disco. O arquivo que junta motor, pacotes e projeto sai em `Frameworks/UnityFramework.framework/`, e não na raiz do app ([manual](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/ios-introducing/structure-of-xcode-project), aberto em 30/12/2026); o script aceita os dois lugares. O que falta é seu:

1. Se o seu C# chama `File.GetLastWriteTime` e parecidos, ou se há código nativo, crie `PrivacyInfo.xcprivacy` no Xcode e salve em `Assets/Plugins`.
2. Cada SDK precisa trazer o próprio manifesto. O script lista os que não trazem.
3. O pedido de rastreio usa o pacote *iOS 14 Advertising Support*, e o texto `NSUserTrackingUsageDescription` entra no `Info.plist` por um script de pós-build. Confira os dois no projeto gerado: esta linha é prática da área, e não veio do manual.

## Conferir no aparelho

1. Rode o script no AAB e no IPA: 0 erro.
2. Instale pela trilha de teste e abra com o cabo desligado. *Development Build* esquecido mostra "Development Build" no canto da tela.
3. Jogue a primeira cena e uma cena que venha de outro asset pack.

## Só na Unity

- **Código cortado do build.** *Managed Stripping Level* alto remove classe chamada só por texto, e o jogo falha apenas no aparelho. Proteja com `link.xml`.
- **`Application.targetFrameRate` no celular** começa em 30. Decida: 60 deixa o toque melhor e gasta mais bateria.
- **Cena que não abre no iPhone e abre no editor** costuma ser maiúscula trocada no nome do arquivo.
