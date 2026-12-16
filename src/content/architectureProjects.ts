/**
 * The projects behind "01 Építészet & belsőépítészet" — the two lists in
 * <ProjectsGallery>'s architect layout — and the content of the detail page
 * each of them opens.
 *
 * Kept apart from `galleryProjects` on purpose. That list drives the bento
 * gallery and the older `/projects/<slug>` pages, and its shape is one project
 * = one image. These are whole projects presented over six numbered sections,
 * which is a different thing to describe.
 *
 * WHAT IS REAL HERE, AND WHAT IS NOT. Every name, section and cover shot is
 * taken from the menu as it already stands. The metadata and the prose are NOT
 * invented: a project whose designer, year or description nobody has written
 * down carries `undefined`, and the page says so plainly rather than showing a
 * plausible-looking guess. Fill the blanks in here and the pages follow.
 */

/** Which of the two lists a project belongs to. */
export type ArchSection = 'epiteszet' | 'belsoepiteszet';

/**
 * The five numbered sections every project page is laid out in, in order. They
 * are fixed rather than per-project: the template draws the same five headings
 * down the first column whatever the project has to put in them, which is what
 * makes one page recognisable as the same thing as the next.
 *
 * The id is the anchor in the URL and the key a project files its material
 * under, so it is kept in step with the heading above it rather than left as
 * whatever the slot was first called.
 */
export const ARCH_SECTIONS = [
  'leiras',
  'koncepcio',
  'rajzok',
  'anyaghasznalat',
  'latvanyok',
] as const;

export type ArchSectionId = (typeof ARCH_SECTIONS)[number];

/** What each one is called on the page and in the jump strip above it. */
export const ARCH_SECTION_LABELS: Record<ArchSectionId, string> = {
  leiras: 'Leírás',
  koncepcio: 'Koncepció',
  rajzok: 'Rajzok',
  anyaghasznalat: 'Anyaghasználat',
  latvanyok: 'Látványok',
};

/** One titled paragraph inside a section — "Település", "Anyaghasználat". */
export interface ArchNote {
  heading?: string;
  /** One paragraph, or several — each brought in on its own beat. */
  body: string | string[];
}

/**
 * A line animation drawn out by the scroll, in place of a section's plate.
 *
 * Held as numbered still frames rather than as the video they came from: a
 * video element can be seeked but not scrubbed smoothly backwards, and the
 * point of these is that the drawing follows the scroll in both directions.
 * The frames are keyed to transparency, so what sits on the page is the line
 * itself over the page's own black rather than a white rectangle.
 *
 * `width`/`height` are the frames' own pixel size — the canvas is drawn at it,
 * and the box reserves its ratio before a single frame has loaded.
 */
export interface ArchSequence {
  /** Folder under /public. A frame is <dir>/01.webp, two digits, from 01. */
  dir: string;
  frames: number;
  width: number;
  height: number;
  alt: string;
  /**
   * How far the scene is held still while the scroll plays it, in pixels.
   *
   * It belongs to the animation rather than to the page, because how long a
   * drawing wants to be read is a property of the drawing: a map that places a
   * village is taken in at a glance, while a plan walked from the state a flat
   * was found in to the one it was designed into is a sequence of states a
   * reader needs time to compare. Left out, the scene takes the default.
   */
  scrub?: number;
  /**
   * A note that is not there when the scene starts and slides up partway
   * through it.
   *
   * It belongs to the animation rather than to the section's list of notes
   * because what it is tied to is a moment INSIDE the animation — where one
   * clip was joined to the next, and the drawing stops being one thing and
   * starts being another. `at` is that moment as a fraction of the scene,
   * which is a fraction of the frames: the first frame of the second half is
   * frame n of m, so `at` is (n - 1) / (m - 1).
   */
  reveal?: ArchNote & { at: number };
}

/**
 * One still, with the size it was rendered at.
 *
 * The dimensions are carried rather than looked up because the band sets each
 * picture at its OWN proportions — an upright render of a room stays upright
 * instead of being cropped square to match its neighbours — and because a box
 * of the right shape can be reserved before the file has arrived, so the row
 * does not shuffle as it loads.
 */
export interface ArchImage {
  src: string;
  width: number;
  height: number;
  alt: string;
}

/**
 * A project's cover, with the size the file actually is.
 *
 * The menu crops it to a narrow 3:5 portrait tile and the project page runs it
 * full width. In the tile the picture is scaled to the box's HEIGHT and then
 * cropped at the sides, so the width the browser has to paint is the tile's
 * height times the cover's own ratio — which for a panorama is several times
 * the tile's width. A `sizes` attribute cannot say that without knowing the
 * shape of the file, which is why the numbers travel with it.
 *
 * What it shows is the project's own `alt`: one picture, one description.
 */
export interface ArchCover {
  src: string;
  width: number;
  height: number;
}

