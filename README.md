# 🌷 Tulip Garden

An endless, serene three.js tulip garden with generative ambient music and hidden
"I love you" notes in ~45 languages.

```bash
npm install
npm run dev      # http://localhost:5173
```

## Make it yours
| File | What it controls |
|---|---|
| `src/config/tulips.config.js` | tulip colours (petal + tip + weight), layout (`drifts` / `mixed` / `rows`), density, breeze, wander speed, golden-tulip rarity, music volume, love-note frequency |
| `src/config/personal.config.js` | a name / sender for a personal garden — leave empty for generic |
| `src/config/phrases.js` | the "I love you" phrases |

You can also add colours live from the ✿ panel (or press **G**). Panel tweaks are saved in the
browser until you edit `tulips.config.js` again (or hit "Reset to config file").

## Personalising the deployed site
Every field of `personal.config.js` can be set as an optional repo secret; unset ones fall back to the
file (empty = generic). Set with `gh secret set <NAME>`, then re-run the deploy.

| Secret | Field | Example |
|---|---|---|
| `PERSONAL_NAME` | `name` | `Likkiii` |
| `PERSONAL_FROM` | `from` | `Pavan` |
| `PERSONAL_INTRO_TITLE` | `introTitle` | `A garden for you` |
| `PERSONAL_INTRO_SUBTITLE` | `introSubtitle` | `every flower here grew for you` |
| `PERSONAL_GOLDEN_MESSAGE` | `goldenMessage` | `You found it.\nLove, me` |
| `PERSONAL_EXTRA_PHRASES` | `extraPhrases` | one per line: `You are my sunshine\|Just us` |
| `PERSONAL_NAME_CHANCE` | `nameChance` | `0.5` |

Secrets keep values out of the repo, but anyone who opens the site can see the result.

## Private personalised link
The deployed site is generic. To personalise it without putting names in the public repo or site,
generate a link that carries the config in the URL hash (never sent to the server):

```bash
npm run link -- --name "Ananya" --from "Pavan" --golden "You found it.\nLove, me" --phrase "You are my sunshine|Just us"
```

Only people with that link see the personal version. It is encoded, not encrypted: anyone who has
the link can decode it, so share it only with the person it's for.

## Controls
Toolbar (top-right): **Sound · Night · Wander · Full screen · Garden · ?**
- drag to look · **WASD** / arrows to walk
- click a tulip → it blooms and whispers a love note
- opens **full screen** when you enter — **F** or the toolbar button toggles it, and your choice is remembered (set `fullscreen: false` in `tulips.config.js` to start windowed)
- **Space** auto-wander · **N** night · **M** mute · **G** garden settings · **?** help
- 🤫 rare glowing **golden tulips** · type **love** anywhere

## How it works
- **Infinite garden** – 10 m tiles stream in around the camera and are recycled; each tile is seeded by its
  coordinates so the garden is always the same when you come back. Tulips are `InstancedMesh`es
  (procedural petals/stem/leaves) with a world-space wind shader.
- **Realism** – procedural veined, translucent petals, waxy leaves, bump-mapped soil, dense grass, soft shadows near you, LOD for distant tulips, bloom + vignette + grain. Set `quality: 'high'` if your machine struggles.
- **Music** – synthesised live with the Web Audio API (pad chords, pentatonic chimes, wind) — no audio files.
