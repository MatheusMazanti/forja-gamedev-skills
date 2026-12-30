# Godot 4.8 para Android e iOS

**Prova:** exportamos um projeto vazio com os modelos oficiais do Godot 4.8 no Linux, em 30/12/2026: APK sem assinatura e projeto do Xcode. O AAB, a assinatura e o IPA não foram executados aqui; confirme na sua versão.

Nomes de opção e menus vêm da documentação do ramo 4.8 ([Android](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_android.rst), [Gradle](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/android_gradle_build.rst), [iOS](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_ios.rst)) e do código da versão 4.8-stable, abertos em 30/12/2026.

## Android

1. **Ferramentas:** *Project > Setup Android Build...* baixa o Android SDK e o Java. É novo no 4.8. À mão, o recomendado é o OpenJDK 17.
2. **Texturas:** ligue `rendering/textures/vram_compression/import_etc2_astc`. Sem isso, a exportação não começa.
3. **Preset**, em *Project > Export*:

| Opção | Valor | Por quê |
|---|---|---|
| *Gradle Build > Use Gradle Build* | ligado | sem ele não existe AAB |
| *Gradle Build > Export Format* | AAB | o Google Play [não aceita APK](https://developer.android.com/guide/app-bundle) em app novo (aberta em 30/12/2026) |
| *Gradle Build > Target SDK* | vazio | vazio já é 36 no 4.8 |
| *Gradle Build > Min SDK* | decida | vazio é 24 no *Compatibility* e **29** com Vulkan, que é o padrão do *Mobile*. Android 9 e anteriores ficam de fora sem aviso |
| *Architectures* | `arm64-v8a` | é o padrão. `armeabi-v7a` serve só a aparelho antigo e aumenta o arquivo |
| *Package > Unique Name* | `br.estudio.jogo` | o padrão é `com.example.` mais o nome do projeto, e **ele exporta sem reclamar** |
| *Version > Code* | sobe a cada envio | número repetido é recusado |
| *Permissions* | só o que usa | `Internet` vem desligada, e a depuração remota a liga sozinha: o jogo online funciona no teste pelo cabo e falha no build de release |
| *Keystore > Release* | caminho, usuário, senha | melhor pelas variáveis abaixo |

4. **Exporte com *Export With Debug* desmarcado,** ou no terminal:

```bash
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH=/fora/do/projeto/jogo.keystore
export GODOT_ANDROID_KEYSTORE_RELEASE_USER=jogo
read -rs GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD; export GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD
godot --headless --path . --export-release Android build/jogo.aab
python3 <skill>/scripts/conferir_pacote.py build/jogo.aab
```

O que medimos no projeto vazio, sem Gradle: APK de 24,7 MB só com `arm64-v8a`, alvo 36, mínimo 24, e as bibliotecas do Godot já em páginas de 16 KB. O script reprovou o pacote `com.example.meujogo`.

- **Ícones:** em *Launcher Icons*, frente e fundo de 432 × 432. O que importa cabe em um círculo de 264 pixels no centro; o resto o aparelho pode cortar. Sem o fundo, entra o padrão do Godot.
- **Arte e som não entram no módulo base.** No AAB, o Godot põe o conteúdo do jogo em um asset pack chamado `assetPackInstallTime`, instalado junto. O módulo base quase não enche. O que conta é o total de 4 GB, que inclui esse pacote. O script mostra os dois tamanhos.

## iOS

A documentação pede um Mac. No Linux, o 4.8 gerou o projeto do Xcode, saiu com código 0 e avisou que o IPA só sai no macOS. Assim, o CI pode exportar em Linux e usar o Mac só para compilar.

| Opção do preset | Valor |
|---|---|
| *Application > App Store Team ID* | os 10 caracteres do time, e não o seu nome |
| *Application > Bundle Identifier* | o mesmo pacote, sem `_` |
| *Application > Min iOS Version* | 15.0 é o padrão do 4.8, e já atende à regra de abril de 2027 |
| *Application > Export Project Only* | ligado, se quem compila é o Xcode ou o CI |
| ícone do projeto | obrigatório: sem ele, a exportação falha com "Invalid icon" |

**Privacidade.** O Godot escreve o `PrivacyInfo.xcprivacy` a partir das opções *Privacy*. O padrão já declara data de arquivo, tempo desde o boot e espaço em disco. Falta você dizer:

- o que os plugins coletam, nas opções *Collected Data*;
- `UserDefaults`, que vem sem motivo, se um plugin usa;
- *Tracking Enabled*. Ele marca o manifesto e **não** cria o texto do pedido. Ponha em *Application > Additional Plist Content*:

```xml
<key>NSUserTrackingUsageDescription</key>
<string>Usamos para mostrar anúncios ligados aos seus gostos. O jogo funciona igual se você negar.</string>
```

- Os textos de câmera, microfone e fotos saem vazios no `Info.plist` mesmo sem uso. Se a Apple reclamar, escreva o motivo ou apague a chave no Xcode.

## Só no Godot

- **O perfil de release no CI não chega ao projeto.** No 4.8-stable, `GODOT_APPLE_PLATFORM_PROVISIONING_PROFILE_UUID_RELEASE` não faz nada: o código lê a variável de `DEBUG` para os dois builds. Medimos: só a de `DEBUG` mudou `PROVISIONING_PROFILE`, e nas duas configurações. O nome `GODOT_IOS_...`, que ainda está no tutorial, também não fez efeito. Ponha o UUID no preset, sem definir a variável de `DEBUG`, ou use `GODOT_APPLE_PLATFORM_PROFILE_SPECIFIER_RELEASE`, com o nome do perfil: essa funcionou, e só no release.
- **`.godot/export_credentials.cfg`** guarda as senhas digitadas no preset. Não mande a pasta `.godot/` para o repositório.
- **Pasta que começa com `_`** some do build com Gradle. Arquivo com `_` no começo entra.
- **C# em celular** ainda é experimental na documentação do 4.8. Teste no aparelho na primeira semana.
- **Simulador do iOS** só roda o renderizador *Compatibility*.