/**
 * A film that stands in for the cover at the top of a project page.
 *
 * `poster` is its own first frame, not the cover shot: it is what the hero
 * shows until the first bytes of video arrive, and a still from somewhere
 * else would cut to something different the moment it started.
 */
export interface ArchVideo {
  src: string;
  poster: string;
  width: number;
  height: number;
}

export interface ArchProject {
  /** Unique route: /projects/architecture/<slug>. Carries the section, because
   *  Rád and Újpest each appear in BOTH lists and a bare name would collide. */
  slug: string;
  section: ArchSection;
  /** As the menu lists it. */
  name: string;
  /** The page's own title, over the hero. */
  title: string;
  location: string;
  /** Unknown for most of these; the page prints an em dash rather than a guess. */
  designer?: string;
  year?: string;
  /** The cover shot the menu already uses. Doubles as the hero. */
  cover?: ArchCover;
  /** A film for the hero, where there is one. The cover stays: it is still
   *  what the menu tile shows, and still the poster's understudy. */
  video?: ArchVideo;
  alt: string;
  /** 01 Leírás. Absent until somebody writes it. */
  description?: string;
  /** Prose inside a section, beyond the description. */
  /**
   * A section's note columns, in the order that section lays them out: 02 has
   * just "Település" out in the fifth column, 04 has its two middle columns,
   * and so on. A slot nobody has written yet is left `undefined` and the page
   * prints the template's heading over a `hamarosan`, so a project can fill a
   * later column without having to invent the ones before it.
   */
  notes?: Partial<Record<ArchSectionId, (ArchNote | undefined)[]>>;
  /** Pictures for a section's own gallery. Where a section has none, the
   *  template draws the placeholder the design calls for. They carry their
   *  size for the same reason the band's do: the box can be the right shape
   *  before the file lands, and a picture opened full screen is asked for at
   *  the size the screen will actually paint it.
   *
   *  A section may hold more than one gallery: each inner list is one slider
   *  of its own, which is how the drawings are split into the plans and the
   *  sections rather than run together as a single reel. */
  media?: Partial<Record<ArchSectionId, ArchImage[][]>>;
  /** A section's scrubbed line animations, in the order they play: each one
   *  parks under the stack in turn as the one before it scrolls away. */
  sequences?: Partial<Record<ArchSectionId, ArchSequence[]>>;
  /** A 360° tour's id from `content/tours.ts`. Takes the plate in 04
   *  Anyaghasználat: its cover image there, opening into the tour. */
  tour?: string;
  /**
   * Another project's slug, when this one is a way in to that one rather than
   * a page of its own — the Rád kitchen is a room in the Rád house, not a
   * second building, so both lines in the menu lead to the same page.
   *
   * It moves the link only. The tile keeps its own cover and its own place in
   * its own list, and gives up the shared-element morph: the page it arrives
   * at is carrying another project's hero, and two tiles claiming one morph
   * key would fight over it.
   */
  linksTo?: string;
  /** The band under the hero. Empty until a project's stills are in. */
  strip?: ArchImage[];
}

const ARCH = '/media/architecture';

/**
 * A cover, at the resolution it is kept at: re-encoded from the project
 * folder's own cover file, capped at 2400 on the long edge, and otherwise
 * framed exactly as it was.
 */
const coverOf = (file: string, width: number, height: number): ArchCover => ({
  src: `${ARCH}/${file}.webp`,
  width,
  height,
});

/**
 * Stills from one project's own folder, each named after the file it came from
 * so that a picture on the page can always be traced back to the render it was
 * made from. Every one of them is the original render's own resolution,
 * re-encoded to WebP — what reaches a visitor is whatever size Next's
 * optimiser decides the band needs, which is a fraction of it.
 */
const stillsFrom =
  (dir: string) =>
  (file: string, width: number, height: number, alt: string): ArchImage => ({
    src: `${ARCH}/${dir}/${file}.webp`,
    width,
    height,
    alt,
  });

const radStill = stillsFrom('epiteszet/rad');
const radDrawing = stillsFrom('epiteszet/rad-rajzok');
/**
 * Rád's remaining renders, converted straight from today's project folder for
 * 05 Látványok.
 *
 * A folder of their own rather than more files in `rad/`, because the two sets
 * are numbered by different things. `rad/` is the strip's own selection, made
 * when the folder held a different set of renders: four of its interiors are
 * from images no longer there at all, and its `interior-05` is the folder's
 * `RAD - interior 15`. Here every number is the number on the file it came
 * from, so `rad-latvanyok/interior-05` is `RAD - interior 05` and nothing
 * else. Mixing the two into one folder would have meant one name standing for
 * two different pictures.
 */
