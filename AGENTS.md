# Forja: contexto para quem altera este repositório

Biblioteca de skills de criação de jogos. Leia `ARCHITECTURE.md` antes de mudar a estrutura e `docs/PADRAO-DE-SKILL.md` antes de escrever uma skill. A referência é `plugins/forja-materiais/skills/normal-maps/`.

## Comandos

- Estrutura: `python3 scripts/validar.py`
- Catálogo: `python3 scripts/gerar_catalogo.py` (rode sempre que mudar um `SKILL.md` ou uma referência)
- Plano e ponto em que o trabalho está: `docs/ETAPAS.md`
- Uma demo: `node bancada/visual.mjs <skill> --gravar`, e depois olhe `bancada/saida/<skill>/antes-depois.jpg`
- Todas: `node bancada/visual.mjs --todas` (cerca de 30 s), com `--mutante` para conferir os testes
- Scripts: `node bancada/scripts.mjs --todas`
- Godot: `GODOT=/caminho/godot node bancada/godot.mjs --todas`
- Avisos do GDScript: `GODOT=/caminho/godot node --test bancada/testes/godot-avisos.test.mjs` compila tudo o que as skills mandam copiar em um projeto só, sem erro nem aviso
- C#: `node bancada/csharp.mjs --todas` (precisa do SDK do .NET 8)
- C# de Godot: `GODOT_MONO=/caminho/godot-mono node bancada/godot-csharp.mjs --todas` (precisa do SDK do .NET 10 e do Godot com .NET)
- C++: `node bancada/cpp.mjs --todas` (precisa do clang++)
- Save da Unreal: `node --test bancada/testes/unreal-save.test.mjs` joga com o subsistema publicado em um motor de mentira (precisa do clang++)
- Luau: `LUAU=/caminho/luau node bancada/luau.mjs --todas` (os tipos pedem também `ROJO`, `LUAU_LSP` e `ROBLOX_TIPOS`)
- Trechos: `python3 scripts/trechos.py` copia para o `SKILL.md` o código marcado na demo ou no teste
- Teste do teste: `--mutante` em `scripts.mjs`, `godot.mjs` e `visual.mjs`; `node bancada/estragar.mjs --todas` para as demos
- Ativação: `node bancada/ativacao.mjs` confere os pedidos que medem se a skill certa abre
- Defeitos: `node bancada/defeitos.mjs` confere o registro, e `--desfazer D01` prova que o teste pega o defeito

## Regras

- Texto em português do Brasil; o termo técnico da indústria fica em inglês.
- Número precisa de origem: medido, lido na fonte ou "ponto de partida".
- Só marque `fonte` se você abriu a fonte. Conselho sem prova é `conhecimento`.
- Demos usam `ctx.rng`, nunca `Math.random()`, e não baixam nada.
- Scripts só com biblioteca padrão, e com `--teste`.
- Não copie texto de outras bibliotecas.
- Defeito corrigido ganha teste e registro em `bancada/defeitos/`.
