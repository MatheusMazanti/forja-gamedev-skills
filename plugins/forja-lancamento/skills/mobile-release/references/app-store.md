# App Store, do cadastro à revisão

As páginas da Apple não abriram na rede em que isto foi escrito. **(busca)** marca o que foi visto em busca em 30/12/2026, página não conferida. O que não tem marca é prática da área.

## Conta, certificado e perfil

1. **Entre no [programa pago](https://developer.apple.com/programs/).** Vencida a anuidade, o jogo sai da loja e o TestFlight para.
2. **Registre o identificador** (`br.estudio.jogo`) e ligue só as capacidades que usa, como Game Center e compras.
3. **Deixe o Xcode cuidar da assinatura** (*Automatically manage signing*) enquanto só uma pessoa publica. Assinatura manual só no CI:

| Peça | O que é | Vale |
|---|---|---|
| Certificado de distribuição | prova que é você; guarde o `.p12` com a chave privada | um ano |
| Perfil de provisionamento | junta certificado, identificador e capacidades | um ano; refaça ao ligar uma capacidade |

4. **O número do build sobe a cada envio.** A versão que o público vê só muda quando você quiser.

É preciso um Mac, seu ou alugado por hora. O Godot gera o projeto do Xcode em qualquer sistema, mas o IPA só sai no Mac.

## TestFlight

Até [100 pessoas internas](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/), da sua equipe no App Store Connect, e 10.000 externas; cada build vale [90 dias](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/), e o primeiro para externos passa por revisão (busca). Não há mínimo de testadores. Use a revisão do TestFlight como ensaio: boa parte dos problemas da revisão final aparece nela.

## Privacidade: são três coisas diferentes

| Peça | Onde fica | Erro típico |
|---|---|---|
| **Rótulos de privacidade** | formulário do App Store Connect | declarar só o que você coleta, e esquecer o SDK |
| **`PrivacyInfo.xcprivacy`** | arquivo dentro do app | faltar o motivo de uma API: a Apple manda o aviso [ITMS-91053](https://developer.apple.com/documentation/technotes/tn3183-adding-required-reason-api-entries-to-your-privacy-manifest) (busca) |
| **Pedido de rastreio** (App Tracking Transparency) | janela do sistema, com `NSUserTrackingUsageDescription` | mostrar a janela sem rastrear, ou rastrear sem mostrar |

- As categorias de API com motivo obrigatório são data de arquivo, tempo desde o boot, espaço em disco, teclado ativo e `UserDefaults` (busca). Um motor de jogo usa quase todas. Declare o motivo verdadeiro, da lista da Apple.
- Cada SDK de terceiro traz o próprio manifesto. O script lista os que não trazem.
- **Rastrear** é juntar dado do seu jogo com dado de outras empresas para anúncio ou para vender. Analytics só seu, sem cruzar, não é. Sem permissão, o identificador de publicidade [vem zerado](https://developer.apple.com/news/?id=ecvrtzt2) (busca).
- Peça depois da primeira partida, e não na abertura. Se a pessoa negar, o jogo não pode ficar pior nem dar menos prêmio por isso.

## Antes de enviar

- [ ] `python3 scripts/conferir_pacote.py jogo.ipa` com 0 erro.
- [ ] Capturas de [iPhone 6,9 polegadas, e de iPad 13 se roda no iPad](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) (busca): 1320 × 2868 e 2064 × 2752. A Apple reduz para as menores.
- [ ] Ícone de 1024 × 1024 sem transparência e sem canto arredondado: quem arredonda é o sistema.
- [ ] Questionário de idade completo, com os descritores novos, obrigatórios para todos até 12/01/2027 (busca): `age-rating-compliance`.
- [ ] Notas para a revisão: o que é o jogo em duas frases, conta de teste, como chegar à compra e à fase avançada, vídeo de 1 minuto se há controle incomum.
- [ ] Compras criadas **e enviadas junto** com o build. Compra esquecida aparece vazia para quem revisa.
- [ ] Lançamento manual marcado, para aprovar antes da data.

## Recusas comuns, e o que fazer

Os números são das [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), que mudaram em 2026: confira o texto.

| Motivo | O que costuma ser | Conserto |
|---|---|---|
| 2.1, incompleto | fechou ao abrir, compra não carrega, faltou conta de teste | reproduza no aparelho e no sistema que eles citam, com a versão do TestFlight |
| 2.3, ficha enganosa | captura que não é do jogo, recurso que não existe | troque a imagem ou o texto; não precisa de build novo |
| 3.1.1, compra | moeda ou conteúdo digital vendido por fora, sem "restaurar compras" | use a compra da loja e ponha o botão de restaurar. Alguns países têm exceção: na App Store do Brasil dá para oferecer [outro pagamento ao lado dela](https://www.apple.com/newsroom/2026/06/apple-announces-changes-to-ios-in-brazil/), com comissão (busca) |
| 4.2, pouco conteúdo | site embrulhado, demo, menu que abre links | funcione sem internet, com toque, som e tela do aparelho; veja a referência da web |
| 4.3(a), repetido | o mesmo jogo em vários identificadores | junte tudo em um app |
| 4.3(b), igual ao que já existe | um jogo só, mas de modelo pronto ou sem nada próprio à vista. O texto [mudou em junho de 2026](https://macrumors.com/2026/06/09/app-store-guidelines-low-quality-apps/) (busca) | mude algo que se vê na primeira partida, ponha isso nas primeiras capturas e na primeira linha da ficha, e mande nas notas um vídeo da diferença |
| 5.1.1 e 5.1.2, dados | permissão sem motivo claro, login obrigatório sem precisar, rastreio sem janela | escreva o motivo com um exemplo do jogo; deixe jogar sem conta |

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
