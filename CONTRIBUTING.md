# Como contribuir

Obrigado por querer melhorar a Forja. Três coisas ajudam mais que tudo: contar onde uma skill errou, provar um conserto e mandar uma medida que não temos (um celular, a Unity ou a Unreal abertas de verdade).

## Uma skill errou

Abra uma [issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues/new/choose) com o modelo "A skill errou". Diga o que você pediu, o que veio e o que deveria vir. Não precisa saber programar.

## Testei na Unity, na Unreal ou em um aparelho

Isso vale muito: nada da Unity e da Unreal rodou no editor aqui. Use o modelo "Testei no editor" e conte a versão, a skill e o que aconteceu em cada item de "Conferir no editor". Se funcionou, também conta.

## Mudar o código ou o texto

1. Leia [docs/PADRAO-DE-SKILL.md](docs/PADRAO-DE-SKILL.md). A referência viva é a skill `normal-maps`.
2. Mude uma coisa por vez. Uma pull request com um conserto entra mais rápido que uma com dez.
3. **Defeito ganha teste.** O teste reprova com o defeito de volta e passa sem ele. O registro fica em `bancada/defeitos/`, com código N (N07, N08...).
4. **Número tem origem:** medido no teste, lido em uma página com link e data, ou "ponto de partida".
5. Não copie texto nem código de outra biblioteca, de tutorial ou de documentação.
6. Rode, da raiz do repositório:

```bash
python3 scripts/trechos.py          # copia para o texto o código que mudou
python3 scripts/validar.py          # estrutura, links, avisos e índice
python3 scripts/gerar_catalogo.py
node bancada/scripts.mjs <skill>    # e --mutante: a prova contrária
```

O que mais rodar depende do que você mudou. O [AGENTS.md](AGENTS.md) lista os comandos de cada engine.

## Uma skill nova

Antes, veja no [catálogo](docs/CATALOGO.md) se ela não cabe em uma que já existe, como um arquivo em `references/`. Cada skill nova ocupa espaço na lista que o agente lê em toda conversa.

Uma skill nova chega com:

- `description` de 180 a 330 caracteres, com as palavras que a pessoa digita;
- código que roda na bancada, ou o aviso de que não rodou;
- teste, e um estrago que o faz reprovar;
- a linha no índice da skill `forja`;
- pelo menos três pedidos diretos e um parecido em `bancada/ativacao/pedidos.json`, escritos por quem não leu a `description`.

## O que não entra

- Conselho genérico, sem número, ordem ou jeito de conferir.
- API, preço, prazo ou lei sem fonte.
- Dependência nova sem motivo forte.

## Licença

O que você manda entra sob a mesma licença do repositório, a [MIT](LICENSE).
