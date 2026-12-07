# mason/log

Mason Salisbury's project blog. A static [Astro](https://astro.build) site: posts are MDX, figures are hand-written
JavaScript and SVG, and every post can be read, listened along to, or watched as a short version.

## Run it

```
npm install
npm run dev       # http://localhost:4321
npm run build     # static site in dist/
```

Hosting plan: Cloudflare Pages, build command `npm run build`, output directory `dist`. Not set up yet.

## Publishing

The site is at https://masonsal.dev, served by Cloudflare Workers as plain files (`wrangler.jsonc`). **Pushing to
`main` on GitHub publishes it**: Cloudflare builds (`npm run build`) and deploys in about a minute. A post marked
`draft: true` is reachable at its address with a "Draft" banner, hidden from search engines and left out of the
feed and sitemap; remove the line to publish it.

## Analytics

The site keeps its own anonymous counts: pages opened, how far people scrolled, listen-along and short-version use,
and which agents fetch the plain-text files. `src/scripts/track.js` sends an event; `worker/index.js` stores daily
totals in a Cloudflare D1 database and serves the numbers at `/stats`. No cookies and nothing about a person. Cloudflare
Web Analytics is also switched on for the domain (set in the Cloudflare dashboard, not in this repo). To try the
counter locally: `npm run build`, then `npx wrangler dev`.

## Where things are

| Path | What |
|---|---|
| `src/posts/*.mdx` | Posts. Plain markdown plus `<Run fig="...">` around the paragraphs a figure sits beside, and `<Count>` around a number that should count up. |
| `src/site.js` | Site name, author, social links. |
| `src/pages/index.astro` | Home page: posts, "up next", and the about sidebar. |
| `src/pages/posts/[slug].astro` | Post page template: header, listen-along controls, phone player. |
| `src/styles/base.css` | The Deco Afterglow draft's stylesheet, ported as is (colour tokens, lamp, frames, players). |
| `src/styles/site.css` | Everything added for the real site. |
| `src/scripts/post.js` | The post engine: reading lamp, gutter figures, cues, listen-along. |
| `src/scripts/reel.js` | The short version (9:16 player) and its script and shots. |
| `src/scripts/deco.js`, `site.js`, `home.js` | Line work drawn in light, theme toggle, home page. |
| `src/figures/lib.js` | Helpers shared by figures. |
| `src/figures/<post-slug>/` | One file per figure, `meta.js` (titles, captions, cue phrases), `data/`. |
| `docs/figure-brief.md` | The contract and design rules every figure follows. |
| `drafts/` | The post's working draft and the short version's script, in markdown. |
| `scripts/build-traces.mjs` | Rebuilds `traces.json` from the experiment repo's run logs (`npm run traces`). |
| `scripts/smoke-fig.mjs` | Drives every figure in jsdom (`npm run smoke`). |
| `scripts/studio.mjs`, `studio.html` | The recording studio (`npm run studio`). |
| `scripts/build-audio.py` | Stitches takes, times every word, exports audio for the site (`npm run audio`). |
| `src/shorts/*.json` | Short-version scripts, one entry per beat. |

## Writing a post

1. Add `src/posts/<slug>.mdx` with frontmatter: `title`, `subtitle`, `description`, `date`, `topic`, `readMinutes`,
   `short` (label for the short version, such as "90s"; leave out for none), `draft`, `audio`.
2. Write markdown. Sentences, words and numbers are marked up when the page loads, so the text stays plain.
3. For a figure, add an entry to `src/figures/<slug>/meta.js`, write the builder, register it in
   `src/figures/<slug>/index.js` and `src/figures/index.js`, and wrap its paragraphs in `<Run fig="id">`.
   A figure reacts to cue phrases listed in `meta.js`: when the sentence being read contains the phrase, the figure
   gets that cue. If the post's wording changes, update the phrase.

`draft: true` shows a "Draft" banner and tells search engines not to index the page.

## Narration

Until a recording exists, listening along and the short version are silent and timed at about 165 words a minute.

### Recording

```
npm run studio        # http://localhost:4330, open it in Chrome or Edge
```

The studio lists every post and every short version (`src/shorts/<slug>.json`, one entry per beat). Pick one and it
shows the script one segment at a time: title, subtitle, section headings and paragraphs for a post, beats for a
short. Each segment is its own take, so a mistake only costs that paragraph.

| Key | What it does |
|---|---|
| Space | Start recording this segment, or stop and keep the take |
| Enter | Keep the take and go straight on to the next segment, still recording |
| F (or Backspace) | Flub: throw this take away and start the same segment again |
| P | Play the chosen take |
| Left / Right | Move between segments |
| N | Jump to the next segment without a take |

There are two modes, picked in the header:

