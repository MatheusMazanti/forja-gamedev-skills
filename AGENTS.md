# Forja: contexto para quem altera este repositório

Biblioteca de skills de criação de jogos. Leia `ARCHITECTURE.md` antes de mudar a estrutura e `docs/PADRAO-DE-SKILL.md` antes de escrever uma skill. A referência é `plugins/forja-materiais/skills/normal-maps/`.

## Comandos

- Estrutura: `python3 scripts/validar.py`
- Catálogo: `python3 scripts/gerar_catalogo.py` (rode ao criar skill ou mudar descrição)
- Uma demo: `node bancada/visual.mjs <skill> --gravar`, e depois olhe `bancada/saida/<skill>/antes-depois.jpg`
- Todas: `node bancada/visual.mjs --todas` (cerca de 30 s), com `--mutante` para conferir os testes
- Scripts: `node bancada/scripts.mjs --todas`
- Godot: `GODOT=/caminho/godot node bancada/godot.mjs --todas`
- Defeitos: `node bancada/defeitos.mjs` confere o registro, e `--desfazer D01` prova que o teste pega o defeito

## Regras

- Texto em português do Brasil; o termo técnico da indústria fica em inglês.
- Número precisa de origem: medido, lido na fonte ou "ponto de partida".
- Só marque `fonte` se você abriu a fonte. Conselho sem prova é `conhecimento`.
- Demos usam `ctx.rng`, nunca `Math.random()`, e não baixam nada.
- Scripts só com biblioteca padrão, e com `--teste`.
- Não copie texto de outras bibliotecas.
- Defeito corrigido ganha teste e registro em `bancada/defeitos/`.