const radView = stillsFrom('epiteszet/rad-latvanyok');
const balatonStill = stillsFrom('epiteszet/balaton');
const ujpestStill = stillsFrom('belsoepiteszet/ujpest');
const hevizStill = stillsFrom('belsoepiteszet/heviz');
const rokusPhoto = stillsFrom('belsoepiteszet/pecs-rokus');

/**
 * Rád's 05 Látványok: every render in the project folder whose name says
 * `exterior` or `interior`, the outsides first and then the insides, each in
 * the order its own files are numbered.
 *
 * Twenty-two of twenty-three — `RAD - interior 16` is byte for byte the same
 * file as `09`, and a gallery is no place to show the same picture twice. The
 * eleven the strip already carries are taken from where they are rather than
 * converted a second time.
 */
const RAD_VIEWS: ArchImage[] = [
  radStill('exterior-000', 3000, 2250, 'A kivilágított üvegezett oromfal alkonyatkor, lombtalan fák mögött'),
  radStill('exterior-001-1', 3000, 3000, 'A sötét faburkolatú ház a kert felől, a szomszédos házak előtt'),
  radStill('exterior-001-2', 3000, 3000, 'A ház oldalnézete a magas fűvel benőtt kert felől'),
  radStill('exterior-006', 2000, 2000, 'A faburkolatos homlokzat és a bejáratig vezető lépcsős járda'),
  radStill('exterior-007', 2000, 2000, 'A ház borús téli alkonyatban, csupasz fák között'),
  radStill('exterior-013', 2000, 2000, 'A ház hosszanti homlokzata a lejtős rét felől'),
  radStill('interior-00', 1920, 2560, 'Az étkező a sötét burkolatú átjáróból nézve'),
  radStill('interior-01', 2560, 1920, 'Étkező a konyha felé nézve, lineáris függesztett lámpatesttel'),
  radStill('interior-02', 1920, 2560, 'A konyhapult és a bárszékek a nappali felől'),
  radStill('interior-03', 2560, 1920, 'Konyhasziget bárszékekkel és kör alakú páraelszívóval'),
  radView('interior-04', 1440, 1920, 'Átjáró a nappali felé, a végén a kertre nyíló üvegfallal'),
  radView('interior-05', 1280, 960, 'A könyvespolcos fal és a bakelitgyűjtemény, háttérben az étkezővel'),
  radView('interior-06', 1920, 1440, 'A függesztett kandalló és a papírgömb lámpa a fehér téglafal előtt'),
  radView('interior-07', 1440, 1920, 'Esti nap az osztott üvegfalon, a kandalló és a fa mennyezet mellett'),
  radView('interior-08', 2800, 2100, 'A nappali a kert üvegfala felé, pihenőszékkel és pálmával'),
  radView('interior-09', 2800, 2100, 'A nappali mély bőrkanapéja a kandalló és a polcos fal előtt'),
  radView('interior-10', 1440, 1920, 'Papírgömb lámpa az ülőgarnitúra fölött, mögötte a kertre nyíló üvegfal'),
  radView('interior-11', 1440, 1920, 'A képernyős polcfal, előtte fonott támlájú szék és az étkezőasztal'),
  radView('interior-12', 1440, 1920, 'Két fonott szék a kandalló előtt, a gömblámpa fényében'),
  radView('interior-13', 1440, 1920, 'Közelről a papírgömb lámpa, mögötte a polcos fal és az olvasósarok'),
  radView('interior-14', 2800, 2100, 'A nappali teljes képe: kanapé, kandalló és a teraszajtó'),
  // The folder's `15`, under the name the strip gave it. Last, because that
  // is where its number puts it.
  radStill('interior-05', 2250, 3000, 'Esti fény a nappali olvasósarkában'),
];

/**
 * Balaton's renders, straight from the project folder: the outsides in their
 * own numbering, then the seven insides in theirs. The names are the files'
 * own — `ext-01` is `Balaton_ext_01` — and each keeps the size it came at,
 * which is 1440x1920 for the JPEGs and 1792x2390 for `ext-05`, the one PNG.
 *
 * `ext-01` is last rather than first. It is the long view of the house in the
 * landscape, and it closes the set better than it opens one.
 *
 * One list, used twice. The band above the sections and 05 Látványok are the
 * same set seen at two sizes, and nothing here argues for showing a different
 * selection in each.
 */
