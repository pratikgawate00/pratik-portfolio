# Pratik Gawate · portfolio

Personal site with a working backend, hosted on Netlify.

- **Site:** a profile-style page (dark by default, with a light theme switch), pre-rendered from `content/content.json`. It has a cover banner and avatar, a details list, an "At a glance" box with stats, project cards with filter chips and a Gallery / Table switch, colored skill tags, and a reading-progress bar.
- **Contact form:** messages are saved and, if you set it up, emailed to you.
- **Admin page (`/admin`):** log in to read messages, edit every section of the site, and upload project photos or a new résumé. Changes go live right away, with no redeploy.
- **Interactive extras:**
  - **Ask about Pratik:** a chat assistant that answers questions about your projects and skills.
  - **Voice control:** tap the mic and say "show projects" or "turn on the fan" (Chrome and Edge).
  - **Try it live:** playable simulators for the bumper car, cable fault locator, patient monitor and smart home.
  - **LED matrix:** a scrolling visitor counter in the footer. Typing `snake` opens a hidden LED Snake game.
  - **Live circuit cover:** signal pulses run across the banner and follow the mouse.
  - **Command menu:** press Ctrl K (⌘K on Mac) or `/` to jump anywhere.
  - **Name intro and 3D project cards:** clicking a card opens it as a case study.

There's no database to set up. Messages, edits and uploads are kept in Netlify Blobs, which comes free with every Netlify site.

---

## Put it live on your existing Netlify site

You need a GitHub account and your Netlify account (the one with `pratikgawateportfolio`).

1. **Push this folder to GitHub.** Create an empty repository (for example `portfolio`), then from this folder run:
   ```bash
   git init
   git add .
   git commit -m "New portfolio"
   git branch -M main
   git remote add origin https://github.com/pratikgawate00/portfolio.git
   git push -u origin main
   ```
2. **Connect it to your site.** In Netlify, open **pratikgawateportfolio → Site configuration → Build & deploy → Continuous deployment → Link repository** and pick the repo. Netlify reads the build settings from `netlify.toml`, so leave the fields as they are.
3. **Add the environment variables** under **Site configuration → Environment variables**:

   | Name | Value |
   |---|---|
   | `ADMIN_PASSWORD` | The password you'll use at `/admin`. Make it long. |
   | `SESSION_SECRET` | Any random string of 32+ characters. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `RESEND_API_KEY` | Optional, for email alerts (see below). |
   | `CONTACT_TO_EMAIL` | Optional: the address that receives the alerts. |
   | `GEMINI_API_KEY` | Optional: lets the assistant answer in its own words. Free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Without it, the assistant answers from your site content. |
   | `GEMINI_MODEL` | Optional. The assistant uses `gemini-3.5-flash-lite`, then `gemini-3.6-flash` if that's busy. Set this only to put a different model first. |

4. **Deploy:** go to **Deploys → Trigger deploy → Deploy site**. Your URL stays the same.

> Dragging the folder onto Netlify Drop won't work here. Drop publishes static files only, so the contact form and admin page would have no backend. Use Git as described above, or the CLI: `npx netlify-cli deploy --build --prod`.

### Email alerts for new messages (optional, free)

1. Sign up at [resend.com](https://resend.com) with **pratikgawate941@gmail.com** and create an API key.
2. In Netlify, set `RESEND_API_KEY` to that key and `CONTACT_TO_EMAIL` to `pratikgawate941@gmail.com`, then redeploy.

Until you verify your own domain with Resend, it can only send to the email you signed up with, which is all this needs. Messages are saved and shown in `/admin` either way.

---

## Using the admin page

Go to `https://your-site/admin` and log in with `ADMIN_PASSWORD`.

- **Messages:** everything sent through the contact form. Reply by email, mark messages read, delete them.
- **Content:** every part of the page: profile details, the "At a glance" text and stats, summary, projects (with their filter type and card label), experience, publications, skills, certifications and achievements. Add your photo in **Profile**. For the banner, pick one of the built-in designs under **Cover banner** (Signal waves, PCB board, Oscilloscope, Blueprint schematic, Copper traces, Plain gradient), or upload your own wide photo as **Cover image**. A photo sits under the live circuit, slightly darkened. **Save changes** (or Ctrl/Cmd + S) publishes them right away.
- **Files:** upload photos or PDFs (up to 4 MB). In a project, **Upload photo** puts the image on its card. To swap your résumé, upload the PDF, copy its link and paste it into **Profile → Résumé link**.

Good project photos make the biggest difference: your real boards, wiring and test setups.

### Two places content can live

- `content/content.json` in the code is the starting content, and it's what the page is pre-rendered from.
- Edits saved in `/admin` are stored on Netlify and shown on top of it.

The newer of the two wins. If you change `content.json` by hand later, set its `updatedAt` to the current time (for example `2027-01-15T10:00:00.000Z`), or click **Reset to content.json** in the admin page.

---

## Run it on your computer

Requires Node 20 or later.

```bash
npm install
cp .env.example .env      # then set ADMIN_PASSWORD in .env
npm run dev               # http://localhost:8888  and  http://localhost:8888/admin/
npm test                  # checks the contact form, login and content API
```

Locally, everything is stored in the `.data/` folder rather than on Netlify.

## How it's built

```
content/content.json        all the text on the site
src/index.html              page template
src/styles.css              design (light and dark)
src/render.js               turns content into HTML
src/main.js                 theme, filters, contact form, live content refresh
src/wow.js                  live circuit cover, command menu, name intro, 3D cards
src/assistant.js            "Ask about Pratik" assistant
src/voice.js                voice commands
src/sims.js                 project simulators
src/led.js                  LED matrix and the Snake game
src/demo/                   feature switcher, only in `node scripts/build.mjs --demo`
static/covers/              the cover banner designs
src/schema.js               content rules, shared by the admin page and the API
src/admin/                  the admin page
netlify/functions/          the backend: content, contact, messages, session, media, ask, visits
netlify/lib/                login cookies, storage, rate limits
scripts/build.mjs           pre-renders the page into dist/
scripts/dev.mjs             local server that runs the functions too
```

Security notes: the admin session is a signed, HttpOnly, SameSite=Strict cookie. Write requests also need a custom header, and login attempts and contact messages are rate limited. Uploaded files are checked by their contents, not just their names, and all content is escaped when rendered. A strict Content-Security-Policy is set in `netlify.toml`.
