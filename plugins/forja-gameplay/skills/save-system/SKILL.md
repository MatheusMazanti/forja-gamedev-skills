---
name: save-system
description: Salva o progresso sem corromper, com gravação atômica, cópia de segurança, versão e migração entre atualizações, em código de Godot testado. Use quando o jogador perde o save, uma atualização quebra jogos antigos, o arquivo corrompe, ou quando pedirem "salvar jogo", "autosave", "cloud save" ou "localStorage".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Save system

Perder o save é o único defeito que o jogador não perdoa. Os culpados são sempre os mesmos: o jogo morreu no meio da gravação, ou a versão dele mudou, para frente ou para trás. Os dois se resolvem no primeiro dia, e custam caro depois do lançamento.

## Quando usar

- Antes do primeiro teste com pessoas de fora.
- Toda vez que mudar o que é salvo.

**Não é esta skill:** ajustes de vídeo e teclas (arquivo separado, mesmo cuidado); decidir o que persiste entre partidas (`economy-progression`).

## Peça assim

> Implemente save em **[Godot 4.8]** com base em `demo/salvar.gd`: versão, soma de verificação, gravação em arquivo temporário com troca, cópia do último bom e migração em degraus. Salve **[fases, moedas, itens]**, por identificador e nunca por posição em lista. Autosave ao terminar fase. Ao abrir, trate separado: não existe, corrompido e de versão mais nova; nunca grave por cima de um save de versão mais nova, nem na cópia. Teste: arquivo cortado no meio, versão antiga, e dois autosaves seguidos sobre um save do futuro.

## Como fazer

1. **Salve decisões, não objetos.** Identificadores e números que recriam o estado; nada de cena inteira.
2. **Versione desde a versão 1.**
3. **Grave em arquivo temporário, confira e troque.** Renomear é uma operação só: ou existe o velho, ou o novo.
4. **Guarde o anterior como cópia** e recorra a ela quando a soma não bater.
5. **Migre em degraus:** 1→2, 2→3. Nunca edite um degrau já publicado.
6. **Recuse save do futuro na leitura e na gravação.** Acontece com quem volta para uma versão antiga na loja, ou joga em dois computadores com a mesma nuvem. Se a leitura só devolver "vazio", o jogo começa do zero e dois autosaves apagam o save novo e a cópia.
7. **Separe os motivos de não haver save.** Não existe: comece. Corrompido: avise antes de recomeçar. Versão mais nova: peça para atualizar.
8. **Autosave em momento seguro,** com ícone, e nunca no meio de uma queda.
9. **Guarde saves reais de cada versão** e rode a migração neles no CI.

## Código

### Godot 4 (testado em `demo/teste.gd`)

Copie [demo/salvar.gd](demo/salvar.gd) e use assim. `ler()` devolve `estado` e `dados`; `gravar()` devolve `OK` ou o erro. `avisar(texto)` é a função do seu jogo que mostra uma mensagem na tela:

```gdscript demo/teste.gd#uso
const JOGO_NOVO := {"moedas": 0, "fases": {}} # o estado de quem começa; ponha aqui os campos do seu jogo

func abrir(caminho: String) -> Dictionary:
	var save := Salvar.ler(caminho)
	match save.estado:
		Salvar.Estado.PRONTO: return save.dados
		Salvar.Estado.CORROMPIDO: avisar("O save e a cópia estão danificados.")
		Salvar.Estado.VERSAO_NOVA: avisar("Save de uma versão mais nova. Atualize o jogo para continuar.")
	return JOGO_NOVO.duplicate(true)

func autosave(caminho: String, dados: Dictionary) -> void:
	if Salvar.gravar(caminho, dados) != OK:
		avisar("Não foi possível salvar.") # nunca falhe calado: o jogador fecha achando que salvou
```

O teste mata o jogo no meio da gravação. Em 10 mortes, gravar direto por cima do arquivo deixou os 10 saves ilegíveis; com `salvar.gd`, nenhum se perdeu. Ele também troca um número dentro do arquivo e confere que o jogo volta à cópia. E grava 2 MB onde só cabem 50 KB, como em um disco cheio: `gravar()` devolve erro e o save anterior fica inteiro. É a conferência do passo 3 que garante isso; sem ela, o arquivo cortado entra no lugar do bom e a resposta é `OK`.

Depois abre um save da versão 99, dispara dois autosaves e confere que nem o arquivo nem a cópia mudaram. Quem quiser jogar mesmo assim precisa de outro arquivo, por exemplo `save2.json`.

Queda de energia é outro caso. O Godot fecha o arquivo sem mandar o sistema levá-lo ao disco ([código do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/drivers/unix/file_access_unix.cpp), aberto em 30/12/2026), e os últimos segundos podem sumir. Aí quem salva é a cópia. Deixe pelo menos 30 s entre dois autosaves, para os dois arquivos não estarem no ar ao mesmo tempo (30 s é ponto de partida).

O envelope não pode mudar entre versões: `soma`, `conteudo` e, dentro dele, `versao`. É por ele que uma versão antiga reconhece um save que ainda não existia.

JSON transforma todo número em `float`: converta com `int()` ao usar como índice. Não use `ResourceLoader` para saves: um `.tres` alterado roda o script que vier dentro dele só de ser carregado, e o teste mostra isso acontecendo.

### Navegador

- `localStorage`: até uns 5 MB, síncrono. Serve para jogo pequeno.
- `IndexedDB`: para o resto. Peça `navigator.storage.persist()`; o navegador pode apagar os dados.
- Em portal de terceiros (iframe), o armazenamento pode estar bloqueado. Trate a exceção e ofereça exportar o save em texto.

### Onde gravar

`user://` no Godot. `Application.persistentDataPath` na Unity (não executado aqui; confirme na sua versão). Na Steam, configure o *Auto-Cloud* para essa pasta, sem mudar o código.

## Verifique

- Mate o processo 20 vezes durante a gravação: sempre abre um save válido.
- Um save de cada versão publicada ainda carrega.
- Jogue na versão nova, instale a anterior, passe por dois autosaves e volte para a nova: o progresso está lá.
- Instale em outro usuário, com acento no nome da pasta.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs save-system`.

## Armadilhas

- **Falha ao salvar sem aviso.** O jogador fecha achando que salvou. Mostre quando `gravar()` não devolver `OK`.
- **Item salvo por índice da lista.** Você insere um item no meio e a espada do jogador vira batata.
- **Referência a conteúdo removido:** troque por um padrão e avise.
- **Criptografar para impedir trapaça** em jogo de um jogador só atrapalha você.
- **Salvar todo quadro** engasga. Marque como alterado e grave no máximo a cada poucos segundos.

## Skills vizinhas

`game-architecture` deixa o estado fácil de gravar. `procedural-generation` pede semente e versão do gerador. `ci-builds` roda os saves antigos.