- **Continuous** (the default): one recording for as long as you keep reading. Enter marks the end of a paragraph
  and moves the prompter on; F marks a flub, and you read that paragraph again from the top; Space stops and saves;
  Esc stops and drops the paragraph you were in. The build keeps the audio between paragraphs exactly as you
  spoke it (pauses longer than 1.6 seconds are shortened) and cuts the flubbed stretches out. A session is only
  saved when you stop, so stop at a section break now and then.
- **One take per paragraph**: each segment is a separate recording, joined with standard pauses.

The two mix freely: re-record a single paragraph on top of a continuous session and the build uses it.

Takes are saved under `recordings/<script-id>/` (not committed). Every take is kept, and the latest is the chosen
one unless you pick another. If a post's text changes later, only the segments whose words changed are marked for
re-recording.

### Building the audio

"Build audio for the site" in the studio, or:

```
npm run audio -- <script-id>        # memory-not-context, or memory-not-context-short
```

This finds when each word is spoken in each take (speech recognition with word timestamps, lined up against the
script), trims the silence, joins the segments with pauses, and writes `public/audio/<id>.mp3` and `.json`. It also
sets `audio: true` (or `shortAudio: true`) in the post's frontmatter, which is what makes the page use the recording.
It lists any segment where what it heard and the script disagree, so a misread is easy to find.

Two things are done so the joins don't show: each stretch that was read in one go is brought to the same level
(so a paragraph re-recorded later doesn't jump out), and any pause that has to be made between separate takes is
filled with room tone taken from the recording, blended in at both ends. Each take is trimmed to where the voice
actually starts and stops, so a click or a breath before the first word doesn't stretch a pause.

Then the sound is cleaned up, by default:

- **Speech enhancement** with DeepFilterNet, a machine-learning model that takes background noise out of the
  voice without changing its tone. `--enhance 12` limits how far the background is turned down (in dB), for a
  less processed sound. It needs its own environment: `py -3.10 -m venv .venv-enhance`, then
  `.venv-enhance\Scripts\pip install torch==2.0.1 torchaudio==2.0.2 --index-url https://download.pytorch.org/whl/cpu`
  and `.venv-enhance\Scripts\pip install deepfilternet soundfile "numpy<2"`.
- **A light EQ** for a headset mic (rumble cut, a little less low-mid, a little more presence and air), the
  `POLISH` list at the top of `scripts/build-audio.py`. `--no-polish` skips it.

`--raw` skips both and leaves the narration sounding the way it was recorded.

There is also an older, heavier tone clean-up (`npm run audio -- <id> --clean`): rumble cut, noise reduction, EQ, de-essing
and compression, set by the `CLEANUP` list at the top of `scripts/build-audio.py`. It is off by default.

It runs on this machine with the Python environment in `.venv-audio` (`python -m venv .venv-audio`, then
`.venv-audio\Scripts\pip install faster-whisper`). The first build downloads a small speech model.

The page highlights words by position, so the recording and the page have to have the same words in the same
order. The build works from the same text the page renders, and the page falls back to silent timing if they
ever disagree.

## For agents and other tools that read without JavaScript

The figures are drawn by scripts, so a tool that only fetches the HTML used to get empty boxes. Now:

- `/posts/<slug>.md` is the whole post as markdown: every figure written out as tables and lists, the narration and
  short version listed at the top, the short version's transcript at the end.
- `/llms.txt` lists every post with its markdown version, recordings and code.
- Each post page carries the same figure text inside every `<figure>` (visually hidden), a hidden note near the top
  pointing to the markdown version and the recordings, the short version's transcript, `<link rel="alternate">`
  entries and schema.org JSON-LD. The 404 page points to `/llms.txt`.

All of it is generated by `src/agent-text.js` from the post's MDX and from `text.js` next to the figures
(`src/figures/<post>/text.js`). **A new figure needs an entry in `text.js`** (the build fails without one), and if a
figure's numbers change, change them there too: nothing checks that they agree. Full addresses in these files come from `site` in `astro.config.mjs`. The feed (`/rss.xml`), the sitemap and
`robots.txt` list published posts only; drafts stay out.

To test it, build, start the `blog-built` preview (port 4322) and send a subagent in with `curl` only and a list of
questions whose answers live in the figures.

## Review links

Query parameters for looking at one thing at a time:

- `?theme=dark` or `?theme=light`: show a theme without saving the choice.
- `?fig=<id>&p=<0..1>&cue=<name>`: scroll to a figure and hold it at that point. Add `&solo` to hide the rest of the post.
- `?listen=<seconds>`: open the listen-along paused at that time.
- `?reel=<seconds>`: open the short version paused at that time.
- `?still`: switch transitions off (useful for screenshots).

## Data

Numbers in the first post's figures come from the experiment repo's results documents
(`AgentContextExperiment/docs`). Context traces are the provider-reported prompt size on every model call. All
results are single runs.
