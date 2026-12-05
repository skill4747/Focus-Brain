/**
 * Client-supplied website content.
 *
 * IMPORTANT: Only verified information provided by Focus Brain / Dr. Ali may be
 * entered here. Fields left as `null` render as clearly-marked placeholders on
 * the website — never replace them with invented credentials, affiliations,
 * awards, testimonials or statistics.
 */
export interface SiteContent {
  brand: string;
  tagline: string;
  contact: {
    email: string | null;
    phone: string | null;
    whatsapp: string | null;
    address: string | null;
    hours: string | null;
  };
  social: { label: string; url: string }[];
  drAli: {
    displayName: string;
    title: string | null;
    /** Path under /public, e.g. "/images/dr-ali.jpg". */
    photo: string | null;
    biography: string[] | null;
    qualifications: string[] | null;
    experience: string[] | null;
    achievements: string[] | null;
    message: string | null;
  };
  legal: {
    entityName: string | null;
    jurisdiction: string | null;
    effectiveDate: string;
  };
}

export const site: SiteContent = {
  brand: 'Focus Brain by Dr. Ali',
  tagline: 'Structured preparation for medical examinations.',
  contact: {
    email: null,
    phone: null,
    whatsapp: null,
    address: null,
    hours: null,
  },
  social: [],
  drAli: {
    displayName: 'Dr. Ali',
    title: null,
    photo: null,
    biography: null,
    qualifications: null,
    experience: null,
    achievements: null,
    message: null,
  },
  legal: {
    entityName: null,
    jurisdiction: null,
    effectiveDate: '5 December 2026',
  },
};
