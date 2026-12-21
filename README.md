# Faizanuddin Ansari: personal website

Source of <https://ziaf.github.io/home/>. It is a plain static site (HTML, CSS and vanilla JS) with no build step and no Jekyll. The `.nojekyll` file tells GitHub Pages to serve the files as they are.

## Structure

```
index.html            Home: about, current role, research interests, news, selected papers, skills
publications.html     All papers, rendered from assets/data/publications.json
cv.html               Experience: work, education, projects, awards, exams, skills
services.html         Academic services: reviewing, talks, teaching, organizing, mentorship
blog.html             Articles (Medium / Analytics Vidhya)
404.html
assets/css/style.css  Shared design system (+ one small page-specific CSS file per page)
assets/js/main.js     Shared: nav, mobile menu, theme toggle, scroll reveal, back-to-top, Scholar links
assets/js/publications.js   Publications page renderer (filters, search, BibTeX, citation counts)
assets/data/publications.json   Source of truth for papers
assets/data/site.json           Site settings, including "scholar_id"
assets/data/scholar.json        Generated from Google Scholar (may be empty; the UI degrades gracefully)
assets/files/Faizanuddin_Ansari_CV.pdf   CV download
scripts/update_scholar.py       Fetches Google Scholar data into scholar.json
.github/workflows/scholar.yml   Weekly + manual GitHub Action that runs the script
```

The site is served from the `/home/` sub-path, so all links must be **relative** (`publications.html`, `assets/...`) and never start with `/`.

## Local preview

```bash
python -m http.server 8000
# then open http://localhost:8000/
```

The publications page loads JSON with `fetch()`, so open it through the local server rather than as a `file://` path.

## Editing content

Which file holds what:

| Content | Where to edit |
| --- | --- |
| Bio, current role, research interests, news, skills, home-page stats | `index.html` (the news list is in the "Latest News" section) |
| Work experience, education, research profile, projects, awards, exams, skills | `cv.html` |
| Reviewing, invited talks, teaching, organizing, mentorship | `services.html` |
| Blog posts (static cards; images in `assets/img/blog/`) | `blog.html` |
| Papers (list, abstracts, links, thumbnails in `assets/img/pubs/`) | `assets/data/publications.json` |
| Google Scholar ID | `assets/data/site.json` |
| Navbar and footer | repeated in every `.html` page; update all six when you change them |
| Colours, fonts, layout | `assets/css/style.css` (design tokens at the top) and the per-page CSS files |
| Profile photo | `assets/img/pp.jpg` (square, about 479x479) and `assets/img/pp1.jpg` (hover image) |

- **Papers:** edit `assets/data/publications.json`. Each entry has `id`, `title`, `authors` (your own name is highlighted automatically), `venue`, `venue_short`, `year`, `type` (`journal` / `conference` / `preprint`), `status` (`published` / `accepted` / `under-review`), `links` (`paper`, `arxiv`, `pdf`, `code`, `doi`), and optionally `image`, `abstract`, `tags` and `highlight`.
- **Google Scholar ID:** set `"scholar_id"` in `assets/data/site.json`. Use the `user=` value from your Scholar profile URL. Every Scholar link on the site is built from this value. While it is empty, the links fall back to a Scholar search for "Faizanuddin Ansari".
- **CV PDF:** replace `assets/files/Faizanuddin_Ansari_CV.pdf` and keep the same file name.

## Google Scholar sync

`scripts/update_scholar.py` uses the [`scholarly`](https://pypi.org/project/scholarly/) package. It writes citation totals, h-index, i10-index and per-paper citation counts to `assets/data/scholar.json`. The publications page merges those counts by title.

- **Locally:** `pip install scholarly`, then run `python scripts/update_scholar.py` and commit `assets/data/scholar.json`. Add `--add-missing` to also append Scholar papers that are not yet in `publications.json`. Review the appended entries before you commit.
- **GitHub Action:** `.github/workflows/scholar.yml` runs every Monday and can also be started by hand (Actions → "Update Google Scholar data" → Run workflow). It commits only when the data changed.
  - Google Scholar often blocks GitHub-hosted runners. To work around this, add a repository secret `SCRAPER_API_KEY` (a [ScraperAPI](https://www.scraperapi.com/) key) so the requests go through a proxy. A blocked fetch never fails the job, but it shows up as a warning and in the run's job summary. If it keeps failing, run the script locally instead.
  - GitHub disables scheduled workflows after 60 days with no repository activity. If that happens, re-enable the workflow from the Actions tab.

## Publishing

GitHub Pages: Settings → Pages → "Deploy from a branch", branch `master`, folder `/ (root)`. The Scholar workflow declares `contents: write` so it can commit `scholar.json`; if your account or organisation restricts workflow permissions, allow "Read and write" under Settings → Actions → General.

## License

See [LICENSE](LICENSE).
