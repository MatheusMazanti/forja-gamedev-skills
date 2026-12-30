# Google Play, do cadastro à produção

As páginas da Google não abriram na rede em que isto foi escrito. **(busca)** marca o que foi visto em busca em 30/12/2026, página não conferida. O que não tem marca é prática da área. A tela da loja muda de nome: procure pelo assunto.

## Conta

- [Taxa de US$ 25, uma vez](https://support.google.com/googleplay/android-developer/answer/6112435), sem cartão pré-pago, e sem devolução se o documento não bater (busca). Use o nome igual ao do documento.
- Conta pessoal pede [acesso a um aparelho Android](https://support.google.com/googleplay/android-developer/answer/13628312), conferido pelo app do Play Console (busca). Emulador não serve.
- O tipo da conta decide a regra de teste. Relatos dizem que conta de organização escapa dos 14 dias, mas não achamos isso em página oficial.

## Trilhas, na ordem

| Trilha | Para quê | Atenção |
|---|---|---|
| Teste interno | a equipe, em minutos | não conta para os 14 dias; quem está nele [não recebe o fechado nem o aberto](https://support.google.com/googleplay/android-developer/answer/9845334) até sair pelo link (busca) |
| Teste fechado | os [12 inscritos por 14 dias seguidos](https://support.google.com/googleplay/android-developer/answer/14151465) (busca) | passa por revisão antes de abrir; os 14 dias só correm depois |
| Teste aberto | público, com ficha visível | exige a ficha pronta |
| Produção | todos | conta pessoal nova pede acesso primeiro |

O pedido de acesso à produção pergunta quem testou, o que disseram e o que você mudou. A resposta costuma sair em até 7 dias, e pouco uso pelos testadores é motivo para pedirem mais teste (busca). Guarde durante o teste: lista de quem entrou, 5 comentários com data e a versão que resolveu cada um.

Cada testador precisa aceitar o convite pelo link, com a mesma conta do Google da loja. Estar na lista de e-mails não conta. No primeiro dia, confira o número de inscritos no Play Console: com menos de 12, os 14 dias não correm.

## Formulários que travam o envio

| Formulário | O que juntar antes |
|---|---|
| Segurança dos dados | lista de SDKs e o que cada um envia. [Dado enviado por SDK conta](https://support.google.com/googleplay/android-developer/answer/10787469) (busca) |
| Política de privacidade | uma página pública, com link na ficha e [dentro do jogo](https://support.google.com/googleplay/android-developer/answer/10144311) (busca) |
| Exclusão de conta | se o jogo cria conta, [apagar pelo jogo e por uma página da web](https://support.google.com/googleplay/android-developer/answer/13327111) (busca) |
| Público-alvo | as idades de verdade. Marcar criança liga as [regras de família](https://support.google.com/googleplay/android-developer/answer/9893335), com lista própria de SDK de anúncio (busca). Leia `age-rating-compliance` antes |
| Classificação de conteúdo | o levantamento de `age-rating-compliance` |
| Anúncios e identificador de publicidade | se algum SDK pede `AD_ID`. Sem anúncio, tire a permissão |
| Acesso ao jogo | usuário e senha de teste, se há login ou fase trancada |

## Imagens da ficha

O que mostrar em cada uma é assunto de `store-page-trailer`. Os [tamanhos](https://support.google.com/googleplay/android-developer/answer/9866151) (busca):

| Peça | Tamanho |
|---|---|
| Ícone | 512 × 512, PNG, até 1 MB; sem selo de preço nem de posição no ranking |
| Imagem de destaque | 1024 × 500, sem transparência |
| Capturas de jogo | 3 ou mais, 1920 × 1080 deitado ou 1080 × 1920 em pé, com o jogo de verdade |
| Capturas de dobrável | 3, exigidas de jogos a partir de abril de 2027 |

O ícone do aparelho é outro: vai dentro do pacote, em camadas, e o Android recorta as bordas. Mantenha o desenho no centro.

## Chave

- `keytool -v -genkey -keystore jogo.keystore -alias jogo -keyalg RSA -validity 10000` cria a chave ([documentação do Godot](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_android.rst), aberta em 30/12/2026). Senha só com letras e números: ela avisa que caractere especial pode dar erro.
- O jogo que a loja entrega é assinado com a chave do app, e não com a sua. Login do Google, Play Games e links do site pedem a impressão digital **da chave do app**, que está no Play Console. É a causa clássica de "o login funciona pelo cabo e falha pela loja".
- Troca da chave de envio: gere outra, exporte o certificado em PEM e [peça pela página de assinatura](https://support.google.com/googleplay/android-developer/answer/9842756). Só o dono da conta pode pedir (busca), e guias falam em uns dois dias até valer.

## Tamanho

O limite vale para o download comprimido, calculado pela loja. O script estima somando o módulo base sem as arquiteturas que o aparelho não baixa. Passou? Mova arte e som para asset packs, na ordem: instalado junto (`install-time`), baixado logo depois (`fast-follow`), baixado sob demanda (`on-demand`).

## Fora da loja

APK no itch.io ou no seu site também mudou. No Brasil, desde 30/09/2026, o Android confere se o desenvolvedor é [verificado](https://developer.android.com/developer-verification/guides); sem isso, instalar pede um caminho avançado, com avisos (busca). Quem distribui só por fora registra o jogo no Android Developer Console.

## Recusa

Veja qual dos três chegou ([processo da Google](https://support.google.com/googleplay/android-developer/answer/9899234), busca):

| Aviso | O que aconteceu | Saída |
|---|---|---|
| Recusa | a versão não entrou; a anterior, se há, continua no ar, e a conta não é punida | corrigir e reenviar |
| Remoção | o jogo saiu da loja com todas as versões | corrigir e enviar uma versão nova |
| Suspensão | saiu, e pesa contra a sua conta. Vem de violação grave ou de recusas e remoções repetidas | recurso |

1. Abra o [status da política](https://support.google.com/googleplay/android-developer/answer/9842754) no Play Console e leia a regra citada, e não só o e-mail.
2. Corrija o motivo **e procure outros** no app, na ficha e nos formulários. O aviso pode não listar todos, e a Google pede para não reenviar antes de corrigir tudo (busca).
3. Suba a versão corrigida, com código maior, em **todas** as trilhas, e desative a antiga: pacote reprovado esquecido em uma trilha de teste derruba o reenvio (busca).
4. Use o recurso só se a regra não se aplica ao seu jogo. É [um por ação](https://support.google.com/googleplay/android-developer/answer/2477981) (busca): mande captura e passo a passo.

As mais comuns na área: política de privacidade fora do ar, segurança dos dados que não bate com o que o app envia, permissão sem motivo, ficha com nome de outro jogo e tela de login sem conta de teste.
