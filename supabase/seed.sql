-- =============================================================================
-- Initial catalogue: the twelve launch subjects and a starter set of topics.
-- Topics are standard curriculum areas and can be renamed, reordered, hidden
-- or extended from Admin → Subjects & Topics. No questions are seeded:
-- all educational content is authored or imported by the client.
-- Safe to re-run (idempotent).
-- =============================================================================

insert into public.subjects (name, slug, category, icon, sort_order, description) values
  ('Internal Medicine', 'internal-medicine', 'clinical', 'stethoscope', 10, 'Diagnosis and management of adult medical conditions across all organ systems.'),
  ('Surgery', 'surgery', 'clinical', 'scissors', 20, 'Principles of general and specialty surgery, peri-operative care and surgical emergencies.'),
  ('Obstetrics and Gynecology', 'obstetrics-and-gynecology', 'clinical', 'baby', 30, 'Pregnancy, labour, the puerperium and disorders of the female reproductive system.'),
  ('Pediatrics', 'pediatrics', 'clinical', 'smile', 40, 'Growth, development and diseases of infancy, childhood and adolescence.'),
  ('ENT', 'ent', 'clinical', 'ear', 50, 'Disorders of the ear, nose, throat, head and neck.'),
  ('Ophthalmology', 'ophthalmology', 'clinical', 'eye', 60, 'Diseases of the eye and visual system, and their management.'),
  ('Anatomy', 'anatomy', 'basic', 'bone', 70, 'Structure of the human body: gross anatomy, histology, embryology and neuroanatomy.'),
  ('Physiology', 'physiology', 'basic', 'heart-pulse', 80, 'Normal function of cells, organs and body systems.'),
  ('Pathology', 'pathology', 'basic', 'microscope', 90, 'Mechanisms and morphology of disease at the cellular and organ level.'),
  ('Pharmacology', 'pharmacology', 'basic', 'pill', 100, 'Drug actions, pharmacokinetics, adverse effects and therapeutics.'),
  ('Microbiology', 'microbiology', 'basic', 'bug', 110, 'Bacteria, viruses, fungi and parasites of medical importance, and host immunity.'),
  ('Biochemistry', 'biochemistry', 'basic', 'flask-conical', 120, 'Molecular basis of metabolism, genetics and nutrition.')
on conflict (slug) do nothing;

with t(subject_slug, name, sort_order) as (values
  ('internal-medicine', 'Cardiology', 10), ('internal-medicine', 'Respiratory Medicine', 20),
  ('internal-medicine', 'Gastroenterology & Hepatology', 30), ('internal-medicine', 'Nephrology', 40),
  ('internal-medicine', 'Endocrinology & Diabetes', 50), ('internal-medicine', 'Neurology', 60),
  ('internal-medicine', 'Haematology', 70), ('internal-medicine', 'Infectious Diseases', 80),
  ('internal-medicine', 'Rheumatology', 90),
  ('surgery', 'General Surgery', 10), ('surgery', 'Trauma & Emergency Surgery', 20),
  ('surgery', 'Gastrointestinal Surgery', 30), ('surgery', 'Breast & Endocrine Surgery', 40),
  ('surgery', 'Urology', 50), ('surgery', 'Orthopaedics', 60), ('surgery', 'Vascular Surgery', 70),
  ('obstetrics-and-gynecology', 'Antenatal Care', 10), ('obstetrics-and-gynecology', 'Labour & Delivery', 20),
  ('obstetrics-and-gynecology', 'Complications of Pregnancy', 30), ('obstetrics-and-gynecology', 'Gynaecological Oncology', 40),
  ('obstetrics-and-gynecology', 'Reproductive Endocrinology & Infertility', 50), ('obstetrics-and-gynecology', 'Contraception', 60),
  ('pediatrics', 'Neonatology', 10), ('pediatrics', 'Growth & Development', 20), ('pediatrics', 'Paediatric Infections', 30),
  ('pediatrics', 'Nutrition', 40), ('pediatrics', 'Congenital Disorders', 50), ('pediatrics', 'Immunisation', 60),
  ('ent', 'Otology', 10), ('ent', 'Rhinology', 20), ('ent', 'Laryngology', 30), ('ent', 'Head & Neck', 40),
  ('ophthalmology', 'Cornea & External Eye', 10), ('ophthalmology', 'Lens & Cataract', 20), ('ophthalmology', 'Glaucoma', 30),
  ('ophthalmology', 'Retina', 40), ('ophthalmology', 'Neuro-ophthalmology', 50),
  ('anatomy', 'Upper Limb', 10), ('anatomy', 'Lower Limb', 20), ('anatomy', 'Thorax', 30), ('anatomy', 'Abdomen & Pelvis', 40),
  ('anatomy', 'Head & Neck', 50), ('anatomy', 'Neuroanatomy', 60), ('anatomy', 'Embryology', 70), ('anatomy', 'Histology', 80),
  ('physiology', 'Cell Physiology', 10), ('physiology', 'Cardiovascular Physiology', 20), ('physiology', 'Respiratory Physiology', 30),
  ('physiology', 'Renal Physiology', 40), ('physiology', 'Gastrointestinal Physiology', 50), ('physiology', 'Endocrine Physiology', 60),
  ('physiology', 'Neurophysiology', 70),
  ('pathology', 'General Pathology', 10), ('pathology', 'Inflammation & Repair', 20), ('pathology', 'Neoplasia', 30),
  ('pathology', 'Haematopathology', 40), ('pathology', 'Systemic Pathology', 50),
  ('pharmacology', 'General Pharmacology', 10), ('pharmacology', 'Autonomic Pharmacology', 20),
  ('pharmacology', 'Cardiovascular Drugs', 30), ('pharmacology', 'CNS Drugs', 40), ('pharmacology', 'Chemotherapy & Antimicrobials', 50),
  ('pharmacology', 'Endocrine Drugs', 60),
  ('microbiology', 'General Microbiology', 10), ('microbiology', 'Immunology', 20), ('microbiology', 'Bacteriology', 30),
  ('microbiology', 'Virology', 40), ('microbiology', 'Mycology', 50), ('microbiology', 'Parasitology', 60),
  ('biochemistry', 'Carbohydrate Metabolism', 10), ('biochemistry', 'Lipid Metabolism', 20), ('biochemistry', 'Protein & Amino Acid Metabolism', 30),
  ('biochemistry', 'Enzymes', 40), ('biochemistry', 'Molecular Biology & Genetics', 50), ('biochemistry', 'Vitamins & Nutrition', 60)
)
insert into public.topics (subject_id, name, slug, sort_order)
select s.id, t.name, public.slugify(t.name), t.sort_order
from t join public.subjects s on s.slug = t.subject_slug
on conflict (subject_id, slug) do nothing;
