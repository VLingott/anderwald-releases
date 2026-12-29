# Download page of Ziellos

A static site made with [Astro](https://astro.build). The browser gets three small scripts: one finds out the visitor's system, one paints the pictures over each other, one makes a push of the mouse wheel exactly one step. Without them the page shows all downloads and the forest in winter. Nothing is loaded from other servers.

## Use

```sh
bun install
bun run dev          # http://localhost:4321, with the real release data
bun run dev:sample   # the same with an invented release
bun run build        # checks types and writes dist/
bun run preview      # shows dist/
```

The first build encodes all pictures and takes about half a minute; later ones reuse them.

## Releases

The files lie in the releases of the public repository named by `REPOSITORY` in `src/release.ts`. The site only links to them. Visitors never call the GitHub API, because the data of the current release is part of the site:

1. Publish the release with the tag `v<version>` and the files `ziellos-<version>-windows-x86_64.zip`, `ziellos-<version>-linux-x86_64.tar.gz` and `SHA256SUMS`.
2. Fill in `src/release.json` in the form of `src/release.sample.json`: version (`1.2.3`), date (`YYYY-MM-DD`), and name and size in bytes of both packages. `{ "release": null }` means "not released yet".
3. Build and upload.

The build stops if a name does not match the version or a size is not a positive number. It does not check that the files are on GitHub. The sample is read only by `dev:sample`, never by a build.

## Upload

`wrangler.jsonc` names the domain. The API token needs the rights of the Cloudflare template "Edit Cloudflare Workers" and comes from a file outside the repository:

```sh
bun run build
CLOUDFLARE_API_TOKEN="$(cat ~/.config/ziellos-website/cloudflare-token)" bunx wrangler deploy
```

## Parts

- `src/pages/index.astro`: the page, the list of pictures and the scrap of paper
- `src/components/Seasons.astro`: the forest in four seasons, the first picture
- `src/components/stage.ts`: a WebGL canvas stands still in front of the scrolling pictures and hides them. The scroll position only says which step is wanted. A shader gives every block of the screen a time at which the next picture reaches it, from the left (or from the right when going back) with blotches in it. On the first step the seasons follow each other by themselves. Upright screens show two pictures under each other with a blotched border. Only the first picture is part of the page; the others are fetched for the step on screen and its neighbours, in the size the screen needs, and dropped again further away. With less motion wanted, the pictures change at once and the seasons rest. Without scripts or a graphics card, the pictures themselves scroll by.
- `src/components/steps.ts`: one push of the wheel or touchpad is one step, then further pushes are ignored for 1.3 seconds. A touchpad keeps sending ever weaker pushes after the fingers have left; these do not count as new ones. Swipes and keys get the same steps from CSS scroll snapping.
- `src/components/Downloads.astro`: the links, the note about the system, version and date
- `src/components/Shot.astro`: a picture in AVIF and WebP in several sizes
- `src/components/Page.astro`: head of the page and basic styles

Fonts: Jersey 10 and Kalam, both under the SIL Open Font License, served by the site itself.

## Pictures

All are pictures from the game, only cropped, scaled and compressed. The program renders 1920x1080 without a window. Larger ones come from an invisible window:

```sh
gamescope --backend headless --force-windows-fullscreen -W 3840 -H 2160 -w 3840 -h 2160 -- \
  ziellos --measure --no-sound <options> --export-image <file.png>
```

| Picture | Size | Options |
| --- | --- | --- |
| `winter` | 5120x2160, 3840 from 150 | `--start 148,-13 --pitch 28 --distance 50 --time 10 --world-age 20.72` |
| `spring` | 5120x2160, 3840 from 150 | `--start 148,-13 --pitch 28 --distance 50 --time 7.4 --world-age 19.88` |
| `summer` | 5120x2160, 3840 from 150 | `--start 148,-13 --pitch 28 --distance 50 --time 18.2 --world-age 20.1` |
| `autumn` | 5120x2160, 3840 from 150 | `--start 148,-13 --pitch 28 --distance 50 --time 16.9 --world-age 20.42` |
| `pond` | 3840x2160 | `--near-animal mallard --start 60,250 --pitch 25 --distance 4 --time 7.5 --world-age 20.02` |
| `forest` | 3840x2160 | `--start 88,-47 --first-person --pitch 2 --time 7.2 --world-age 20.42 --yaw 80` |
| `lantern` | 3840x2160 | `--start 1959,2379 --pitch 16 --distance 6.2 --time 21 --world-age 20.45 --yaw 112 --held-light --players 1` |
| `moor` | 3840x2160 | `--start -131,120 --pitch 25 --distance 26 --time 7 --world-age 20.12 --yaw 80` |
| `snow` | 5120x2160, 3840 from 100 | `--start 1959,2379 --pitch 20 --distance 55 --time 7 --world-age 20.72 --yaw 35` |

`map` (5120x2160, left 3840) shows the normal game, because `--measure` draws the map only at 1920x1080. It ran in the same window with its own `XDG_DATA_HOME` and `XDG_CONFIG_HOME` and the options `--start 1959,2379 --map --map-span 135 --world-age 20.42 --time 12`. `gamescopectl screenshot <file.png>` took the picture.
