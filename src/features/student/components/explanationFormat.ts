/**
 * Light structure for explanation text, so authors can write in a spreadsheet
 * cell or a textarea without any markup language:
 *
 *   Why B is correct:
 *   Phase 2 is sustained by Ca2+ entry through L-type channels.
 *
 *   Why the other options are incorrect:
 *   A. Fast Na+ influx produces phase 0.
 *   C. Inward-rectifier K+ current maintains phase 4.
 *
 *   Key concept:
 *   - Plateau = balance of Ca2+ in and K+ out.
 *
 * Rules: a block is separated by a blank line; a block whose first line ends
 * with ":" (and is short) gets that line as its heading; lines starting with
 * "- " or "• " are bullets; lines starting with "A." to "D." (or "A)") are
 * per-option notes. Anything else is a paragraph, so plain explanations render
 * exactly as before.
 */
export type ExplanationLine =
  | { kind: 'text'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'option'; label: string; text: string };

export type SectionTone = 'correct' | 'incorrect' | 'concept' | 'neutral';

export interface ExplanationSection {
  heading: string | null;
  tone: SectionTone;
  lines: ExplanationLine[];
}

const HEADING = /^(.{2,80}):$/;
const BULLET = /^[-•]\s+(.+)$/;
const OPTION = /^([A-E])[.)]\s+(.+)$/;

export function sectionTone(heading: string | null): SectionTone {
  if (!heading) return 'neutral';
  const h = heading.toLowerCase();
  if (/\b(incorrect|wrong|other options|distractors?)\b/.test(h)) return 'incorrect';
  if (/\bcorrect\b|\bright answer\b/.test(h)) return 'correct';
  if (/\b(concept|key point|pearl|remember|take[- ]home|high[- ]yield|summary)\b/.test(h)) return 'concept';
  return 'neutral';
}

export function parseExplanation(text: string): ExplanationSection[] {
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  return blocks.map((lines) => {
    let heading: string | null = null;
    const m = lines[0].match(HEADING);
    if (m && lines.length > 1) {
      heading = m[1].trim();
      lines = lines.slice(1);
    }
    return {
      heading,
      tone: sectionTone(heading),
      lines: lines.map((l): ExplanationLine => {
        const o = l.match(OPTION);
        if (o) return { kind: 'option', label: o[1], text: o[2] };
        const b = l.match(BULLET);
        if (b) return { kind: 'bullet', text: b[1] };
        return { kind: 'text', text: l };
      }),
    };
  });
}
