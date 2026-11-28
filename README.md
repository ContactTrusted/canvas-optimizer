# Canvas Optimizer

[<kbd>↓ Download for Chrome · v1.10.4</kbd>](https://github.com/ContactTrusted/canvas-optimizer/releases/download/v1.10.4/Canvas-Optimizer-1.10.4.zip)

Version **1.10.4**.

A Chrome extension that changes how hosted Canvas LMS looks. Built with plain
HTML, CSS, and JavaScript. Load the folder directly in Chrome. There is no build
step or runtime dependency.

In rendered course Pages and Home content, headings and table labels with solid color
highlights use whichever of black or white gives better contrast. The original
background colors stay visible.

| Theme | Appearance |
| --- | --- |
| Axiom | Near-black surfaces with blue accents |
| Charcoal | Neutral grays |
| Twilight | Blue-black surfaces with warm text |
| Miyu | A light palette with coral accents and the original pixel icons |

Click a theme card to select it, or click the selected card again to restore
Canvas's usual appearance. Miyu shows a portrait of the fictional pilot and a
white popup header. The default popup shows falling Japanese winter
characters. It uses device fonts and holds the snow still when reduced motion
is enabled. A saved Asuka selection carries over to Miyu.

The extension styles course pages and the dashboard, keeps Account photos,
and gives Course grades cards a clickable image that opens the course in a
new tab. The PDF Invert control optionally recolors Canvas's embedded PDF and
DOCX previews in dark themes. This is a visual filter that also affects images
inside the preview. Downloaded documents keep their original appearance.

## Screenshots

The dashboard screenshots show the same demo courses, grades, and messages.

| Canvas default | Canvas Optimizer in Twilight |
| --- | --- |
| ![Canvas dashboard without the extension theme](docs/screenshots/dashboard-before.png) | ![Canvas dashboard styled with Twilight](docs/screenshots/dashboard-after.png) |

| Reply editor before | Reply editor in Twilight |
| --- | --- |
| ![Empty discussion reply editor in Canvas default colors](docs/screenshots/reply-before.png) | ![Empty discussion reply editor styled with Twilight](docs/screenshots/reply-after.png) |

![Canvas Optimizer theme picker with Japanese snowfall](docs/screenshots/popup.png)

## Try the unpacked extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select the folder containing `manifest.json`.
3. Refresh a hosted Canvas LMS page and open the moon icon from Chrome's
   Extensions menu.

If you already loaded this folder in Chrome, use **Reload** on the extension
card and refresh Canvas. Run just one Canvas Optimizer copy at a time.

The public package matches HTTPS addresses under `*.instructure.com`. Page
styles activate where the extension recognizes the Canvas LMS layout. Chrome's
Site access settings can narrow access to one school.

## Privacy and local behavior

Chrome grants page access through the manifest's site match. The only named
extension permission is `storage`. It keeps the chosen theme, whether styling
is enabled, and the preview inversion setting on this browser. The extension
uses Canvas page markup to identify components and reads the course link when
you choose to open a course. On supported content pages, it reads the rendered
background color behind headings and table labels. It adds a local stylesheet
to the head of Canvas's recognized same-origin discussion reply editor. That
style stays outside the editable draft and its saved content. The extension
makes no Canvas API calls or background
network requests. There are no accounts, analytics, external fonts, or sync.

The moon, navigation sprites, and Miyu artwork are packaged with the extension.
Axiom, Charcoal, and Twilight share a set of original rendered mecha icons. Miyu
uses the original pixel set, including its Studio icon. The maintainer supplied
the original generated Miyu illustration. The bundled display copy uses sRGB
and omits source metadata. The project is independent of Instructure.

## Review status

Run the focused behavior checks with `node --test tests/check.mjs`.
These use synthetic fixtures. Visual acceptance in signed-in Chrome is separate.

## License

[MIT](LICENSE).
