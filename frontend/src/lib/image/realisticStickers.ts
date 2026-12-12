export type StickerCategoryId =
  | "all"
  | "trending"
  | "party"
  | "marriage"
  | "couple"
  | "family"
  | "luxury"
  | "artistic"
  | "lifestyle"
  | "grooming"
  | "emojis";

export interface RealisticSticker {
  id: string;
  name: string;
  category: Exclude<StickerCategoryId, "all" | "emojis">;
  svg: string;
}

export const STICKER_CATEGORIES: ReadonlyArray<{
  id: Exclude<StickerCategoryId, "all" | "emojis">;
  label: string;
}> = [
  { id: "trending", label: "Aesthetic & Trending" },
  { id: "party", label: "Celebrations & Parties" },
  { id: "marriage", label: "Weddings & Milestones" },
  { id: "couple", label: "Love & Couples" },
  { id: "family", label: "Family & Moments" },
  { id: "luxury", label: "Luxury & Prestige" },
  { id: "artistic", label: "Music & Arts" },
  { id: "lifestyle", label: "Modern Lifestyle" },
  { id: "grooming", label: "Beards, Hats & Wigs" },
];

const wrapSvg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="512" height="512"><defs><filter id="s3d" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#000000" flood-opacity="0.34"/></filter></defs><g filter="url(#s3d)">${body}</g></svg>`;

// 4K Studio Photography PNG Sticker Assets (512x512 transparent RGBA cutouts in public/stickers/)
const PHOTO_STICKER_URLS: Readonly<Record<string, string>> = {
  // Aesthetic & Trending
  "gold-sparkles": "/stickers/gold-sparkles.png",
  "glass-butterfly": "/stickers/glass-butterfly.png",
  "satin-bow": "/stickers/satin-bow.png",
  "neon-star-badge": "/stickers/neon-star-badge.png",
  "dreamy-moon": "/stickers/dreamy-moon.png",
  "cherry-gloss": "/stickers/cherry-gloss.png",
  // Celebrations & Parties
  "birthday-cake": "/stickers/birthday-cake.png",
  "glossy-balloons": "/stickers/glossy-balloons.png",
  "confetti-burst": "/stickers/confetti-burst.png",
  "wrapped-gift": "/stickers/wrapped-gift.png",
  "mirror-disco": "/stickers/mirror-disco.png",
  "party-hat": "/stickers/party-hat.png",
  // Weddings & Milestones
  "diamond-ring": "/stickers/diamond-ring.png",
  "velvet-rose": "/stickers/velvet-rose.png",
  "wedding-bells": "/stickers/wedding-bells.png",
  "anniversary-seal": "/stickers/anniversary-seal.png",
  "gold-wedding-bands": "/stickers/gold-wedding-bands.png",
  "floral-bouquet": "/stickers/floral-bouquet.png",
  // Love & Couples
  "glossy-heart": "/stickers/glossy-heart.png",
  "couple-hearts": "/stickers/couple-hearts.png",
  "love-letter": "/stickers/love-letter.png",
  "plush-teddy": "/stickers/plush-teddy.png",
  "glossy-kiss": "/stickers/glossy-kiss.png",
  "romantic-cupid-arrow": "/stickers/romantic-cupid-arrow.png",
  // Family & Moments
  "family-crest": "/stickers/family-crest.png",
  "sweet-home": "/stickers/sweet-home.png",
  "parents-care": "/stickers/parents-care.png",
  "gold-family-frame": "/stickers/gold-family-frame.png",
  "baby-footprints": "/stickers/baby-footprints.png",
  // Luxury & Prestige
  "royal-gold-crown": "/stickers/royal-gold-crown.png",
  "cut-diamond": "/stickers/cut-diamond.png",
  "champagne-toast": "/stickers/champagne-toast.png",
  "gold-aviators": "/stickers/gold-aviators.png",
  "luxury-watch": "/stickers/luxury-watch.png",
  "vip-trophy": "/stickers/vip-trophy.png",
  // Music & Arts
  "studio-mic": "/stickers/studio-mic.png",
  "artist-palette": "/stickers/artist-palette.png",
  "gold-vinyl": "/stickers/gold-vinyl.png",
  "acoustic-guitar": "/stickers/acoustic-guitar.png",
  "cinema-clapper": "/stickers/cinema-clapper.png",
  "retro-camera": "/stickers/retro-camera.png",
  // Modern Lifestyle
  "artisan-latte": "/stickers/artisan-latte.png",
  "sunset-palm": "/stickers/sunset-palm.png",
  "iced-boba": "/stickers/iced-boba.png",
  "monstera-leaf": "/stickers/monstera-leaf.png",
  // Beards, Hats & Wigs
  "full-beard": "/stickers/full-beard.png",
  "van-dyke-goatee": "/stickers/van-dyke-goatee.png",
  "royal-boxed-beard": "/stickers/royal-boxed-beard.png",
  "silver-beard": "/stickers/silver-beard.png",
  "handlebar-mustache": "/stickers/handlebar-mustache.png",
  "classic-chevron": "/stickers/classic-chevron.png",
  "street-baseball-cap": "/stickers/street-baseball-cap.png",
  "knit-beanie": "/stickers/knit-beanie.png",
  "classic-fedora": "/stickers/classic-fedora.png",
  "western-cowboy": "/stickers/western-cowboy.png",
  "newsboy-cap": "/stickers/newsboy-cap.png",
  "crimson-beret": "/stickers/crimson-beret.png",
  "pompadour-wig": "/stickers/pompadour-wig.png",
  "curly-afro-wig": "/stickers/curly-afro-wig.png",
  "golden-wave-wig": "/stickers/golden-wave-wig.png",
  "rose-pink-bob": "/stickers/rose-pink-bob.png",
  "tousled-fringe-wig": "/stickers/tousled-fringe-wig.png",
  "silver-platinum-wig": "/stickers/silver-platinum-wig.png",
};

