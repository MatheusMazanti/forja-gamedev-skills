# Save system no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: arquivo cortado e adulterado, migração das versões 1 e 2, save de versão mais nova, disco cheio, pasta com acento e o jogo morto no meio da gravação.

## Salvar e abrir (testado em `demo/teste.gd`)

Copie [demo/salvar.gd](../demo/salvar.gd) e use assim. `ler()` devolve `estado` e `dados`; `gravar()` e `apagar()` devolvem `OK` ou o erro. `avisar(texto)` é a função do seu jogo que mostra uma mensagem na tela:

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

func acabou_a_corrida(caminho: String) -> void: # morreu, venceu ou desistiu. O progresso que fica mora em outro arquivo, gravado antes
	if Salvar.apagar(caminho) != OK: # e não DirAccess.remove_absolute(caminho): a cópia traria a corrida de volta
		avisar("Não foi possível apagar a corrida.")
```

O teste mata o jogo no meio da gravação. Em 10 mortes, gravar direto por cima do arquivo deixou os 10 saves ilegíveis; com `salvar.gd`, nenhum se perdeu. Ele também troca um número dentro do arquivo e confere que o jogo volta à cópia. E grava 2 MB onde só cabem 50 KB, como em um disco cheio: `gravar()` devolve erro e o save anterior fica inteiro. É a conferência do passo 3 que garante isso; sem ela, o arquivo cortado entra no lugar do bom e a resposta é `OK`.

Depois abre um save da versão seguinte, a 4, dispara dois autosaves e confere que nem o arquivo nem a cópia mudaram.

E apaga: com o jogo morto depois de cada arquivo removido, o que abre é o save de agora, e nunca o antigo.

O envelope é um JSON com `soma` e `conteudo` e, dentro de `conteudo`, `versao` e `dados`.

## Onde gravar

`user://`. Na Steam, configure o *Auto-Cloud* para essa pasta.

## Só no Godot

- **Queda de energia é outro caso.** O Godot fecha o arquivo sem mandar o sistema levá-lo ao disco ([código do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/drivers/unix/file_access_unix.cpp), aberto em 30/12/2026), e os últimos segundos podem sumir. Aí quem salva é a cópia. Deixe pelo menos 30 s entre dois autosaves, para os dois arquivos não estarem no ar ao mesmo tempo (30 s é ponto de partida).
- **JSON transforma todo número em `float`:** converta com `int()` ao usar como índice.
- **`JSON.stringify(dados)` sozinho muda o que você salvou.** Ele põe as chaves em ordem alfabética e escreve 0,30000000000000004 como 0,3 ([JSON.xml do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/JSON.xml), aberto em 30/12/2026). Em jogo de turnos, a partida reaberta segue outro caminho. `salvar.gd` usa `JSON.stringify(dados, "", false, true)`; faça o mesmo em qualquer outro arquivo.
- **Não use `ResourceLoader` para saves:** um `.tres` alterado roda o script que vier dentro dele só de ser carregado, e o teste mostra isso acontecendo.
- **Falha calada:** mostre um aviso quando `gravar()` não devolver `OK`.
