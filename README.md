<p align="center"><img src="docs/banner.png" alt="Manga Library: your manga, on a shelf you can open" width="100%"></p>

<p align="center"><b>English</b> · <a href="README.es.md">Español</a></p>

# Manga Library

A Windows app to read the manga you already have on your computer. Each file becomes a volume on a shelf, and opens as a 3D book that reads right to left, like a Japanese volume.

> [!WARNING]
> **This is a very early beta.** Expect bugs and missing features. Keep your original files: the app works on its own copy and never changes them. If something breaks, please [open an issue](../../issues).

## Features

- Opens **PDF, CBR and CBZ** files.
- **3D book** with pages you can drag, or a **flat view** with one page at a time.
- Recognizes double-page spreads and keeps them together.
- Groups volumes by **manga**: pick one when you add them, or create a new one. Then filter the shelf.
- Remembers your page, and lets you continue reading or go on to the next volume.
- Favorites and read marks.
- **English and Spanish.** Change it at the bottom of the menu. The app starts in Spanish.
- Works offline. No account, and your library stays on your computer.

Manga Library does not include or download any manga.

## Install

1. Download `Manga Library Setup` from [Releases](../../releases).
2. Open it, choose your language and accept the terms. Windows may warn you because the installer is not signed yet: choose **More info**, then **Run anyway**.
3. Drag your files into the window.

It needs Windows 10 or later, 64-bit, and graphics acceleration.

## Controls

| Action | How |
|---|---|
| Next page | Click the left page, drag it to the right, `←` or space |
| Previous page | Click the right page, drag it to the left, or `→` |
| Go to a page | Click “Page 1 of 188”, type the number and press `Enter` |
| Zoom | Mouse wheel, `+`, `-`, `0` |
| Cover / end | `Home` / `End` |
| Full screen | `F11` |
| Back to the library | `Esc` |

## Known limits

- Files with a password and RAR files split into parts do not open.
- The app keeps a copy of each volume, so your library takes up extra disk space. It is stored in `%APPDATA%\Manga Library\library`.

## Development

You need [Node.js](https://nodejs.org) 24 or later.

```sh
npm install
npm run dev    # run with live reload
npm test       # run the tests
npm run dist   # build the Windows installer in dist/
```

Built with Electron, React, Three.js, PDF.js, yauzl and node-unrar-js, which includes the UnRAR source by Alexander Roshal.

## License

[MIT](LICENSE). It covers the code, not the round profile picture in the banner.
