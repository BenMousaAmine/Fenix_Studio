# Builder: adding a scene kind

1. Write `kit/scenes/<kind>.ts` with `defineScene`: `name`, `slots` (`panel` for split, `full`), `props` as a zod
   schema, `cues`, `box` and `render`. Draw inside `framed()` so text stays in the safe area.
2. Animate with the animator (GSAP, deterministic) or with `threeScript` for WebGL: the same plan must give the same
   frames. Cues are the moments the scene reacts to.
3. Register the scene in `kit/scenes/index.ts`.
4. Add its `FenixBlock` to `kit/catalog/fenix.ts`: `kind`, `layout`, `guide`, titles and descriptions in en, it and fr,
   tags, duration, sample props and cues. `guide` is what the director reads: start with the layouts in brackets, then
   what it shows, its props with their limits, its cues (mark required ones and lists), and when to use it.
5. Run `node kit/cli.ts guides`: the scene lists in `docs/guides/` are generated from the catalog and are never edited
   by hand.
6. Run `npm run typecheck`, `npm test` and `node kit/cli.ts previews <kind>`.
