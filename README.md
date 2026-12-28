# BitShelf

A vanilla JavaScript library and player for NES and SNES game files, with TAS tools and cheats. You supply the games. EmulatorJS 4.2.3 runs the WebAssembly cores.

![Illustration of the BitShelf library](bitshelf-preview.svg)

## Run

Serve this whole folder over HTTPS or localhost. `file://` does not work.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. To keep an existing library when upgrading, use the same browser profile and the same address as before.

## Offline

The font, emulator, cores and artwork load from this folder. The EmulatorJS update check, CDN core fallback and netplay server address were removed, and the Content Security Policy blocks other origins. There is no service worker, so a remotely hosted copy still needs its host.

## TAS tools

Open **TAS** in the player.

| Control | Result |
| --- | --- |
| P | Pause or resume |
| . | Forward one frame |
| , | Back one frame while a movie is open |
| Record | Start a movie, stop, or continue from the current frame |
| Play | Replay the movie from its start |
| Speed | 10% to 400% |
| Hold buttons | Click to hold, again for autofire, again to release |
| Input grid | Click or drag to edit inputs; click a frame number to go there |
| Import / Export | `.bstas` movie files |

Recording continues from an earlier frame by replacing everything after it. A movie starts from a save state and only plays on the core that recorded it. Loading a state or restarting stops the movie. Movies are not compatible with FCEUX or BizHawk.

## Cheats

Open **Cheats** in the player, or use **••• → Cheats** in the library. Paste one code per line, with an optional name after it.

| System | Formats |
| --- | --- |
| NES | Game Genie `SXIOPO`, memory codes `075A:09` or `C100?42:77` |
| SNES | Game Genie `1234-5678`, Pro Action Replay `7E0DBE63` |

NES memory codes below `8000` need the FCEUmm core. Turning cheats on or off while a movie is recorded changes how it replays.

## Browser problems

Settings → **Check this browser** shows what is blocked. If storage is blocked, games can still be played but are lost when the tab closes. In Brave, turning Shields off for the site is the fallback.

## Storage

IndexedDB database `BitShelf`, version 1:

- `games`: file copies, titles, favorites, last played, memberships
- `libraries`: collections
- `options`: preferences (`1`), cheats (`cheats:<game id>`), movies (`movie:<game id>`)

Save files and states are kept by EmulatorJS in its own databases. There is no sync or library backup.

## Code

- `index.html`: library page
- `assets/player.html`: player frame
- `assets/app/`: artwork, cheats, TAS, player and styles
- `assets/data/`: modified EmulatorJS, English text and non-threaded cores

## Not verified

Brave, real commercial games, physical gamepads and real cheat codes on SNES.

## Licensing

No ROMs or BIOS files are included. DM Sans uses the SIL Open Font License. EmulatorJS is GPL-3.0 and is modified here. Cores have their own licenses, including Snes9x's noncommercial restriction. See `assets/notices` and `assets/font/LICENSE`.
