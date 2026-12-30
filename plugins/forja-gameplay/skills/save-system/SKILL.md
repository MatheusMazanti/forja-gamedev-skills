---
name: save-system
description: Salva o progresso sem corromper, com cópia de segurança, versão e migração, em código testado de Godot e de navegador. Use quando o jogador perde o save, uma atualização quebra jogos antigos, ou quando pedirem "salvar jogo", "guardar o recorde", "autosave", "cloud save" ou "localStorage".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, unity, unreal, demo, script
---

# Save system

Perder o save é o único defeito que o jogador não perdoa. Os culpados são sempre os mesmos: o jogo morreu no meio da gravação, ou a versão dele mudou, para frente ou para trás. Os dois se resolvem no primeiro dia, e custam caro depois do lançamento.

## Quando usar

- Antes do primeiro teste com pessoas de fora.
- Toda vez que mudar o que é salvo.

**Não é esta skill:** opções de som e vídeo (`game-ui`) e teclas (`input-handling`), em arquivo separado (jogo web pequeno guarda tudo junto, em `references/web.md`); decidir o que persiste entre partidas (`economy-progression`).

## Peça assim

> Implemente save em **[Godot 4.8, Unity 6, Unreal 5.9 ou navegador]** com base no código da referência dessa engine: versão, soma de verificação, gravação em arquivo temporário com troca, cópia do último bom e migração em degraus. Salve **[fases, moedas, itens]**, por identificador e nunca por posição em lista. Autosave ao terminar fase. Ao abrir, trate separado: não existe, corrompido e de versão mais nova; nunca grave por cima de um save de versão mais nova, nem na cópia. Teste: arquivo cortado no meio, versão antiga, e dois autosaves seguidos sobre um save do futuro.

## Como fazer

1. **Salve decisões, não objetos.** Identificadores e números que recriam o estado; nada de cena inteira.
2. **Versione desde a versão 1.**
3. **Grave em arquivo temporário, confira e troque.** Renomear é uma operação só: ou existe o velho, ou o novo.
4. **Guarde o anterior como cópia** e recorra a ela quando a soma não bater.
5. **Migre em degraus:** 1→2, 2→3. Nunca edite um degrau já publicado.
6. **Recuse save do futuro na leitura e na gravação.** Acontece com quem volta para uma versão antiga na loja, ou joga em dois computadores com a mesma nuvem. Se a leitura só devolver "vazio", o jogo começa do zero e dois autosaves apagam o save novo e a cópia.
7. **Separe os motivos de não haver save.** Não existe: comece. Corrompido: avise antes de recomeçar. Versão mais nova: peça para atualizar.
8. **Autosave em momento seguro,** com ícone, e nunca no meio de uma queda.
9. **Apague com `apagar()`,** e nunca só o arquivo principal: a leitura recorre à cópia, e a partida perdida volta. Em jogo com corrida que acaba, a corrida mora em um arquivo e o progresso que fica (recorde, desbloqueio) em outro. No fim: grave o progresso, depois apague a corrida.
10. **Guarde saves reais de cada versão** e rode a migração neles no CI.

## Código

Abra só a referência da sua engine:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |
| Navegador | [references/web.md](references/web.md) | executado; recorde, opções e fases no `localStorage` |

Em Godot e Unity, a ordem é esta:

```text
gravar: 1. o save, ou a cópia dele, é de versão mais nova?  recuse e avise
        2. escreva tudo em save.tmp
        3. leia save.tmp de volta e confira a soma          reprovou: pare, o save antigo está inteiro
        4. save vira save.bak, só se save passar na soma    a cópia nunca recebe um arquivo corrompido
        5. save.tmp vira save

ler:    algum dos dois é de versão mais nova?  devolva "versão mais nova", mesmo com o outro bom
        save passa na soma?                    ele, depois da migração
        save.bak passa na soma?                ele, depois da migração
        nenhum dos dois existe?                "não existe"; senão, "corrompido"

apagar: 1. algum dos dois é de versão mais nova?  recuse e avise
        2. save.tmp, save.bak e só então save       se o jogo morre no meio, sobra o save de agora, e não o antigo
```

**No navegador,** `localStorage` já troca o valor inteiro ou recusa: não há `save.tmp`, e o que precisa de cuidado é o site que bloqueia, o espaço que acaba e a outra aba aberta. As recusas e a cópia são as mesmas.

**Onde não dá para trocar o nome do arquivo**, como nos slots da Unreal, use dois lugares e alterne: grave sempre no que não tem o save bom, leia de volta e confira. Um número que cresce a cada gravação diz qual é o mais novo. As duas recusas, a de versão mais nova e a de soma errada, não mudam.

O envelope em volta dos dados não pode mudar entre versões: a soma de verificação, a versão e o conteúdo. É por ele que uma versão antiga reconhece um save que ainda não existia. A soma cobre a versão também.

Quem recebeu "versão mais nova" e quer jogar mesmo assim precisa de outro arquivo, por exemplo `save2`.

Na Steam, o *Auto-Cloud* leva a pasta dos saves de um computador para o outro sem mudar o código. Cada referência diz qual é a pasta.

## Verifique

- Mate o processo 20 vezes durante a gravação: sempre abre um save válido.
- Grave duas vezes, perca a partida, feche e abra: o menu não oferece "Continuar".
- Compare o que abriu com o que foi salvo: a mesma ordem das chaves e os mesmos números, até a última casa.
- Um save de cada versão publicada ainda carrega.
- Jogue na versão nova, instale a anterior, passe por dois autosaves e volte para a nova: o progresso está lá.
- Instale em outro usuário, com acento no nome da pasta.
- No navegador: jogue em duas abas, em janela anônima e dentro de `<iframe sandbox="allow-scripts">`. O jogo abre em todas, e o recorde da outra aba não some.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs save-system`, `node bancada/csharp.mjs save-system`, `node bancada/cpp.mjs save-system`, `node bancada/scripts.mjs save-system` e `node bancada/visual.mjs save-system`.

## Armadilhas

- **Falha ao salvar sem aviso.** O jogador fecha achando que salvou. Mostre toda gravação que falhar.
- **O autosave que estava em curso** termina depois de `apagar()` e traz o save de volta. As referências com gravação em segundo plano esperam por ele ou o ignoram; no seu código, pare o autosave antes.
- **Item salvo por índice da lista.** Você insere um item no meio e a espada do jogador vira batata.
- **Referência a conteúdo removido:** troque por um padrão e avise.
- **Criptografar para impedir trapaça** em jogo de um jogador só atrapalha você.
- **Salvar todo quadro** engasga. Marque como alterado e grave no máximo a cada poucos segundos.

## Skills vizinhas

`unreal-savegame` cobre os atores de cada fase, os slots e o World Partition. `game-architecture` deixa o estado fácil de gravar. `procedural-generation` pede semente e versão do gerador. `ci-builds` roda os saves antigos. `inventory-items` e `dialogue-quests` dizem o que gravar, e os dois vão no mesmo arquivo.
