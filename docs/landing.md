# The landing page

`landing/index.html` is the one-page marketing site. It is a single file with no build step.
Movie, show, game and book pictures load from Wikipedia when the page opens. A card keeps its colour if no picture comes back.

## Deploy on GitHub Pages (free)

1. On GitHub open the repo, then Settings > Pages.
2. Under "Build and deployment", set Source to **GitHub Actions**.
3. Open the Actions tab, pick **Landing page**, press **Run workflow**.
4. The site is live at https://raghavvsobti.github.io/vibecheck/ about a minute later.

Every later push that changes `landing/` redeploys it.

## Deploy on Render instead

1. Render > New > Static Site, pick the `vibecheck` repo, branch `main`.
2. Leave Build Command empty. Set Publish Directory to `landing`.
3. Create. Render gives you an address like `https://vibecheck-landing.onrender.com`.

## Your own domain

GitHub: Settings > Pages > Custom domain. Render: the site's Settings > Custom Domains. Both show the DNS record to add.

## Edit it

Open `landing/index.html`. Text is plain HTML. The sample cards, feature list and themes are short lists near the top of the script at the bottom of the file.
