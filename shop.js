// Links to parts on Amazon. Without a tag there are no links.
let tag = '';
export function useTag(t){ tag = /^[A-Za-z0-9-]+-\d{2}$/.test(t || '') ? t : ''; }

// The car as search words: year, make, model and engine, or an empty string when not known
export const carWords = v => v?.search || (v?.name && !v.name.startsWith('Demo') ? [v.name, v.engine].filter(Boolean).join(' ') : '');

// A search for the part on Amazon, for this car when known, or null
export function partLink(vehicle, part){
  if (!tag || !part) return null;
  return 'https://www.amazon.com/s?' + new URLSearchParams({k: `${carWords(vehicle)} ${part}`.trim(), i: 'automotive', tag});
}
