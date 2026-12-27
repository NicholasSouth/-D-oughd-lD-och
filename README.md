# D'oughd'lD'och v2.0

A browser word processor modelled on Microsoft Word, with a strong focus on drawing: real pages, a ribbon, tables and pictures, pen and highlighter, page patterns, its own `.docf` file type, export to PDF and Word, and import from Word.

No install, no build step, no account. Your documents stay in your browser; there is no server.

---

## What is new in v2.0
- New font OneStroke is here! It is created by me, royalty free, you can use it as a default font for the website
- I published this static website to github, you can check the link in the [How to use](#how-to-use) section

---

## How to use

| Action | Mouse / touch | Keys |
|---|---|---|
| Save as `.docf` | **File > Save** | `Ctrl` + `S` |
| Undo / redo | | `Ctrl` + `Z` / `Ctrl` + `Y` (while a drawing tool is on, they undo drawings) |
| Bold / italic / underline | **Home** tab or floating toolbar | `Ctrl` + `B` / `I` / `U` |
| Find / replace | **Home > Find / Replace** | `Ctrl` + `F` / `Ctrl` + `H` |
| Tab | | `Tab` |
| Page break | **Insert > Page break** | `Ctrl` + `Enter` |
| Copy / cut / paste drawings and pictures | **Draw** tab buttons | `Ctrl` + `C` / `X` / `V` |
| Zoom (25 to 200%) | `−` / `+`, slider, typed value, pinch | `Ctrl` + `+` / `-` / `0` |
| Quick stroke eraser | Hold the right mouse button while drawing | |
| Clean shape | Draw, then hold still; keep holding to adjust it | |
| Resize a table column or row | Drag its border | |
| Change margins | Drag the markers on the ruler | |
| About | Click the website name | |

---

## Features

### Writing
- **Fonts:** Times New Roman (default), Consolas or OneStroke (my own font), any size, font color and highlight.
- **Paragraphs:** alignment, line spacing, space before and after.
- **Tabs:** set the length (default 1 cm) and the fill: blank, dots, underscores or any letters.
- **Show ¶** for paragraph marks, spaces, tabs and page breaks.
- **Find and replace**, with match case and whole word.
- **Floating toolbars** for selected text, table cells and pictures, as in Word.

### Pages
- **Automatic pages:** text flows onto new pages, and pages sit side by side when there is room.
- **Page setup:** A0 to A5, Letter or custom size; portrait or landscape, for all pages or one; margin presets or your own.
- **Design:** page color and a pattern (lines, grid or dots).
- **Header, footer and page numbers**, with separate numbering ranges.

### Tables and pictures
- Add and delete rows and columns, set cell sizes, AutoFit, and choose border thickness and color.
- Pictures can be **in line**, **behind** or **in front** of text, resized from any corner or edge.
- Anything too big is shrunk to fit its page.

### Drawing
- **Pen**, **highlighter**, **eraser**, **stroke eraser**, **select** and **lasso**.
- **Auto shapes:** line, rectangle and circle.
- **Drawing grid** that drawings and floating pictures snap to. It is never exported.
- Drawings stay where you put them when you type.

### Files
- **`.docf`:** save and reopen your documents.
- **Autosave** in the browser every 2 minutes (adjustable, or off).
- **Export PDF** and **Export Word**.
- **View** a PDF or Word file (read only), or **Edit Word** to turn a `.docx` into an editable document. Drag the file in or click to choose it.

### Look
- **Light and dark** modes with **Peach**, **Blue** and **Pink** accents. Themes never change the page itself.
- **Color picker** with pastels that expands into a color wheel, hex and RGB.
- Animations that switch off when your system's **reduce motion** setting is on.

---

## Known limits

- A tall table is shrunk to fit one page; it does not continue onto the next.
- Undo does not cover typing or deleting a tab, and may misbehave after text moves between pages.
- **Edit Word** is not exact: fonts change to the two above, lists become plain bullets, merged cells are split, and text boxes, shapes and footnotes are dropped.
- In exported Word files every page is its own section.
- In PDFs, header or footer text outside the basic Latin range (many Vietnamese letters) is part of the page image and cannot be selected.

---

## Running it locally

It is plain HTML, CSS and JavaScript. Open `index.html` in a browser, or serve the folder (`python -m http.server`). Exporting to PDF, viewing files and importing Word need an internet connection, because those libraries load from a CDN.

```
index.html
icon.ico          the website's icon show in you browser's tab bar
icon.png          the website's logo that you can download
css/
  style.css       all styles; values and themes are variables at the top or in :root blocks
js/
  app.js          builds the ribbon and connects it to the editor
  components.js   reusable buttons, fields, dialogs
  picker.js       color picker
  icons.js        original line icons
  editor.js       text editing, pagination, page setup, tabs
  objects.js      pictures, tables, page breaks
  ink.js          drawing tools
  page.js         pattern, header, footer, page numbers, ruler
  panels.js       pop-ups, live number boxes, file viewer
  mini.js         floating toolbars
  tools.js        show ¶, find and replace, autosave
  theme.js        light / dark and accents
  files.js        .docf save and open
  import.js       .docx to .docf
  export.js       PDF and Word export
fonts/
  OneStroke.ttf   a simple font using one stroke for all letter in the basic English alphabet
```

## Credits and licenses

The website (code and design) is the intellectual property of **Nguyen Thien Nhan, HCMUTE-24110114**. That does not cover the third-party libraries below, which keep their own licenses.

| Library | Used for | License |
|---|---|---|
| [html2canvas](https://github.com/niklasvh/html2canvas) 1.4.1 | PDF export | MIT |
| [jsPDF](https://github.com/parallax/jsPDF) 2.5.1 | PDF export | MIT |
| [JSZip](https://github.com/Stuk/jszip) 3.10.1 | Reading Word files | MIT or GPLv3 |
| [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174 | Viewing PDFs | Apache 2.0 |
| [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) 0.3.2 | Viewing Word files | Apache 2.0 |

Times New Roman and Consolas are **not** included; the site uses them only if your device has them. OneStroke is my own font, free to use it if needed.

Icons are drawn for this project.

## File format

`.docf` is UTF-8 JSON and is checked and cleaned before use.

| Field | What it holds |
|---|---|
| `version` | `2` |
| `pages` | one HTML string per manual page: text, tables and pictures |
| `setup` | page size, margins, colors, pattern, header, footer, page numbers, turned pages, drawing grid and drawings |
