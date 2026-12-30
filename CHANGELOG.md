# O que mudou

Cada plugin tem a própria versão, no `plugin.json` dele. Aqui fica o que interessa a quem usa, do mais novo para o mais antigo.

## 30/12/2026

A Forja passou de 89 para 111 skills e deixou de ser só Godot e navegador.

### Novo

- **Unity:** plugin `forja-unity`, com testes e builds no CI, Addressables e Netcode, e código em C# em 26 skills. Compila contra a API conferida na documentação da Unity 6.3 e da 6.7. Não rodou no editor.
- **Unreal:** plugin `forja-unreal`, com personagem e Enhanced Input, IA, replicação e SaveGame; `unreal-workflow` refeita; e código em C++ em 14 skills. Compila contra a API conferida na documentação da 5.9. Não rodou no editor.
- **Outras engines e plataformas:** `phaser-workflow`, `godot-csharp`, `roblox-workflow`, `xr-games` e `monetization-iap`. A `engine-choice` diz o que fazer em Ren'Py, Defold, LÖVE, pygame, Bevy, GameMaker e RPG Maker.
- **Para qualquer jogo:** menus (`game-ui`), idiomas (`localization`), inventário (`inventory-items`), conversas e missões (`dialogue-quests`), turnos e cartas (`turn-based-systems`), física (`physics-fundamentals`), animação de sprites (`sprite-animation-2d`), Blender por script (`blender-automation`), celular (`mobile-release`), classificação indicativa (`age-rating-compliance`) e receitas por gênero (`genre-recipes`).
- **Ponto de partida de jogo web,** para copiar e crescer: 2D sem biblioteca em `game-architecture` (`assets/web-2d`), 3D em `threejs-workflow` (`assets/base-3d`, com céu, sombra, brilho e qualidade que se ajusta sozinha) e Phaser em `phaser-workflow` (`assets/modelo`).
- **Jogos de exemplo** em `examples/`, feitos com as skills, para jogar e copiar.
- **Um README e um ícone por plugin**, README em inglês, guia para quem está começando e modelos de issue.

### Consertado

- **209 defeitos** achados em uma avaliação e em revisões independentes, cada um com um teste que reprova se ele voltar. A lista está em [docs/DEFEITOS.md](docs/DEFEITOS.md). Os que mais mudam o resultado: o save que sumia quando a pessoa voltava para uma versão antiga do jogo, o cliente de rede que podia correr 16 vezes mais rápido, os inimigos que paravam de atacar para sempre e a licença "CC BY-NC" que passava como liberada para venda.
- **O texto e o código não se separam mais.** O código das skills é copiado do arquivo que roda nos testes, e o validador reprova diferença.

### Saiu

- `talos-engine`: a engine é fechada, por convite, e não dá para ensinar com seriedade. Virou uma linha em `engine-choice`.

### Se você já usava

- Atualize com `/plugin marketplace update forja` e `/plugin update <plugin>@forja`.
- Usa Unity ou Unreal? Instale também `forja-unity` ou `forja-unreal`.

## 27/12/2026

Primeira versão: 15 plugins e 89 skills, com demos em three.js, testes no Godot e scripts com autoteste.
