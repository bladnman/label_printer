# Tinka in this project

This project's boards are in `design/boards`. Their manifests, experiments, assets,
handoffs and disk notes are durable project material. Keep them in version control,
including each board's `.state/notes.json`. Check your project's ignore rules.
The boards can be read and edited without installing a skill or running Tinka.

<!-- tinka:start - managed by Tinka; changes between these markers are replaced -->
## Install or update Tinka

With Node.js 22 or newer, run from the project root:

```sh
node tinka/setup.mjs
node tinka/app/cli.mjs start --config tinka/local/config.json
```

`node tinka/setup.mjs` installs or updates Tinka to the latest release, verifies
its archive checksum, and prepares this machine's local config using relative
project paths from [tinka/project.json](tinka/project.json). Open the URL printed
by start. No global skill or registry is needed. For a local candidate build, pass
`--zip PATH --checksum PATH`.

## Open or return to this project's boards

From this project root, run this every time, even if an old URL still answers:

```sh
node tinka/app/cli.mjs start --config tinka/local/config.json
```

Use the actual URL printed by start. A saved URL or port is not project identity:
another project may use it after this instance stops. Before sharing a board link,
verify `URL/api/health` matches this machine's canonical config path, boards root
and project label. Start reuses only this config's verified owned instance.
If it reports that the remembered port was occupied and selects a new URL, tell the
user the port changed, explain that something was using the old one, and share the
new URL. The chosen port is saved for next time. Never stop or reconfigure another
instance to free a port; a fixed-port collision needs a deliberate config choice.

Before working on boards, read the installed app's
[quick reference](tinka/app/docs/QUICKREF.md); it covers starting Tinka, boards,
items, status, previews, drawing tools, pictures and comments. Open the
[agent guide](tinka/app/docs/AGENT.md) or [protocol](tinka/app/docs/PROTOCOL.md)
only for the tasks its last section names, and a board's `AGENTS.md` only if it
has one. This project's boards are in `design/boards/`; resource-root paths are
relative to `design/boards/.tinka`.
If the app is absent, run `node tinka/setup.mjs` or use the board's portable instructions.
Preserve earlier rounds, stable IDs, assets and notes. Record actual project
requirements, such as which board is the accepted style guide, in project guidance.

### Tinkas vs. Tinka tools

Reserve `item.create` for real Tinkas (images, HTML prototypes, PDFs, videos, long
docs, links). For board intros, headers, checklists, callouts, and status notes, draw
directly on the board with Tinka tools (`text.create`, `sticky.create`,
`arrow.create`, `sticker.create`, `region.create`, `container.create`,
`shape.create`) instead of wrapping prose in Tinka cards.

## Share what you add or change

Give the user the Tinka link to exactly what you added or changed. Tool results
that change a board carry it as `link`; it opens that item on its board, so the
user can review and decide fast. Board links open only on this computer, so when
the user may be away (on a phone, say) or just needs to see the work, also send a
picture with the link:

```sh
node tinka/app/cli.mjs item shot ITEM_ID --config tinka/local/config.json --out /absolute/shot.png
node tinka/app/cli.mjs board overview BOARD_ID --config tinka/local/config.json --out /absolute/board.png
```

`item shot` saves one item's own content (`--width 390` for a phone-sized page) and
prints its link; `board overview` saves a whole board. Both need Tinka running.
If a tool returns `linkPath` and `startCommand` without a full `link`, the change
was saved but the server could not be verified. Run that command, verify the actual
URL it prints as above, then append the relative `linkPath` (or each `linkPaths`
entry). Share that verified full link; do not substitute an old saved URL.

## Comments for you

People leave comments for you on the boards. When the user mentions notes,
comments, feedback or a review, or pastes a "Send to agent" line, run:

```sh
node tinka/app/cli.mjs inbox --config tinka/local/config.json
```

Work each thread: read it, use its `refs` to find what it points at, make the change,
then reply with what changed and mark it addressed (or ask a question). Never resolve
a person's comment; they resolve it. The quick reference has the exact calls.
Before finishing any Tinka task, check the inbox once. For live
pickup, run `inbox --watch` in the background: it returns when a comment arrives.

## What travels with Git

Commit `TINKA.md`, the project's `AGENTS.md` Tinka section, `tinka/project.json`,
`tinka/setup.mjs`, `tinka/.gitignore`, and all of `design/boards/`, including disk
notes. Browser-only view preferences are local. `tinka/app/` and `tinka/local/`
are ignored: setup installs the app and recreates config, logs and process state.
A dot folder is not automatically ignored by Git; verify the actual staged files.

Run the normal start command whenever returning to boards, including when the server
is already running. Tinka checks once a day for newer releases and returns the
verified URL. Default `notify` announces each new release once in the UI and CLI.
To update a running or installed copy at any time, run
`node tinka/app/cli.mjs update --config tinka/local/config.json` (or
`node tinka/setup.mjs`), `update later` (24h), `update check`, `update status`, or
`update policy notify|auto|off` with the same config. Choose `auto` only with the
owner's explicit consent; it installs compatible same-major releases before a
stopped start and pauses for major updates. Preferences stay in ignored
`tinka/local/updates.json`.

Do not copy version numbers or checksums into this file:
`tinka/app/INSTALLATION.json` records the local installation.
<!-- tinka:end -->
