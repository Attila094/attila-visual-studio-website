/**
 * 360° virtual tours. Everything a tour does is described here: which rooms
 * it has, where you look when you arrive, where the arrows and squares sit,
 * and which renders a room can be switched between. The viewer has no
 * knowledge of any particular tour — add one below and point a project at it
 * with `tour: '<id>'` in `architectureProjects.ts`.
 *
 * ANGLES ARE IN DEGREES, measured on the equirectangular render:
 *   yaw    0 = the horizontal centre of the image, positive to the right,
 *          ±180 = its left/right edge.
 *   pitch  0 = the horizon (the image's vertical middle), +90 straight up,
 *          −90 straight down.
 * To read them off a real render, open the tour in `npm run dev`, press the
 * "Koordináták" button in the tour's top bar and click a spot — the yaw and
 * pitch are logged to the console and copied to the clipboard. See README.
 *
 * Images are served from /public. Build them with
 *   node scripts/build-tour-images.mjs "<renders folder>" public/<folder>
 * which writes a 4096×2048 WebP and a small thumbnail per panorama.
 */

export interface TourView {
  yaw: number;
  pitch: number;
  /** 0 = widest the viewer allows, 100 = tightest. Default 25. */
  zoom?: number;
}

/** An arrow: takes you to another room of the same tour. */
export interface TourNavigateHotspot {
  type: 'navigate';
  yaw: number;
  pitch: number;
  /** The id of the scene it leads to. */
  to: string;
  /** Tooltip and screen-reader name. Defaults to the target scene's title. */
  label?: string;
}

/**
 * A square: switches this room between its variant renders. Without `variant`
 * it steps to the next one in the list; with `variant` it toggles that one on
 * and off (back to the first, the base render) — which is how a square can
 * sit on the very surface its variant changes.
 */
export interface TourVariantHotspot {
  type: 'variant';
  yaw: number;
  pitch: number;
  variant?: string;
  label?: string;
}

export type TourHotspot = TourNavigateHotspot | TourVariantHotspot;

/** One render of a room. All variants of a room must be rendered from the
 *  exact same camera, so that only the material changes when you switch. */
export interface TourVariant {
  id: string;
  /** Shown as "<label> 2/5", e.g. "Padló: Dió". */
  label: string;
  image: string;
  /** Small 2:1 preview for the variant menu. */
  thumb?: string;
}

export interface TourScene {
  id: string;
  title: string;
  /** A room has either one image… */
  image?: string;
  thumb?: string;
  /** …or several variants of the same viewpoint. The first is the default. */
  variants?: TourVariant[];
  /** Where the camera points when you arrive. */
  view: TourView;
  hotspots: TourHotspot[];
}

/** A clickable spot on the tour's cover image (the plate on the page). */
export interface TourEntry {
  scene: string;
  /** Position on the cover, in % of its width/height from the top left. */
  x: number;
  y: number;
  label: string;
}

export interface Tour {
  id: string;
  title: string;
  /** The image shown on the page in place of the tour, with its pixel size. */
  cover: { src: string; width: number; height: number; alt: string };
  startScene: string;
  /** Spots on the cover that open the tour straight into a room. Without
   *  any, clicking anywhere on the cover opens `startScene`. */
  entries?: TourEntry[];
  scenes: TourScene[];
}

const RAD = '/media/architecture/epiteszet/rad-tour';

const TOURS: Tour[] = [
  {
    id: 'rad',
    title: 'Rád — Földszint',
    cover: {
      src: `${RAD}/rad-foldszint-axo.webp`,
      width: 1019,
      height: 799,
      alt: 'A földszint axonometriája: A — konyha és étkező, B — nappali',
    },
    startScene: 'nappali',
    entries: [
      { scene: 'konyha', x: 35.0, y: 55.3, label: 'A — Konyha és étkező' },
      { scene: 'nappali', x: 67.3, y: 37.4, label: 'B — Nappali' },
    ],
    scenes: [
      {
        id: 'konyha',
        title: 'Konyha és étkező',
        image: `${RAD}/rad-kitchen.webp`,
        thumb: `${RAD}/rad-kitchen-thumb.webp`,
        view: { yaw: 40, pitch: -8, zoom: 20 },
        hotspots: [{ type: 'navigate', yaw: -152, pitch: -6, to: 'nappali' }],
      },
      {
        id: 'nappali',
        title: 'Nappali',
        variants: [
          {
            id: 'alap',
            label: 'Alapváltozat',
            image: `${RAD}/rad-livingroom-1.webp`,
            thumb: `${RAD}/rad-livingroom-1-thumb.webp`,
          },
          {
            id: 'beton-mennyezet',
            label: 'Mennyezet: Beton',
            image: `${RAD}/rad-livingroom-2.webp`,
            thumb: `${RAD}/rad-livingroom-2-thumb.webp`,
          },
          {
            id: 'beton-padlo',
            label: 'Padló: Beton',
            image: `${RAD}/rad-livingroom-3.webp`,
            thumb: `${RAD}/rad-livingroom-3-thumb.webp`,
          },
          {
            id: 'ko-fal',
            label: 'Falburkolat: Kő',
            image: `${RAD}/rad-livingroom-4.webp`,
            thumb: `${RAD}/rad-livingroom-4-thumb.webp`,
          },
          {
            id: 'esti',
            label: 'Esti fények',
            image: `${RAD}/rad-livingroom-5.webp`,
            thumb: `${RAD}/rad-livingroom-5-thumb.webp`,
          },
        ],
        view: { yaw: 10, pitch: -6, zoom: 20 },
        hotspots: [
          { type: 'navigate', yaw: -88, pitch: -4, to: 'konyha' },
          { type: 'variant', variant: 'beton-mennyezet', yaw: 30, pitch: 45, label: 'Mennyezet' },
          { type: 'variant', variant: 'beton-padlo', yaw: -140, pitch: -35, label: 'Padló' },
          { type: 'variant', variant: 'ko-fal', yaw: -8, pitch: 14, label: 'Falburkolat' },
          { type: 'variant', variant: 'esti', yaw: 28, pitch: 22, label: 'Napszak' },
        ],
      },
    ],
  },
];

export function getTour(id: string | undefined): Tour | undefined {
  return id ? TOURS.find((t) => t.id === id) : undefined;
}

/** The images a scene can show, in order — one, or one per variant. */
export function sceneImages(scene: TourScene): { image: string; thumb?: string }[] {
  return scene.variants?.length ? scene.variants : scene.image ? [{ image: scene.image, thumb: scene.thumb }] : [];
}
