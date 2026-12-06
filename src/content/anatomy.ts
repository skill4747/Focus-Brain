/**
 * Anatomical illustrations bundled with the site (public/images/anatomy).
 *
 * Every image is in the public domain (or dedicated to it under CC0), verified
 * on its Wikimedia Commons file page (licence, author and source) before it was
 * added. Labels that appear in
 * an image are the originals drawn by its author; none were added or edited.
 * The images were only trimmed of white margins, resized and converted to WebP
 * (the radiograph was also converted to greyscale).
 *
 * To add an image, use only public-domain or appropriately licensed work, and
 * record it here with its source page so the credits page stays complete.
 */
export interface AnatomyPlate {
  key: string;
  src: string;
  width: number;
  height: number;
  /** Plain description of what the illustration shows, used as alt text. */
  alt: string;
  title: string;
  author: string;
  work: string;
  licence: string;
  sourceUrl: string;
}

const GRAY = 'Henry Vandyke Carter (illustrator), Henry Gray';
const GRAY_WORK = "Anatomy of the Human Body (Gray's Anatomy), 1918 edition";

export const ANATOMY_PLATES = {
  brainSagittal: {
    key: 'brainSagittal', src: '/images/anatomy/brain-sagittal.webp', width: 600, height: 526,
    alt: 'Engraving of the human brain cut in the midline, showing the medial surface of the cerebrum, the corpus callosum, brainstem and cerebellum.',
    title: 'Brain, median sagittal section (Gray fig. 720)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray720.png',
  },
  brainLobes: {
    key: 'brainLobes', src: '/images/anatomy/brain-lobes.webp', width: 882, height: 611,
    alt: 'Lateral view of the cerebrum with the frontal, parietal, temporal and occipital lobes shaded in different colours.',
    title: 'Lobes and fissures of the cerebrum (after Gray fig. 728)', author: 'Mysid, after Henry Vandyke Carter', work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray728.svg',
  },
  heartLungs: {
    key: 'heartLungs', src: '/images/anatomy/heart-lungs.webp', width: 599, height: 585,
    alt: 'Engraving of the heart and great vessels in front of both lungs, anterior view.',
    title: 'Heart and lungs, anterior view (Gray fig. 490)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray490.png',
  },
  heartThorax: {
    key: 'heartThorax', src: '/images/anatomy/heart-thorax.webp', width: 409, height: 500,
    alt: 'Outline of the heart chambers projected onto the front of the rib cage.',
    title: 'Surface projection of the heart on the thorax (Gray fig. 1218)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray1218.png',
  },
  eye: {
    key: 'eye', src: '/images/anatomy/eye.webp', width: 600, height: 481,
    alt: 'Horizontal section through the eyeball showing the cornea, lens, vitreous body, retina and optic nerve.',
    title: 'Horizontal section of the eyeball (Gray fig. 869)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray869.png',
  },
  ear: {
    key: 'ear', src: '/images/anatomy/ear.webp', width: 285, height: 450,
    alt: 'Engraving of the external ear (auricle), lateral surface.',
    title: 'The auricle, lateral surface (Gray fig. 904)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray904.png',
  },
  nervousSystem: {
    key: 'nervousSystem', src: '/images/anatomy/nervous-system.webp', width: 421, height: 695,
    alt: 'Diagram of the human nervous system: brain, spinal cord and the major peripheral nerves.',
    title: 'Human nervous system', author: 'Persian Poet Gal (Wikimedia Commons)', work: 'Nervous system diagram', licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Nervous_system_diagram.png',
  },
  muscles: {
    key: 'muscles', src: '/images/anatomy/muscles.webp', width: 828, height: 900,
    alt: 'Anterior view of the superficial muscles of the human body.',
    title: "Superficial muscles, anterior view (collage of Gray's Anatomy plates)", author: 'Mikael Häggström', work: "Muscles anterior labeled, from Gray's Anatomy plates", licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Muscles_anterior_labeled.png',
  },
  digestive: {
    key: 'digestive', src: '/images/anatomy/digestive.webp', width: 411, height: 900,
    alt: 'Colour diagram of the human digestive tract from the mouth to the rectum, with liver, stomach and intestines.',
    title: 'Human digestive system', author: 'Mariana Ruiz Villarreal, Jmarchn', work: 'Digestive system without labels', licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Digestive_system_without_labels.svg',
  },
  renalTubule: {
    key: 'renalTubule', src: '/images/anatomy/renal-tubule.webp', width: 595, height: 600,
    alt: 'Labelled scheme of a nephron, from the glomerular capsule through the convoluted tubules and the loop of Henle to the collecting tubule, with its arterial and venous supply, across the cortex, boundary zone and medulla.',
    title: 'Scheme of the renal tubule and its vascular supply (Gray fig. 1128)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray1128.png',
  },
  femalePelvis: {
    key: 'femalePelvis', src: '/images/anatomy/female-pelvis-sagittal.webp', width: 586, height: 600,
    alt: 'Sagittal section of the lower female trunk showing the uterus, bladder, vagina, rectum, sigmoid colon and pubic symphysis.',
    title: 'Sagittal section of the lower female trunk (Gray fig. 1166, after Testut)', author: GRAY, work: GRAY_WORK, licence: 'Public domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gray1166.png',
  },
  chestXray: {
    key: 'chestXray', src: '/images/anatomy/chest-xray-pa.webp', width: 900, height: 730,
    alt: 'Posteroanterior chest radiograph of an adult, showing both lung fields, the heart shadow, the diaphragm and the clavicles.',
    title: 'Chest radiograph, posteroanterior projection', author: 'Stillwaterising (Wikimedia Commons)', work: 'Chest X-ray PA', licence: 'CC0 1.0 (public domain dedication)',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chest_Xray_PA_3-8-2010.png',
  },
} satisfies Record<string, AnatomyPlate>;

