import type { MediaDetails } from './api';

export const emptyDetails: MediaDetails = { title: '', alt_text: '', caption: '', credit: '', licence: '', source_url: '', subject_id: '', topic_id: '' };

/** Same rules as admin_save_media_asset(), checked before anything is sent. */
export function validateDetails(d: MediaDetails): Partial<Record<keyof MediaDetails, string>> {
  const e: Partial<Record<keyof MediaDetails, string>> = {};
  if (d.title.trim().length < 2) e.title = 'Enter a short title';
  if (d.alt_text.trim().length < 5) e.alt_text = 'Describe what the image shows (at least 5 characters)';
  if (d.alt_text.length > 500) e.alt_text = 'Maximum 500 characters';
  if (d.credit.trim().length < 2) e.credit = 'Who created or owns this image?';
  if (d.licence.trim().length < 2) e.licence = 'State the licence or permission';
  if (d.source_url && !/^https?:\/\/\S+$/i.test(d.source_url.trim())) e.source_url = 'Enter a full http(s) address';
  if (d.caption.length > 1000) e.caption = 'Maximum 1000 characters';
  return e;
}
