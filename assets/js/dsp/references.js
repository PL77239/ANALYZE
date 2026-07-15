// Curated reference-track catalogue. Given the detected genre, BPM and key, we
// suggest well-known tracks that sit in a similar tempo / genre / key so the
// user has a concrete production benchmark to A/B against.
//
// NOTE: tempo and key values are approximate (as published by common BPM/key
// databases). They are meant as starting points for referencing, not exact
// musicological claims. Matching tolerates half/double tempo and relative
// major/minor keys, because both the detector and these values are approximate.

const NOTE_INDEX = { C:0,"C#":1,DB:1,D:2,"D#":3,EB:3,E:4,F:5,"F#":6,GB:6,G:7,"G#":8,AB:8,A:9,"A#":10,BB:10,B:11 };

// t=title, a=artist, g=genre, bpm, key ("<Note> major|minor"), y=year
export const REFERENCE_TRACKS = [
  // House
  { t: "One More Time", a: "Daft Punk", g: "House", bpm: 123, key: "D minor", y: 2000 },
  { t: "Losing It", a: "Fisher", g: "House", bpm: 125, key: "G minor", y: 2018 },
  { t: "Cola", a: "CamelPhat & Elderbrook", g: "House", bpm: 122, key: "A minor", y: 2017 },
  { t: "Latch", a: "Disclosure ft. Sam Smith", g: "House", bpm: 122, key: "C# minor", y: 2012 },
  { t: "Music Sounds Better with You", a: "Stardust", g: "House", bpm: 123, key: "F# minor", y: 1998 },
  { t: "Don't You Worry Child", a: "Swedish House Mafia", g: "House", bpm: 129, key: "G major", y: 2012 },
  { t: "Turn Me On", a: "Riton & Oliver Heldens", g: "House", bpm: 124, key: "A minor", y: 2021 },
  { t: "You & Me (Flume Remix)", a: "Disclosure", g: "House", bpm: 120, key: "E minor", y: 2013 },

  // Techno
  { t: "Spastik", a: "Plastikman", g: "Techno", bpm: 128, key: "A minor", y: 1993 },
  { t: "Doctor Pong", a: "Boris Brejcha", g: "Techno", bpm: 126, key: "C minor", y: 2012 },
  { t: "Formula", a: "Charlotte de Witte", g: "Techno", bpm: 132, key: "F minor", y: 2021 },
  { t: "The Bells", a: "Jeff Mills", g: "Techno", bpm: 135, key: "D minor", y: 1997 },
  { t: "Rej", a: "Ame", g: "Techno", bpm: 124, key: "A minor", y: 2005 },
  { t: "Rossz Csillag", a: "Boris Brejcha", g: "Techno", bpm: 128, key: "G minor", y: 2018 },

  // Trance
  { t: "Adagio for Strings", a: "Tiesto", g: "Trance", bpm: 138, key: "C minor", y: 2004 },
  { t: "For An Angel", a: "Paul van Dyk", g: "Trance", bpm: 134, key: "A minor", y: 1998 },
  { t: "Silence (Tiesto Remix)", a: "Delerium", g: "Trance", bpm: 138, key: "E minor", y: 2000 },
  { t: "Children", a: "Robert Miles", g: "Trance", bpm: 138, key: "F# minor", y: 1995 },
  { t: "Communication", a: "Armin van Buuren", g: "Trance", bpm: 136, key: "A minor", y: 2000 },
  { t: "Language", a: "Porter Robinson", g: "Trance", bpm: 128, key: "F# major", y: 2012 },

  // Dubstep
  { t: "Scary Monsters and Nice Sprites", a: "Skrillex", g: "Dubstep", bpm: 140, key: "E minor", y: 2010 },
  { t: "Cracks (Flux Pavilion Remix)", a: "Freestylers", g: "Dubstep", bpm: 140, key: "F minor", y: 2011 },
  { t: "Midnight Request Line", a: "Skream", g: "Dubstep", bpm: 140, key: "G minor", y: 2005 },
  { t: "Centipede", a: "Knife Party", g: "Dubstep", bpm: 150, key: "E minor", y: 2012 },
  { t: "Eyes on Fire (Zeds Dead Remix)", a: "Blue Foundation", g: "Dubstep", bpm: 140, key: "B minor", y: 2010 },

  // Drum & Bass
  { t: "Inner City Life", a: "Goldie", g: "Drum & Bass", bpm: 160, key: "F minor", y: 1994 },
  { t: "Brown Paper Bag", a: "Roni Size", g: "Drum & Bass", bpm: 170, key: "E minor", y: 1997 },
  { t: "Original Nuttah", a: "UK Apache & Shy FX", g: "Drum & Bass", bpm: 174, key: "A minor", y: 1994 },
  { t: "Bonfire", a: "Sub Focus", g: "Drum & Bass", bpm: 174, key: "F minor", y: 2009 },
  { t: "Shake Ur Body", a: "Shy FX", g: "Drum & Bass", bpm: 174, key: "G minor", y: 2002 },

  // Hip-Hop / Trap
  { t: "Sicko Mode", a: "Travis Scott", g: "Hip-Hop / Trap", bpm: 155, key: "F minor", y: 2018 },
  { t: "Mask Off", a: "Future", g: "Hip-Hop / Trap", bpm: 150, key: "C minor", y: 2017 },
  { t: "HUMBLE.", a: "Kendrick Lamar", g: "Hip-Hop / Trap", bpm: 150, key: "F# minor", y: 2017 },
  { t: "Still D.R.E.", a: "Dr. Dre ft. Snoop Dogg", g: "Hip-Hop / Trap", bpm: 93, key: "B minor", y: 1999 },
  { t: "N.Y. State of Mind", a: "Nas", g: "Hip-Hop / Trap", bpm: 94, key: "C minor", y: 1994 },
  { t: "m.A.A.d city", a: "Kendrick Lamar", g: "Hip-Hop / Trap", bpm: 137, key: "D minor", y: 2012 },

  // Lo-fi Hip-Hop
  { t: "Snowman", a: "WYS", g: "Lo-fi Hip-Hop", bpm: 85, key: "C major", y: 2019 },
  { t: "Affection", a: "Jinsang", g: "Lo-fi Hip-Hop", bpm: 82, key: "F major", y: 2016 },
  { t: "Coffee", a: "beabadoobee", g: "Lo-fi Hip-Hop", bpm: 78, key: "A major", y: 2017 },
  { t: "Nightfall", a: "Kupla", g: "Lo-fi Hip-Hop", bpm: 88, key: "D minor", y: 2019 },

  // R&B / Soul
  { t: "Redbone", a: "Childish Gambino", g: "R&B / Soul", bpm: 80, key: "D major", y: 2016 },
  { t: "Adorn", a: "Miguel", g: "R&B / Soul", bpm: 100, key: "F# minor", y: 2012 },
  { t: "Best Part", a: "Daniel Caesar ft. H.E.R.", g: "R&B / Soul", bpm: 84, key: "E major", y: 2017 },
  { t: "Cranes in the Sky", a: "Solange", g: "R&B / Soul", bpm: 108, key: "A major", y: 2016 },
  { t: "That's What I Like", a: "Bruno Mars", g: "R&B / Soul", bpm: 134, key: "C# minor", y: 2016 },

  // Pop
  { t: "Blinding Lights", a: "The Weeknd", g: "Pop", bpm: 171, key: "F minor", y: 2019 },
  { t: "Uptown Funk", a: "Mark Ronson ft. Bruno Mars", g: "Pop", bpm: 115, key: "D minor", y: 2014 },
  { t: "Levitating", a: "Dua Lipa", g: "Pop", bpm: 103, key: "B minor", y: 2020 },
  { t: "Shape of You", a: "Ed Sheeran", g: "Pop", bpm: 96, key: "C# minor", y: 2017 },
  { t: "Bad Guy", a: "Billie Eilish", g: "Pop", bpm: 135, key: "G minor", y: 2019 },
  { t: "Get Lucky", a: "Daft Punk ft. Pharrell", g: "Pop", bpm: 116, key: "B minor", y: 2013 },
  { t: "Rolling in the Deep", a: "Adele", g: "Pop", bpm: 105, key: "C minor", y: 2010 },

  // Rock
  { t: "Seven Nation Army", a: "The White Stripes", g: "Rock", bpm: 124, key: "E minor", y: 2003 },
  { t: "Smells Like Teen Spirit", a: "Nirvana", g: "Rock", bpm: 117, key: "F minor", y: 1991 },
  { t: "Mr. Brightside", a: "The Killers", g: "Rock", bpm: 148, key: "Db major", y: 2003 },
  { t: "Do I Wanna Know?", a: "Arctic Monkeys", g: "Rock", bpm: 85, key: "G minor", y: 2013 },
  { t: "Back in Black", a: "AC/DC", g: "Rock", bpm: 94, key: "E major", y: 1980 },
  { t: "Everlong", a: "Foo Fighters", g: "Rock", bpm: 158, key: "D major", y: 1997 },

  // Metal
  { t: "Master of Puppets", a: "Metallica", g: "Metal", bpm: 212, key: "E minor", y: 1986 },
  { t: "Chop Suey!", a: "System of a Down", g: "Metal", bpm: 127, key: "D# minor", y: 2001 },
  { t: "Duality", a: "Slipknot", g: "Metal", bpm: 132, key: "C# minor", y: 2004 },
  { t: "Raining Blood", a: "Slayer", g: "Metal", bpm: 176, key: "E minor", y: 1986 },
  { t: "Hallowed Be Thy Name", a: "Iron Maiden", g: "Metal", bpm: 170, key: "D minor", y: 1982 },

  // Funk / Disco
  { t: "Le Freak", a: "Chic", g: "Funk / Disco", bpm: 120, key: "A minor", y: 1978 },
  { t: "Superstition", a: "Stevie Wonder", g: "Funk / Disco", bpm: 100, key: "Eb minor", y: 1972 },
  { t: "September", a: "Earth, Wind & Fire", g: "Funk / Disco", bpm: 126, key: "A major", y: 1978 },
  { t: "Stayin' Alive", a: "Bee Gees", g: "Funk / Disco", bpm: 104, key: "F minor", y: 1977 },
  { t: "Give Up the Funk", a: "Parliament", g: "Funk / Disco", bpm: 108, key: "C minor", y: 1975 },

  // Jazz
  { t: "Take Five", a: "The Dave Brubeck Quartet", g: "Jazz", bpm: 174, key: "Eb minor", y: 1959 },
  { t: "So What", a: "Miles Davis", g: "Jazz", bpm: 140, key: "D minor", y: 1959 },
  { t: "Cantaloupe Island", a: "Herbie Hancock", g: "Jazz", bpm: 110, key: "F minor", y: 1964 },
  { t: "Feeling Good", a: "Nina Simone", g: "Jazz", bpm: 130, key: "G minor", y: 1965 },

  // Reggaeton / Latin
  { t: "Despacito", a: "Luis Fonsi & Daddy Yankee", g: "Reggaeton / Latin", bpm: 89, key: "B minor", y: 2017 },
  { t: "Gasolina", a: "Daddy Yankee", g: "Reggaeton / Latin", bpm: 95, key: "G minor", y: 2004 },
  { t: "Tusa", a: "Karol G & Nicki Minaj", g: "Reggaeton / Latin", bpm: 101, key: "A minor", y: 2019 },
  { t: "Dakiti", a: "Bad Bunny & Jhay Cortez", g: "Reggaeton / Latin", bpm: 110, key: "F minor", y: 2020 },

  // Ambient
  { t: "Weightless", a: "Marconi Union", g: "Ambient", bpm: 60, key: "B major", y: 2011 },
  { t: "An Ending (Ascent)", a: "Brian Eno", g: "Ambient", bpm: 66, key: "D major", y: 1983 },
  { t: "Avril 14th", a: "Aphex Twin", g: "Ambient", bpm: 90, key: "F major", y: 2001 },
  { t: "Music for Airports 1/1", a: "Brian Eno", g: "Ambient", bpm: 60, key: "Db major", y: 1978 },

  // Classical / Orchestral
  { t: "Clair de Lune", a: "Claude Debussy", g: "Classical / Orchestral", bpm: 66, key: "Db major", y: 1905 },
  { t: "Time", a: "Hans Zimmer", g: "Classical / Orchestral", bpm: 72, key: "A minor", y: 2010 },
  { t: "Comptine d'un autre ete", a: "Yann Tiersen", g: "Classical / Orchestral", bpm: 100, key: "E minor", y: 2001 },
  { t: "Experience", a: "Ludovico Einaudi", g: "Classical / Orchestral", bpm: 108, key: "D minor", y: 2013 },

  // Folk / Acoustic
  { t: "Riptide", a: "Vance Joy", g: "Folk / Acoustic", bpm: 102, key: "C major", y: 2013 },
  { t: "Ho Hey", a: "The Lumineers", g: "Folk / Acoustic", bpm: 80, key: "C major", y: 2012 },
  { t: "Skinny Love", a: "Bon Iver", g: "Folk / Acoustic", bpm: 152, key: "C major", y: 2008 },
  { t: "Fast Car", a: "Tracy Chapman", g: "Folk / Acoustic", bpm: 104, key: "C major", y: 1988 },
  { t: "The A Team", a: "Ed Sheeran", g: "Folk / Acoustic", bpm: 84, key: "A major", y: 2011 },
];

