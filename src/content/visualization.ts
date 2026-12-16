/**
 * The three sets behind the "Építészeti vizualizáció" tile, taken from
 * `projects/Vizualizáció` and re-encoded for the web.
 *
 * Stills keep their own proportions (the set runs from a 2.19:1 panorama crop
 * to a 3:4 portrait), so their dimensions are recorded here for next/image.
 * The panoramas are true 360 renders — 6000x3000 equirectangular — stored at
 * 2560 wide for the sphere's texture, with a lighter 1280 copy standing in
 * until it decodes.
 */
export interface VizStill {
  src: string;
  width: number;
  height: number;
}

export interface VizPanorama {
  /** The equirectangular texture the sphere is mapped with. */
  src: string;
  /** A flat still of the same render: the grid tile, and the frame the viewer
   *  holds until its texture is ready. */
  poster: string;
}

export interface VizAnimation {
  src: string;
  poster: string;
  /** The clip's own pixels. Read only to tell portrait from landscape: a
   *  landscape clip is laid across both columns so the grid stays square. */
  width: number;
  height: number;
}

export const vizStills: VizStill[] = [
  // The two Misina shots open the set — the rest keeps its previous order.
  { src: '/media/viz/still/misina-01.webp', width: 2560, height: 1920 },
  { src: '/media/viz/still/misina-04.webp', width: 2560, height: 2560 },
  { src: '/media/viz/still/cover-helikon-facade-shot.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/helikon-cloudy-shot.webp', width: 2560, height: 1686 },
  { src: '/media/viz/still/helikon-winter-pink-sky.webp', width: 2560, height: 1920 },
  { src: '/media/viz/still/hertelend-side.webp', width: 2560, height: 1172 },
  { src: '/media/viz/still/heviz-01.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-02.webp', width: 2560, height: 1819 },
  { src: '/media/viz/still/heviz-03.webp', width: 2000, height: 2000 },
  { src: '/media/viz/still/heviz-04.webp', width: 2000, height: 1500 },
  { src: '/media/viz/still/heviz-05.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-a109-bathroom.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-a307-kitchen.webp', width: 1944, height: 1458 },
  { src: '/media/viz/still/heviz-a307-kitchen-detail.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-a405-szoba.webp', width: 2000, height: 2000 },
  { src: '/media/viz/still/heviz-b302-bathroom.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-b302-kitchen-detail.webp', width: 1500, height: 2000 },
  { src: '/media/viz/still/heviz-b303-bathroom.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/heviz-b303-kitchen-2.webp', width: 2000, height: 2000 },
  { src: '/media/viz/still/heviz-aerial-00.webp', width: 2560, height: 2560 },
  { src: '/media/viz/still/heviz-aerial-01.webp', width: 2560, height: 2287 },
  { src: '/media/viz/still/heviz-aerial-02.webp', width: 2560, height: 2110 },
  { src: '/media/viz/still/misina-03.webp', width: 2560, height: 1920 },
  { src: '/media/viz/still/misina-05.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/exterior-001-1.webp', width: 2560, height: 2560 },
  { src: '/media/viz/still/exterior-001-2.webp', width: 2560, height: 2560 },
  { src: '/media/viz/still/rad-interior-02.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/rad-interior-03.webp', width: 2560, height: 1920 },
  { src: '/media/viz/still/rad-interior-09.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/rad-interior-10.webp', width: 2560, height: 1920 },
  { src: '/media/viz/still/cover-pte-tp.webp', width: 2560, height: 1440 },
  { src: '/media/viz/still/pte-b-epulet-kozossegi-02.webp', width: 2560, height: 1440 },

  // Added since: the Balaton house outside and in, then the interiors.
  { src: '/media/viz/still/balaton-ext-01.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-ext-02.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-ext-03.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-ext-04.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-01.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-02.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-03.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-04.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-05.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/balaton-int-06.webp', width: 1440, height: 1920 },
  { src: '/media/viz/still/heroshot-nappali-01.webp', width: 1920, height: 2560 },
  { src: '/media/viz/still/ujpest-etkezo.webp', width: 1920, height: 2560 },
  // These four are only 960 on the long edge in the folder, so that is what
  // they are kept at — upscaling them would add weight and no detail.
  { src: '/media/viz/still/nappali-06-3.webp', width: 960, height: 1280 },
  { src: '/media/viz/still/nappali-07-2.webp', width: 960, height: 1280 },
  { src: '/media/viz/still/corridor-01-1.webp', width: 960, height: 1280 },
  { src: '/media/viz/still/corridor-02-2.webp', width: 960, height: 1280 },
  { src: '/media/viz/still/island-01-0.webp', width: 960, height: 1280 },
];

export const vizPanoramas: VizPanorama[] = [
  { src: '/media/viz/panoramic/a204-nappali.webp', poster: '/media/viz/panoramic/a204-nappali-poster.webp' },
  { src: '/media/viz/panoramic/a206-nappali.webp', poster: '/media/viz/panoramic/a206-nappali-poster.webp' },
  { src: '/media/viz/panoramic/a209-nappali.webp', poster: '/media/viz/panoramic/a209-nappali-poster.webp' },
  { src: '/media/viz/panoramic/a307-nappali.webp', poster: '/media/viz/panoramic/a307-nappali-poster.webp' },
  { src: '/media/viz/panoramic/a307-night.webp', poster: '/media/viz/panoramic/a307-night-poster.webp' },
  { src: '/media/viz/panoramic/a405-nappali.webp', poster: '/media/viz/panoramic/a405-nappali-poster.webp' },
  { src: '/media/viz/panoramic/b303-furdo.webp', poster: '/media/viz/panoramic/b303-furdo-poster.webp' },
  { src: '/media/viz/panoramic/b405-furdo.webp', poster: '/media/viz/panoramic/b405-furdo-poster.webp' },
  { src: '/media/viz/panoramic/b406-nappali.webp', poster: '/media/viz/panoramic/b406-nappali-poster.webp' },
  { src: '/media/viz/panoramic/b406-szoba.webp', poster: '/media/viz/panoramic/b406-szoba-poster.webp' },
];

export const vizAnimations: VizAnimation[] = [
  // Portraits first, then the one landscape clip — <VisualizationGallery>
  // gives a landscape clip both columns, so this order is what keeps the rows
  // flush: two 3:4 tiles of equal height, then a full-width 16:9 beneath them.
  // Re-encoded from `projects/Video` at h264 crf 23: the Balaton short down
  // from 1440 to 1080 wide (a tile is 670 at most, 1352 open), the Újpest film
  // kept at its native 960.
  {
    src: '/media/viz/animation/balaton.mp4',
    poster: '/media/viz/animation/balaton.webp',
    width: 1080,
    height: 1440,
  },
  {
    src: '/media/viz/animation/ujpest-film.mp4',
    poster: '/media/viz/animation/ujpest-film.webp',
    width: 960,
    height: 1280,
  },
  {
    src: '/media/viz/animation/helikon-cover.mp4',
    poster: '/media/viz/animation/helikon-cover.webp',
    width: 1280,
    height: 720,
  },
];