export type AnatomyKey = keyof typeof ANATOMY_PLATES;

/**
 * Subject → illustration, by slug. Subjects without an anatomically meaningful
 * illustration (e.g. Pharmacology, Biochemistry) intentionally have none and
 * keep their icon.
 */
export const SUBJECT_PLATES: Partial<Record<string, AnatomyKey>> = {
  'internal-medicine': 'heartLungs',
  surgery: 'digestive',
  ent: 'ear',
  ophthalmology: 'eye',
  anatomy: 'muscles',
  physiology: 'heartThorax',
  'obstetrics-and-gynecology': 'femalePelvis',
};

export function subjectPlate(slug: string | null | undefined): AnatomyPlate | null {
  const key = slug ? SUBJECT_PLATES[slug] : undefined;
  return key ? ANATOMY_PLATES[key] : null;
}

/** Body systems shown on the homepage, each tied to the subjects that study it. */
export const BODY_SYSTEMS: { plate: AnatomyKey; name: string; subjects: string }[] = [
  { plate: 'brainLobes', name: 'Nervous system', subjects: 'Anatomy · Physiology · Internal Medicine' },
  { plate: 'heartLungs', name: 'Cardiovascular', subjects: 'Anatomy · Physiology · Internal Medicine' },
  { plate: 'chestXray', name: 'Respiratory and chest imaging', subjects: 'Physiology · Internal Medicine · Surgery' },
  { plate: 'digestive', name: 'Gastrointestinal', subjects: 'Anatomy · Surgery · Internal Medicine' },
  { plate: 'renalTubule', name: 'Renal and urinary', subjects: 'Anatomy · Physiology · Internal Medicine' },
  { plate: 'femalePelvis', name: 'Reproductive', subjects: 'Obstetrics and Gynecology · Anatomy' },
  { plate: 'muscles', name: 'Musculoskeletal', subjects: 'Anatomy · Surgery' },
  { plate: 'eye', name: 'Eye and vision', subjects: 'Ophthalmology · Anatomy' },
  { plate: 'ear', name: 'Ear, nose and throat', subjects: 'ENT · Anatomy' },
];