// Broad families so we can still surface something when the exact genre is thin.
const FAMILY = {
  "House": "electronic", "Techno": "electronic", "Trance": "electronic",
  "Dubstep": "electronic", "Drum & Bass": "electronic",
  "Hip-Hop / Trap": "urban", "Lo-fi Hip-Hop": "urban", "R&B / Soul": "urban",
  "Reggaeton / Latin": "urban",
  "Pop": "song", "Rock": "band", "Metal": "band", "Funk / Disco": "band",
  "Jazz": "band", "Folk / Acoustic": "song",
  "Ambient": "cinematic", "Classical / Orchestral": "cinematic",
};

function parseKey(key) {
  if (!key) return null;
  const [noteRaw, mode] = key.split(" ");
  const idx = NOTE_INDEX[noteRaw.toUpperCase()];
  if (idx === undefined) return null;
  return { pc: idx, mode: (mode || "major").toLowerCase() };
}

// 0..1 affinity between two keys, tolerant of relative/parallel/fifth relations.
function keyAffinity(a, b) {
  const ka = parseKey(a), kb = parseKey(b);
  if (!ka || !kb) return 0.5; // unknown -> neutral
  if (ka.pc === kb.pc && ka.mode === kb.mode) return 1.0;
  // Relative major/minor (e.g. C major <-> A minor).
  const relMinorOfMajor = (ka.pc + 9) % 12;
  if ((ka.mode === "major" && kb.mode === "minor" && kb.pc === relMinorOfMajor) ||
      (kb.mode === "major" && ka.mode === "minor" && ka.pc === (kb.pc + 9) % 12)) return 0.9;
  if (ka.pc === kb.pc) return 0.7; // parallel major/minor
  // Circle-of-fifths distance (neighbouring keys sound related).
  const diff = Math.min((ka.pc - kb.pc + 12) % 12, (kb.pc - ka.pc + 12) % 12);
  const fifthDist = Math.min(diff, 12 - diff);
  const cof = Math.abs(((ka.pc * 7) % 12) - ((kb.pc * 7) % 12));
  const cofDist = Math.min(cof, 12 - cof);
  const base = 0.6 * Math.exp(-cofDist / 2.5);
  return ka.mode === kb.mode ? base + 0.1 : base;
}

