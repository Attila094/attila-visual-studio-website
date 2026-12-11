# Attila Visual Studio

Építészeti vizualizáció & fotográfia portfólió — Next.js (App Router) · Tailwind CSS · Framer Motion.

Single-page app feel with client-side routing across four views: **Home**, **Services**, **About**, **Contact**.

## Requirements

Node.js 18.18+ (or 20+) and npm. **Node was not installed on the build machine**, so the
project has not yet been `npm install`-ed or built here. Install Node from
<https://nodejs.org> (LTS), then:

```bash
npm install       # install dependencies
npm run dev        # http://localhost:3000
npm run build      # production build (run this after grid/transition changes)
npm start          # serve the production build
```

## Structure

```
src/app/                     routes, layout, template (LayoutGroup), metadata
  page.tsx                   Home — hero + morphing 1:1 project grid
  services/page.tsx          Services — 3-stage interactive tiles
  about/page.tsx             About — two-column portrait + skills
  contact/page.tsx           Contact — info + main form
  projects/[slug]/page.tsx   Project detail — shared-element hero + JSON-LD
src/components/
  Nav.tsx                    header, desktop links + mobile overlay menu
  grid/ProjectGrid.tsx       hover / sibling-scale + layoutId morph (touch-gated)
  project/                   ProjectHero (morph target), ProjectJsonLd
  services/                  ServicesInteractive + ServiceForm
  contact/ContactForm.tsx
src/content/                 projects.ts, services.ts (edit copy here)
src/lib/                     useHasHoverSupport, motion constants
public/images/               placeholder SVG assets (swap for real photos/renders)
```

## Replacing placeholder images

Grid thumbnails and detail heroes are grayscale **SVG** placeholders under
`public/images/projects/`. Because Next's image optimizer can't rasterize SVG
without `sharp`, every placeholder `<Image>` carries an `unoptimized` prop so it
is served as a plain static file.

To use real photography / renders:

1. Drop `.jpg` / `.webp` files into `public/images/projects/` and update the
   `thumbSrc` / `heroSrc` paths in `src/content/projects.ts` (the grid → hero
   morph keys off each project's `slug`, so no component edits are needed).
2. Remove the `unoptimized` prop from the three `<Image>` components
   (`ProjectGrid.tsx`, `ProjectHero.tsx`, `about/page.tsx`) to get full
   `next/image` optimization (AVIF/WebP, responsive sizes).
3. For optimized images in a **production** build, install sharp:
   `npm install sharp`.

## Notes on the build spec

- The requested `claude.md` guideline file was **not present** in the project
  directory, so the build follows the `architectural-portfolio-builder` skill
  guidelines: GPU-only (`transform`/`opacity`) animations, hover logic gated
  behind `(hover: hover) and (pointer: fine)`, `dvh` units for full-page views,
  a 2-col mobile grid, `next/image` everywhere, `generateMetadata` + JSON-LD.
- Forms use `mailto:attilakovacs094@gmail.com` — they open the visitor's mail
  client with the fields prefilled; nothing is sent server-side. Add an API
  route / form service later if you want direct delivery.

## 360° tours

A project page can carry a 360° virtual tour in its **04 Anyaghasználat**
section: the tour's cover image (a plan or axonometry) with clickable spots,
which open a full-screen viewer. The viewer is
[Photo Sphere Viewer](https://photo-sphere-viewer.js.org) v5 with its Markers
plugin, pinned to 5.11.5 because that is the last release built for the
`three` version this site already uses. It is only downloaded when a tour is
opened.

- `src/content/tours.ts` — every tour, room and hotspot (the format is
  documented at the top of the file)
- `src/components/tour/TourEntry.tsx` — the cover image with its spots
- `src/components/tour/TourOverlay.tsx` — the viewer overlay
- `scripts/build-tour-images.mjs` — turns renders into web-ready files

### Adding a tour

1. Convert the renders. Every 2:1 image becomes a 4096×2048 WebP plus a
   thumbnail, anything else (the cover) is kept at its own size:

   ```powershell
   node scripts/build-tour-images.mjs "projects/<Project>/<renders folder>" public/media/architecture/<section>/<project>-tour
   ```

2. Add an entry to `TOURS` in `src/content/tours.ts`: an `id`, a `title`, the
   `cover` image with its pixel size, the `startScene`, optional `entries`
   (spots on the cover, as % of its width/height), and the `scenes`.
3. Point the project at it in `src/content/architectureProjects.ts`:
   `tour: '<id>'`.

### Rooms, arrows and squares

- A scene has either one `image`, or a list of `variants` — the same camera
  rendered with different materials. The first variant is the default.
- `{ type: 'navigate', yaw, pitch, to: '<scene id>' }` is an **arrow**: it
  takes you to another room.
- `{ type: 'variant', yaw, pitch }` is a **square**: it steps to the room's
  next variant. Give it `variant: '<variant id>'` instead to make it toggle
  that one variant on and off. This is how the Rád squares sit on the very
  surface they change.
- `label` sets the tooltip and the name screen readers hear.
- `view: { yaw, pitch, zoom }` is where you look on arriving.

Variants keep the camera exactly where it is and crossfade. The other variants
of a room preload as soon as you enter it. The chosen variant is remembered for
the rest of the visit.

### Finding yaw and pitch

Angles are degrees on the equirectangular image. Yaw `0` is the horizontal
centre, positive to the right, `±180` the edges. Pitch `0` is the horizon,
`+90` straight up, `−90` straight down.

The easy way: run `npm run dev`, open the tour, press **K** (development
only), and click a spot. The yaw and pitch are shown, logged to the console,
and copied to the clipboard. Press K again to stop.

### Motion control (phones and tablets)

On touch devices with orientation sensors, the tour's top bar has a phone
button. On first opening, a hint ("Mozgasd a telefont a körbenézéshez —
Bekapcsolás") offers to turn it on. With motion on, the view follows the
phone, dragging adds a sideways offset, and pinch still zooms. Variants keep
the exact view. Arrows fade through black and face the next room's `view`.
The on/off choice is remembered for the session (`sessionStorage`
`tour:motion`). Desktop never loads any of it.

It uses the official `@photo-sphere-viewer/gyroscope-plugin` (5.11.5, pinned
with the core), lazy-loaded. `src/components/tour/motion.ts` wraps it and
fixes four things around the plugin: its drag-offset bug, its switching
itself off on every drag or pinch, landscape on browsers without
`window.orientation`, and asking iOS for permission outside the tap.

**Sensors only work over HTTPS**, so `http://localhost` on a phone will not
do. To test on a phone, push a branch: Vercel builds every branch other than
`main` as a preview with its own HTTPS address, and leaves the live site
alone. The address is on the branch's commit on GitHub, under the Vercel
check, or in the Vercel dashboard under Deployments.

### Image size and format

Deliver panoramas at **4096×2048 WebP** (quality ~82, about 0.4–1.5 MB). 4096
is the largest texture every phone GPU, including older iPhones, will accept.
Larger images are scaled down or fail outright on mobile Safari, and 8K files
cost 10–20 MB a room. WebP is roughly 30–40% smaller than JPG at the same
quality and every current browser shows it. Render at 6000×3000 or more so the
downscale is sharp. Render every variant of a room at the **same** resolution,
or the crossfade will show a change in sharpness.