const BALATON_VIEWS: ArchImage[] = [
  balatonStill('ext-02', 1440, 1920, 'A hosszanti homlokzat a medence felől, a kőburkolatú alépítményen ülő sötét tömeggel'),
  balatonStill('ext-03', 1440, 1920, 'Az éles oromfal szemből, alatta a nyitott terasz és a medence'),
  balatonStill('ext-04', 1440, 1920, 'A medence napozóágyakkal, mögötte a ház a kert felől'),
  balatonStill('ext-05', 1792, 2390, 'Az oromfal a réten át, reggeli ellenfényben, a konzolos erkéllyel'),
  balatonStill('int-01', 1440, 1920, 'Az étkező a magas nyeregtető alatt, fekete asztallal és három korong alakú lámpával'),
  balatonStill('int-02', 1440, 1920, 'A konyhapult mentén a nappali és a függönyös üvegfal felé'),
  balatonStill('int-03', 1440, 1920, 'A nappali a fekete kandallócsővel, mögötte az étkező és a kertre nyíló üvegfal'),
  balatonStill('int-04', 1440, 1920, 'A konyhasziget fapulttal, fölötte a korong alakú lámpák sora'),
  balatonStill('int-05', 1440, 1920, 'A bőrkanapé a nyeregtető alatt, háttérben a konyhával'),
  balatonStill('int-06', 1440, 1920, 'A polcos fal és a kandalló, a konyhasziget felől nézve'),
  balatonStill('int-07', 1440, 1920, 'A megvilágított konyhai munkapult a sötét faburkolat előtt'),
  balatonStill('ext-01', 1440, 1920, 'A ház a domboldalon, alkonyi égbolt alatt, magas fű és fák között'),
];

/**
 * Hévíz, from the project folder: nine renders of three apartments — A307,
 * B302 and B303 — plus the A405 bedroom.
 *
 * Grouped by flat rather than by file name, so that the two views of one
 * kitchen stay next to each other, and the bathrooms close the set together.
 * The cover is the living room and is not repeated here.
 *
 * One list, used twice: the band above the sections and 05 Látványok are the
 * same set at two sizes.
 */
const HEVIZ_VIEWS: ArchImage[] = [
  hevizStill('a307-kitchen', 1920, 1440, 'Az A307 konyhája és étkezője: fekete márványfal, fölötte üveggömbös lámpasor, előtte bordázott asztalok'),
  hevizStill('01', 1440, 1920, 'A kerek bordázott étkezőasztal az A307-ben, fölötte a hosszú, gömbös függeszték'),
  hevizStill('04', 1920, 1440, 'A B302 étkezője: márványlapos nagy asztal, mögötte a sötét faburkolat és a fehér konyha'),
  hevizStill('b302-kitchen-detail', 1440, 1920, 'A B302 fehér konyhája a szürke kárpitos székek mögül, az üvegezett ajtó fényében'),
  hevizStill('b303-kitchen-2', 1920, 1920, 'A B303 konyhája bárszékes szigettel, oldalt a teraszra nyíló üvegfallal'),
  hevizStill('a405-szoba', 1920, 1920, 'Az A405 hálószobája fekete márvány fejvégfallal és gömbös csillárral'),
  hevizStill('a109-bathroom', 1440, 1920, 'Az A109 fürdője: bordázott sötét fal, ovális tükör és márványlapos mosdópult'),
  hevizStill('b302-bathroom', 1440, 1920, 'A B302 fürdője fekete bordázott fallal, kerek tükörrel és fekete törölközőszárítóval'),
  hevizStill('b303-bathroom', 1440, 1920, 'A B303 fürdője két mosdóval, lécezett faburkolattal és üvegezett zuhanyzóval'),
];

/**
 * Pécs — Rókus: photographs of the finished flat, not renders.
 *
 * The folder names them by camera number, which says nothing about what is in
 * the frame, so each is renamed for the room it shows and the set is ordered
 * as a walk through the flat — entrance, kitchen, living room, bedroom,
 * bathroom. The camera numbers, for anyone going back to the originals:
 * hall-01 P1001431, hall-02 P1001424, kitchen-01 P1001065,
 * kitchen-02 P1001050, living-01 P1001329, living-02 P1001341,
 * bedroom-01 P1001370, bath-01 P1001033, bath-02 P1001034.
 *
 * `Rokus cover.jpg` is the picture already serving as the cover, so it is not
 * repeated here.
 */
const ROKUS_VIEWS: ArchImage[] = [
  rokusPhoto('hall-01', 1280, 1920, 'A belépő a lakásba: fehér fal, sötét ajtószárnyak, szürke öntött padló'),
  rokusPhoto('hall-02', 1280, 1920, 'A közlekedő a bejárati ajtó felé, oldalt a nyitott gardróbfülkével'),
  rokusPhoto('kitchen-01', 1280, 1920, 'A konyha fekete frontokkal, fa munkapulttal és zöld magasszekrényekkel'),
  rokusPhoto('kitchen-02', 1280, 1920, 'A fa pultos reggelizősarok az ablaknál, két fekete bárszékkel'),
  rokusPhoto('living-01', 1920, 1280, 'A nappali az erkélyajtó felé, szürke sarokkanapéval'),
  rokusPhoto('living-02', 1280, 1920, 'A nappali a kanapé felől, a két fekete függesztett lámpával'),
  rokusPhoto('bedroom-01', 1280, 1920, 'A hálószoba fehér tolóajtós szekrénnyel és szürke ágytakaróval'),
  rokusPhoto('bath-01', 1280, 1920, 'A fürdő zöld zuhanyfüggönnyel és fekete falpanellel'),
  rokusPhoto('bath-02', 1260, 1920, 'Zuhanyrészlet: fekete csaptelep és fejzuhany a fehér mozaikcsempén'),
];

