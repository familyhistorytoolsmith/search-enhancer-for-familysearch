# Chrome Web Store — paste-ready text for Search Enhancer for FamilySearch

Everything the Developer Dashboard asks for, in the order its tabs ask. Copy each block into the
matching field. No placeholder is left: the privacy policy is served by GitHub Pages at
https://familyhistorytoolsmith.github.io/search-enhancer-for-familysearch/privacy-policy.html (from `docs/privacy-policy.html` in
the repository, since 2026-11-04). The publisher display name and the contact email go on the
dashboard's **Account** tab, not in this file — decided 2026-11-04:

- Publisher display name ("Offered by"): **Family History Toolsmith**
- Contact email (verified by a link; shown publicly on the listing): **familyhistorytoolsmith@gmail.com**
  (the forwarding Gmail; keep its login for the verification link — the dashboard sends it there).

Facts behind the choices (read off Google's dashboard docs 2026-10-30) are in CLAUDE.md, section
"Chrome Web Store publishing — the plan".

---

## Package tab

Upload the newest `search-enhancer-for-familysearch-v<version>.zip`, built by `build-store-zip.ps1` at the
repo root (manifest.json at the zip root; the script checks that). Newest:
`search-enhancer-for-familysearch-v1.1.8.zip` (built 2026-12-25, SHA-256
`7AFBDD4E5F33E159F9081A3BFD2B72460572FA3D15635DC63B443CF1F8400F32` — 1.1.0 plus the relationship
under the name). Submitted for review on 2026-12-25, about 23:45 MST, with the three texts and
the two new pictures (see Screenshots) in the same submission.
THE STORE COPY IS 1.1.8: the public store page read "Version 1.1.8 · Updated December 26, 2026"
on 2026-12-29, so that review took under a day, as the 1.1.0 one did (submitted about midnight on
2026-12-23 / 24, live on the 24th). Nothing is pending.
NEXT TO UPLOAD: `search-enhancer-for-familysearch-v1.1.17.zip` (built 2026-12-30, SHA-256
`F5B6E86AC9562758881FC0B270E4AF8B7BF2F59B723D845B497069C828883ED7`), NOT uploaded yet. It carries
the shared ancestors' surnames after the relationship (1.1.14) and the repaired Temple-menu link to
the Labs experiment "Families with Remaining Ordinances" (1.1.17 — see the note below). With it,
paste the Description again (see the 1.1.14 note below); the other two texts are unchanged.
The dashboard reads the title, summary, version and icons from the manifest inside.

**The 1.0.30 upload (the first build with "Extend reservations", on by default):** three
texts below changed on 2026-11-28 and were to be pasted into the dashboard with that upload — the
**Description** (one new bullet under RESEARCH AIDS), the **Single purpose description** and the
**Host permission justification**. The privacy policy and the help page were updated the same day.
The Data usage answer stays "Website content" only. Before building the zip, check that
`docs/index.html` names the manifest's version (the build script refuses otherwise).

**The next upload (1.0.45 or later — the first build with the "Completed summary", on by default):**
the same three texts changed again on 2026-12-22 and are to be pasted into the dashboard with
that upload — the **Description** (the Temple-links bullet reworded, one new bullet under RESEARCH
AIDS), the **Single purpose description** and the **Host permission justification**. The privacy
policy and the help page were updated the same day (the help page names 1.0.45). The Data usage
answer stays "Website content" only.

**1.0.58 adds the "Reservations summary" (on by default):** the same three texts changed once more
on 2026-12-22 — the **Description** (one new bullet under RESEARCH AIDS, after the Extend bullet),
the **Single purpose description** and the **Host permission justification**. Paste the versions
below with the next upload, whichever build it carries from 1.0.58 on. The privacy policy and the
help page were updated the same day (the help page names 1.0.58). The Data usage answer stays
"Website content" only.

**1.1.0 (developed as 1.0.59–1.0.65) adds "Download summary (CSV)" to the Completed summary:** the same three texts changed
again on 2026-12-23 — the **Description** (the Completed-summary bullet), the **Single purpose
description** and the **Host permission justification**. Paste the versions below with the next
upload, whichever build it carries from 1.1.0 on. The privacy policy, the help page and the
feature guide were updated the same day (the help page names 1.1.0): the policy now lists the
saved file and says what a report e-mailed from the Extend bar contains. No new permission; the
Data usage answer stays "Website content" only.

**1.1.8 adds "Relationship under the name" (on by default):** on a person page, a line under the
name and life span says how the person is related to the signed-in user. The extension presses
FamilySearch's own View Relationship button when the page opens, keeps the viewer out of sight,
closes it, and reads the relationship line from the answer the page receives. The same three texts
changed on 2026-12-25 — the **Description** (one new bullet under RESEARCH AIDS, after the Quality
Score bullet), the **Single purpose description** and the **Host permission justification** (still
within 1,000 characters). Paste the versions below with the next upload, whichever build it
carries from 1.1.8 on. The privacy policy and the help page were updated the same day (the help
page names 1.1.8). No new permission; the Data usage answer stays "Website content" only.

**1.1.14 adds the shared ancestors' surnames to that line (built as 1.1.9–1.1.14):** "My 3rd cousin twice removed
(Thackwell - Pym)" — the husband's surname and the wife's own for a couple, one surname where one
ancestor is shared; nothing for self, spouse, descendants, parents, siblings from the same
parents and male direct ancestors. Only ONE dashboard text changed on 2026-12-29 — the
**Description** (the relationship bullet under RESEARCH AIDS); paste it with the next upload. The
Single purpose description and the Host permission justification are unchanged ("reading the
page's answer" still covers it). The privacy policy, the help page and the feature guide were
updated the same day (the help page names 1.1.14): the policy now says the surnames are read
and kept in memory only. No new permission; the Data usage answer stays "Website content" only.
1.1.0 is live in the store since 2026-12-24, so nothing is pending and 1.1.8 can be uploaded.

**1.1.17 repairs the Temple-menu link to the Labs experiment (built as 1.1.15–1.1.17):** in
December 2026 FamilySearch made "Families with Remaining Ordinances" one card of a larger "Family
Opportunities" experiment, and its page now needs both Labs settings. Up to 1.1.14 the link turns
on one setting only, so a user who did not have the experiment lands on FamilySearch's not-found
page. From 1.1.17 the link asks first, then runs FamilySearch's own Labs link once for each
setting the account lacks. No dashboard text changed for this; no new permission; the Data usage
answer stays "Website content" only.

---

## Store listing tab

**Title** (from the manifest, 32 characters): `Search Enhancer for FamilySearch`

**Summary** (from the manifest, 126 characters):

```
Unofficial. Pre-filled record searches (Ancestry, MyHeritage, Findmypast, FreeBMD, GRO and more) on FamilySearch person pages.
```

**Description** (plain text; the store shows line breaks, no formatting). REWRITTEN 2026-11-13 after the first
submission was rejected for keyword spam (violation "Yellow Argon": three lists of site names in the description).
Google's spam FAQ: name no more than five supported websites or brands in the description, put a longer list
behind a link or in a promotional image, and keep any one keyword to about five uses. This version names the
same five sites as the summary, once each, and links to the help page for the rest:

```
Unofficial — not affiliated with, endorsed by, sponsored by or supported by FamilySearch International.

This extension adds pre-filled record searches and a few research aids to the person pages of Family Tree. Open a relative's page, and its own Search Records list gains expandable menus. Each entry opens the chosen site with the name, years, places, spouse and parents already filled in — built from what you are looking at, nothing else.

WHAT IT ADDS TO THAT LIST

• A FamilySearch menu — every collection that fits the person: censuses, birth, marriage and death indexes, passenger lists, military files and full-text collections. Each one carries the tree ID, so the results show who you are looking for. Collections already attached to the person are ticked.

• Ancestry, MyHeritage and Findmypast — each standard row expands into the site's own search for the person first, exactly as the standard row runs it, then lookups scoped to the countries they lived in, the censuses, civil and parish records, and member trees.

• England and Wales civil registration — the free birth, marriage and death indexes at FreeBMD and the GRO, with the form filled in and submitted for you.

• Scotland and Ireland — statutory, civil and parish registers and the Scottish censuses, offered only when the tree shows events there.

• Newspaper archives — chosen by the countries those events touch.

• At a family history center — the institution and library edition rows shown there expand the same way, for patrons without an account of their own.

The full list of supported websites, and which of them need a subscription, is on the help page: https://familyhistorytoolsmith.github.io/search-enhancer-for-familysearch/

The lists are content-aware: an entry is offered only when its collection covers the right years and places. A woman is looked up under her maiden name before her marriage and each married name after it. Someone with no death date is covered across the years they could have died. Hover any entry to see exactly what a click will send.

RESEARCH AIDS

• A small 📍 map link after every place on the person page, the Sources tab and the Source Linker. On the linker, the record's place and the tree's place are compared on one map with the distance between them — a quick answer to "is this the same place?"

• Hover the Data Quality Score badge for the number behind Low / Medium / High, the thresholds, and the changes that would raise it.

• Under the name on a person page, a line says how that person is related to you, in the site's own words, without a click on View Relationship. It ends with the surnames of the ancestors you share: "My 3rd cousin twice removed (Thackwell - Pym)".

• For signed-in members of The Church of Jesus Christ of Latter-day Saints, four links in the Temple menu, each marked with the extension's small icon. The fourth opens the Labs experiment "Families with Remaining Ordinances" and, while that experiment is off, offers to turn it on in Labs first.

• Also for members: the Temple reservations list shows the days left on each reservation. One that is about to expire gets an Extend link: after you confirm, it presses the site's own Unreserve and Request buttons for that relative and reports the new expiry date.

• Also for members: above that reservations list, a summary of what you have reserved: what can be done now by ordinance and gender, when reservations expire, and which cards are printed. Nothing is kept.

• Also for members: a summary of the ordinances completed from your reservations, above the Temple Completed list. Charts by year, month, ordinance, gender and temple, or the same figures as a table, which you can save as a CSV file. Nothing else is kept once the tab closes.

Every feature can be switched off on the settings page (click the toolbar icon), and the partner links can be pointed at your own regional edition.

PRIVACY

The extension runs entirely in your browser. It reads what you are viewing and sends nothing anywhere except on your click: the search you open, the place name sent to a free map geocoder for a map link, and the embedded map on the map page. No account, no analytics, nothing collected or sold. Full policy: https://familyhistorytoolsmith.github.io/search-enhancer-for-familysearch/privacy-policy.html

You need to be signed in to Family Tree (a free account). The extension itself is free.

FamilySearch is a trademark of FamilySearch/Intellectual Reserve, Inc., and may be registered in the United States of America and other countries.
```

**Category:** Tools (or Productivity if Tools is not offered in the current list — pick the closest).

**Language:** English.

**Store icon:** `store/icon128-padded.png` (128 × 128, the artwork at 96 px on a 16 px transparent margin,
as Google's icon guidance asks; the manifest keeps the unpadded icons).

**Screenshots:** 1 to 5 at 1280 × 800 (PNG or JPEG). Deceased relatives only.

**The set on the store since 1.1.8 (decided 2026-12-25, submitted with that package), in this order:**
1. `screenshot-1-search-records-before-after.png` (unchanged)
2. `screenshot-2-partner-menus.png` (unchanged)
3. `screenshot-3b-relationship-quality-score.png` (NEW, takes the GRO picture's place) — "How is this person related to you? It is under the name": the header of a person page (a deceased relative, born 1876) with the relationship line under the name and life span, an arrow marking it "added by the extension · no click needed"; below it "And the number behind the Quality Score badge": the tooltip of the old picture 5 and three short paragraphs. Built by `python make-store-screenshots.py 2.6 store/captures/2.6-relationship.png store/captures/2.5-tooltip.jpg`. Only the header below the page's maroon bar is used, so the account name and portrait are not in it.
4. `screenshot-4-source-linker-map.png` (unchanged)
5. `screenshot-5b-temple-summaries.png` (NEW, takes the Quality Score + settings picture's place) — "For church members: the ordinances completed from your reservations": the Completed Summary from its headline through the totals, the by-ordinance tiles and the Month by Month chart, and under it the Reservations Summary's title line; sample figures (invented rows), said so in the subtitle. Built by `python make-store-screenshots.py 2.7 store/guide-reservations-summary.png store/guide-completed-summary.png`.

On the Store listing tab: remove pictures 3 and 5, upload the two new files, and drag them into the
order above. Picture 3 shows the relationship line, which only 1.1.8 has, so the new pictures go up in
the same submission as the 1.1.8 package, not before. The help page and the feature guide keep the
first five pictures (the GRO and settings ones stay in this folder under their own names).

**The five that were on the store from 2026-11 through 1.1.0:**
1. READY (2026-11-03): `screenshot-1-search-records-before-after.png` — the Search Records panel before and after, side by side (Mary Ann Bellwood MPRH-2W3, 1833–1907), the FamilySearch ▸ menu open with its CENSUS and BIRTH groups and the ✓ already-attached marks; built by `python make-store-screenshots.py 2.1 store/captures/2.1-before.jpg store/captures/2.1-after.jpg` at the repo root;
2. READY (2026-11-03): `screenshot-2-partner-menus.png` — two partner menus side by side: Findmypast ▸ open on Doris Marjorie Withers LHWF-ZSP (1902–1980; the whole card, so the FamilySearch / Ancestry / MyHeritage rows show every partner row is a menu; ALL RECORDS · CENSUS · CIVIL RECORDS · PARISH RECORDS with her maiden / married split) and Ancestry ▸ open on George Wilson Stephenson MPRC-39D (1832–1889; the same groups plus FAMILY TREES); `python make-store-screenshots.py 2.2 store/captures/2.2-findmypast.jpg store/captures/2.2-ancestry.jpg`;
3. READY (2026-11-03): `screenshot-3-gro-index.png` — the GRO Index ▸ menu open on Doris Marjorie Withers ("GRO births — 1902 ±2"), what the click does beside it, and the gro.gov.uk results strip the click produced across the bottom (one record, mother's maiden surname MILNER); `python make-store-screenshots.py 2.3 store/captures/2.3-gro-menu.jpg store/captures/2.3-gro-results.jpg` (the checklist proposed FreeBMD too — the site was down when the captures were taken);
4. READY (2026-11-05): `screenshot-4-source-linker-map.png` — the Source Linker's Birth row with a "📍 compare" link on each side (the record attached to Doris Marjorie Withers LHWF-ZSP, Parents section: Mabel Vithers, "Dalston, London, England", against the tree's Mabel Milner LHWF-ZSS, 1879–1957, "Islington, Middlesex, England, United Kingdom") across the top, and below it the map page the click opened: its header (A Dalston · 1.1 mi straight line · B Islington) over a window onto Google's embedded map with the route; `python make-store-screenshots.py 2.4 store/captures/2.4-linker.jpg store/captures/2.4-map.jpg`;
5. READY (2026-11-05): `screenshot-5-quality-score-settings.png` — left, the Research Help card of Mary Ann Bellwood MPRH-2W3 with the tooltip open under the Medium badge ("Quality score 80.4 · Medium", the thresholds, "Scored as: United Kingdom 1800 – 1920", the To reach High list) and three lines on what it adds; right, the settings popup from its header through Search Records menus, Extra menus and Map pins, fading out in the Quality Score group; `python make-store-screenshots.py 2.5 store/captures/2.5-tooltip.jpg store/captures/2.5-settings.jpg`. The settings capture is of build 1.0.1: its version label is painted out, and the Temple menu group (which gained a fourth link in 1.0.2) is below the crop. Since 1.0.4 the page has one more group — FamilySearch Center menus, between Extra menus and Map pins — which this image does not show; a fresh capture of the top of the popup on the current build, plus one re-run of the command, brings it up to date.

**Promo tiles** (optional — both READY in this folder): small `promo-tile-440x280.png` (440 × 280), marquee
`marquee-1400x560.png` (1400 × 560). Upload them on the Listing tab under the promo-tile fields. Regenerate with
`make-promo-tiles.py` at the repo root (the icon is redrawn there at tile size; nothing of FamilySearch in them).

**Homepage / support URL** (optional): the help page, https://familyhistorytoolsmith.github.io/search-enhancer-for-familysearch/
(also the manifest's `homepage_url` since 1.0.3).

---

## Privacy tab

**Single purpose description:**

```
Adds pre-filled genealogy record searches and research aids to FamilySearch Family Tree person pages: extra search entries in the page's own Search Records list (FamilySearch collections, Ancestry, MyHeritage, Findmypast, FreeBMD, GRO, ScotlandsPeople, RootsIreland, IrishGenealogy, newspaper archives), map links for the places the page shows, the number behind the Quality Score badge, a line saying how the person is related to the user, links in the Temple menu, on the Temple reservations list the days left on each reservation with a link that extends an expiring one by pressing FamilySearch's own Unreserve and Request buttons after the user confirms and a summary (charts and a table) of what the user has reserved, and on the Temple Completed list a summary (charts and a table) of the ordinances completed from the user's reservations, whose figures the user can save as a CSV file. Everything acts on the FamilySearch page the user is viewing.
```

**Permission justification — `storage`:**

```
Saves the user's settings (which menus and features are on, the regional Ancestry / Findmypast site they subscribe to) and, per person whose Sources tab the user opened, the titles of the sources already attached to that person, so searches whose collection is already attached can be marked; and the short list of FamilySearch Labs experiments the user has turned on, as the FamilySearch page itself last reported it, so the Temple menu's Labs link knows whether to open the experiment or offer to turn it on first. Stored in the browser only; nothing is sent anywhere.
```

**Host permission justification** (the four content-script hosts; the dashboard's box takes 1,000 characters at most — found 2026-12-23, when the 1,459-character version was refused; this one is 987):

```
www.familysearch.org: reads the person page the user is viewing (names, dates, places, sources) and adds its search rows, map links and tooltip. It shows how the person is related to the user by pressing FamilySearch's own View Relationship button when the page opens and reading the page's answer. For church members it adds four links to the Temple menu; on the Temple reservations list, the days left, a summary, and an Extend link that presses FamilySearch's own Unreserve and Request buttons after the user confirms; on the Temple Completed list, a summary of the list the page loads when the extension presses FamilySearch's own Download List button. It makes no request of its own; only the summary's totals are kept (session storage); a CSV of them is saved only on the user's click. www.freebmd.org.uk, www.gro.gov.uk, www.scotlandspeople.gov.uk: no search URLs there, so on a click of one of the extension's search entries a script fills the site's own form and presses Search.
```

**Are you using remote code?** No. (The map page embeds Google Maps in an iframe; no script is loaded from outside the package.)

**Data usage — what the extension collects or handles:** tick **Website content** only (it reads the
FamilySearch page; on a click, a place name goes to OpenStreetMap's Nominatim and the person's name and
years ride in the search URL of the site the user chose). Leave every other category unticked:
no personally identifiable information about the user, no health, financial, authentication, personal
communications, location, web history or user-activity data.

**Certifications** — all three hold, tick them:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://familyhistorytoolsmith.github.io/search-enhancer-for-familysearch/privacy-policy.html — served by
GitHub Pages from `docs/privacy-policy.html` in the repository; its Contact line carries
familyhistorytoolsmith@gmail.com. Google counts reading page content and even local-only
`storage.sync` data as handling user data, so the field is required.

---

## Distribution tab

- **Visibility:** Unlisted first (no store search listing; anyone with the link installs; the same review
  as Public). Public later if wanted. Private would need a trusted-tester list.
- **Payments:** free.
- **Regions:** all.
- **EU trader declaration** (Account tab): non-trader (a hobby project, no business).

---

## Test instructions for the reviewer

(The field for notes to the review team. Never your own FamilySearch login.)

The dashboard's Additional instructions box takes 500 characters at most (found 2026-11-12), so this short
version is what goes in; the Username and Password fields stay empty:

```
Needs a free FamilySearch account (no tree of your own needed).
1) Sign in, then open https://www.familysearch.org/en/tree/person/details/LH18-4BZ
2) In the Search Records panel, click FamilySearch ▸, Ancestry ▸, FreeBMD ▸ or GRO Index ▸; a menu entry opens that site's pre-filled search in a new tab.
3) "📍 map" links after places open Google Maps.
4) Hover the Quality Score badge for the number.
5) The toolbar icon opens the settings.
Temple links show only for Church members.
```

The longer text below is the full version, kept for reference (it does not fit the box):

```
This extension only acts on FamilySearch Family Tree person pages, which need a free FamilySearch account. Creating one at familysearch.org takes a minute; no tree of your own is needed — Family Tree is shared.

Steps:
1) Sign in to familysearch.org.
2) Open https://www.familysearch.org/en/tree/person/details/LH18-4BZ (Charles Bellwood, 1805–1879, a long-deceased person with rich data).
3) In the Search Records panel the extension's rows appear in place of / after FamilySearch's own: FamilySearch ▸, Ancestry ▸, MyHeritage ▸, Findmypast ▸, FreeBMD ▸, GRO Index ▸, Newspapers ▸. Click a row to expand its menu; click an entry to open that site's pre-filled search in a new tab.
4) The small "📍 map" links after each place open Google Maps on that place (the place is located through OpenStreetMap's geocoder on the click).
5) Hover the Quality Score badge (Low / Medium / High) for the numeric score tooltip.
6) The toolbar icon opens the settings page; every feature can be switched off there, and FamilySearch's own rows return when a menu is switched off.

The four Temple-menu links appear only for signed-in members of The Church of Jesus Christ of Latter-day Saints and will not show for a new account. The Source Linker map links appear on a record-attachment page (Research Help → a record hint → Review and Attach).

The extension makes no request of its own; the only network activity is the search the user opens, the geocoder lookup on a map click, and the embedded Google map.
```

---

## After approval

**PUBLISHED, unlisted, 2026-11-20** at version 1.0.5; **updated to 1.0.7** (the store page says
"Updated November 21, 2026"; checked 2026-11-22), offered by Family History Toolsmith:
https://chromewebstore.google.com/detail/search-enhancer-for-famil/elhjnfkdnbeiedbeedlpepkdkmnecokp
(the short form `https://chromewebstore.google.com/detail/elhjnfkdnbeiedbeedlpepkdkmnecokp` redirects there).
Unlisted = not in the store's search; anyone with the link can install.

- The store copy has a NEW extension id: settings and the source cache start fresh, and anyone running
  the Load-unpacked copy must remove it first (two copies both inject rows and fight over the native rows).
- `"homepage_url"` (the help page) is in the manifest since 1.0.3. The listing URL is in the README's
  Install section, the help page's Install section (`docs/index.html`) and the feature guide since
  2026-11-20. The zips came off GitHub Releases v1.0.3 – v1.0.7 on 2026-11-22 and each Release's notes
  now point at the store (the Releases stay as the change log; GitHub's automatic "Source code" links
  cannot be removed).
- First store update: 1.0.7, uploaded and published 2026-11-21 (it includes 1.0.6, which was never
  uploaded by itself); the listing text and the privacy answers were left as they were.
- Second store update: 1.0.30, submitted 2026-11-28, live by 2026-12-07 (the installed store copy
  shows that version) — the first store build with "Extend reservations".
- Every update is re-reviewed: bump the version, run `build-store-zip.ps1`, Package tab → upload → submit.
  Bundle fixes rather than shipping each patch.
