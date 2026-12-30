# App Store, do cadastro à revisão

As páginas do developer.apple.com com link aqui foram abertas em 30/12/2026. O que não tem link é prática da área.

## Conta, certificado e perfil

1. **Entre no [programa pago](https://developer.apple.com/help/account/membership/program-enrollment/),** de US$ 99 por ano. Vencida a anuidade, [o jogo sai da loja](https://developer.apple.com/help/account/membership/renewal/) e você não envia mais nada; quem já instalou continua jogando.
2. **Registre o identificador** (`br.estudio.jogo`) e ligue só as capacidades que usa, como Game Center e compras.
3. **Deixe o Xcode cuidar da assinatura** (*Automatically manage signing*) enquanto só uma pessoa publica. Assinatura manual só no CI:

| Peça | O que é | Vale |
|---|---|---|
| Certificado de distribuição | prova que é você; guarde o `.p12` com a chave privada | um ano |
| Perfil de provisionamento | junta certificado, identificador e capacidades | um ano; refaça ao ligar uma capacidade |

4. **O número do build sobe a cada envio.** A versão que o público vê só muda quando você quiser.

É preciso um Mac, seu ou alugado por hora. O Godot gera o projeto do Xcode em qualquer sistema, mas o IPA só sai no Mac.

## TestFlight

Até [100 pessoas internas](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/), da sua equipe no App Store Connect, e 10.000 externas. Cada build vale [90 dias](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/), e o primeiro para externos passa por revisão. Não há mínimo de testadores. Use a revisão do TestFlight como ensaio: boa parte dos problemas da revisão final aparece nela.

## Privacidade: são três coisas diferentes

| Peça | Onde fica | Erro típico |
|---|---|---|
| **Rótulos de privacidade** | formulário do App Store Connect | declarar só o que você coleta, e esquecer o SDK |
| **`PrivacyInfo.xcprivacy`** | arquivo dentro do app | faltar o [motivo de uma API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api), ou haver [chave que a Apple não conhece](https://developer.apple.com/documentation/bundleresources/adding-a-privacy-manifest-to-your-app-or-third-party-sdk): o App Store Connect não aceita o envio |
| **Pedido de rastreio** (App Tracking Transparency) | janela do sistema, com `NSUserTrackingUsageDescription` | mostrar a janela sem rastrear, ou rastrear sem mostrar |

- As [categorias de API](https://developer.apple.com/documentation/technotes/tn3183-adding-required-reason-api-entries-to-your-privacy-manifest) com motivo obrigatório são data de arquivo, tempo desde o boot, espaço em disco, teclado ativo e `UserDefaults`. Um motor de jogo usa quase todas. Declare o motivo verdadeiro, da lista da Apple.
- Cada SDK de terceiro traz o próprio manifesto. Para os da [lista da Apple](https://developer.apple.com/support/third-party-SDK-requirements/) é obrigatório em app novo, ou em atualização que acrescenta um: `UnityFramework`, Capacitor, Cordova, Firebase, SDK do Facebook, login do Google, OneSignal e outros. O script reprova esses e avisa sobre o resto.
- **Rastrear** é [juntar dado do seu jogo com dado de outras empresas](https://developer.apple.com/support/user-privacy-and-data-use/) para anúncio ou para medir anúncio, ou passar a quem revende dado. Vale mesmo que só o SDK faça isso. Analytics só seu, sem cruzar, não é. Sem permissão, o identificador de publicidade [vem zerado](https://developer.apple.com/news/?id=ecvrtzt2).
- Peça depois da primeira partida, e não na abertura. Não pode haver prêmio para quem aceita nem trava para quem nega (5.1.2).

## Antes de enviar

- [ ] `python3 scripts/conferir_pacote.py jogo.ipa` com 0 erro.
- [ ] [Capturas](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), sem transparência: ao menos uma de iPhone com Dynamic Island de tela média (1206 × 2622) e, se roda no iPad, uma de 13 polegadas (2064 × 2752). A Apple completa os outros tamanhos por escala; para a tela grande ficar nítida, mande também 1320 × 2868. iPhone Duo: obrigatória em abril de 2027 para app feito com o SDK do iOS 27.1 ou mais novo.
- [ ] Ícone de 1024 × 1024 sem transparência e sem canto arredondado: quem arredonda é o sistema.
- [ ] Questionário de idade completo, com localização compartilhada e relacionamento, perguntas [obrigatórias para todos até 12/01/2027](https://developer.apple.com/news/?id=yxkh08us): `age-rating-compliance`.
- [ ] Notas para a revisão: o que é o jogo em duas frases, conta de teste, como chegar à compra e à fase avançada, vídeo de 1 minuto se há controle incomum.
- [ ] Compras criadas **e enviadas junto** com o build. Compra esquecida aparece vazia para quem revisa.
- [ ] Lançamento manual marcado, para aprovar antes da data.

## Recusas comuns, e o que fazer

Os números são das [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) de 16/10/2026, abertas em 30/12/2026.

| Motivo | O que costuma ser | Conserto |
|---|---|---|
| 2.1, incompleto | fechou ao abrir, compra que não aparece para quem revisa, faltou conta de teste | reproduza no aparelho e no sistema que eles citam, com a versão do TestFlight |
| 2.3, ficha enganosa | captura que não é do jogo, recurso que não existe | troque a imagem ou o texto; não precisa de build novo |
| 3.1.1, compra | moeda ou conteúdo digital vendido por fora, sem "restaurar compras", moeda comprada que vence, sorteio sem as chances | use a compra da loja, ponha o botão de restaurar e mostre a chance de cada tipo de item antes da compra. Alguns países têm exceção, como o [Brasil](https://developer.apple.com/support/app-distribution-in-brazil/): veja as armadilhas do `SKILL.md` |
| 4.2, pouco conteúdo | site embrulhado, menu que abre links. Demo e beta são 2.2: ficam no TestFlight | funcione sem internet, com toque, som e tela do aparelho; veja a referência da web |
| 4.3(a), repetido | o mesmo jogo em vários identificadores, um por cidade ou time | junte tudo em um app, com as versões como compra dentro dele |
| 4.3(b), igual ao que já existe | um jogo só, mas de modelo pronto ou sem nada próprio à vista. O texto [ganhou exemplos em junho de 2026](https://developer.apple.com/news/?id=a233fmpw), e insistir pode custar a conta | mude algo que se vê na primeira partida, ponha isso nas primeiras capturas e na primeira linha da ficha, e mande nas notas um vídeo da diferença |
| 5.1.1 e 5.1.2, dados | permissão sem motivo claro, login obrigatório sem precisar, rastreio sem janela, conta que não se apaga | escreva o motivo com um exemplo do jogo; deixe jogar sem conta; ponha [apagar a conta](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion) dentro do jogo. Só desativar não basta, e a conta de convidado criada sozinha também conta |
| 4.8, login | entrar só com Google ou Facebook | ofereça também um login que esconda o e-mail e não use os dados para anúncio, como o da Apple |

## Responder

Responda na própria mensagem, em inglês simples. Não discuta a regra na primeira resposta: mostre o passo a passo. Três partes, nesta ordem:

```text
1. O que fizemos: "We fixed the crash on launch on iPhone 13 with iOS 26.1 (build 42)."
2. Como conferir: "Open the app, tap Play, choose level 1."
3. Pergunta, se faltou detalhe: "Could you share the steps or a screenshot of the issue?"
```

- Erro só de ficha se resolve sem build novo. Diga isso na resposta.
- Se a regra não se aplica, explique com uma captura e, só depois de uma segunda negativa, use o recurso formal.
- Corrigiu um motivo? Procure o mesmo problema no resto do jogo antes de reenviar: cada volta custa mais uma fila.