// 0..1 tempo affinity, accepting half/double-time relationships.
function tempoAffinity(detected, ref) {
  if (!detected || !ref) return 0;
  const cands = [ref, ref * 2, ref / 2, ref * (3 / 2), ref * (2 / 3)];
  let best = Infinity;
  for (const c of cands) best = Math.min(best, Math.abs(detected - c));
  return Math.exp(-0.5 * Math.pow(best / 7, 2)); // ~7 BPM sigma
}

export function findReferences(genre, bpm, key, limit = 3) {
  const family = FAMILY[genre];
  const scored = REFERENCE_TRACKS.map((tr) => {
    const genreMatch = tr.g === genre ? 1 : (FAMILY[tr.g] === family ? 0.4 : 0.08);
    const tempo = tempoAffinity(bpm, tr.bpm);
    const keyAff = keyAffinity(key, tr.key);
    // Genre and tempo dominate; key refines/ties-breaks.
    const score = 0.42 * genreMatch + 0.34 * tempo + 0.24 * keyAff;
    return { ...tr, score, tempo, keyAff, genreMatch };
  });
  scored.sort((a, b) => b.score - a.score);

  const picks = scored.slice(0, limit);
  return picks.map((p) => ({
    title: p.t,
    artist: p.a,
    genre: p.g,
    bpm: p.bpm,
    key: p.key,
    year: p.y,
    sameGenre: p.g === genre,
    keyMatch: p.keyAff >= 0.85,
    tempoMatch: p.tempo >= 0.6,
    match: +(p.score * 100).toFixed(0),
    search: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${p.a} ${p.t}`)}`,
  }));
}
