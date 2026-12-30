---
name: unity-tests-ci
description: Escreve testes de Edit Mode e Play Mode na Unity e monta o CI no GitHub Actions, com GameCI ou Unity CLI, licença em segredo, cache e build para web e Windows. Use quando o Test Runner aparece vazio, o teste não roda no CI, a licença falha no GitHub, ou quando pedirem "testar na Unity", "GameCI" ou "build da Unity automático".
metadata:
  forja-origem: complementar
  forja-verificacao: unity, script, fonte
---

# Unity tests CI

Teste de Unity falha de dois jeitos: o que reprova, e o que nem rodou e ninguém notou. O segundo é o comum, porque erro de compilação, licença e projeto aberto em outro editor acabam sem relatório nenhum. Esta skill separa os dois e leva os testes e o build para o GitHub.

Nada aqui rodou em um editor da Unity nem no GitHub: não executado aqui; confirme na sua versão. O C# compila, e os testes de lógica rodaram fora da Unity. O script que lê o resultado foi testado. Comandos, opções e preços vêm das páginas citadas, abertas em 30/12/2026. O que não tem link é prática da área.

## Quando usar

- O projeto Unity não tem teste, ou tem e ninguém roda.
- O *Test Runner* aparece vazio, ou o teste não enxerga a classe do jogo.
- O CI para em "License is not active" ou "No valid Unity Editor license found".
- O build para web ou Windows é feito na mão.

**Não é esta skill:** CI de outra engine e os portões de qualidade do pacote (`ci-builds`); bot que joga milhares de partidas (`automated-playtest`); comandos do editor e API de cada versão (`unity-workflow`).

## Peça assim

> No projeto Unity **[6.3, URP]**, tire a regra de **[vida e inventário]** do `MonoBehaviour` para um assembly `Jogo`, com testes de Edit Mode que recebem o tempo por parâmetro. Crie um teste de Play Mode que abre **[Menu e Nivel1]** e reprova com qualquer erro no Console. Depois copie `assets/unity.yml`, com build para **[web e Windows]**. Liste os segredos que eu preciso criar, sem pedir os valores. No fim, quebre um teste em um ramo e mostre o CI reprovando.

## O que testar onde

| | Edit Mode | Play Mode |
|---|---|---|
| Para | conta, regra, save, dados, script de editor | física, corrotina, cena que abre, ordem de `Awake` e `Start` |
| Atributo | `[Test]` do NUnit | `[UnityTest]`, que devolve `IEnumerator` e pode esperar quadros |
| Custo | não entra em Play | entra em Play e gasta o tempo do jogo |
| Onde roda | só no editor | no editor ou em um build |

Prefira `[Test]` sempre que o teste não precisar esperar quadro: é a recomendação do [manual](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/test-framework-introduction/getting-started/edit-mode-vs-play-mode-tests).

## Código

| Para | Abra | Prova |
|---|---|---|
| Escrever testes, com os `.asmdef` prontos | [references/testes.md](references/testes.md) | compila e a lógica foi testada; não rodou no editor |
| Licença, cache, custo e o CI pela Unity CLI | [references/ci.md](references/ci.md) | lido nas páginas oficiais; não executado aqui |
| Workflow de teste e build | [assets/unity.yml](assets/unity.yml) | opções conferidas no `action.yml` de cada ação; não executado aqui |

## Rodar na sua máquina

