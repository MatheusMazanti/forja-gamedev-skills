# Forja

[Português](README.md) · **English**

Skills that teach AI agents to make games, from the first prototype to release, in Godot, Unity, Unreal, the browser and Roblox. It works as a Claude Code plugin and with any agent that reads the open [Agent Skills](https://agentskills.io) format, such as Cursor and Codex.

**The skills are written in Brazilian Portuguese.** Agents read them without trouble, and Claude answers in the language you write in. You will only notice when you open the files yourself.

![A race track in nine frames, from colored blocks to a sunset with fog, reflections and flames](plugins/forja-nucleo/skills/visual-upgrade-ladder/demo/antes-depois.jpg)

The image above was made by the library itself: one scene, eight techniques applied in order, with no texture or model file.

"Make it realistic" and "fix the lag" tell an AI nothing. "Soft shadows, sun at 25°, 2048 shadow map covering 36 m" tells it everything. Each skill carries the name of the technique, a prompt ready to copy, starting numbers, the code, and a way to prove it worked.

There are **111 skills in 17 plugins**. 88 have code that runs in this repository's tests.

## First time?

You don't need to know how to program. You need an idea and the patience to test.

1. **Install an agent.** [Claude Code](https://code.claude.com/docs/en/overview) is the simplest way: a program where you chat and it edits the game's files.
2. **Create an empty folder** for the game and open the agent inside it.
3. **Paste these three lines,** one at a time:

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-nucleo@forja
/plugin install forja-gameplay@forja
```

4. **Ask in your own words.** A good first request:

```text
I want to make a platformer for the browser, with a cat that jumps across rooftops.
I have never made a game. Help me start with the smallest piece that is already fun.
```

5. **Play what it makes** and say how it felt: "the jump is heavy", "I didn't know where to go". The agent turns that into a technique and fixes it.

Want to see a finished game first? There are three right below, with open code to copy.

## Games made with these skills

Three small, complete games, made by agents that had only the Forja skills at hand. All art, music and effects are code: there is not a single image, model or sound file.

| | |
|---|---|
| ![A caramel dog jumps on a beetle, and night turns into day around it](examples/plataforma-web/captura.jpg) | **[Vira-Lua](examples/plataforma-web/LEIAME.md)**, a browser platformer. Every jump turns day into night: the sun platforms hold by day, the moon ones by night. |
| ![A folk singer duels the Headless Mule, in Brazilian woodcut style](examples/cartas-godot/captura.jpg) | **[Peleja](examples/cartas-godot/LEIAME.md)**, a card game in Godot. A sung duel in the style of Brazilian *cordel*: a card that rhymes with the previous verse counts double. |
| ![A car crosses a puddle that reflects the dusk sky and the bunting](examples/corrida-three/captura.jpg) | **[Lusco-Fusco](examples/corrida-three/LEIAME.md)**, a three.js racer. Every puddle keeps a piece of the sky: drifting through it gathers light for the boost. |

All three play in English too. Their authors wrote down where the skills fell short, and those gaps became fixes. Bots play all three from start to finish on every change. Whether they feel good, only you can say.

## Your engine

| You use | Install | How the code was checked |
|---|---|---|
| **Godot** | `forja-engines`, `forja-gameplay` | runs in Godot 4.8 |
| **Browser** (three.js, Phaser, Canvas) | `forja-engines`, `forja-gameplay` | runs in Chromium |
| **Unity** | `forja-unity`, `forja-engines`, `forja-gameplay` | compiles against the checked API, and the logic is tested; it has not run in the editor |
| **Unreal** | `forja-unreal`, `forja-engines`, `forja-gameplay` | compiles against the checked API, and the logic is tested; it has not run in the editor |
| **Roblox** | `forja-engines` | the logic runs in the official Luau binary against fake services; it has not run in Studio |
| **Ren'Py, Defold, LÖVE, pygame, Bevy, GameMaker, RPG Maker** | `forja-nucleo`, `forja-design` | no code of its own: the techniques, the order and the numbers still apply |
| Not chosen yet | `forja-nucleo`, `forja-engines` | ask `engine-choice` for help |

## Install

**Claude Code.** Add Forja once and install only what the project needs:

| Where you are | Install |
|---|---|
| Starting from zero | `forja-nucleo`, `forja-design`, `forja-engines` |
| Building the systems | `forja-gameplay`, `forja-qualidade` |
| Improving 3D visuals | `forja-materiais`, `forja-iluminacao`, `forja-efeitos`, `forja-geometria` |
| 2D game | `forja-2d`, `forja-gameplay` |
| Slow or heavy | `forja-performance` |
| Ready-made libraries, or an AI connected to the editor | `forja-ferramentas` |
| Sound | `forja-audio` |
| Releasing on the web, Steam or mobile | `forja-lancamento` |

**Cursor, Codex and other agents.** In the project folder, with [Node](https://nodejs.org) installed:

```bash
npx skills add MatheusMazanti/forja-gamedev-skills --list                 # shows all of them
npx skills add MatheusMazanti/forja-gamedev-skills --skill forja --skill character-controller
```

Checked on 30 December 2026 with `skills` 1.13.1, in Claude Code, Cursor and Codex.

**Everything at once.** `/plugin install forja-completa@forja`. The descriptions of the 111 skills take about 12 thousand tokens, measured with `/context` on 30 December 2026, and Claude Code reserves [1% of the window](https://code.claude.com/docs/en/skills) for the list of all skills. What doesn't fit loses its description, and the skill stops opening by itself. Installing by parts avoids the problem. If you prefer everything, raise the budget in the project's `.claude/settings.json`: `0.02` on a 1 million token window, `0.08` on a 200 thousand one.

```json
{ "skillListingBudgetFraction": 0.02 }
```

## How far to trust it

Every skill states where its confidence comes from:

- **Executed:** three.js 0.188 in headless Chromium, Godot 4.8, and scripts with a self-test. Every test has the opposite proof: code broken on purpose must fail it.
- **Compiles, with tested logic:** Unity C# and Unreal C++. Both compile against engine signatures checked one by one in the official documentation (Unity 6.3 and 6.7, Unreal 5.9). Roblox Luau runs in the official interpreter, against fake services.
- **Read at the source:** official code, package or page, with link and date.
- **Practice:** advice from the field, with no executable proof.

**Nothing for Unity, Unreal or Roblox Studio has run in the editor,** and those excerpts say so. Did you test one? [Tell us](https://github.com/MatheusMazanti/forja-gamedev-skills/issues/new/choose): it helps a lot. Store rules and laws change: check the official page. The numbers are starting points, to be tuned in your game.

## More

Full list with the origin and proof of each skill: [docs/CATALOGO.md](docs/CATALOGO.md). What changed in each version: [CHANGELOG.md](CHANGELOG.md). How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md). These pages are in Portuguese, and issues in English are welcome.

## License

[MIT](LICENSE): use, change and distribute it, commercial games included, keeping the copyright notice. The code example in the `terrain3d` skill comes from the Terrain3D project, also MIT, and is credited in place. The tools the skills mention have their own licenses.
