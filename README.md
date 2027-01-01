# BK Investment

Website, installable app and admin panel for an insurance agent and two bureau de change counters in Kigamboni, Dar es Salaam. It runs on one Cloudflare Worker with one D1 database. Photos are kept in the database too, so there is nothing else to set up.

## Put it online

1. In Cloudflare, open **Workers & Pages**, choose **Create application**, pick **GitHub**, and select this repository. Leave the build command empty and the deploy command as `npx wrangler deploy`. Keep the name `kenny-zena`.
2. Press **Save and Deploy**. Cloudflare creates the database. The site fills it with the starting text on the first visit.
3. In the Worker, open **Settings**, then **Variables and Secrets**, and add a **Secret** named `SETUP_KEY` with any long phrase.
4. Visit `/admin` on the new address, enter the same phrase, and choose your own email and password. This works once. Delete the secret afterwards.
5. Open **Settings** in the admin panel and add the phone, WhatsApp, email and licence numbers. Add opening hours under **Addresses**. Empty fields stay hidden on the site.

Every later push to the production branch updates the site. Text, photos and messages are in the database and are not touched.

### Your own domain

1. Add the domain to Cloudflare and change its name servers at the registrar to the ones Cloudflare gives you.
2. In the Worker, open **Settings**, then **Domains & Routes**, and add the domain as a **Custom Domain**.
3. In the domain's **SSL/TLS** settings, turn on **Always Use HTTPS**. The Worker also redirects pages to https itself.
4. In the admin panel, set **Website address**. This updates the canonical tags, sitemap and share links. The `workers.dev` address is always kept out of Google.

### Google Search Console

1. Add the domain at <https://search.google.com/search-console>, using **URL prefix** and the **HTML tag** method.
2. Paste the tag into **Settings**, then **Google Search Console code**, save, and press **Verify** in Google.
3. Under **Sitemaps**, submit `sitemap.xml`.

## How the exchange rates work

- The Worker reads <https://www.bot.go.tz/ExchangeRate/excRates> every hour from 07:15 to 19:15 in Dar es Salaam, and when a visitor arrives and the last check is over an hour old.
- A row is used only if its buying, selling and mean figures agree. If the Bank changes its page or is offline, the site keeps the last good table with its date. The admin overview shows when the last check ran and why it failed.
- **Counter rates** are the bureau's own prices. They come off the site at midnight so an old price is never shown.

## What the admin panel changes

- **Pages**, **Advice**, **FAQ** and **Addresses** hold the longer text, and the title and description Google shows.
- **Site text** holds the name, menus, buttons, headings, form labels, sketch map labels, cover table and footer. Each section can be put back to the original.
- **Photos** holds pictures. Choose the logo and the app icon under **Settings**, and a page's picture on the page itself.
- Bank of Tanzania figures, currency names, form error messages and the drawn share pictures are in the code.

## The app

Phones and computers can install the site from the browser menu or the button in the footer. `/site.webmanifest` describes it, and `/sw.js` keeps opened pages on the device. Pages always come from the network first, so edits and rates are never held back. The admin panel and sent forms are never kept.

## Work on it

```
npm install
cp .dev.vars.example .dev.vars
npm run dev          # http://localhost:8787
npm run typecheck
npm test             # rates reader, text, passwords
npm run test:site    # every page, link, form and admin screen, in a real browser
```

`test:site` and `share-images` need Playwright with Chromium.

| Where | What |
| --- | --- |
| `src/index.tsx` | Addresses, redirects, forms, sitemap, robots |
| `src/admin.tsx` | The admin panel |
| `src/rates.ts` | Bank of Tanzania reader |
| `src/texts.ts` | Every short text, with its starting words |
| `src/db.ts`, `src/seed.ts` | Database tables and starting text |
| `src/views/` | Page layouts |
| `public/assets/` | Styles, scripts and the offline worker |

## Good to know

- On the Workers Free plan a request may use 10 ms of processor time. Signing in uses more, because passwords are hashed slowly on purpose. Cloudflare tolerates this when it is occasional. If signing in shows error 1102, move to the Workers Paid plan.
- The site stores newsletter addresses and does not send email. Download the list from the admin panel and use an email service.
- New messages appear in the admin panel. They are not forwarded by email.

Figtree, by Erik Kennedy, is used under the SIL Open Font License (`public/fonts/OFL.txt`).
