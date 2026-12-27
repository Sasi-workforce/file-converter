# File converter

A file converter that looks and sounds like an old photocopier. It runs entirely on your own device: files are never uploaded, there is no account, and it works offline.

![File converter, with sample pages on the glass and the control panel on the right](docs/screenshot.png)

## What it does

| | |
|---|---|
| **Opens** | PDF, Word, Excel, PowerPoint, EPUB, OpenDocument text, Markdown, HTML, CSV, text and code files, JPG, PNG, WebP, HEIC, TIFF, SVG, zip |
| **Saves** | PDF, Word, Excel, PowerPoint, EPUB, Markdown, HTML, text, PNG, JPG, WebP |
| **Pages** | Reorder, rotate, duplicate, remove, merge, split |
| **Mark up** | Type, draw, highlight, tick, sign, add pictures, crop, and black out text for good |
| **PDF tools** | Shrink, password, watermark, page numbers, two or four pages to a sheet, booklets |
| **Scans** | Reads text in English, Spanish, French, German, Tamil and Hindi |

## Install it

Open the site once, then:

- **Chrome or Edge:** press "Install this app" on the page, or the install icon in the address bar
- **Safari on Mac:** File, then Add to Dock
- **iPhone and iPad:** Share, then Add to Home Screen

The first visit saves the whole app, about 25 MB. After that it opens and works with no internet.

## Host it

These are plain files with nothing to build. Any host with https works. On GitHub Pages: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

To try it on your own computer, run this in the folder and open http://localhost:8080

```sh
python3 -m http.server 8080
```

## Good to know

- PowerPoint files are saved as one picture per slide, so the text on them can't be edited.
- Charts in slides you open are not drawn.
- Word files made from a PDF keep headings, lists, tables, pictures and links, but not fonts or exact spacing.
- Scan reading makes mistakes. Check names and numbers.

## What is inside

| Path | What it holds |
|---|---|
| `index.html` | The page and its styles |
| `js/core.js` | Opens every kind of file |
| `js/read.js` | Reads words, tables and pictures back out of pages |
| `js/write.js`, `js/make.js` | Write the results |
| `js/app.js` | Runs the page, the settings and the page editor |
| `sw.js` | Keeps the app available offline |
| `vendor/`, `fonts/`, `assets/` | Open source parts |

## Licence

[MIT](LICENSE). The open source parts it uses keep their own licences, listed in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
