--!strict
-- O único Script do cliente. Fica em ReplicatedStorage com RunContext Client: em StarterPlayerScripts, rodaria duas vezes.
local CollectionService = game:GetService("CollectionService")
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local jogo = ReplicatedStorage:WaitForChild("Jogo")
local comprar = jogo:WaitForChild("Comprar") :: RemoteFunction
local Catalogo = require(jogo:WaitForChild("Catalogo"))
local eu = Players.LocalPlayer

-- Com StreamingEnabled, a peça chega e some durante o jogo. A etiqueta avisa das duas coisas, sem WaitForChild no mapa.
local moedas: { [BasePart]: boolean } = {}
local function chegou(peca: Instance)
	if peca:IsA("BasePart") then
		moedas[peca] = true
	end
end
CollectionService:GetInstanceAddedSignal("Moeda"):Connect(chegou)
CollectionService:GetInstanceRemovedSignal("Moeda"):Connect(function(peca)
	moedas[peca :: BasePart] = nil
end)
for _, peca in CollectionService:GetTagged("Moeda") do
	chegou(peca)
end

-- Uma conexão para todas as moedas, e não uma por moeda.
RunService.PreRender:Connect(function(dt)
	for peca in moedas do
		peca.CFrame *= CFrame.Angles(0, 2 * dt, 0)
	end
end)

-- O servidor muda o atributo; o cliente só mostra.
eu:GetAttributeChangedSignal("Moedas"):Connect(function()
	print("moedas:", eu:GetAttribute("Moedas"))
end)

UserInputService.InputBegan:Connect(function(entrada, usadaPelaInterface)
	if usadaPelaInterface then
		return
	elseif entrada.KeyCode == Enum.KeyCode.B then
		local certo, comprou, texto = pcall(comprar.InvokeServer, comprar, "pocao", 1)
		print(if certo then texto else "sem resposta do servidor", comprou)
	elseif entrada.KeyCode == Enum.KeyCode.R then
		MarketplaceService:PromptProductPurchase(eu, Catalogo.PACOTE_DE_MOEDAS) -- só abre a janela. Quem entrega é o ProcessReceipt
	end
end)
