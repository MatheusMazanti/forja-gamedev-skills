# Recast Navigation na web

**Prova:** não executado aqui; confirme na sua versão. Só o pacote foi conferido no npm.

[recast-navigation](https://www.npmjs.com/package/recast-navigation) 0.44.0 (MIT) traz Recast, Detour e DetourCrowd em WebAssembly, com `@recast-navigation/three` para gerar a partir de malhas do three.js.

Os números são os do [SKILL.md](../SKILL.md). O Recast mede o agente em células, e não em metros: divida o raio pela largura da célula, e a altura e o degrau pela altura dela.

Fonte: [Recast.h](https://github.com/recastnavigation/recastnavigation/blob/main/Recast/Include/Recast.h), as unidades de `rcConfig` (aberta em 30/12/2026).
