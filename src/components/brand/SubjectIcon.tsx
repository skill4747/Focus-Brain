import {
  Baby, Bone, BookOpen, Bug, Ear, Eye, FlaskConical, HeartPulse, Microscope, Pill, Scissors, Smile, Stethoscope,
  Brain, Activity, Dna, Syringe, Hospital, type LucideIcon,
} from 'lucide-react';

/** Curated icon set admins can choose from for subjects. */
export const SUBJECT_ICONS: Record<string, LucideIcon> = {
  stethoscope: Stethoscope,
  scissors: Scissors,
  baby: Baby,
  smile: Smile,
  ear: Ear,
  eye: Eye,
  bone: Bone,
  'heart-pulse': HeartPulse,
  microscope: Microscope,
  pill: Pill,
  bug: Bug,
  'flask-conical': FlaskConical,
  brain: Brain,
  activity: Activity,
  dna: Dna,
  syringe: Syringe,
  hospital: Hospital,
  'book-open': BookOpen,
};

export function SubjectIcon({ name, className }: { name: string | null | undefined; className?: string }) {
  const Icon = SUBJECT_ICONS[name ?? ''] ?? BookOpen;
  return <Icon className={className} aria-hidden />;
}
