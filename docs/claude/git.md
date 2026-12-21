# Git, branches y commits

El usuario es el único que commitea. Claude prepara los cambios; commit, push y merge a `main` los hace el usuario (merge local). `main` es lo que deploya Vercel.

## ¿Main o branch?

**Directo en `main`** (sin branch):
- Logos e imágenes de `public/`.
- Textos, colores, constantes.
- Un fix chico en 1-2 archivos, sin cambios de queries ni de estructura.

**Branch nueva** — `feat/`, `fix/`, `refactor/` o `data/` + slug kebab-case corto (ej. `feat/team-profiling-filter`):
- Sección o página nueva.
- Cambios en varios archivos.
- Queries, RPC o esquema de Supabase.
- Refactors y trabajo de performance.
- Fases del ROADMAP.
- Todo lo que quede "wip" o lleve más de una sesión.

## Procedimiento

- Al empezar una implementación, decir en una línea la decisión ("va a main" / "branch `feat/x`") y seguir; el usuario puede corregir. Si no está claro, preguntar.
- Crear la branch solo desde `main` con el working tree limpio: `git switch -c <tipo>/<slug>`. Si hay cambios sin commitear o ya se está en otra branch, preguntar antes.
- Claude **nunca** hace: `commit`, `push`, `merge`, `rebase`, `reset --hard`, descartar cambios (`checkout -- …`, `checkout .`, `restore`), `clean -f`, `branch -D`, `stash drop/clear`. Lo bloquea el hook `.claude/hooks/git-guard.mjs`.
- Al terminar: los cambios quedan en el working tree. Decir en qué branch están, listar los archivos tocados y el resultado de `tsc`/`build`. No ofrecer commitear.
