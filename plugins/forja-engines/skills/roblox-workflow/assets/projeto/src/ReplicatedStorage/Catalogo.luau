--!strict
-- O que está à venda, à vista do cliente, para ele desenhar a loja. O servidor lê a cópia dele: mudar esta tabela no cliente não muda o preço.
local itens: { [string]: { nome: string, preco: number } } = {
	pocao = { nome = "Poção", preco = 25 },
	tocha = { nome = "Tocha", preco = 10 },
}

return {
	itens = itens, -- pagos com a moeda do jogo
	PACOTE_DE_MOEDAS = 123456, -- pago em Robux: troque pelo ID do seu Developer Product
}
