# Marketplace design system

Applies to the template marketplace (`/templates`, `/templates/c/<category>`, `/templates/<slug>`). All styles live in
`frontend/src/app/(admin)/templates/market.css`, scoped to `.mk`, so the rest of the CMS is unchanged. The system uses the CMS's own
colour variables (`--ink`, `--bg`, `--card`, `--line`, `--muted`, `--orange`), so light and dark themes work automatically.

## Principles
- Image first: the live template is the product. Text stays small and quiet under it.
- One accent only (ink on paper). No decorative gradients. Colour comes from the templates themselves.
- Real data only: every number, card and label comes from the catalogue API. Nothing is invented.
- Motion is soft and optional: it is turned off for `prefers-reduced-motion`.

## Typography
System UI stack (no font downloads). Headings: weight 650, letter-spacing -0.03em. Hero: `clamp(2.6rem, 6.4vw, 5.2rem)`, line-height .98.
Section titles `clamp(1.6rem, 3vw, 2.3rem)`. Body 15px. Eyebrow labels: 12px monospace, uppercase, +0.08em.

## Colour
Ink `--ink` on `--panel`/`--card`. Muted text `--muted`. Hairlines `--line`. Soft fill = 5% ink. Free badge `#16a34a`. Focus ring uses the CMS orange.

## Spacing and grid
Gap 24px (`--mk-gap`); vertical gap between cards 34px; sections 64px apart. Radius: cards and thumbs 18px (`--mk-r`), small 12px, pills 999px.
Grid: 4 columns (home rows), 3 (browse, with 230px filter column), 2 under 1180px/900px, 1 under 560px.

## Components
- **Thumb**: 16:10 live preview. The template page is only loaded when the card is within 400px of the screen and unloaded when far away, scaled to the card width,
  and scrolls down on hover. Shimmer placeholder while loading.
- **Card**: thumb, name, `creator · category`, price right-aligned, Free/Premium badge, "Quick preview" button on hover (always visible on phones).
- **Quick preview modal**: full live preview, "Open details", Esc or click outside closes.
- **Search**: pill input, 300ms debounce, results come from the server.
- **Filters**: price, category (with real counts), style, sort (Trending, Popular, Newest, Name, Price). Pages of 24.
- **Detail**: large preview with desktop/tablet/phone widths and page switcher, sticky purchase panel (price, Customise & use, Download ZIP, creator, category, licence, source files), related templates.

## Motion
Lenis smooth scrolling (marketplace only). GSAP: hero entrance and staggered card reveal when a list changes. CSS: hover lift 4px, modal fade/pop, shimmer.

## Breakpoints
1180px (3 columns), 900px (single column layout, filters become chips), 560px (1 column).

## Performance
Only 24 cards per page, thumbnails mount lazily, search is debounced, the list API is light (no questions), the server catalogue is cached for 60s.
