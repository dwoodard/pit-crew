// Links to parts on Amazon. Without a tag there are no links.
let tag = '';
export function useTag(t){ tag = /^[A-Za-z0-9-]+-\d{2}$/.test(t || '') ? t : ''; }

// A search for the part on Amazon, with the car's year, make and model when known, or null
export function partLink(vehicle, part){
  if (!tag || !part) return null;
  const car = vehicle?.name && !vehicle.name.startsWith('Demo') ? vehicle.name + ' ' : '';
  return 'https://www.amazon.com/s?' + new URLSearchParams({k: car + part, i: 'automotive', tag});
}
