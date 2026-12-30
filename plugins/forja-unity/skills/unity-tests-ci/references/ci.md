# CI da Unity: licença, cache, custo e as duas rotas

Esta página não foi executada aqui; confirme na sua versão. As opções das ações foram conferidas no `action.yml` de cada uma em 30/12/2026.

## Qual rota usar

| | GameCI | Unity CLI |
|---|---|---|
| O que é | ações da comunidade, sem vínculo com a Unity | ferramenta oficial da Unity |
| O editor | vem em uma imagem Docker | é instalado no executor em cada execução; o cache guarda só o instalador |
| Plano Personal | e-mail e senha bastam, pelo código atual | difícil: a conta de serviço [não ativa licença](https://github.com/Unity-Technologies/skills/blob/main/skills/unity-cli/references/auth-license-cloud.md), e o Personal pede login no navegador |
| Plano pago com número de série | funciona | funciona se a série for perpétua; série de assinatura pede alguém logado |
| Servidor de licença flutuante | `unityLicensingServer` | `license-server`, na ação `setup-unity-cli` |
| Comece por aqui se | não tem servidor de licença | tem servidor de licença ou série perpétua |

## Rota 1: GameCI

Copie [assets/unity.yml](../assets/unity.yml) para `.github/workflows/`. Ele tem três etapas: conferir os `.meta` sem licença, testar, e construir para web e Windows. O GameCI lê a versão do editor em `ProjectSettings/ProjectVersion.txt`.

### Segredos

| Segredo | Personal | Plano pago |
|---|---|---|
| `UNITY_EMAIL` | sim | sim |
| `UNITY_PASSWORD` | sim | sim |
| `UNITY_SERIAL` | não | sim |

Quem tem a conta cria cada um no terminal, dentro do repositório. O comando pergunta o valor e não mostra:

```bash
gh secret set UNITY_EMAIL
gh secret set UNITY_PASSWORD
```

Não crie o `UNITY_LICENSE`. A [página de ativação](https://github.com/game-ci/documentation/blob/main/docs/03-github/02-activation.mdx) do GameCI ainda ensina a colar nele o arquivo `Unity_lic.ulf` da sua máquina. O [código que as ações usam hoje](https://github.com/game-ci/cli/blob/main/dist/platforms/ubuntu/steps/activate.sh) explica que o `.ulf` só vale na máquina que o pediu: no executor do GitHub ele falha, e a ação volta para o e-mail e a senha. Se a ativação falha, confira a senha e as vagas em [id.unity.com](https://id.unity.com/). Os dois foram lidos em 30/12/2026.

- **Use uma conta só para o CI.** A senha passa por ações de terceiros. Para apertar mais, troque `@v4` e `@v6` pelo SHA do commit.
- **Senha só com letras e números:** o GameCI registra falha com caractere especial.
- **Entra na Unity pelo Google?** Crie uma senha no site da Unity e use o mesmo e-mail.
- **Um editor por vez.** Cada ativação e cada devolução é um login, e a Unity aceita [cerca de 10 por minuto](https://github.com/game-ci/cli/blob/main/dist/platforms/ubuntu/steps/licensing_method.sh) por conta, segundo o GameCI. Por isso `testes` e `build` dividem o grupo `unity-licenca`, que vale para todos os ramos. O [`queue: max`](https://github.com/github/docs/blob/main/data/reusables/actions/actions-group-concurrency.md) põe até 100 trabalhos na fila. Sem ele, o terceiro ramo a chegar cancela o segundo. O `actionlint` 1.7.12 ainda não conhece essa chave e reclama à toa.
- **"No available seats":** uma execução interrompida ficou com a vaga. Libere em [id.unity.com](https://id.unity.com/).
- **Confira os termos.** A [Unity](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor) avisa que o uso em batch mode segue os termos do editor, e só documenta a ativação por linha de comando para os planos pagos.

### Versões das ações

Em 30/12/2026, a versão estável mais nova do `unity-builder` é a v6 e a do `unity-test-runner`, a v4. Os exemplos do site do GameCI ainda mostram `unity-builder@v4`. Na v6, o campo `unityVersion` é ignorado: vale a versão do projeto. As duas baixam a última CLI do GameCI a cada execução. Fixe `cliVersion` quando precisar repetir um resultado.

## Web e Windows

- **Windows em um executor Linux sai em Mono.** IL2CPP exige o mesmo sistema do alvo. Troque o `runs-on` do build por `${{ matrix.plataforma == 'StandaloneWindows64' && 'windows-latest' || 'ubuntu-latest' }}`.
- **Web no servidor:** com *Compression Format* em Gzip ou Brotli, o servidor precisa mandar o cabeçalho `Content-Encoding`. Se você não controla o servidor, ligue *Decompression Fallback* em *Player Settings → Publishing Settings*. `web-publish` cuida do resto.
- **Falta de espaço:** o executor padrão tem [14 GB de disco](https://github.com/github/docs/blob/main/content/actions/reference/runners/github-hosted-runners.md), e a imagem do editor é grande. Cada plataforma fica em um trabalho separado por isso.
- **Queda com código 137** é falta de memória, comum em IL2CPP. Use um executor maior.

## Cache da pasta `Library`

É nela que a Unity guarda os assets importados. O GameCI estima que o cache [corta mais de 50%](https://github.com/game-ci/documentation/blob/main/docs/03-github/04-builder.mdx) do tempo.

- **A chave precisa mudar com o conteúdo.** O GitHub não grava por cima de uma chave que existe. Com chave fixa, o cache envelhece e ninguém avisa.
- **Separe por plataforma.** A `Library` da web não serve para o Windows.
- **Cabem 10 GB por repositório**, e o que passa 7 dias sem uso [é apagado](https://github.com/github/docs/blob/main/content/actions/reference/workflows-and-actions/dependency-caching.md). Projeto grande estoura: guarde só a plataforma principal.
- Nunca versione a `Library`.

## Quanto custa

| Item | Valor |
|---|---|
| Repositório público, executor padrão | grátis |
| Linux de 2 núcleos | US$ 0,006 por minuto |
| Windows de 2 núcleos | US$ 0,010 por minuto |
| Incluído no plano Free | US$ 12 por mês de execução, 500 MB de artefatos e 10 GB de cache por repositório |

Pela conta, US$ 12 dão 2.000 minutos de Linux ou 1.200 de Windows. Cada trabalho arredonda para o minuto cheio. Preços lidos em 30/12/2026, em [cobrança do Actions](https://github.com/github/docs/blob/main/content/billing/concepts/product-billing/github-actions.md) e [uso incluído em cada plano](https://github.com/github/docs/blob/main/content/billing/reference/product-usage-included.md).

**Quanto demora:** não achei número oficial, e depende do projeto. Meça a primeira execução, sem cache, e a segunda. Se a segunda não cair, o cache não está sendo lido.

Para gastar menos: teste em todo envio, de qualquer ramo, e build só no `main`, que é o que o workflow já faz.

## Rota 2: Unity CLI

A CLI escreve o workflow do seu projeto, então não copie um pronto. Na raiz dele:

```bash
unity ci init --dry-run             # mostra o arquivo sem gravar
unity ci init                       # grava .github/workflows/unity.yml
unity ci init --shards 4            # divide os testes em 4 trabalhos
```

Ela lê a versão do editor no projeto e gera: cache dos instaladores e da `Library`, ativação, conferência da máquina (`unity doctor --ci`), testes, build e devolução da licença. Depois de gravar, diz quais segredos criar: `UNITY_SERVICE_ACCOUNT_ID`, `UNITY_SERVICE_ACCOUNT_SECRET` e `UNITY_LICENSE_SERIAL`. Com licença flutuante, crie a variável `UNITY_LICENSE_SERVER` com o endereço do servidor, que o executor precisa alcançar.

Build para a web pede um perfil salvo no projeto ou um método seu:

```bash
unity build . --create-profile WebGL                      # uma vez; versione o asset criado
unity build . --profile WebGL --output Builds/web
unity build . --target StandaloneWindows64 --output Builds/win/Jogo.exe
```

Três comandos ajudam nas duas rotas:

- `unity projects verify --format github` acha `.meta` faltando e GUID repetido em segundos, sem editor e sem licença. O workflow do GameCI já usa.
- `unity test . --retries 2` repete só o que falhou e diz qual teste é instável.
- `unity test . --affected --since origin/main` roda só o que a mudança alcança. Precisa do relatório de uma execução completa anterior.

`unity ci init --container` usa a imagem oficial `unity/editor-base`. Pede Unity 6.7 ou mais nova, executor próprio com Linux x64 e servidor de licença, e só constrói para Linux.

Fontes, abertas em 30/12/2026: [comandos da Unity CLI](https://docs.unity.com/en-us/unity-cli/reference/editor-project-commands), [`setup-unity-cli`](https://github.com/Unity-Technologies/setup-unity-cli), [`unity ci init`](https://github.com/Unity-Technologies/skills/blob/main/skills/unity-cli/references/diagnostics-maintenance.md), [`unity-builder`](https://github.com/game-ci/unity-builder/blob/v6/action.yml), [`unity-test-runner`](https://github.com/game-ci/unity-test-runner/blob/v4/action.yml) e [problemas comuns do GameCI](https://github.com/game-ci/documentation/blob/main/docs/09-troubleshooting/common-issues.mdx).
