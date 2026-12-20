# nexdesign

Design graphics on your own server: posts and stories, flyers and posters, cards, slides and moving pictures, made
from templates or from a blank page and downloaded as an image, a PDF, a slide deck or a video. Self-hosted, for a
family, a club or a small team.

> **Early days.** Everything below is built and in daily use; this is the first public release, so keep a backup and
> open an issue when something is wrong.

![The workbench: a vision board poster on the page, the side part "Templates" on the left, page, format and color palettes on the right](docs/screenshots/workbench.png)

*The workbench. Tools on the left (templates, text, elements, images, photos, brand, table, drawing, layers), the page
in the middle with its pages below, and on the right what belongs to the selection: here the page with its format,
background, notes and one-click color palettes.*

## Screenshots

![The gallery of templates: filters by format and occasion, tiles for a holiday journal, harvest festival, a Halloween newsletter, an Oktoberfest poster and more](docs/screenshots/gallery.png)

*3,200 templates come with nexdesign, each in German and English: social media, flyers and posters, cards and
invitations, presentations and screens, for clubs, birthdays, families, weddings, holidays, sales and more. Some of
them move. Accounts can offer their own designs as templates for everybody on the server.*

![My designs: ten tiles from a summer sale post to a strategy workshop deck, a folder "Summer fair" in the sidebar](docs/screenshots/designs.png)

*My designs, with folders that carry a symbol and a color, favorites, a filter by kind of format and a trash that keeps
things for a while.*

<p>
  <img src="docs/screenshots/phone.png" alt="My designs on a phone: two columns of tiles, tabs for my designs, shared with me and folders" width="30%">
</p>

*On a phone nexdesign shows, presents and downloads your designs, and installs from the browser as an app. Editing
needs a larger screen.*

## What is there

- **Formats.** 49 fixed formats in four groups (social media, print, cards, screen) in pixels, millimetres or inches,
  and sizes of your own. "Change format" makes adapted copies in one or several formats at once, or changes the design
  itself.
- **Templates.** 3,200 built-in templates in German and English, with photos from Unsplash, filtered by format and
  occasion; your own designs offered as templates; whole templates or single pages put into an open design.
- **Elements.** Text with fonts from Google Fonts, effects, curved text, lists and fonts of your own; shapes with
  text inside, lines and arrows; frames for photos; tables; charts from a table or a CSV file; QR codes; drawing;
  icons, illustrations and emoji from open sets (Phosphor, Lucide, Fluent Emoji, Open Peeps, Humaaans) and moving
  stickers. Groups, layers, alignment with guides and a grid, color palettes and font pairs in one click.
- **Mockups.** 46 photos (devices, print and wall, mugs and bottles, fabric, packaging) that take your design or an image in
  perspective, with light and shadow, also curved on mugs and along the folds of a T-shirt. On a page of their own,
  downloaded at the size of the photo, or as an element in the workbench that shows a page of the same design.
- **Images and photos.** Upload JPG, PNG, WebP, HEIC and SVG, crop and filter them, remove the background in the
  browser. Search free photos on Openverse, and on Pexels, Pixabay and Unsplash with a key of your own; the credit line
  goes onto the page by itself. Photos from your Immich server.
- **Motion.** Animations for elements and pages, transitions between pages (also gliding from one page to the next),
  a timeline, paths you draw yourself, one style for the whole design in a click.
- **Presenting.** Full screen with click steps, a presenter view with notes in a second window, a link for guests.
- **Download.** PNG, JPG and WebP, every page or a selection in a ZIP, a print PDF with bleed, PowerPoint with the
  animations, MP4, WebM and GIF, all made in the browser. A `.nexdesign` file keeps a whole design with its images
  and fonts, to open on any nexdesign.
- **Together.** Share designs and folders with other accounts to view or to edit, or through a link for guests;
  comments; versions to go back to; one person edits at a time, the others watch and can take over.
- **Brand sets.** Colors, fonts and logos of a club or a firm, at hand in the workbench.
- **Texts with AI**, when the operator sets up a provider (one of the large ones, OpenRouter, a local Ollama or any
  OpenAI-compatible server) and allows it to an account: rephrase, shorten, lengthen, translate, or fill a template's
  texts from a few words.
- **Paste from Canva.** Elements copied in Canva come over with their texts, shapes and positions; images stay behind
  as placeholders.
- **Find and replace** across all pages, keyboard shortcuts, undo of the last 200 steps.
- **Accounts and operation.** Invitations, roles, a second factor (TOTP), passkeys, sign-in through OpenID Connect
  providers such as authentik or Microsoft Entra ID, backups every night with a check before restoring, a log with four
  levels, system mail, a check for new versions that only the operator sees.
