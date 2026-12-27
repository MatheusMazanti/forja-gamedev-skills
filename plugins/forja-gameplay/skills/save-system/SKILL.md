---
name: save-system
description: Salva o progresso sem corromper, com gravação atômica, cópia de segurança, versão e migração entre atualizações, em código de Godot testado. Use quando o jogador perde o save, uma atualização quebra jogos antigos, o arquivo corrompe, ou quando pedirem "salvar jogo", "autosave", "cloud save" ou "localStorage".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Save system

Perder o save é o único defeito que o jogador não perdoa. Os dois culpados são sempre os mesmos: a energia caiu no meio da gravação, ou a atualização mudou o formato. Os dois se resolvem no primeiro dia, e custam caro depois do lançamento.

## Quando usar

- Antes do primeiro teste com pessoas de fora.
- Toda vez que mudar o que é salvo.

**Não é esta skill:** ajustes de vídeo e teclas (arquivo separado, mesmo cuidado); decidir o que persiste entre partidas (`economy-progression`).

## Peça assim

> Implemente save em **[Godot 4.8]** com base em `demo/salvar.gd`: versão, soma de verificação, gravação em arquivo temporário com troca, cópia do último bom e migração em degraus. Salve **[fases, moedas, itens]**, por identificador e nunca por posição em lista. Autosave ao terminar fase. Teste: arquivo cortado no meio, versão antiga, versão do futuro.

## Como fazer

1. **Salve decisões, não objetos.** Identificadores e números que recriam o estado; nada de cena inteira.
2. **Versione desde a versão 1.**
3. **Grave em arquivo temporário, confira e troque.** Renomear é uma operação só: ou existe o velho, ou o novo.
4. **Guarde o anterior como cópia** e recorra a ela quando a soma não bater.
5. **Migre em degraus:** 1→2, 2→3. Nunca edite um degrau já publicado.
6. **Recuse save do futuro,** com mensagem, em vez de carregar pela metade.
7. **Autosave em momento seguro,** com ícone, e nunca no meio de uma queda.
8. **Guarde saves reais de cada versão** e rode a migração neles no CI.

## Código

### Godot 4 (testado em `demo/teste.gd`)

[demo/salvar.gd](demo/salvar.gd), pronto para copiar:

```gdscript
Salvar.gravar("user://save1.json", {"moedas": 30, "fases": {"1": true}})
var d := Salvar.ler("user://save1.json")   # {} quando não há save utilizável
```

O teste corta o arquivo no meio e confere que o jogo volta ao anterior.

JSON transforma todo número em `float`: converta com `int()` ao usar como índice. Não use `ResourceLoader` para saves: um `.tres` alterado pode carregar script.

### Navegador

- `localStorage`: até uns 5 MB, síncrono. Serve para jogo pequeno.
- `IndexedDB`: para o resto. Peça `navigator.storage.persist()`; o navegador pode apagar os dados.
- Em portal de terceiros (iframe), o armazenamento pode estar bloqueado. Trate a exceção e ofereça exportar o save em texto.

### Onde gravar

`user://` no Godot, `Application.persistentDataPath` na Unity. Na Steam, configure o *Auto-Cloud* para essa pasta, sem mudar o código.

## Verifique

- `node bancada/godot.mjs save-system` passa.
- Mate o processo 20 vezes durante a gravação: sempre abre um save válido.
- Um save de cada versão publicada ainda carrega.
- Instale em outro usuário, com acento no nome da pasta.

## Armadilhas

- **Item salvo por índice da lista.** Você insere um item no meio e a espada do jogador vira batata.
- **Referência a conteúdo removido:** troque por um padrão e avise.
- **Criptografar para impedir trapaça** em jogo de um jogador só atrapalha você.
- **Salvar todo quadro** engasga. Marque como alterado e grave no máximo a cada poucos segundos.

## Skills vizinhas

`game-architecture` deixa o estado fácil de gravar. `procedural-generation` pede semente e versão do gerador. `ci-builds` roda os saves antigos.
