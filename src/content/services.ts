export interface ServiceItem {
  /** Caption under the card. */
  label: string;
  /** Heading inside the opened panel. Falls back to the label. */
  title?: string;
  /** Copy inside the opened panel. Falls back to the category's own blurb,
   *  which is what every item showed before any of them had its own. */
  blurb?: string;
  /** Card artwork. Also the poster frame when `video` is set; without either
   *  the card falls back to a plain plate. */
  image?: string;
  /** Silent clip that plays on hover in place of the still. */
  video?: string;
  /** A full-width equirectangular render. The card shows a slice of it and
   *  orbits through the rest on hover, in place of the still and the zoom. */
  pan?: string;
  /** The opened panel's image slots, one to three. Two grey plates stand in
   *  where a service has none yet. */
  panelImages?: readonly string[];
  /** A full equirectangular render. Takes over the panel's image band as a
   *  2:1 drag-to-look viewer, in place of `panelImages`. */
  panorama?: string;
  /** A still from the same render, held behind the viewer until its texture
   *  has decoded. */
  panoramaPoster?: string;
  /** The name a phone shows beside the tile, when it differs from the label. */
  name?: string;
  /** The quiet English line under that name on a phone. */
  en?: string;
  /** What a tap on a phone runs through, one line every 1.5s, Hungarian and
   *  English. Each line flips the tile on to the next of `panelImages`. */
  facets?: readonly { hu: string; en: string }[];
}

/** Everything under `Thumbnails - services`, re-encoded for the web. */
const MEDIA = '/media/services';

export interface Service {
  id: string;
  /** Category heading above the card row. */
  title: string;
  /** Detail copy shown in the panel once a card is chosen. */
  blurb: string;
  bullets: string[];
  /** The cards in this category — each one opens the detail panel. */
  items: ServiceItem[];
}

