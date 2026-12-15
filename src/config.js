export const SITE = {
  name: 'DJ BoboBoyz',
  waNumber: '6281977722033',
  waDisplay: '+62 819-7772-2033',
  instagram: 'https://www.instagram.com/djboboboyz/',
  bpm: 128,
};

export const waLink = (text) =>
  `https://wa.me/${SITE.waNumber}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// Palet Tabel 4.4
export const PALETTE = {
  stage: '#0B0718',
  violet: '#6D28D9',
  purple: '#9333EA',
  magenta: '#EC4899',
  cyan: '#06B6D4',
};