/**
 * "Építészet", in the order the menu lists it.
 */
const EPITESZET: ArchProject[] = [
  {
    slug: 'epiteszet-rad',
    section: 'epiteszet',
    name: 'Rád',
    title: 'Rád — Családi ház',
    location: 'Rád',
    designer: 'The Line Studio',
    year: '2026',
    cover: coverOf('epiteszet/rad', 1600, 1600),
    // The ground floor's 360° tour: the kitchen, and the living room in five
    // finishes. It lives in 04, where the materials are the subject.
    tour: 'rad',
    // "RAD - exterior.mov" from the project folder. The picture in it is a
    // 1080 square padded out to 16:9 with black; the padding is cropped away
    // here, so what the page holds is the picture and nothing else.
    video: {
      src: `${ARCH}/epiteszet/rad-exterior.mp4`,
      poster: `${ARCH}/epiteszet/rad-exterior-poster.webp`,
      width: 1080,
      height: 1080,
    },
    alt: 'Rád nyeregtetős modern családi ház látványterv zöld környezetben',
    description:
      'Kortárs családi ház, konzolosan kialakított pajtaszerű tömegformálással. Homlokzaton átforduló égetett fa burkolattal.',
    // "Rad - line.mov" from the project folder: Hungary drawn in outline, with
    // the pin dropping on Rád. 90 frames, keyed white-on-nothing.
    notes: {
      // One note per animation, in the same order: the village beside the
      // map, then the plot beside the maquette. The second names itself,
      // since "Település" is the first one's heading and not its own.
      koncepcio: [
        {
          body:
            'Rád egy nyugodt, közel kétezer fős község Pest vármegyében, a Váci járásban, a Cserhát és a Gödöllői-dombság találkozásánál, Váctól alig néhány kilométerre. Az Árpád-kor óta lakott település legismertebb látnivalói közé tartozik a 18. századi barokk római katolikus templom és a késő barokk-copf stílusú Muslay-kúria, amelyeket lankás, erdős és kirándulásra is alkalmas dombvidéki környezet vesz körül. Falusias hangulata és a fővároshoz való közelsége miatt ma is kedvelt, csendes lakó- és pihenőhely.',
        },
        {
          heading: 'Tervezési helyszín',
          body:
            'A tervezési terület egy közel 100 méter hosszú és 10 méter szélességgel rendelkező telek. A telek adottsága a domborzat nagymértékű emelkedése. A nagymértékű szintemelkedés következtében a beépítést célszerűen a telek alsó részén alakítottuk ki.',
        },
      ],
    },
    // "*_grafika.png" from the project folder, in the order they are
    // numbered there: the three plans, then the two sections. All five are
    // laid onto black rather than kept transparent — black is what the page
    // screens them over anyway, so the result on screen is identical and the
    // files are a fraction of the size — and the page screens them, so what
    // is dark in a drawing — the sky behind a section, the poché through a
    // wall — reads as the page rather than as a block sitting on it.
    //
    // Cropped by GROUP, not sheet by sheet: one box around all three plans,
    // and for the sections one box the size of the first, with the second cut
    // from a window that puts the same house on the same pixels — its ridge
    // sits 131 source pixels higher and 202 further left than the first's.
    // Trimmed sheet by sheet, the house would change size and place each time
    // one was dragged past, which is exactly what a reader comparing them is
    // watching for.
    //
    // The second section is also lifted to the first's exposure: it was
    // exported at about half, its line work peaking at 129 where every other
    // sheet peaks at 255, and two drawings of one set cannot be two
    // different greys. A straight gain, so nothing is crushed — but it lifts
    // the ground hatch with the lines, and a fresh export at full exposure
    // would be better than any correction here.
    media: {
      rajzok: [
        // The three plans in one slider, the two sections in a second:
        // different drawings, different shapes, read apart.
        [
          radDrawing('01-fsz', 2400, 1470, 'A földszint alaprajza'),
          radDrawing('02-emelet', 2400, 1470, 'Az emelet alaprajza'),
          radDrawing('03-pince', 2400, 1470, 'A pinceszint alaprajza'),
        ],
        [
          radDrawing('04-metszet-1', 1653, 1800, 'Metszet a házon (1)'),
          radDrawing('05-metszet-2', 1653, 1800, 'Metszet a házon (2)'),
        ],
      ],
      // One row of them, read along like Újpest's: each picture at its own
      // proportions, any of them opened full screen.
      latvanyok: [RAD_VIEWS],
    },
    // Two animations, read in this order: the country with the pin in it,
    // and then — once that one has been drawn and has scrolled away — the
    // telepítés maquette from "site animation.mp4", which unrolls the plot
    // and stands the house up on it.
    sequences: {
      koncepcio: [
        {
          dir: `${ARCH}/epiteszet/rad-line`,
          frames: 90,
          width: 1500,
          height: 1036,
          alt: 'Magyarország körvonala, rajta Rád elhelyezkedése',
        },
        {
          // Two clips, read as one: "site animation.mp4" unrolls the plot
          // (frames 1–121, as it was shot, 24 a second), and "makett_zoom.mp4"
          // carries straight on from its last frame down into the plot itself
          // (122–218). The second half is every other frame of its 193: the
          // close-ups carry foliage that will not compress, and all of them
          // came to 8.4MB where half of them come to 4.1MB. Half is still a
          // frame every 15px of scroll, which turns over faster than a screen
          // refreshes at any ordinary scroll speed.
          //
          // Its frames are the 1024 the clip was rendered at rather than the
          // 1504 of the first half; the canvas is one size and scales what it
          // is given, and upscaling them on disk would only have cost bytes.
          dir: `${ARCH}/epiteszet/rad-site`,
          frames: 218,
          width: 1504,
          height: 1504,
          // Twice the default and a bit: twice the animation.
          scrub: 2000,
          // Frame 122 of 218 — where the zoom takes over. See `reveal`.
          reveal: {
            at: 121 / 217,
            heading: 'Tervezési terület',
            body: 'Az épület telepítése igazodik az utcában kialakult jellemző beépítéshez. A telek oldalhatáron álló beépítésű.',
          },
          alt: 'A telepítési terv kigurul, a makett házai, fái és a tereplépcső kiemelkednek belőle, majd a nézet ráközelít a tervezési területre',
        },
      ],
      // "Rad - axonometry.mov": the house seen in axonometry, pulled apart
      // floor by floor until the roof, the two storeys and the basement are
      // standing clear of each other on their dotted lines.
      //
      // The clip is 97 frames and only 54 of them move — it opens on the
      // assembled house for a second and holds on the exploded one for
      // another, which is what a film needs and a scrub does not. Both holds
      // are dropped: a scrubbed animation begins where the scroll finds it,
      // so a run of identical frames at either end is just a stretch of
      // scroll where nothing happens.
      //
      // It leads the section because it is the drawing that explains the
      // others: the plans and the sections below are the same house cut
      // flat, and the reader has just watched it come apart.
      rajzok: [
        {
          dir: `${ARCH}/epiteszet/rad-axonometria`,
          frames: 54,
          width: 1400,
          height: 1400,
          alt: 'A ház axonometriája szintenként szétszedve: a tetőszerkezet, az emelet, a földszint és a pinceszint egymás fölött lebegve',
        },
      ],
    },
    // The project folder's own renders, outside first and then through the
    // house, which is the order anybody walks it in.
    strip: [
      radStill('exterior-000', 3000, 2250, 'A kivilágított üvegezett oromfal alkonyatkor, lombtalan fák mögött'),
      radStill('exterior-001-1', 3000, 3000, 'A sötét faburkolatú ház a kert felől, a szomszédos házak előtt'),
      radStill('exterior-001-2', 3000, 3000, 'A ház oldalnézete a magas fűvel benőtt kert felől'),
      radStill('shot-03', 2250, 3000, 'Az üvegezett oromfal alulról, a kerti kerítés mögül'),
      radStill('exterior-006', 2000, 2000, 'A faburkolatos homlokzat és a bejáratig vezető lépcsős járda'),
      radStill('exterior-013', 2000, 2000, 'A ház hosszanti homlokzata a lejtős rét felől'),
      radStill('exterior-007', 2000, 2000, 'A ház borús téli alkonyatban, csupasz fák között'),
      radStill('interior-01', 2560, 1920, 'Étkező a konyha felé nézve, lineáris függesztett lámpatesttel'),
      radStill('interior-00', 1920, 2560, 'Az étkező a sötét burkolatú átjáróból nézve'),
      radStill('interior-03', 2560, 1920, 'Konyhasziget bárszékekkel és kör alakú páraelszívóval'),
      radStill('interior-02', 1920, 2560, 'A konyhapult és a bárszékek a nappali felől'),
      radStill('interior-04', 1500, 1500, 'Nappali a függesztett kandallóval és a terasz üvegfalával'),
      radStill('interior-07', 2000, 2000, 'A nappali égő kandallóval, fa mennyezet alatt'),
      radStill('interior-08', 2000, 2000, 'A nappali ülőgarnitúrája a kandalló körül'),
      radStill('interior-06', 1000, 1000, 'Pihenősarok a függönyös ablaknál, pihenőfotellel'),
      radStill('interior-05', 2250, 3000, 'Esti fény a nappali olvasósarkában'),
    ],
  },
  {
    slug: 'epiteszet-balaton',
    section: 'epiteszet',
    name: 'Balaton',
    title: 'Balaton',
    location: 'Balaton',
    cover: coverOf('epiteszet/balaton', 1440, 1920),
    alt: 'Balatoni építészeti látványterv',
    strip: BALATON_VIEWS,
    media: { latvanyok: [BALATON_VIEWS] },
  },
  {
    slug: 'epiteszet-szuglo',
    section: 'epiteszet',
    name: 'Szugló',
    title: 'Szugló',
    location: 'Budapest',
    cover: coverOf('epiteszet/szuglo', 2400, 2400),
    alt: 'Szugló építészeti látványterv',
  },
  {
    slug: 'epiteszet-hertelend',
    section: 'epiteszet',
    name: 'Hertelend',
    title: 'Hertelend',
    location: 'Hertelend',
    cover: coverOf('epiteszet/hertelend', 2400, 1099),
    alt: 'Hertelend építészeti látványterv',
  },
  {
    slug: 'epiteszet-budapest-hosszuret',
    section: 'epiteszet',
    name: 'Budapest - Hosszúrét',
    title: 'Budapest — Hosszúrét',
    location: 'Budapest — Hosszúrét',
    cover: coverOf('epiteszet/budapest-hosszuret', 2400, 1484),
    alt: 'Budapest, hosszúréti építészeti látványterv',
  },
];

