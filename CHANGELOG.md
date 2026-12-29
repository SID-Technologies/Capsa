# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project aims
to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Initial release of Capsa — a self-hosted documentation platform.
- "On this page" is part of the static HTML, and phones and tablets get it as a menu.
- The docs index lists every page with its description.
- Pages show the date they last changed, from git. The sitemap uses the same dates.
- Breadcrumbs link to the docs index and the page's section.
- The phone menu has the section tabs, and there's a search button in the top bar.
- Every page is served as Markdown at its URL plus `.md`; `llms.txt` links to these.
- Motion: pages fade into each other, highlights slide to the selected item, sidebar
  groups open smoothly, and the landing title rises into focus. All of it is off for
  readers who ask for reduced motion.
- `pnpm check:dist` checks every link and heading anchor in the built site.

### Changed

- URLs with no page answer 404 instead of 200 on prerendered builds. The catch-all
  rule in `public/_redirects` is gone; builds that aren't prerendered still get it.
- The build fails when `src/navigation.ts` lists a page that doesn't exist, and
  warns about pages missing from the sidebar.
- Markdown copies moved from `/md/<slug>.md` to `/docs/<slug>.md`, with a redirect.

### Fixed

- The closed phone menu cast a shadow on the left edge of the page, and its links
  could be reached with Tab.
- Going back to a page read earlier starts at the top, not where the last page was scrolled.
- Sidebar groups, search and section tabs work from the keyboard.