export const REALISTIC_STICKERS: ReadonlyArray<RealisticSticker> = [
  // TRENDING & AESTHETIC
  {
    id: "gold-sparkles",
    name: "Golden Sparkles",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="sg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb"/>
          <stop offset="45%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#d97706"/>
        </radialGradient>
      </defs>
      <path d="M56 12 Q60 52 100 56 Q60 60 56 100 Q52 60 12 56 Q52 52 56 12 Z" fill="url(#sg)" stroke="#b45309" stroke-width="1.5"/>
      <path d="M92 16 Q94 30 108 32 Q94 34 92 48 Q90 34 76 32 Q90 30 92 16 Z" fill="url(#sg)"/>
      <path d="M26 76 Q28 88 40 90 Q28 92 26 104 Q24 92 12 90 Q24 88 26 76 Z" fill="url(#sg)"/>
      <circle cx="56" cy="56" r="6" fill="#ffffff" opacity="0.85"/>
    `),
  },
  {
    id: "glass-butterfly",
    name: "Aesthetic Butterfly",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="bf1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f472b6"/>
          <stop offset="55%" stop-color="#c084fc"/>
          <stop offset="100%" stop-color="#38bdf8"/>
        </linearGradient>
        <linearGradient id="bf2" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fde68a"/>
          <stop offset="100%" stop-color="#f472b6"/>
        </linearGradient>
      </defs>
      <path d="M58 58 C42 20, 10 18, 16 48 C20 64, 40 66, 58 60 Z" fill="url(#bf1)" stroke="#9d174d" stroke-width="1.5"/>
      <path d="M62 58 C78 20, 110 18, 104 48 C100 64, 80 66, 62 60 Z" fill="url(#bf1)" stroke="#9d174d" stroke-width="1.5"/>
      <path d="M58 62 C36 66, 18 86, 30 98 C42 108, 56 90, 58 66 Z" fill="url(#bf2)" stroke="#9d174d" stroke-width="1.5"/>
      <path d="M62 62 C84 66, 102 86, 90 98 C78 108, 64 90, 62 66 Z" fill="url(#bf2)" stroke="#9d174d" stroke-width="1.5"/>
      <ellipse cx="60" cy="64" rx="3.5" ry="22" fill="#27272a"/>
      <path d="M59 44 Q50 28 43 26 M61 44 Q70 28 77 26" stroke="#27272a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <ellipse cx="34" cy="40" rx="6" ry="3" transform="rotate(-25 34 40)" fill="#ffffff" opacity="0.5"/>
      <ellipse cx="86" cy="40" rx="6" ry="3" transform="rotate(25 86 40)" fill="#ffffff" opacity="0.5"/>
    `),
  },
  {
    id: "satin-bow",
    name: "Satin Ribbon Bow",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="bow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="45%" stop-color="#f43f5e"/>
          <stop offset="100%" stop-color="#9f1239"/>
        </linearGradient>
      </defs>
      <path d="M52 58 L28 102 L44 96 L56 64 Z" fill="url(#bow)" stroke="#881337" stroke-width="1.5"/>
      <path d="M68 58 L92 102 L76 96 L64 64 Z" fill="url(#bow)" stroke="#881337" stroke-width="1.5"/>
      <path d="M56 54 C28 22, 10 38, 16 58 C20 72, 42 66, 56 58 Z" fill="url(#bow)" stroke="#881337" stroke-width="1.5"/>
      <path d="M64 54 C92 22, 110 38, 104 58 C100 72, 78 66, 64 58 Z" fill="url(#bow)" stroke="#881337" stroke-width="1.5"/>
      <rect x="51" y="47" width="18" height="18" rx="6" fill="#e11d48" stroke="#881337" stroke-width="1.5"/>
      <ellipse cx="32" cy="44" rx="8" ry="3" transform="rotate(-15 32 44)" fill="#ffffff" opacity="0.45"/>
      <ellipse cx="88" cy="44" rx="8" ry="3" transform="rotate(15 88 44)" fill="#ffffff" opacity="0.45"/>
    `),
  },
  {
    id: "neon-star-badge",
    name: "VIP Holo Star",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="holo" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="50%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#60a5fa"/>
        </linearGradient>
      </defs>
      <polygon points="60,12 74,42 106,46 82,68 88,102 60,86 32,102 38,68 14,46 46,42" fill="url(#holo)" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="60,24 68,46 92,49 74,64 78,88 60,76 42,88 46,64 28,49 52,46" fill="#ffffff" opacity="0.25"/>
    `),
  },

  // CROWN & RICH LIFESTYLE
  {
    id: "royal-gold-crown",
    name: "Royal Gold Crown",
    category: "luxury",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="goldC" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="40%" stop-color="#eab308"/>
          <stop offset="85%" stop-color="#b45309"/>
          <stop offset="100%" stop-color="#78350f"/>
        </linearGradient>
        <radialGradient id="ruby" cx="35%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="50%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </radialGradient>
      </defs>
      <path d="M16 84 L12 36 L38 56 L60 22 L82 56 L108 36 L104 84 Z" fill="url(#goldC)" stroke="#78350f" stroke-width="2" stroke-linejoin="round"/>
      <rect x="15" y="82" width="90" height="14" rx="4" fill="url(#goldC)" stroke="#78350f" stroke-width="2"/>
      <circle cx="12" cy="34" r="5" fill="#fef08a" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="60" cy="20" r="6" fill="#fef08a" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="108" cy="34" r="5" fill="#fef08a" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="60" cy="64" r="7" fill="url(#ruby)" stroke="#fef08a" stroke-width="1.5"/>
      <circle cx="34" cy="69" r="5" fill="#0ea5e9" stroke="#fef08a" stroke-width="1.2"/>
      <circle cx="86" cy="69" r="5" fill="#10b981" stroke="#fef08a" stroke-width="1.2"/>
      <rect x="24" y="86" width="72" height="3" rx="1.5" fill="#fef9c3" opacity="0.65"/>
    `),
  },
  {
    id: "cut-diamond",
    name: "Brilliant Diamond",
    category: "luxury",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="dia1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="45%" stop-color="#bae6fd"/>
          <stop offset="100%" stop-color="#0284c7"/>
        </linearGradient>
      </defs>
      <polygon points="32,22 88,22 108,48 60,104 12,48" fill="url(#dia1)" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="32,22 60,22 44,48 12,48" fill="#e0f2fe" opacity="0.8"/>
      <polygon points="60,22 88,22 108,48 76,48" fill="#7dd3fc" opacity="0.7"/>
      <polygon points="44,48 76,48 60,104" fill="#38bdf8" opacity="0.75"/>
      <polygon points="32,22 44,48 76,48 88,22" fill="#ffffff" opacity="0.65"/>
      <line x1="12" y1="48" x2="108" y2="48" stroke="#0284c7" stroke-width="1.5"/>
    `),
  },
  {
    id: "champagne-toast",
    name: "Champagne Toast",
    category: "luxury",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="wine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <g transform="rotate(-14 44 60)">
        <path d="M30 20 L54 20 L50 56 C49 64, 35 64, 34 56 Z" fill="#e0f2fe" fill-opacity="0.55" stroke="#94a3b8" stroke-width="1.8"/>
        <path d="M33 34 L51 34 L49 55 C48 61, 36 61, 35 55 Z" fill="url(#wine)"/>
        <line x1="42" y1="62" x2="42" y2="92" stroke="#cbd5e1" stroke-width="3"/>
        <ellipse cx="42" cy="94" rx="14" ry="4" fill="#cbd5e1"/>
      </g>
      <g transform="rotate(14 76 60)">
        <path d="M66 20 L90 20 L86 56 C85 64, 71 64, 70 56 Z" fill="#e0f2fe" fill-opacity="0.55" stroke="#94a3b8" stroke-width="1.8"/>
        <path d="M69 34 L87 34 L85 55 C84 61, 72 61, 71 55 Z" fill="url(#wine)"/>
        <line x1="78" y1="62" x2="78" y2="92" stroke="#cbd5e1" stroke-width="3"/>
        <ellipse cx="78" cy="94" rx="14" ry="4" fill="#cbd5e1"/>
      </g>
      <circle cx="60" cy="18" r="3" fill="#fde047"/>
      <circle cx="54" cy="12" r="2" fill="#fef08a"/>
      <circle cx="66" cy="13" r="2.2" fill="#fde047"/>
    `),
  },
  {
    id: "gold-aviators",
    name: "Luxury Shades",
    category: "luxury",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="lens" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="50%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e293b"/>
        </linearGradient>
      </defs>
      <path d="M12 48 L54 48 L50 76 C48 84, 20 86, 16 72 Z" fill="url(#lens)" stroke="#eab308" stroke-width="3"/>
      <path d="M66 48 L108 48 L104 72 C100 86, 72 84, 70 76 Z" fill="url(#lens)" stroke="#eab308" stroke-width="3"/>
      <path d="M52 50 Q60 44 68 50" stroke="#eab308" stroke-width="3" fill="none"/>
      <line x1="16" y1="45" x2="104" y2="45" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M20 53 L30 53 L22 70 Z" fill="#ffffff" opacity="0.28"/>
      <path d="M74 53 L84 53 L76 70 Z" fill="#ffffff" opacity="0.28"/>
    `),
  },

  // PARTY & BIRTHDAY CELEBRATIONS
  {
    id: "birthday-cake",
    name: "Birthday Cake",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="cake" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="100%" stop-color="#e11d48"/>
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="98" rx="44" ry="8" fill="#cbd5e1"/>
      <rect x="24" y="60" width="72" height="36" rx="6" fill="url(#cake)" stroke="#9f1239" stroke-width="1.5"/>
      <path d="M24 66 Q33 78 42 66 Q51 78 60 66 Q69 78 78 66 Q87 78 96 66 L96 58 Q96 54 90 54 L30 54 Q24 54 24 58 Z" fill="#fffbeb"/>
      <rect x="56" y="30" width="8" height="24" rx="2" fill="#38bdf8" stroke="#0284c7" stroke-width="1"/>
      <path d="M60 12 C66 20, 66 28, 60 30 C54 28, 54 20, 60 12 Z" fill="#f97316"/>
      <path d="M60 17 C63 22, 63 27, 60 28 C57 27, 57 22, 60 17 Z" fill="#fef08a"/>
      <circle cx="38" cy="60" r="2.5" fill="#facc15"/>
      <circle cx="60" cy="62" r="2.5" fill="#38bdf8"/>
      <circle cx="82" cy="60" r="2.5" fill="#4ade80"/>
    `),
  },
  {
    id: "glossy-balloons",
    name: "Party Balloons",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="b1" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#fecdd3"/>
          <stop offset="45%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#be123c"/>
        </radialGradient>
        <radialGradient id="b2" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="45%" stop-color="#facc15"/>
          <stop offset="100%" stop-color="#ca8a04"/>
        </radialGradient>
        <radialGradient id="b3" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#bae6fd"/>
          <stop offset="45%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#0369a1"/>
        </radialGradient>
      </defs>
      <path d="M36 72 Q30 92 42 108 M84 70 Q90 90 76 108 M60 66 Q60 92 58 110" stroke="#94a3b8" stroke-width="1.6" fill="none"/>
      <ellipse cx="36" cy="44" rx="20" ry="26" fill="url(#b1)"/>
      <ellipse cx="84" cy="44" rx="20" ry="26" fill="url(#b3)"/>
      <ellipse cx="60" cy="36" rx="22" ry="28" fill="url(#b2)"/>
      <ellipse cx="52" cy="24" rx="5" ry="9" transform="rotate(-20 52 24)" fill="#ffffff" opacity="0.55"/>
    `),
  },
  {
    id: "confetti-burst",
    name: "Celebration Burst",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="cone" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#ea580c"/>
        </linearGradient>
      </defs>
      <polygon points="22,98 46,44 76,74" fill="url(#cone)" stroke="#9a3412" stroke-width="2" stroke-linejoin="round"/>
      <path d="M58 46 Q74 22 96 24" stroke="#ec4899" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M68 54 Q88 44 104 54" stroke="#38bdf8" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M52 34 Q56 14 70 12" stroke="#eab308" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <circle cx="88" cy="36" r="4" fill="#fb7185"/>
      <circle cx="96" cy="70" r="4" fill="#a855f7"/>
      <rect x="76" y="14" width="8" height="8" rx="1.5" transform="rotate(25 80 18)" fill="#22c55e"/>
    `),
  },
  {
    id: "wrapped-gift",
    name: "Luxury Gift Box",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="gbox" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#f43f5e"/>
          <stop offset="100%" stop-color="#9f1239"/>
        </linearGradient>
      </defs>
      <rect x="22" y="48" width="76" height="54" rx="5" fill="url(#gbox)" stroke="#881337" stroke-width="1.8"/>
      <rect x="18" y="38" width="84" height="14" rx="3" fill="#e11d48" stroke="#881337" stroke-width="1.8"/>
      <rect x="53" y="38" width="14" height="64" fill="#fde047"/>
      <path d="M60 38 C44 18, 28 24, 38 38 Z" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
      <path d="M60 38 C76 18, 92 24, 82 38 Z" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
    `),
  },

  // ANNIVERSARY & MARRIAGE / RING
  {
    id: "diamond-ring",
    name: "Diamond Ring",
    category: "marriage",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="plat" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f8fafc"/>
          <stop offset="45%" stop-color="#cbd5e1"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
        <linearGradient id="gemR" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="50%" stop-color="#bae6fd"/>
          <stop offset="100%" stop-color="#0ea5e9"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="70" r="30" fill="none" stroke="url(#plat)" stroke-width="9"/>
      <circle cx="60" cy="70" r="30" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.65"/>
      <polygon points="44,24 76,24 84,36 60,48 36,36" fill="url(#gemR)" stroke="#0284c7" stroke-width="1.6" stroke-linejoin="round"/>
      <polygon points="48,24 72,24 66,36 54,36" fill="#ffffff" opacity="0.7"/>
      <path d="M90 14 Q92 22 100 24 Q92 26 90 34 Q88 26 80 24 Q88 22 90 14 Z" fill="#fde047"/>
    `),
  },
  {
    id: "velvet-rose",
    name: "Red Velvet Rose",
    category: "marriage",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="roseG" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="55%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </radialGradient>
      </defs>
      <path d="M60 66 L60 106" stroke="#15803d" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M60 88 C42 82, 34 68, 46 66 C54 66, 60 78, 60 88 Z" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
      <path d="M60 80 C78 74, 86 60, 74 58 C66 58, 60 70, 60 80 Z" fill="#16a34a" stroke="#166534" stroke-width="1.5"/>
      <circle cx="60" cy="42" r="24" fill="url(#roseG)" stroke="#881337" stroke-width="1.5"/>
      <path d="M46 40 C48 26, 72 26, 74 40 C74 52, 54 58, 46 46 C46 38, 62 34, 64 42 C64 47, 56 48, 55 43" fill="none" stroke="#fecdd3" stroke-width="2.2" stroke-linecap="round"/>
    `),
  },
  {
    id: "wedding-bells",
    name: "Wedding Bells",
    category: "marriage",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="bellG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="55%" stop-color="#eab308"/>
          <stop offset="100%" stop-color="#a16207"/>
        </linearGradient>
      </defs>
      <g transform="rotate(-18 44 62)">
        <path d="M26 78 L62 78 L54 44 C52 30, 36 30, 34 44 Z" fill="url(#bellG)" stroke="#854d0e" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="44" cy="82" r="5" fill="#ca8a04"/>
      </g>
      <g transform="rotate(18 76 62)">
        <path d="M58 78 L94 78 L86 44 C84 30, 68 30, 66 44 Z" fill="url(#bellG)" stroke="#854d0e" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="76" cy="82" r="5" fill="#ca8a04"/>
      </g>
      <path d="M60 32 C46 18, 34 24, 42 36 Z" fill="#fb7185"/>
      <path d="M60 32 C74 18, 86 24, 78 36 Z" fill="#fb7185"/>
      <circle cx="60" cy="34" r="5" fill="#e11d48"/>
    `),
  },
  {
    id: "anniversary-seal",
    name: "Anniversary Wax Seal",
    category: "marriage",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="sealG" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="55%" stop-color="#d97706"/>
          <stop offset="100%" stop-color="#78350f"/>
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="42" fill="url(#sealG)" stroke="#92400e" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="33" fill="none" stroke="#fef3c7" stroke-width="1.5" stroke-dasharray="3 3"/>
      <path d="M60 76 C42 64, 34 52, 42 44 C48 38, 56 42, 60 48 C64 42, 72 38, 78 44 C86 52, 78 64, 60 76 Z" fill="#e11d48" stroke="#fffbeb" stroke-width="1.5"/>
    `),
  },

  // BF & GF / COUPLE LOVE
  {
    id: "glossy-heart",
    name: "3D Ruby Heart",
    category: "couple",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="hrt" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="40%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </radialGradient>
      </defs>
      <path d="M60 98 C24 74, 14 48, 24 32 C34 18, 52 22, 60 36 C68 22, 86 18, 96 32 C106 48, 96 74, 60 98 Z" fill="url(#hrt)" stroke="#881337" stroke-width="2"/>
      <ellipse cx="40" cy="36" rx="9" ry="4.5" transform="rotate(-30 40 36)" fill="#ffffff" opacity="0.5"/>
    `),
  },
  {
    id: "couple-hearts",
    name: "Couple Twin Hearts",
    category: "couple",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="ch1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#be123c"/>
        </linearGradient>
        <linearGradient id="ch2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f9a8d4"/>
          <stop offset="100%" stop-color="#db2777"/>
        </linearGradient>
      </defs>
      <path d="M46 84 C20 66, 14 48, 22 36 C30 26, 42 30, 46 39 C50 30, 62 26, 70 36 C78 48, 72 66, 46 84 Z" fill="url(#ch1)" stroke="#ffffff" stroke-width="2"/>
      <path d="M74 92 C50 74, 44 58, 52 46 C59 36, 70 40, 74 48 C78 40, 89 36, 96 46 C104 58, 98 74, 74 92 Z" fill="url(#ch2)" stroke="#ffffff" stroke-width="2"/>
    `),
  },
  {
    id: "love-letter",
    name: "Love Wax Letter",
    category: "couple",
    svg: wrapSvg(`
      <rect x="16" y="30" width="88" height="60" rx="6" fill="#fffbeb" stroke="#d97706" stroke-width="2"/>
      <path d="M16 34 L60 66 L104 34" fill="none" stroke="#d97706" stroke-width="2"/>
      <path d="M16 86 L46 60 M104 86 L74 60" stroke="#fde68a" stroke-width="2"/>
      <circle cx="60" cy="64" r="13" fill="#e11d48" stroke="#9f1239" stroke-width="1.5"/>
      <path d="M60 70 C54 65, 52 60, 55 57 C57 55, 59 57, 60 59 C61 57, 63 55, 65 57 C68 60, 66 65, 60 70 Z" fill="#fff1f2"/>
    `),
  },
  {
    id: "romantic-cupid-arrow",
    name: "Cupid Gold Heart",
    category: "couple",
    svg: wrapSvg(`<circle cx="60" cy="60" r="36" fill="#fb7185"/>`),
  },

  // FAMILY & PARENTS
  {
    id: "family-crest",
    name: "Family Emblem",
    category: "family",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="fam" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde68a"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" fill="url(#fam)" stroke="#b45309" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="39" fill="#fffbeb"/>
      <circle cx="42" cy="46" r="7" fill="#1e293b"/>
      <path d="M31 80 C31 62, 53 62, 53 80 Z" fill="#1e293b"/>
      <circle cx="78" cy="48" r="6.5" fill="#334155"/>
      <path d="M67 80 C67 64, 89 64, 89 80 Z" fill="#334155"/>
      <circle cx="60" cy="58" r="5.5" fill="#e11d48"/>
      <path d="M51 82 C51 69, 69 69, 69 82 Z" fill="#e11d48"/>
    `),
  },
  {
    id: "sweet-home",
    name: "Family Home",
    category: "family",
    svg: wrapSvg(`
      <polygon points="60,18 14,56 106,56" fill="#dc2626" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round"/>
      <rect x="26" y="56" width="68" height="44" rx="3" fill="#fef3c7" stroke="#92400e" stroke-width="2"/>
      <rect x="50" y="72" width="20" height="28" rx="2" fill="#92400e"/>
      <path d="M60 44 C52 38, 49 32, 53 28 C56 26, 59 28, 60 31 C61 28, 64 26, 67 28 C71 32, 68 38, 60 44 Z" fill="#ffffff"/>
    `),
  },
  {
    id: "parents-care",
    name: "Parents Love",
    category: "family",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="pcG" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="100%" stop-color="#e11d48"/>
        </radialGradient>
      </defs>
      <path d="M60 68 C40 54, 34 38, 42 28 C49 20, 57 24, 60 31 C63 24, 71 20, 78 28 C86 38, 80 54, 60 68 Z" fill="url(#pcG)"/>
      <path d="M18 68 C22 86, 40 96, 58 96 L58 84 C44 82, 34 74, 28 60 Z" fill="#f59e0b" stroke="#b45309" stroke-width="1.6"/>
      <path d="M102 68 C98 86, 80 96, 62 96 L62 84 C76 82, 86 74, 92 60 Z" fill="#f59e0b" stroke="#b45309" stroke-width="1.6"/>
    `),
  },

  // SINGER & ARTISTIC LIFESTYLE
  {
    id: "studio-mic",
    name: "Studio Vocal Mic",
    category: "artistic",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="micHead" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#94a3b8"/>
          <stop offset="45%" stop-color="#f8fafc"/>
          <stop offset="100%" stop-color="#475569"/>
        </linearGradient>
      </defs>
      <rect x="44" y="16" width="32" height="50" rx="16" fill="url(#micHead)" stroke="#334155" stroke-width="2"/>
      <line x1="46" y1="30" x2="74" y2="30" stroke="#475569" stroke-width="1.8"/>
      <line x1="46" y1="38" x2="74" y2="38" stroke="#475569" stroke-width="1.8"/>
      <line x1="46" y1="46" x2="74" y2="46" stroke="#475569" stroke-width="1.8"/>
      <path d="M34 48 C34 74, 86 74, 86 48" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/>
      <line x1="60" y1="68" x2="60" y2="96" stroke="#cbd5e1" stroke-width="4.5"/>
      <rect x="40" y="94" width="40" height="8" rx="4" fill="#334155"/>
    `),
  },
  {
    id: "artist-palette",
    name: "Artist Palette",
    category: "artistic",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="pal" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#e9c496"/>
          <stop offset="100%" stop-color="#9c6633"/>
        </linearGradient>
      </defs>
      <path d="M58 18 C26 18, 12 42, 16 66 C20 88, 42 98, 62 96 C78 94, 72 78, 82 74 C96 68, 108 56, 102 38 C96 22, 78 18, 58 18 Z" fill="url(#pal)" stroke="#713f12" stroke-width="2"/>
      <circle cx="40" cy="40" r="7" fill="#ef4444"/>
      <circle cx="62" cy="33" r="7" fill="#facc15"/>
      <circle cx="82" cy="42" r="7" fill="#3b82f6"/>
      <circle cx="34" cy="62" r="7" fill="#10b981"/>
      <circle cx="52" cy="78" r="6" fill="#ffffff"/>
      <circle cx="84" cy="62" r="7" fill="#713f12" opacity="0.35"/>
    `),
  },
  {
    id: "gold-vinyl",
    name: "Studio Vinyl Record",
    category: "artistic",
    svg: wrapSvg(`
      <circle cx="60" cy="60" r="46" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
      <circle cx="60" cy="60" r="38" fill="none" stroke="#27272a" stroke-width="1.5"/>
      <circle cx="60" cy="60" r="30" fill="none" stroke="#27272a" stroke-width="1.5"/>
      <circle cx="60" cy="60" r="18" fill="#fb6b6a" stroke="#ffffff" stroke-width="1.5"/>
      <circle cx="60" cy="60" r="5" fill="#18181b"/>
      <path d="M24 36 A40 40 0 0 1 46 22" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.28"/>
    `),
  },
  {
    id: "acoustic-guitar",
    name: "Acoustic Guitar",
    category: "artistic",
    svg: wrapSvg(`
      <g transform="rotate(35 60 60)">
        <ellipse cx="60" cy="76" rx="22" ry="20" fill="#b45309" stroke="#78350f" stroke-width="2"/>
        <ellipse cx="60" cy="56" rx="15" ry="14" fill="#d97706" stroke="#78350f" stroke-width="2"/>
        <circle cx="60" cy="62" r="7" fill="#27272a" stroke="#fde68a" stroke-width="1.5"/>
        <rect x="56" y="14" width="8" height="40" fill="#451a03"/>
        <rect x="53" y="8" width="14" height="10" rx="2" fill="#78350f"/>
        <rect x="50" y="78" width="20" height="5" rx="1.5" fill="#27272a"/>
      </g>
    `),
  },

  // MODERN LIFESTYLE
  {
    id: "artisan-latte",
    name: "Artisan Coffee",
    category: "lifestyle",
    svg: wrapSvg(`
      <ellipse cx="58" cy="96" rx="38" ry="8" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
      <path d="M28 50 L88 50 L80 90 C78 96, 38 96, 36 90 Z" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
      <path d="M86 56 C100 56, 100 78, 82 78" fill="none" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="58" cy="50" rx="28" ry="8" fill="#92400e"/>
      <path d="M58 55 C52 51, 50 48, 53 46 C55 44, 57 46, 58 48 C59 46, 61 44, 63 46 C66 48, 64 51, 58 55 Z" fill="#fffbeb"/>
      <path d="M46 34 Q42 24 48 16 M62 32 Q58 22 64 14 M74 35 Q70 25 76 18" stroke="#cbd5e1" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `),
  },
  {
    id: "sunset-palm",
    name: "Sunset Vibes",
    category: "lifestyle",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="sunB" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="55%" stop-color="#fb7185"/>
          <stop offset="100%" stop-color="#7c3aed"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" fill="url(#sunB)" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="60" cy="54" r="18" fill="#fef08a"/>
      <path d="M18 76 Q60 66 102 76 L94 92 Q60 106 26 92 Z" fill="#1e1b4b"/>
      <path d="M62 84 Q56 60 66 44" stroke="#09090b" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M66 44 Q48 38 42 50 M66 44 Q54 30 48 32 M66 44 Q82 36 90 48 M66 44 Q78 28 84 32" stroke="#09090b" stroke-width="3" fill="none" stroke-linecap="round"/>
    `),
  },
  // EXTRA REALISTIC STICKERS ACROSS ALL 8 CATEGORIES
  {
    id: "dreamy-moon",
    name: "Crescent Cloud",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="moonG" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
      <path d="M72 22 C46 24, 34 52, 48 76 C58 92, 82 94, 96 82 C74 84, 58 68, 60 46 C62 34, 66 26, 72 22 Z" fill="url(#moonG)" stroke="#b45309" stroke-width="1.5"/>
      <ellipse cx="44" cy="82" rx="22" ry="11" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
      <circle cx="34" cy="76" r="10" fill="#ffffff"/>
      <circle cx="52" cy="74" r="12" fill="#ffffff"/>
      <path d="M88 30 L91 37 L98 40 L91 43 L88 50 L85 43 L78 40 L85 37 Z" fill="#fde047"/>
    `),
  },
  {
    id: "cherry-gloss",
    name: "Ruby Cherries",
    category: "trending",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="cher" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stop-color="#fda4af"/>
          <stop offset="45%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </radialGradient>
      </defs>
      <path d="M40 66 Q54 34 68 22 M80 70 Q72 40 68 22" stroke="#15803d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M68 22 C84 18, 96 24, 88 34 C80 38, 70 30, 68 22 Z" fill="#22c55e" stroke="#166534" stroke-width="1.5"/>
      <circle cx="38" cy="78" r="19" fill="url(#cher)" stroke="#881337" stroke-width="1.5"/>
      <circle cx="78" cy="82" r="19" fill="url(#cher)" stroke="#881337" stroke-width="1.5"/>
      <ellipse cx="32" cy="70" rx="5" ry="2.5" transform="rotate(-30 32 70)" fill="#ffffff" opacity="0.6"/>
      <ellipse cx="72" cy="74" rx="5" ry="2.5" transform="rotate(-30 72 74)" fill="#ffffff" opacity="0.6"/>
    `),
  },
  {
    id: "mirror-disco",
    name: "Mirror Disco Ball",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <radialGradient id="disc" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="50%" stop-color="#cbd5e1"/>
          <stop offset="100%" stop-color="#475569"/>
        </radialGradient>
      </defs>
      <line x1="60" y1="8" x2="60" y2="24" stroke="#94a3b8" stroke-width="3"/>
      <circle cx="60" cy="64" r="38" fill="url(#disc)" stroke="#64748b" stroke-width="2"/>
      <path d="M24 54 H96 M22 64 H98 M24 74 H96 M32 42 H88 M32 86 H88" stroke="#94a3b8" stroke-width="1.2"/>
      <path d="M60 26 V102 M42 30 Q32 64 42 98 M78 30 Q88 64 78 98" stroke="#94a3b8" stroke-width="1.2" fill="none"/>
      <rect x="48" y="44" width="10" height="9" fill="#ffffff" opacity="0.85"/>
      <rect x="62" y="54" width="10" height="9" fill="#fbcfe8" opacity="0.8"/>
      <path d="M22 28 L25 34 L31 37 L25 40 L22 46 L19 40 L13 37 L19 34 Z" fill="#fef08a"/>
    `),
  },
  {
    id: "party-hat",
    name: "Celebration Hat",
    category: "party",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="phat" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="50%" stop-color="#a855f7"/>
          <stop offset="100%" stop-color="#3b82f6"/>
        </linearGradient>
      </defs>
      <polygon points="60,22 24,96 96,96" fill="url(#phat)" stroke="#6d28d9" stroke-width="2" stroke-linejoin="round"/>
      <path d="M40 62 L84 72 M32 80 L91 88" stroke="#fde047" stroke-width="5" stroke-linecap="round"/>
      <circle cx="60" cy="19" r="9" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
      <ellipse cx="60" cy="96" rx="38" ry="6" fill="#fef08a" stroke="#ca8a04" stroke-width="1.5"/>
    `),
  },
  {
    id: "gold-wedding-bands",
    name: "Gold Wedding Bands",
    category: "marriage",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="wb" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="50%" stop-color="#eab308"/>
          <stop offset="100%" stop-color="#92400e"/>
        </linearGradient>
      </defs>
      <circle cx="46" cy="64" r="24" fill="none" stroke="url(#wb)" stroke-width="9"/>
      <circle cx="74" cy="64" r="24" fill="none" stroke="url(#wb)" stroke-width="9"/>
      <polygon points="60,18 70,30 60,42 50,30" fill="#bae6fd" stroke="#0284c7" stroke-width="1.5"/>
      <path d="M60 10 L62 15 L67 17 L62 19 L60 24 L58 19 L53 17 L58 15 Z" fill="#fde047"/>
    `),
  },
  {
    id: "floral-bouquet",
    name: "Bridal Bouquet",
    category: "marriage",
    svg: wrapSvg(`
      <path d="M42 64 L60 104 L78 64 Z" fill="#f5d0fe" stroke="#a21caf" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="44" cy="46" r="14" fill="#fb7185" stroke="#be123c" stroke-width="1.5"/>
      <circle cx="76" cy="46" r="14" fill="#f472b6" stroke="#be185d" stroke-width="1.5"/>
      <circle cx="60" cy="34" r="15" fill="#ffe4e6" stroke="#e11d48" stroke-width="1.5"/>
      <circle cx="60" cy="54" r="14" fill="#e11d48" stroke="#881337" stroke-width="1.5"/>
      <path d="M26 52 Q36 38 42 56 M94 52 Q84 38 78 56" stroke="#16a34a" stroke-width="4" fill="none" stroke-linecap="round"/>
      <rect x="52" y="76" width="16" height="6" rx="2" fill="#e11d48"/>
    `),
  },
  {
    id: "plush-teddy",
    name: "Love Teddy Bear",
    category: "couple",
    svg: wrapSvg(`
      <circle cx="36" cy="30" r="11" fill="#b45309" stroke="#78350f" stroke-width="1.5"/>
      <circle cx="84" cy="30" r="11" fill="#b45309" stroke="#78350f" stroke-width="1.5"/>
      <ellipse cx="60" cy="80" rx="26" ry="24" fill="#d97706" stroke="#78350f" stroke-width="1.5"/>
      <circle cx="60" cy="46" r="24" fill="#d97706" stroke="#78350f" stroke-width="1.5"/>
      <ellipse cx="60" cy="52" rx="11" ry="8" fill="#fef3c7"/>
      <circle cx="51" cy="41" r="3" fill="#18181b"/>
      <circle cx="69" cy="41" r="3" fill="#18181b"/>
      <ellipse cx="60" cy="49" rx="4" ry="3" fill="#451a03"/>
      <path d="M60 90 C44 80, 40 68, 48 62 C53 58, 58 62, 60 66 C62 62, 67 58, 72 62 C80 68, 76 80, 60 90 Z" fill="#e11d48" stroke="#ffffff" stroke-width="1.5"/>
    `),
  },
  {
    id: "glossy-kiss",
    name: "Crimson Kiss",
    category: "couple",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="lip" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="50%" stop-color="#e11d48"/>
          <stop offset="100%" stop-color="#881337"/>
        </linearGradient>
      </defs>
      <path d="M16 58 Q38 34 60 48 Q82 34 104 58 Q82 54 60 60 Q38 54 16 58 Z" fill="url(#lip)" stroke="#881337" stroke-width="1.5"/>
      <path d="M18 60 Q60 96 102 60 Q80 68 60 66 Q40 68 18 60 Z" fill="url(#lip)" stroke="#881337" stroke-width="1.5"/>
      <ellipse cx="52" cy="70" rx="10" ry="2.5" fill="#ffffff" opacity="0.45"/>
    `),
  },
  {
    id: "gold-family-frame",
    name: "Family Portrait Seal",
    category: "family",
    svg: wrapSvg(`
      <rect x="20" y="18" width="80" height="84" rx="8" fill="#eab308" stroke="#854d0e" stroke-width="2.5"/>
      <rect x="30" y="28" width="60" height="64" rx="4" fill="#fffbeb" stroke="#ca8a04" stroke-width="1.5"/>
      <path d="M60 76 C40 62, 34 48, 43 38 C50 32, 57 36, 60 43 C63 36, 70 32, 77 38 C86 48, 80 62, 60 76 Z" fill="#e11d48"/>
    `),
  },
  {
    id: "baby-footprints",
    name: "Precious Prints",
    category: "family",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="fp" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fde68a"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <ellipse cx="42" cy="64" rx="11" ry="18" transform="rotate(-10 42 64)" fill="url(#fp)" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="32" cy="40" r="4" fill="url(#fp)"/>
      <circle cx="40" cy="36" r="3.5" fill="url(#fp)"/>
      <circle cx="48" cy="38" r="3" fill="url(#fp)"/>
      <ellipse cx="76" cy="72" rx="11" ry="18" transform="rotate(10 76 72)" fill="url(#fp)" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="86" cy="48" r="4" fill="url(#fp)"/>
      <circle cx="78" cy="44" r="3.5" fill="url(#fp)"/>
      <circle cx="70" cy="46" r="3" fill="url(#fp)"/>
    `),
  },
  {
    id: "luxury-watch",
    name: "Gold Chronograph",
    category: "luxury",
    svg: wrapSvg(`
      <rect x="44" y="10" width="32" height="100" rx="4" fill="#334155" stroke="#1e293b" stroke-width="2"/>
      <circle cx="60" cy="60" r="28" fill="#eab308" stroke="#854d0e" stroke-width="2.5"/>
      <circle cx="60" cy="60" r="22" fill="#064e3b"/>
      <line x1="60" y1="60" x2="60" y2="44" stroke="#fef08a" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="60" y1="60" x2="72" y2="66" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="3" fill="#fef08a"/>
    `),
  },
  {
    id: "vip-trophy",
    name: "VIP Gold Trophy",
    category: "luxury",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="trp" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="50%" stop-color="#eab308"/>
          <stop offset="100%" stop-color="#a16207"/>
        </linearGradient>
      </defs>
      <path d="M36 22 H84 L78 58 C74 72, 46 72, 42 58 Z" fill="url(#trp)" stroke="#854d0e" stroke-width="2"/>
      <path d="M36 28 C20 28, 20 52, 40 52 M84 28 C100 28, 100 52, 80 52" fill="none" stroke="#eab308" stroke-width="4"/>
      <rect x="54" y="68" width="12" height="18" fill="url(#trp)"/>
      <rect x="38" y="86" width="44" height="14" rx="3" fill="#27272a" stroke="#eab308" stroke-width="1.5"/>
      <polygon points="60,32 63,40 72,40 65,45 68,54 60,49 52,54 55,45 48,40 57,40" fill="#ffffff" opacity="0.75"/>
    `),
  },
  {
    id: "cinema-clapper",
    name: "Director Slate",
    category: "artistic",
    svg: wrapSvg(`
      <rect x="18" y="42" width="84" height="58" rx="5" fill="#18181b" stroke="#52525b" stroke-width="2"/>
      <path d="M18 42 L102 42 L102 26 L18 26 Z" fill="#27272a" stroke="#52525b" stroke-width="2"/>
      <polygon points="24,26 38,26 30,42 18,42" fill="#f4f4f5"/>
      <polygon points="48,26 62,26 54,42 40,42" fill="#f4f4f5"/>
      <polygon points="72,26 86,26 78,42 64,42" fill="#f4f4f5"/>
      <line x1="28" y1="60" x2="92" y2="60" stroke="#71717a" stroke-width="2"/>
      <line x1="28" y1="76" x2="72" y2="76" stroke="#71717a" stroke-width="2"/>
    `),
  },
  {
    id: "retro-camera",
    name: "Instant Camera",
    category: "artistic",
    svg: wrapSvg(`
      <rect x="16" y="30" width="88" height="64" rx="10" fill="#fafaf9" stroke="#475569" stroke-width="2"/>
      <rect x="16" y="56" width="88" height="14" fill="#fb6b6a"/>
      <circle cx="60" cy="60" r="20" fill="#1e293b" stroke="#cbd5e1" stroke-width="3"/>
      <circle cx="60" cy="60" r="11" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="56" cy="56" r="3.5" fill="#ffffff" opacity="0.65"/>
      <rect x="78" y="38" width="14" height="10" rx="2" fill="#fde047"/>
    `),
  },
  {
    id: "iced-boba",
    name: "Iced Matcha Boba",
    category: "lifestyle",
    svg: wrapSvg(`
      <polygon points="36,40 84,40 76,102 44,102" fill="#bbf7d0" stroke="#15803d" stroke-width="2" stroke-linejoin="round"/>
      <path d="M36 40 C36 26, 84 26, 84 40 Z" fill="#ffffff" opacity="0.8" stroke="#94a3b8" stroke-width="1.5"/>
      <line x1="66" y1="12" x2="58" y2="66" stroke="#fb7185" stroke-width="5" stroke-linecap="round"/>
      <circle cx="50" cy="92" r="4" fill="#27272a"/>
      <circle cx="60" cy="94" r="4" fill="#27272a"/>
      <circle cx="70" cy="91" r="4" fill="#27272a"/>
      <circle cx="55" cy="84" r="3.5" fill="#27272a"/>
    `),
  },
  {
    id: "monstera-leaf",
    name: "Tropical Leaf",
    category: "lifestyle",
    svg: wrapSvg(`
      <defs>
        <linearGradient id="leaf" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#4ade80"/>
          <stop offset="100%" stop-color="#15803d"/>
        </linearGradient>
      </defs>
      <path d="M60 16 C30 22, 18 52, 28 76 C36 92, 54 96, 60 96 C66 96, 84 92, 92 76 C102 52, 90 22, 60 16 Z" fill="url(#leaf)" stroke="#14532d" stroke-width="2"/>
      <line x1="60" y1="22" x2="60" y2="108" stroke="#14532d" stroke-width="3" stroke-linecap="round"/>
      <path d="M30 48 L52 54 M88 48 L68 54 M32 68 L52 68 M88 68 L68 68" stroke="#ecfdf5" stroke-width="2.5" stroke-linecap="round"/>
    `),
  },

  // BEARDS, MUSTACHES, HATS & WIGS (4K Cutouts)
  {
    id: "full-beard",
    name: "Classic Full Beard",
    category: "grooming",
    svg: wrapSvg(`<path d="M22 36 Q60 112 98 36 Q84 72 60 72 Q36 72 22 36 Z" fill="#3b2314"/>`),
  },
  {
    id: "van-dyke-goatee",
    name: "Van Dyke Goatee",
    category: "grooming",
    svg: wrapSvg(`<path d="M30 48 Q60 36 90 48 M42 66 Q60 100 78 66 Z" fill="#4a2c18"/>`),
  },
  {
    id: "royal-boxed-beard",
    name: "Boxed Trim Beard",
    category: "grooming",
    svg: wrapSvg(`<path d="M24 40 Q60 102 96 40 Q82 68 60 68 Q38 68 24 40 Z" fill="#4e301c"/>`),
  },
  {
    id: "silver-beard",
    name: "Silver Gentleman",
    category: "grooming",
    svg: wrapSvg(`<path d="M22 36 Q60 112 98 36 Q84 72 60 72 Q36 72 22 36 Z" fill="#cbd5e1"/>`),
  },
  {
    id: "handlebar-mustache",
    name: "Handlebar Stache",
    category: "grooming",
    svg: wrapSvg(`<path d="M16 56 Q36 44 60 60 Q84 44 104 56" stroke="#18181b" stroke-width="8" fill="none" stroke-linecap="round"/>`),
  },
  {
    id: "classic-chevron",
    name: "Chevron Mustache",
    category: "grooming",
    svg: wrapSvg(`<path d="M20 68 Q60 44 100 68 Q60 64 20 68 Z" fill="#5c3620"/>`),
  },
  {
    id: "street-baseball-cap",
    name: "Streetwear Cap",
    category: "grooming",
    svg: wrapSvg(`<path d="M22 66 C22 34, 98 34, 98 66 L108 78 L22 72 Z" fill="#18181b"/>`),
  },
  {
    id: "knit-beanie",
    name: "Knit Cuff Beanie",
    category: "grooming",
    svg: wrapSvg(`<path d="M26 76 C26 30, 94 30, 94 76 Z" fill="#52525b"/><rect x="22" y="70" width="76" height="18" rx="6" fill="#3f3f46"/>`),
  },
  {
    id: "classic-fedora",
    name: "Wool Fedora Hat",
    category: "grooming",
    svg: wrapSvg(`<ellipse cx="60" cy="76" rx="48" ry="12" fill="#3f3f46"/><path d="M34 72 L42 36 L78 36 L86 72 Z" fill="#52525b"/>`),
  },
  {
    id: "western-cowboy",
    name: "Leather Cowboy",
    category: "grooming",
    svg: wrapSvg(`<path d="M12 74 Q60 90 108 74 Q88 64 82 40 L60 32 L38 40 Q32 64 12 74 Z" fill="#6b4226"/>`),
  },
  {
    id: "newsboy-cap",
    name: "Suede Newsboy Cap",
    category: "grooming",
    svg: wrapSvg(`<path d="M20 68 C22 34, 98 34, 100 68 L20 76 Z" fill="#b47b44"/>`),
  },
  {
    id: "crimson-beret",
    name: "Parisian Beret",
    category: "grooming",
    svg: wrapSvg(`<ellipse cx="60" cy="64" rx="44" ry="20" fill="#be123c"/>`),
  },
  {
    id: "pompadour-wig",
    name: "Pompadour Hair",
    category: "grooming",
    svg: wrapSvg(`<path d="M22 76 C16 32, 86 14, 98 56 C96 74, 88 86, 86 86 C80 56, 40 56, 34 86 Z" fill="#18181b"/>`),
  },
  {
    id: "curly-afro-wig",
    name: "Curly Afro Wig",
    category: "grooming",
    svg: wrapSvg(`<circle cx="60" cy="54" r="36" fill="#2c1910"/><circle cx="60" cy="66" r="18" fill="#ffffff"/>`),
  },
  {
    id: "golden-wave-wig",
    name: "Golden Waves",
    category: "grooming",
    svg: wrapSvg(`<path d="M30 96 C22 50, 32 18, 60 18 C88 18, 98 50, 90 96 C78 96, 78 52, 60 44 C42 52, 42 96, 30 96 Z" fill="#d4a756"/>`),
  },
  {
    id: "rose-pink-bob",
    name: "Rose Pink Bob",
    category: "grooming",
    svg: wrapSvg(`<path d="M28 92 C24 44, 34 20, 60 20 C86 20, 96 44, 92 92 L78 92 C78 62, 42 62, 42 92 Z" fill="#f9a8d4"/>`),
  },
  {
    id: "tousled-fringe-wig",
    name: "Tousled Fringe",
    category: "grooming",
    svg: wrapSvg(`<path d="M24 78 C20 34, 42 18, 60 18 C78 18, 100 34, 96 78 C84 56, 36 56, 24 78 Z" fill="#5c3822"/>`),
  },
  {
    id: "silver-platinum-wig",
    name: "Platinum Layered",
    category: "grooming",
    svg: wrapSvg(`<path d="M28 98 C20 50, 32 18, 60 18 C88 18, 100 50, 92 98 C78 98, 78 52, 60 42 C42 52, 42 98, 28 98 Z" fill="#d4d4d8"/>`),
  },
];

export const CLASSIC_EMOJIS: ReadonlyArray<string> = Array.from(
  new Set([
    // Trending
    "✨", "🦋", "🌈", "🌙", "☁️", "🌸", "🪷", "🫧", "🧿", "🪩", "🍒", "🍓", "🫶", "💫", "⚡", "🔥", "💯", "🤍", "🩷", "🎀", "🦢", "🌟", "😎", "👍",
    // Party & Bday
    "🎂", "🍰", "🧁", "🎈", "🎉", "🎊", "🥳", "🎁", "🎆", "🎇", "🕯️", "🪅", "🥂", "🍾", "🙌", "👏",
    // Marriage & Ring
    "💍", "💒", "👰", "🤵", "💐", "🕊️", "💞", "💝", "🌹", "💌", "🗝️", "💖", "💓",
    // BF & GF
    "❤️", "🧡", "💘", "💕", "🥰", "😍", "😘", "💑", "👩‍❤️‍👨", "👨‍❤️‍👨", "👩‍❤️‍👩", "🤗", "💋", "🧸",
    // Family & Parents
    "👨‍👩‍👧‍👦", "👨‍👩‍👧", "👨‍👩‍👦", "👪", "👩‍👧‍👦", "👨‍👧‍👦", "👴", "👵", "🧓", "🏡", "🤱", "👶", "🐾", "🐶", "🐱", "🙏",
    // Crown & Rich
    "👑", "💎", "💸", "💰", "🪙", "🏎️", "🛩️", "🛥️", "🏰", "⌚", "🕶️", "👜", "👠", "🏆",
    // Singer & Art
    "🎤", "🎙️", "🎧", "🎵", "🎶", "🎸", "🎹", "🥁", "🎻", "🎷", "🎨", "🖌️", "🖼️", "🎭", "🎬", "📸",
    // Lifestyle
    "☕", "🧋", "🥐", "🥑", "🌴", "🌊", "🏖️", "✈️", "🧳", "🚲", "🧘", "🏋️", "📚", "💻", "🌿", "☀️",
  ])
);

const stickerDataUrlCache = new Map<string, string>();
const stickerImageCache = new Map<string, HTMLImageElement>();

export function getStickerDataUrl(sticker: RealisticSticker): string {
  const photoUrl = PHOTO_STICKER_URLS[sticker.id];
  if (photoUrl) return photoUrl;

  const existing = stickerDataUrlCache.get(sticker.id);
  if (existing) return existing;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sticker.svg)}`;
  stickerDataUrlCache.set(sticker.id, url);
  return url;
}

export function getStickerById(id: string): RealisticSticker | undefined {
  return REALISTIC_STICKERS.find((s) => s.id === id);
}

export function getOrLoadStickerImage(
  stickerId: string,
  onReady?: () => void
): HTMLImageElement | null {
  const cached = stickerImageCache.get(stickerId);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }
  const sticker = getStickerById(stickerId);
  if (!sticker) return null;

  if (!cached) {
    const img = new Image();
    img.onload = () => {
      onReady?.();
    };
    img.src = getStickerDataUrl(sticker);
    stickerImageCache.set(stickerId, img);
  }
  return null;
}
