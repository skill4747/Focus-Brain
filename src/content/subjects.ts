/** Launch catalogue (mirrors supabase/seed.sql). Used only as a fallback for the
 *  public website when the live catalogue cannot be loaded. */
export const launchSubjects = [
  { name: 'Internal Medicine', slug: 'internal-medicine', icon: 'stethoscope', category: 'clinical', description: 'Diagnosis and management of adult medical conditions across all organ systems.' },
  { name: 'Surgery', slug: 'surgery', icon: 'scissors', category: 'clinical', description: 'Principles of general and specialty surgery, peri-operative care and surgical emergencies.' },
  { name: 'Obstetrics and Gynecology', slug: 'obstetrics-and-gynecology', icon: 'baby', category: 'clinical', description: 'Pregnancy, labour, the puerperium and disorders of the female reproductive system.' },
  { name: 'Pediatrics', slug: 'pediatrics', icon: 'smile', category: 'clinical', description: 'Growth, development and diseases of infancy, childhood and adolescence.' },
  { name: 'ENT', slug: 'ent', icon: 'ear', category: 'clinical', description: 'Disorders of the ear, nose, throat, head and neck.' },
  { name: 'Ophthalmology', slug: 'ophthalmology', icon: 'eye', category: 'clinical', description: 'Diseases of the eye and visual system, and their management.' },
  { name: 'Anatomy', slug: 'anatomy', icon: 'bone', category: 'basic', description: 'Structure of the human body: gross anatomy, histology, embryology and neuroanatomy.' },
  { name: 'Physiology', slug: 'physiology', icon: 'heart-pulse', category: 'basic', description: 'Normal function of cells, organs and body systems.' },
  { name: 'Pathology', slug: 'pathology', icon: 'microscope', category: 'basic', description: 'Mechanisms and morphology of disease at the cellular and organ level.' },
  { name: 'Pharmacology', slug: 'pharmacology', icon: 'pill', category: 'basic', description: 'Drug actions, pharmacokinetics, adverse effects and therapeutics.' },
  { name: 'Microbiology', slug: 'microbiology', icon: 'bug', category: 'basic', description: 'Bacteria, viruses, fungi and parasites of medical importance, and host immunity.' },
  { name: 'Biochemistry', slug: 'biochemistry', icon: 'flask-conical', category: 'basic', description: 'Molecular basis of metabolism, genetics and nutrition.' },
] as const;