/** "Belsőépítészet", in the order the menu lists it. */
/**
 * The Újpest flat's own renders, in the order it is walked: in along the
 * corridor, then the living room, the dining table and the kitchen it all
 * opens onto. The cover render is not among them — it is already the tile the
 * page is opened from.
 *
 * One list, used twice: as the band under the hero and as 05's gallery. A
 * picture that leaves the folder leaves both, and neither can drift from the
 * other.
 */
const UJPEST_STILLS: ArchImage[] = [
    ujpestStill('corridor-01-1', 960, 1280, 'A belső folyosó ajtósorral, a végén ablakfénnyel'),
    ujpestStill('corridor-00-1', 960, 1280, 'Boltíves átjáró az étkező felé, mellette növénymintás falfestés'),
    ujpestStill('corridor-02-2', 960, 1280, 'Boltíves átjáró a nappalira, kör alakú függesztékkel és ívelt kanapéval'),
    ujpestStill('nappali-07-2', 960, 1280, 'A nappali a boltíves átjáró felé nézve, kör alakú csillárral'),
    ujpestStill('nappali-06-3', 960, 1280, 'A nappali ívelt kanapéja és dohányzóasztalai a szőnyegen'),
    ujpestStill('table-01-1', 960, 1280, 'Kör alakú étkezőasztal kárpitozott székekkel, háttérben a márványfal'),
    ujpestStill('table-02-1', 960, 1280, 'Az étkezőasztal a másik oldalról, sötét falikép előtt'),
    ujpestStill('etkezo', 1920, 2560, 'Az étkező kerek szőnyegen, mögötte a nappali és a konyha'),
    ujpestStill('island-01-0', 960, 1280, 'A márvány konyhasziget főzőlappal, mögötte a mintás fal'),
    ujpestStill('kitchen-shot', 960, 1280, 'A konyha az étkező felől, ablakfényben'),
    ujpestStill('kitchen-00-1', 960, 1280, 'A konyha púderrózsaszín bútorzata és a három függesztett lámpa'),
];