Com a [Unity CLI](https://docs.unity.com/en-us/unity-cli/use-unity-cli) e o editor fechado:

```bash
unity test . --mode EditMode --output Logs/edit.xml
unity test . --mode PlayMode --output Logs/play.xml
unity test . --mode EditMode --filter "VidaTestes" --output Logs/filtro.xml   # só uma classe, enquanto você mexe
```

Com o editor aberto, `unity test` recusa o projeto. Rode dentro dele, com o pacote Unity Pipeline (`unity-workflow` ensina a instalar):

```bash
unity command test run --mode editor --filter VidaTestes
unity command test run --mode playmode --async-tests true --wait
```

Sem a CLI, use o executável do editor:

```bash
rm -f "$PWD/res.xml"      # senão você lê o resultado da vez anterior
Unity -batchmode -projectPath . -runTests -testPlatform EditMode -testResults "$PWD/res.xml" -logFile -
python3 <skill>/scripts/resultado.py "$PWD/res.xml"
```

Nunca some `-quit` ao `-runTests`: o editor fecha antes de os testes acabarem.

## Ler o resultado

| Sinal | O que houve | Faça |
|---|---|---|
| `unity test` sai com 0 | tudo passou | siga |
| sai com 8 | rodou, e algum teste falhou | conserte; repetir dá o mesmo resultado |
| sai com 6 ou 14 | não chegou ao fim: compilação, licença, projeto aberto, tempo esgotado | leia o log; só repita depois de resolver a causa |
| sai com 7 | um serviço da Unity não respondeu | pode repetir |
| o XML não existe ou tem 0 testes | nada rodou | trate como falha, e não como verde |

No executável antigo, o código de saída não tem padrão documentado. Decida pelo XML: [scripts/resultado.py](scripts/resultado.py) mostra a mensagem, o arquivo e a linha de cada falha, e sai com 1 se algo falhou e 2 se nada rodou.

## Como fazer

1. **Tire a regra do `MonoBehaviour`.** Classe comum que recebe `dt` testa em milissegundos e em qualquer taxa de quadros. O componente só lê a entrada e aplica o resultado.
2. **Ponha o jogo em um `.asmdef`.** O assembly de teste não consegue referenciar o `Assembly-CSharp`, onde cai o código solto.
3. **Crie dois assemblies de teste,** um de Edit Mode e um de Play Mode.
4. **Teste a regra que dói:** a conta do dano, o save antigo, o item que duplica. Cada defeito corrigido vira um teste.
5. **Abra cada cena em Play Mode** por 60 quadros. É o teste que mais acha por linha escrita: referência perdida e `Awake` fora de ordem aparecem sozinhos.
6. **Copie o workflow** para `.github/workflows/`. Quem é dono da conta cria os segredos, e o agente nunca vê os valores.
7. **Quebre um teste de propósito** em um ramo. CI que nunca ficou vermelho não provou nada.

## Verifique

- Troque um número da regra e rode de novo: `resultado.py` aponta o teste, o arquivo e a linha.
- O total de testes no relatório é o que você espera. Teste novo que não aparece está no assembly errado.
- No GitHub, envie o ramo com o teste quebrado, mesmo sem pull request: ele fica vermelho em `testes`. No `main`, `build` nem começa.
- Baixe os dois builds do *Actions* e jogue: o web em um servidor local, o Windows em uma máquina com Windows.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/csharp.mjs unity-tests-ci` e `node bancada/scripts.mjs unity-tests-ci`.

## Armadilhas

- **`WaitForEndOfFrame` trava o teste no CI.** Ele [não roda em batch mode](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/waitforendofframe). Use `yield return null`.
- **Teste verde na sua máquina, vermelho no Linux:** maiúscula e minúscula no caminho do arquivo. `Som.wav` e `som.wav` são o mesmo no Windows e no macOS comuns, e outro no CI.
- **`Debug.LogError` esperado reprova.** Avise antes com `LogAssert.Expect(LogType.Error, "mensagem")`.
- **Variável `static` vaza de um teste para o outro,** e desde a 6.6 também de um Play para o outro em projeto novo. Zere no `[SetUp]`.
- **Exemplo de NUnit que não compila.** O da Unity é uma versão própria com [base na 3.5](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/test-framework-introduction). O que veio depois pode faltar.
- **Pull request de fork não roda.** O GitHub [não entrega segredos](https://github.com/github/docs/blob/main/content/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets.md) a ele, e a licença falharia. O workflow só escuta envios ao seu repositório: traga o ramo para dentro para testar. E não some `pull_request` ao `push`, ou cada commit roda duas vezes.
- **Execução cancelada prende a licença.** A próxima falha com "no available seats". Por isso o workflow não cancela a anterior.

## Skills vizinhas

`unity-workflow` vem antes: `.asmdef`, CLI e o que não editar. `game-architecture` separa regra e cena. `ci-builds` tem os portões que servem a qualquer engine. `web-publish` e `steam-release` recebem o build.

Fontes, abertas em 30/12/2026: [comandos da Unity CLI](https://docs.unity.com/en-us/unity-cli/reference/editor-project-commands), [códigos de saída](https://docs.unity.com/en-us/unity-cli/reference/output-formats), [`unity test`, na skill oficial](https://github.com/Unity-Technologies/skills/blob/main/skills/unity-cli/references/build-run-test.md), [testes com o editor aberto](https://github.com/Unity-Technologies/skills/blob/main/skills/unity-pipeline/SKILL.md), [opções de teste do executável](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/test-framework-introduction/reference-command-line), [argumentos do editor](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor) e [`LogAssert`](https://docs.unity3d.com/Packages/com.unity.test-framework@1.6/api/UnityEngine.TestTools.LogAssert.html).
