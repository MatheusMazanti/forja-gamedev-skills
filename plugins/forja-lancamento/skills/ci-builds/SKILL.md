---
name: ci-builds
description: Automatiza teste, exportação e entrega do jogo a cada envio, com modelos de GitHub Actions para web e Godot e orientação para Unity e Unreal. Use quando o build é feito na mão, "na minha máquina funciona", a versão publicada não é a do repositório, ou quando pedirem "CI", "GitHub Actions", "build automático" ou "export".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# CI builds

Build manual é o que atrasa o lançamento na véspera. Automatizado, o jogo prova todo dia que abre, passa nos testes e exporta. O maior ganho é descobrir na terça o que quebrou na segunda.

## Quando usar

- Existe um repositório e um jogo que abre.
- Mais de uma pessoa, ou agente, mexe no código.

**Não é esta skill:** escrever os testes (`automated-playtest`); enviar para a loja (`steam-release`, `mobile-release`, `web-publish`).

## Peça assim

> Configure o CI de **[projeto Godot 4.8]** a partir de `assets/godot.yml`: importar, testar, exportar para web e Linux e guardar o build por 14 dias. Falhe se houver `SCRIPT ERROR`, se o build passar de **[50 MB]** ou se um asset não tiver licença registrada. Não coloque segredo no arquivo. Depois de enviar, acompanhe a execução até ficar verde.

## Modelos

- [assets/web.yml](assets/web.yml): jogo com Vite. Instala, testa, constrói e guarda o resultado.
- [assets/godot.yml](assets/godot.yml): instala o Godot e os modelos de exportação da mesma versão, importa, testa e exporta para a web. O pacote de modelos tem 1,35 GB. Ele só é baixado de novo se a versão ou a lista mudar, ou se o cache ficar [mais de 7 dias sem uso](https://github.com/github/docs/blob/main/content/actions/reference/workflows-and-actions/dependency-caching.md), quando o GitHub o apaga (lido em 30/12/2026). Dele ficam guardados os dois modelos da web, que com o Godot somam 151 MB. Para outra plataforma, acrescente o modelo dela em `MODELOS`.
- Godot com C#: o modelo acima não serve, porque baixa o Godot comum e não compila. Use `assets/godot-csharp.yml`, da skill `godot-csharp`.

Copie para `.github/workflows/` e ajuste. Rodamos os comandos do `godot.yml` três vezes em um projeto mínimo com Godot 4.8. Só a primeira baixou, mesmo terminando com um teste vermelho, e as outras exportaram o jogo. O cache e o envio do resultado são ações do GitHub e só rodam lá.

## Como fazer

1. **Comece pelo teste mais curto** que prova que o jogo abre.
2. **Fixe versões** da engine, do Node e das ações.
3. **Procure erro na saída,** além do código de retorno.
4. **Guarde o build** com o número do commit, e mostre esse número no menu do jogo.
5. **Separe rápido e lento.** Teste em todo envio; exportação para todas as plataformas à noite ou por etiqueta.
6. **Barre o que piora:** tamanho, licença, asset reprovado, imagem diferente.
7. **Publique por etiqueta** (`v1.2.0`), com aprovação de uma pessoa.

## Portões úteis da Forja

```bash
python3 <skill>/scripts/validar_glb.py assets/**/*.glb       # asset-pipeline-3d
python3 <skill>/scripts/creditos.py assets --registro assets.csv # asset-licensing
python3 <skill>/scripts/comparar.py referencia atual         # visual-regression
python3 <skill>/scripts/conferir_build.py dist               # web-publish
python3 <skill>/scripts/conferir_pacote.py build/jogo.aab    # mobile-release
node <skill>/scripts/bot.mjs ./src/sim/jogo.mjs              # automated-playtest
```

Copie para o repositório do jogo os scripts que usar.

## Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** as ações da comunidade GameCI são o caminho comum. O fluxo pronto, com testes, licença e cache da pasta `Library`, está em `unity-tests-ci`.
- **Unreal:** exige máquina própria, com a engine instalada e centenas de GB livres. Use `RunUAT BuildCookRun`. Os comandos e o portão que reprova "zero testes" (`conferir_unreal.py testes`) estão em `unreal-workflow`.

## Verifique

- Quebre um teste em um ramo: o CI fica vermelho.
- Baixe o build guardado e jogue.
- Uma cópia nova do repositório constrói sem passo manual.
- O caminho rápido termina em menos de 5 minutos.

## Armadilhas

- **Git LFS esquecido:** o build recebe arquivos de 130 bytes no lugar das texturas.
- **Segredo impresso no log.** Nunca use `echo` com ele, e não rode código de terceiros com segredo disponível.
- **Modelos de exportação de versão diferente** da engine falham com mensagem pouco clara.
- **CI vermelho por semanas** vira paisagem. Conserte ou remova.

## Skills vizinhas

`automated-playtest` e `visual-regression` são o conteúdo. `web-publish` e `steam-release` são o destino.
