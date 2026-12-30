--!strict
-- Preços à vista do cliente, para ele desenhar a loja. O servidor lê a cópia dele: mudar esta tabela no cliente não muda o preço.
local Catalogo: { [string]: { nome: string, preco: number } } = {
	pocao = { nome = "Poção", preco = 25 },
	tocha = { nome = "Tocha", preco = 10 },
}

return Catalogo
