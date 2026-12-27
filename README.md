# Rent a Grandson — Website

The public website for Rent a Grandson LLC. Twelve plain HTML pages, no build step,
no framework. Open any file in a browser and it works.

This is **Layer 1** of the plan in `RAG_Website_Plan.docx`: the public site plus the
quote form that feeds the job system. The login-only backend (quote builder, photo
upload, invoices, dashboard) comes later and reads the same data this form writes.

> **Note on the backend.** The plan doc says Google Sheets + Drive. The live quote
> form at `ragbusiness.github.io/RAG-Get-a-Quote` had already moved to **Supabase**,
> shared with the RAG Business Hub, so that is what this site uses. The plan doc is
> out of date on that one decision.

---

## What's here

```
index.html            Homepage
services.html         What We Can Do — services + rough pricing
junk-removal.html     Junk removal & hauling, for local search
yard-cleanup.html     Yard cleanup & leaf removal, for local search
gutter-cleaning.html  Gutter cleaning, for local search
lawn-mowing.html      Lawn mowing, for local search
garden-beds.html      Mulch & garden beds, for local search
odd-jobs.html         Odd jobs & household help, for local search
before-after.html     Before & After, photos of real jobs
tips.html             Removed page; only forwards old links to services.html
testimonials.html     Client Testimonials
quote.html            Get a Quote — the only page that sends data in

team.html             Shortcut at ragservices.us/team; keep it out of the menus and sitemap

sitemap.xml           Page list for Google; add new pages here
robots.txt            Points search engines at the sitemap

assets/css/style.css  All styling, brand colors as CSS variables at the top
assets/js/main.js     Mobile menu and footer year — runs on every page
assets/js/quote.js    Quote form: validation, photo upload, Supabase submission
assets/img/           Logos and hero image
```

---

## Before you go live — fill these in

Search the files for `EDIT:` to find each one.

| What | Where | Currently |
|---|---|---|
| **Phone number** | All 5 pages (footer + sidebars) | Done: (719) 367-6637 |
| **Service area** | All 5 page footers | Done: "Serving Colorado Springs and nearby" |
| **Pricing ranges** | `services.html` | Done: confirmed December 2026 |
| **Testimonials** | `testimonials.html` | One real quote, plus the "still collecting" note |

To change the phone number everywhere at once, find-and-replace both
`(719) 367-6637` and `tel:+17193676637`.

### About the testimonials page

It currently says you're still collecting reviews, because putting made-up quotes on
a trust page is the fastest way to lose the trust. There's a copy-paste template in an
HTML comment near the top of the file — add real quotes as neighbors give them to you,
with their permission, then delete the "still collecting" block.

### About the pricing

The ranges on `services.html` are starting points sketched from past jobs, not a
price list you've approved. Read them over and adjust before the site goes public.

---

## How the quote form works

Customers answer six short questions (service, a sentence about the job, street address, ZIP,
name, and a phone number or email). Picking "Other" opens a box, and what they type there is
saved as the service. Everything else is optional, under "Add more details". Fewer
questions means more finished requests, so think twice before making another one required.

- Staff: the small "Office" line under the button opens the "Prepared by" box.
  `quote.html?team` opens every field at once.
- `quote.html?service=gutters` picks the service for the customer. The service pages link
  this way; the list is `SERVICE_LINKS` in `assets/js/quote.js`.
- City and state are filled in from the ZIP. Fields a customer skips are saved as empty.

The rows land in the same `rag_jobs` columns as before.

On submit it:

1. Uploads each photo to the `rag-photos` storage bucket, under a folder named after a
   freshly generated quote UUID (`{uuid}/01-front_yard.png`, `02-…`).
2. Inserts one row into the `rag_jobs` table with `status: "new"`, the public photo URLs
   in `photo_urls`, and the contact / location / job fields.
3. Hides the form and shows the confirmation panel.

Connection settings live at the top of `assets/js/quote.js` (`SUPA_URL`, `SUPA_KEY`,
`PHOTO_BUCKET`, `JOBS_TABLE`).

### About that Supabase key

`SUPA_KEY` is the **publishable (anon)** key. It is supposed to be visible in the page —
that is how Supabase browser clients work, and it was already public on the old page.

What actually protects your data is the Row Level Security policy on the table, not the
key being secret. Worth confirming in the Supabase dashboard that the `anon` role can
**INSERT** into `rag_jobs` and nothing else — no `SELECT`, no `UPDATE`, no `DELETE`.
Otherwise anyone who views source can read every customer's name and address.

---

## Publishing with GitHub Pages

With these files at the root of the repo:

1. Repo **Settings → Pages**
2. Source: **Deploy from a branch**
3. Branch: **main**, folder: **/ (root)**, Save

The site goes live at `https://<username>.github.io/<repo-name>/` within a minute or two.
To use your own domain later, add a `CNAME` file containing just the domain, and point
the domain's DNS at GitHub.

---

## Editing the site

Everything is plain HTML — open a file in any text editor and change the words.

- **Colors and fonts:** the `:root` block at the top of `assets/css/style.css`.
- **Adding a service:** copy a `<div class="card card-featured">` block in `services.html`.
- **Adding a testimonial:** use the template comment in `testimonials.html`.

The nav, footer, and contact details are repeated in each page, so if you change one,
change all five.

---

## Notes

- No payment details are ever collected on this site, by design.
- The quote form has a hidden honeypot field that silently discards bot submissions.
- Pages work without JavaScript except for form submission and the mobile menu.
- Tested at desktop, tablet, and mobile widths.