- **For programs and the other nex apps.** A REST API and an MCP server, each key with its own rights and folders, to
  search designs and templates, export pages and make designs from templates. [nexnotes](https://github.com/DerKezorm/nexnotes)
  and [nexlore](https://github.com/DerKezorm/nexlore) insert designs into notes after one click and one consent.
- German, English and French, light and dark, installable as a web app.

## Start

```yaml
services:
  nexdesign:
    image: ghcr.io/derkezorm/nexdesign:latest
    container_name: nexdesign
    restart: unless-stopped
    ports:
      - "8690:8000"
    volumes:
      - ./data:/data
    environment:
      PUID: 1000
      PGID: 1000
      TZ: Europe/Berlin
```

Then `docker compose up -d`. Images for `linux/amd64` and `linux/arm64` are on the GitHub Container Registry and on
Docker Hub (`derkezorm/nexdesign`), one tag per release (`0.7.1`) and `latest`. The
[docker-compose.yml](docker-compose.yml) in this repository has the same service with every option explained; it
builds from source with `build: .` in place of `image:`.

Open `http://<your-host>:8690` and create the first account: it becomes the operator and needs the setup code from the
log (`docker logs nexdesign`), or the one set in `NEXDESIGN_SETUP_TOKEN`. Further accounts come by invitation. A
forgotten password goes by mail when a mail server is set up, otherwise the operator makes a link under Accounts.

The image carries the built-in templates and a headless Chromium that draws pages for the API, MCP and the other nex
apps; it starts only when asked and never reaches the network. Everything else (editing, downloads, removing
backgrounds) happens in the browser.

Locked out as the operator? A link to set a new password comes from inside the container:

```
docker exec -u nexdesign nexdesign python -m app.emergency reset-link <username or email>
```

## Settings

| Variable | Meaning |
|---|---|
| `NEXDESIGN_DATA_DIR` | Database, images, fonts, backups, logs, added languages. In the container `/data`. A local disk, never a network share. |
| `NEXDESIGN_SETUP_TOKEN` | The code the first account needs, at least 16 characters. Without it nexdesign makes one at every start until it is set up and writes it to the log. |
| `NEXDESIGN_SECOND_FACTOR_OFF` | Emergency only: `true` asks nobody for a second factor until it is removed. The log warns while it is set. |
| `NEXDESIGN_PUBLIC_URL` | The address people reach nexdesign under (invitation links, links for guests, the providers' redirect). Can also be set in the interface, which wins. |
| `NEXDESIGN_TRUSTED_PROXIES` | Addresses or networks of reverse proxies whose `X-Forwarded-For` and `X-Forwarded-Proto` count. |
| `NEXDESIGN_OPERATOR_NETWORKS` | Networks the operator's settings may be changed from. Empty: from anywhere. |
| `NEXDESIGN_SECRET_KEY` | The key for the server's own secrets (photo service keys, AI keys, client secrets). Empty: a random one in the data folder. |
| `NEXDESIGN_SESSION_DAYS` | How long a sign-in in the browser lasts, in days (30). |
| `NEXDESIGN_COOKIE_SECURE` | `auto`, `true` or `false`: whether the sign-in cookie needs https. |
| `NEXDESIGN_LOG_LEVEL` | Overrides the log level set in the interface: `quiet`, `normal`, `detailed`, `trace`. |
| `NEXDESIGN_COOKIE_SUFFIX` | Keeps the sign-ins of two instances on one host apart. |
| `NEXDESIGN_PORT` | The port inside the container (8000). Only for host networking, where it is the port on the host. |
| `NEXDESIGN_API_DOCS` | `true` serves `/api/docs` and `/api/openapi.json`. |
| `NEXDESIGN_MAX_IMAGE_MB` | The largest image file taken in (upload, API, `.nexdesign` file), in MB (50). |
| `NEXDESIGN_MAX_IMAGE_MEGAPIXELS` | The most pixels an image may have, in millions (120); a larger one is refused before it is decoded. |
| `NEXDESIGN_MAX_DESIGN_MB` | The largest document of one design, in MB (8). |
| `NEXDESIGN_RENDER_TIMEOUT_SECONDS` | The longest the server's own browser may draw one export or picture for the API, MCP and the other apps, waiting in line included (180). |
| `NEXDESIGN_RENDER_IDLE_SECONDS` | The server's own browser ends after this many seconds without work (120). |
| `TZ` | The server's time zone; backups run in it. |
| `PUID`, `PGID` | Who owns the files in the data folder. |

Photo services, AI providers, sign-in providers, the mail server and connections to Immich and the other nex apps are
set up in the interface. A variable with a wrong value stops the start with a line in the log that names it and the
values it takes. So does a data folder that is missing or that nexdesign cannot write to.

`GET /api/health` answers 503 with `problems` when the database does not answer or the data folder is full (less than
200 MB free), and names `storage_nearly_full` under `warnings` below 1 GB. The container's health check and a monitor
such as Uptime Kuma see it in the status code.

## Development

```sh
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
NEXDESIGN_DATA_DIR=../data .venv/bin/uvicorn app.main:app --port 8690
cd frontend && npm ci && npm run bgtool && npm run dev    # http://127.0.0.1:5690
```

Checks: `pytest -q -n 4` and `ruff check .` in `backend`, `npx vitest run`, `npm run lint` and `npm run build` in
`frontend`.

## License

AGPL-3.0, see `LICENSE`. What nexdesign ships or depends on, with its license, and the photographers of the photos in
the built-in templates are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
