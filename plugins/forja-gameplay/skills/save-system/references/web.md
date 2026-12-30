# Save system no navegador

**Prova:** não executado aqui; confirme na sua versão.

A ordem de gravar e de ler é a do `SKILL.md`. O que muda é onde guardar:

- `localStorage`: até uns 5 MB, síncrono. Serve para jogo pequeno.
- `IndexedDB`: para o resto. Peça `navigator.storage.persist()`; o navegador pode apagar os dados.
- Em portal de terceiros (iframe), o armazenamento pode estar bloqueado. Trate a exceção e ofereça exportar o save em texto.

Jogo de Unity ou de Godot exportado para a web usa a referência da própria engine.
