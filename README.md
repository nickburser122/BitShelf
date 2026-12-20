# BitShelf

BitShelf is a vanilla JavaScript library and player for NES and SNES game files. You supply the games. EmulatorJS runs the WebAssembly cores.

![Illustration of the BitShelf library with a tabby cat above a lake and an empty ROM drop zone](bitshelf-preview.svg)

*Illustration, not a captured screenshot.*

## One-time setup

The binary assets are **not included** in the source files. On a connected computer with Python 3.9+, run this in the project folder:

```sh
python3 install-assets.py
```

The installer uses Python’s standard library to retrieve versioned packages from `registry.npmjs.org`, check their SHA-512 digests against registry metadata and populate `assets/`. No npm client, Vite or JavaScript build step is required. The installer does not upload games. It installs:

- DM Sans Variable from Fontsource 5.3.1, including its license.
- EmulatorJS 4.2.3, including its loader, scripts, styles, compression helpers and translations.
- Nestopia, FCEUmm and Snes9x core packages for 4.2.3. This release does not ship bsnes. Older bsnes preferences use Snes9x instead. Save states may not transfer between cores.

## Run locally or deploy

Copy `index.html` and the **entire generated `assets/` directory** together to the target machine or static HTTPS host. The preview SVG is only for this README. The installer does not run in the browser.

For a local server, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). Keep the server running. Keep the same browser profile, protocol, hostname and port to access the same library. Opening `index.html` directly with `file://` is not supported.

## Network behavior

- The landscape, icons and cartridge artwork are drawn inline. The font and emulator load from the app’s own origin. Missing fonts fall back to system fonts. Missing emulator files prevent playback.
- The page’s Content Security Policy restricts external resource loads and connections, including CDN fallbacks. Third-party code may report blocked requests in the console. The app has no ROM upload endpoint; the local player receives a blob URL and can access the game file.
- For disconnected use, serve the files on the same machine. A remote website still needs a connection to its host. There is no service worker or offline website cache.
- To check: disconnect the computer from the internet, keep the local server running, disable browser caching in Developer Tools, reload the page and launch a game for each core. Inspect the Network panel for missing files or successful requests outside the local origin.

## Import and play

1. Select **New library** to create a collection, or start in **All games**.
2. Open **Import games** and choose **Choose files** or **Choose folder**. You can also drag files onto the page.
3. Select a cartridge or game title to open the player.
4. Use the player toolbar to configure controls or save a state. Save before selecting **Exit game**.

| System | Uncompressed files | Default core | Alternative |
| --- | --- | --- | --- |
| NES | `.nes` | Nestopia | FCEUmm |
| SNES | `.sfc`, `.smc` | Snes9x | — |

- Folder imports scan subfolders where directory selection is supported. They do not recreate folder structures or watch for changes.
- Extract archives first. Empty files and unrecognized extensions are skipped. The extension determines the system, not whether the game will run.
- Identical files are treated as one game. Importing into another collection adds a membership rather than a second copy.
- The gear button changes the NES core for subsequent launches.

## Organize and delete

| Action | Result |
| --- | --- |
| Select the heart | Adds or removes a favorite. |
| Open **Recent** | Lists games that reported a successful start, most recent first. Does not resume a save state. |
| Search or select NES/SNES | Filters the current view. |
| Select grid or list | Changes the layout for this session. |
| Open **•••** on a game | Rename the display title or edit memberships. A game can belong to several collections. |
| Uncheck a library and save | Removes the game from that collection only. |
| **Libraries → pencil → Delete** | Removes the collection. Games remain in **All games**. |
| **Game → ••• → Delete** | Deletes the browser copy and its memberships. Leaves the original file alone and does not explicitly erase emulator saves. |

## Storage and limitations

IndexedDB holds the imported game copies, titles, favorites, recent-play timestamps, library memberships and core preferences. Browser cleanup, quotas and private browsing can affect persistence. There is no sync or library backup feature. Keep separate backups of games and saves.

On HTTPS and localhost, content hashes identify games to the player. Reimporting the same bytes can reuse that identifier. Save recovery is not guaranteed.

The installer and live browser playback have not been tested here. There are no verified compatibility, controller, save restoration, offline or accuracy benchmarks. Performance depends on the device, browser, game and core.

## Licensing

No ROMs or BIOS files are included. Only use files you have the right to use. There is no BIOS picker. Some games requiring extra firmware may not run.

DM Sans uses the SIL Open Font License. [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) and [the cores](https://emulatorjs.org/docs4devs/cores/) have separate licenses. Review distribution and source obligations before publishing or hosting, especially [Snes9x’s noncommercial restrictions](https://github.com/snes9xgit/snes9x/blob/master/LICENSE). This README does not grant rights to games or third-party software.