const BELSOEPITESZET: ArchProject[] = [
  {
    slug: 'belsoepiteszet-ujpest',
    section: 'belsoepiteszet',
    name: 'Újpest',
    title: 'Újpest',
    location: 'Budapest — IV. kerület — Újpest',
    designer: 'The Line Studio',
    year: '2026',
    cover: coverOf('belsoepiteszet/ujpest', 1800, 2400),
    description:
      'Egy 98 m² alapterületű „Kádár-kocka” családi ház belsőépítészeti felújítása neoklasszikus stílusban. Fiatal négytagú család számára került kialakításra egy nagy egybefüggő nappali-konyha-étkező tér, három hálószobával és két fürdőszobával.',
    // "01_Ujpest_film.mp4" from the project's video folder, re-encoded for the
    // web (264 MB -> 14 MB) and stripped of its soundtrack: the hero plays
    // muted, so the audio track was only weight. The picture is 3:4 portrait,
    // so the wide hero shows a band through its middle.
    video: {
      src: `${ARCH}/belsoepiteszet/ujpest-film.mp4`,
      poster: `${ARCH}/belsoepiteszet/ujpest-film-poster.webp`,
      width: 960,
      height: 1280,
    },
    alt: 'Újpesti belsőépítészeti látványterv',
    // "Ujpest line-animation.mov" from the project folder: the flat's plan
    // walked from the state it was found in, through the demolition, to the
    // designed layout and its public / transitional / private zones. The
    // source is a 2000 square with the drawing in the middle of it; the dead
    // black around the drawing is cropped off here, so the plan fills its
    // column instead of floating in a field of nothing. Its fade in and fade
    // out are cropped off too: a film may open and close on black, but a
    // scrubbed one would then arrive empty and leave empty.
    sequences: {
      koncepcio: [
        {
          dir: `${ARCH}/belsoepiteszet/ujpest-line`,
        frames: 195,
        // Five times the default: the plan is not one drawing but a walk
        // through half a dozen states of the same flat, and at a screen's
        // worth of scroll a thumb flings past the lot of them in one gesture.
        // Ten times was the other way round — the states were legible but the
        // section outstayed its welcome, so this is half of that.
        //
        // The frames behind it are sampled by how much the drawing changes
        // rather than by the clock, because the film holds still between its
        // states. Sampled evenly, a fifth of this scroll would be spent on a
        // picture that is not moving; sampled by change, every frame of the
        // folder earns its place and the transitions get the most of them.
        scrub: 4500,
        width: 1500,
        height: 1433,
          alt: 'A lakás alaprajza a meglévő állapotból a bontáson át a tervezett állapotig, publikus, átmeneti és privát terekre bontva',
        },
      ],
    },
    strip: UJPEST_STILLS,
    media: { latvanyok: [UJPEST_STILLS] },
  },
  {
    slug: 'belsoepiteszet-rad',
    section: 'belsoepiteszet',
    name: 'Rád',
    title: 'Rád — Konyha',
    location: 'Rád',
    designer: 'The Line Studio',
    year: '2026',
    cover: coverOf('belsoepiteszet/rad', 1200, 1600),
    // The kitchen is part of the house, so the menu sends both to the house.
    linksTo: 'epiteszet-rad',
    alt: 'Rád belsőépítészeti látványterv: fa burkolatú konyha bárszékekkel',
    description:
      'Meleg tónusú faburkolat és visszafogott kőfelületek: a konyha a ház közös terének folytatása, nem külön helyiség. A bárszékes pult a napi használat és a vendéglátás közötti átmenetet oldja fel.',
  },
  {
    slug: 'belsoepiteszet-heviz',
    section: 'belsoepiteszet',
    name: 'Hévíz',
    title: 'Hévíz',
    location: 'Hévíz',
    cover: coverOf('belsoepiteszet/heviz', 1600, 1600),
    alt: 'Hévízi belsőépítészeti látványterv',
    strip: HEVIZ_VIEWS,
    media: { latvanyok: [HEVIZ_VIEWS] },
  },
  {
    slug: 'belsoepiteszet-pecs-rokus',
    section: 'belsoepiteszet',
    name: 'Pécs - Rókus',
    title: 'Pécs — Rókus',
    location: 'Pécs',
    cover: coverOf('belsoepiteszet/pecs-rokus', 1600, 2400),
    alt: 'Pécs, Rókus belsőépítészeti látványterv',
    strip: ROKUS_VIEWS,
    media: { latvanyok: [ROKUS_VIEWS] },
  },
  {
    slug: 'belsoepiteszet-pecs-petrus',
    section: 'belsoepiteszet',
    name: 'Pécs - Petrus',
    title: 'Pécs — Petrus',
    location: 'Pécs',
    cover: coverOf('belsoepiteszet/pecs-petrus', 640, 915),
    alt: 'Pécs, Petrus belsőépítészeti látványterv',
  },
];

/** Both lists, flat — every project the menu shows. */
export const architectureProjects: ArchProject[] = [...EPITESZET, ...BELSOEPITESZET];

/**
 * The projects that have a page of their own — what the route's
 * `generateStaticParams` and the sitemap build from.
 *
 * An entry carrying `linksTo` opens somebody else's page: Rád's kitchen is
 * part of the Rád house, and both tiles lead to the house. Giving it a route
 * as well would build a page that nothing on the site links to, so it gets
 * none, and asking for its URL directly is a 404 like any other address that
 * is not a page here.
 */
const archPages: ArchProject[] = architectureProjects.filter((p) => !p.linksTo);

export function getArchProjectsBySection(section: ArchSection): ArchProject[] {
  return architectureProjects.filter((p) => p.section === section);
}

export function getArchProjectBySlug(slug: string): ArchProject | undefined {
  return archPages.find((p) => p.slug === slug);
}

export function getAllArchSlugs(): string[] {
  return archPages.map((p) => p.slug);
}

/** The route a menu entry points at. One place, so the list and the tiles
 *  beside it can never disagree about where a project lives. */
export function archProjectHref(slug: string): string {
  return `/projects/architecture/${slug}`;
}