/** The four categories of the `servicepage.jpg` layout, in reference order. */
export const services: Service[] = [
  {
    id: 'latvanytervezes',
    title: 'Látványtervezés',
    blurb:
      'Fotorealisztikus 3D látványtervek 3ds Max, V-Ray és Twinmotion segítségével — még az első kapavágás előtt bemutatjuk a kész teret.',
    bullets: ['Külső és belső render', 'Animáció és bejárás', '360°-os panoráma'],
    items: [
      {
        label: 'Kültéri',
        name: 'Kültéri látvány',
        en: 'exterior visualization',
        facets: [
          { hu: 'épületek', en: 'buildings' },
          { hu: 'homlokzatok', en: 'facades' },
          { hu: 'közterek', en: 'public spaces' },
          { hu: 'madártávlat', en: 'aerial shot' },
        ],
        title: 'Kültéri látványterv',
        blurb:
          'Építészeti vízió életre keltése. Épületek formavilágának, homlokzati kialakításának, anyaghasználatának, és környezetének, atmoszférájának bemutatásával.',
        image: `${MEDIA}/kulteri.webp`,
        panelImages: [`${MEDIA}/kulteri-01.webp`, `${MEDIA}/kulteri-02.webp`],
      },
      {
        label: 'Beltéri',
        name: 'Beltéri látvány',
        en: 'interior visualization',
        title: 'Beltéri látványterv',
        image: `${MEDIA}/belteri.webp`,
        panelImages: [`${MEDIA}/belteri-01.webp`, `${MEDIA}/belteri-02.webp`],
      },
      {
        label: 'Panoráma',
        name: 'VR/AR panoráma túra',
        en: 'VR/AR panoramic tour',
        facets: [
          { hu: '360 fokos panoráma látvány', en: '360 panoramic visualization' },
          { hu: 'Panoráma túra', en: 'panoramic tour' },
          { hu: 'változtatható anyagokkal', en: 'changeable materials' },
          { hu: 'változtatható megvilágítással', en: 'changeable lights' },
          { hu: 'változtatható berendezéssel', en: 'changeable layout' },
        ],
        title: 'VR/AR panoráma túra',
        image: `${MEDIA}/panorama.webp`,
        pan: `${MEDIA}/panorama-pan.webp`,
        panorama: `${MEDIA}/panorama-01-360.webp`,
        panoramaPoster: `${MEDIA}/panorama-01.webp`,
      },
      {
        label: 'Animáció',
        name: 'Animált látvány',
        en: 'animated visualization',
        title: 'Animált látványterv',
        image: `${MEDIA}/animacio.webp`,
        video: `${MEDIA}/animacio.mp4`,
      },
      {
        label: 'Termék',
        name: 'Termék látvány',
        en: 'product visualization',
        title: 'Termék látványterv',
        image: `${MEDIA}/termek.webp`,
        panelImages: [`${MEDIA}/termek-01.webp`, `${MEDIA}/termek-02.webp`],
      },
    ],
  },
  {
    id: 'epiteszeti-tervezes',
    title: 'Építészeti tervezés',
    blurb:
      'Koncepciótól a kiviteli tervig: lakó- és középületek, valamint köztéri terek tervezése, bővítése és felújítása.',
    bullets: ['Koncepcióterv', 'Engedélyezési és kiviteli terv', 'Tervezői művezetés'],
    items: [
      { label: 'Családi ház tervezés', en: 'family house design', image: `${MEDIA}/lakoepulet-tervezes.webp` },
      { label: 'Családiház bővítés / felújítás', en: 'house extension / renovation', image: `${MEDIA}/lakoepulet-bovites.webp` },
      { label: 'Társasház tervezés', en: 'apartment building design', image: `${MEDIA}/tarsashaz-tervezes.webp` },
      { label: 'Középület tervezés', en: 'public building design', image: `${MEDIA}/kozepulet-tervezes.webp` },
      { label: 'Közösségi tér tervezés', en: 'community space design', image: `${MEDIA}/kozter-tervezes.webp` },
    ],
  },
  {
    id: 'belsoepiteszet',
    title: 'Belsőépítészet',
    blurb:
      'Terek, amelyek egyszerre funkcionálisak és karakteresek — lakóterek, irodák és vendéglátóhelyek belsőépítészeti tervezése.',
    bullets: ['Belsőépítészeti tervezés', 'Anyag- és színkoncepció', 'Egyedi bútorterv'],
    items: [
      { label: 'Belsőépítészeti tervezés', en: 'interior design', image: `${MEDIA}/belsoepiteszeti-tervezes.webp` },
      { label: 'Belsőépítészeti átalakítás', en: 'interior remodelling', image: `${MEDIA}/belsoepiteszeti-atalakitas.webp` },
      { label: 'Bútortervezés', en: 'furniture design', image: `${MEDIA}/butortervezes.webp` },
    ],
  },
  {
    id: 'foto-video',
    title: 'Fotó- és videográfia',
    blurb:
      'Építészeti és belsőépítészeti fotó- és videódokumentáció, amely hűen és igényesen mutatja be az elkészült teret.',
    bullets: ['Építészeti fotó', 'Rövid videó / reels', 'Drónfelvétel'],
    items: [
      { label: 'Építészeti fotózás', en: 'architectural photography', image: `${MEDIA}/epiteszeti-fotozas.webp` },
      {
        label: 'Építészeti videózás', en: 'architectural videography',
        image: `${MEDIA}/epiteszeti-videozas.webp`,
        video: `${MEDIA}/epiteszeti-videozas.mp4`,
      },
      { label: 'Drón fotózás', en: 'drone photography', image: `${MEDIA}/dron-fotozas.webp` },
      {
        label: 'Drón videózás', en: 'drone videography',
        image: `${MEDIA}/dron-videozas.webp`,
        video: `${MEDIA}/dron-videozas.mp4`,
      },
    ],
  },
];
