import type { CastMember, Episode, Genre, Season, Title } from "./types";
import { slugify } from "./utils";

const G = (id: number, name: string): Genre => ({ id, name });

const GENRES = {
  accion: G(28, "Acción"),
  aventura: G(12, "Aventura"),
  animacion: G(16, "Animación"),
  ciencia: G(878, "Ciencia ficción"),
  comedia: G(35, "Comedia"),
  crimen: G(80, "Crimen"),
  drama: G(18, "Drama"),
  fantasia: G(14, "Fantasía"),
  misterio: G(9648, "Misterio"),
  terror: G(27, "Terror"),
  thriller: G(53, "Suspense"),
  musica: G(10402, "Música"),
  romance: G(10749, "Romance"),
};

interface DemoInput {
  id: number;
  slug: string;
  type: "movie" | "tv";
  title: string;
  originalTitle?: string;
  overview: string;
  year: number;
  runtime?: number;
  certification?: string;
  rating: number;
  genres: Genre[];
  cast: [string, string][];
  seasons?: number;
  episodesPerSeason?: number;
}

const MOVIES: DemoInput[] = [
  {
    id: 101,
    slug: "duna-parte-dos",
    type: "movie",
    title: "Duna: Parte dos",
    overview:
      "Paul Atreides se une a Chani y a los Fremen para vengar a los responsables de la destrucción de su familia, mientras intenta evitar un futuro terrible que solo él puede prever.",
    year: 2024,
    runtime: 166,
    certification: "12",
    rating: 8.2,
    genres: [GENRES.ciencia, GENRES.aventura, GENRES.drama],
    cast: [
      ["Timothée Chalamet", "Paul Atreides"],
      ["Zendaya", "Chani"],
      ["Rebecca Ferguson", "Lady Jessica"],
      ["Javier Bardem", "Stilgar"],
      ["Austin Butler", "Feyd-Rautha"],
    ],
  },
  {
    id: 102,
    slug: "oppenheimer",
    type: "movie",
    title: "Oppenheimer",
    overview:
      "El científico J. Robert Oppenheimer lidera el Proyecto Manhattan y se enfrenta a las consecuencias morales de crear la primera arma nuclear de la historia.",
    year: 2023,
    runtime: 181,
    certification: "16",
    rating: 8.1,
    genres: [GENRES.drama, GENRES.thriller],
    cast: [
      ["Cillian Murphy", "J. Robert Oppenheimer"],
      ["Emily Blunt", "Kitty Oppenheimer"],
      ["Robert Downey Jr.", "Lewis Strauss"],
      ["Matt Damon", "Leslie Groves"],
    ],
  },
  {
    id: 103,
    slug: "interstellar",
    type: "movie",
    title: "Interstellar",
    overview:
      "Un equipo de exploradores entra en un agujero de gusano para buscar un nuevo hogar para la humanidad mientras la Tierra se vuelve habitable.",
    year: 2014,
    runtime: 169,
    certification: "12",
    rating: 8.4,
    genres: [GENRES.ciencia, GENRES.drama, GENRES.aventura],
    cast: [
      ["Matthew McConaughey", "Cooper"],
      ["Anne Hathaway", "Brand"],
      ["Jessica Chastain", "Murph"],
      ["Michael Caine", "Profesor Brand"],
    ],
  },
  {
    id: 104,
    slug: "the-batman",
    type: "movie",
    title: "The Batman",
    overview:
      "Batman sigue la pista de un asesino en serie que deja acertijos para desenmascarar la corrupción de Gotham y cuestionar sus propios límites.",
    year: 2022,
    runtime: 176,
    certification: "16",
    rating: 7.8,
    genres: [GENRES.crimen, GENRES.misterio, GENRES.thriller, GENRES.accion],
    cast: [
      ["Robert Pattinson", "Bruce Wayne"],
      ["Zoë Kravitz", "Selina Kyle"],
      ["Paul Dano", "Enigma"],
      ["Colin Farrell", "Penguin"],
    ],
  },
  {
    id: 105,
    slug: "blade-runner-2049",
    type: "movie",
    title: "Blade Runner 2049",
    overview:
      "El agente K descubre un secreto enterrado que podría cambiar la sociedad, lo que le lleva a buscar a Rick Deckard, desaparecido hace décadas.",
    year: 2017,
    runtime: 164,
    certification: "16",
    rating: 7.6,
    genres: [GENRES.ciencia, GENRES.drama, GENRES.misterio],
    cast: [
      ["Ryan Gosling", "K"],
      ["Harrison Ford", "Rick Deckard"],
      ["Ana de Armas", "Joi"],
      ["Sylvia Hoeks", "Luv"],
    ],
  },
  {
    id: 106,
    slug: "la-llegada",
    type: "movie",
    title: "La llegada",
    overview:
      "Una lingüista es reclutada por el ejército para comunicarse con unos visitantes extraterrestres antes de que estalle un conflicto global.",
    year: 2016,
    runtime: 116,
    certification: "12",
    rating: 7.9,
    genres: [GENRES.ciencia, GENRES.drama, GENRES.misterio],
    cast: [
      ["Amy Adams", "Louise Banks"],
      ["Jeremy Renner", "Ian Donnelly"],
      ["Forest Whitaker", "Coronel Weber"],
    ],
  },
  {
    id: 107,
    slug: "mad-max-furia-en-la-carretera",
    type: "movie",
    title: "Mad Max: Furia en la carretera",
    overview:
      "En un desierto postapocalíptico, Max se une a Furiosa para huir de un tirano y su ejército de vehículos blindados.",
    year: 2015,
    runtime: 120,
    certification: "16",
    rating: 8.1,
    genres: [GENRES.accion, GENRES.aventura, GENRES.ciencia],
    cast: [
      ["Tom Hardy", "Max Rockatansky"],
      ["Charlize Theron", "Imperator Furiosa"],
      ["Nicholas Hoult", "Nux"],
    ],
  },
  {
    id: 108,
    slug: "whiplash",
    type: "movie",
    title: "Whiplash",
    overview:
      "Un joven baterista de jazz sufre los métodos brutales de un profesor obsesionado con llevar a sus alumnos al límite.",
    year: 2014,
    runtime: 106,
    certification: "16",
    rating: 8.2,
    genres: [GENRES.drama, GENRES.musica],
    cast: [
      ["Miles Teller", "Andrew Neiman"],
      ["J.K. Simmons", "Terence Fletcher"],
      ["Paul Reiser", "Jim Neiman"],
    ],
  },
  {
    id: 109,
    slug: "parasitos",
    type: "movie",
    title: "Parásitos",
    overview:
      "La familia Ki-taek se infiltra poco a poco en la vida de los adinerados Park con consecuencias imprevisibles.",
    year: 2019,
    runtime: 132,
    certification: "16",
    rating: 8.3,
    genres: [GENRES.thriller, GENRES.drama, GENRES.comedia],
    cast: [
      ["Song Kang-ho", "Ki-taek"],
      ["Lee Sun-kyun", "Dong-ik"],
      ["Cho Yeo-jeong", "Yeon-kyo"],
      ["Choi Woo-shik", "Ki-woo"],
    ],
  },
  {
    id: 110,
    slug: "todo-a-la-vez-en-todas-partes",
    type: "movie",
    title: "Todo a la vez en todas partes",
    overview:
      "Una inmigrante china descubre que debe salvar el multiverso mientras lidia con su negocio, su familia y una inspección fiscal.",
    year: 2022,
    runtime: 139,
    certification: "16",
    rating: 7.7,
    genres: [GENRES.ciencia, GENRES.aventura, GENRES.comedia],
    cast: [
      ["Michelle Yeoh", "Evelyn Wang"],
      ["Ke Huy Quan", "Waymond Wang"],
      ["Stephanie Hsu", "Joy Wang"],
      ["Jamie Lee Curtis", "Deirdre Beaubeirdre"],
    ],
  },
  {
    id: 111,
    slug: "aranas",
    type: "movie",
    title: "Spider-Man: Cruzando el multiverso",
    overview:
      "Miles Morales regresa para enfrentarse a una nueva amenaza y a las diferencias que surgen con el resto de Spider-People.",
    year: 2023,
    runtime: 140,
    certification: "7",
    rating: 8.4,
    genres: [GENRES.animacion, GENRES.accion, GENRES.aventura],
    cast: [
      ["Shameik Moore", "Miles Morales"],
      ["Hailee Steinfeld", "Gwen Stacy"],
      ["Oscar Isaac", "Miguel O'Hara"],
    ],
  },
  {
    id: 113,
    slug: "la-noche-de-los-muertos-vivientes",
    type: "movie",
    title: "La noche de los muertos vivientes",
    originalTitle: "Night of the Living Dead",
    overview:
      "Un grupo de desconocidos se refugia en una casa de campo aislada mientras los muertos vivientes comienzan a levantarse por todo el país.",
    year: 1968,
    runtime: 96,
    certification: "16",
    rating: 7.8,
    genres: [GENRES.terror, GENRES.drama, GENRES.thriller],
    cast: [
      ["Duane Jones", "Ben"],
      ["Judith O'Dea", "Barbra"],
      ["Karl Hardman", "Harry Cooper"],
      ["Marilyn Eastman", "Helen Cooper"],
    ],
  },
  {
    id: 114,
    slug: "luna-nueva",
    type: "movie",
    title: "Luna nueva",
    originalTitle: "His Girl Friday",
    overview:
      "Una periodista descubre que su exmarido, un editor sin escrúpulos, está a punto de casarse con una heredera; decide sabotear la boda con la ayuda de un reportero.",
    year: 1940,
    runtime: 92,
    certification: "APTA",
    rating: 7.9,
    genres: [GENRES.comedia, GENRES.drama, GENRES.romance],
    cast: [
      ["Cary Grant", "Walter Burns"],
      ["Rosalind Russell", "Hildy Johnson"],
      ["Ralph Bellamy", "Bruce Baldwin"],
    ],
  },
  {
    id: 115,
    slug: "plan-9-del-espacio-exterior",
    type: "movie",
    title: "Plan 9 del espacio exterior",
    originalTitle: "Plan 9 from Outer Space",
    overview:
      "Un grupo de extraterrestres llega a la Tierra con un plan para resucitar a los muertos y dominar el planeta.",
    year: 1959,
    runtime: 79,
    certification: "12",
    rating: 4.0,
    genres: [GENRES.ciencia, GENRES.terror],
    cast: [
      ["Bela Lugosi", "Dr. Eric Vornoff"],
      ["Tor Johnson", "Inspector Clay"],
      ["Vampira", "Mujer resucitada"],
    ],
  },
  {
    id: 116,
    slug: "charade",
    type: "movie",
    title: "Charade",
    originalTitle: "Charade",
    overview:
      "Una viuda en París descubre que su marido asesinado había robado una fortuna y que varios hombres peligrosos la buscan.",
    year: 1963,
    runtime: 113,
    certification: "12",
    rating: 7.9,
    genres: [GENRES.misterio, GENRES.comedia, GENRES.romance],
    cast: [
      ["Audrey Hepburn", "Regina Lampert"],
      ["Cary Grant", "Peter Joshua"],
      ["Walter Matthau", "Carson Dyle"],
    ],
  },
  {
    id: 117,
    slug: "la-pequena-tienda-de-los-horrores",
    type: "movie",
    title: "La pequeña tienda de los horrores",
    originalTitle: "The Little Shop of Horrors",
    overview:
      "Un dependiente torpe cultiva una planta carnívora que exige sangre humana para crecer.",
    year: 1960,
    runtime: 72,
    certification: "12",
    rating: 6.2,
    genres: [GENRES.comedia, GENRES.terror],
    cast: [
      ["Jonathan Haze", "Seymour"],
      ["Jackie Joseph", "Audrey"],
      ["Mel Welles", "Gravis Mushnik"],
    ],
  },
  {
    id: 118,
    slug: "el-general",
    type: "movie",
    title: "El general",
    originalTitle: "The General",
    overview:
      "Un maquinista ferroviario del sur es rechazado por el ejército y debe demostrar su valor cuando su locomotora es robada.",
    year: 1926,
    runtime: 75,
    certification: "TP",
    rating: 8.1,
    genres: [GENRES.comedia, GENRES.accion, GENRES.aventura],
    cast: [
      ["Buster Keaton", "Johnnie Gray"],
      ["Marion Mack", "Annabelle Lee"],
    ],
  },
  {
    id: 112,
    slug: "el-gran-hotel-budapest",
    type: "movie",
    title: "El gran hotel Budapest",
    overview:
      "Un conserje legendario y su joven aprendiz se ven envueltos en el robo de una pintura renacentista y en una batalla por una fortuna familiar.",
    year: 2014,
    runtime: 99,
    certification: "12",
    rating: 8.0,
    genres: [GENRES.comedia, GENRES.aventura, GENRES.crimen],
    cast: [
      ["Ralph Fiennes", "M. Gustave"],
      ["Tony Revolori", "Zero"],
      ["Saoirse Ronan", "Agatha"],
      ["Adrien Brody", "Dmitri"],
    ],
  },
];

const SERIES: DemoInput[] = [
  {
    id: 201,
    slug: "severance",
    type: "tv",
    title: "Severance",
    overview:
      "Los empleados de Lumon Industries se someten a un procedimiento quirúrgico que separa por completo sus recuerdos laborales de su vida personal.",
    year: 2022,
    rating: 8.7,
    genres: [GENRES.ciencia, GENRES.drama, GENRES.misterio],
    cast: [
      ["Adam Scott", "Mark Scout"],
      ["Britt Lower", "Helly R."],
      ["Patricia Arquette", "Harmony Cobel"],
      ["John Turturro", "Irving Bailiff"],
    ],
    seasons: 2,
    episodesPerSeason: 9,
  },
  {
    id: 202,
    slug: "andor",
    type: "tv",
    title: "Andor",
    overview:
      "Cassian Andor da sus primeros pasos como ladrón y rebelde antes de convertirse en una pieza clave de la Alianza Rebelde.",
    year: 2022,
    rating: 8.4,
    genres: [GENRES.ciencia, GENRES.accion, GENRES.drama],
    cast: [
      ["Diego Luna", "Cassian Andor"],
      ["Stellan Skarsgård", "Luthen Rael"],
      ["Genevieve O'Reilly", "Mon Mothma"],
      ["Adria Arjona", "Bix Caleen"],
    ],
    seasons: 1,
    episodesPerSeason: 12,
  },
  {
    id: 203,
    slug: "the-last-of-us",
    type: "tv",
    title: "The Last of Us",
    overview:
      "Un contrabandista recibe el encargo de sacar a una adolescente de una zona militarizada tras un brote que ha devastado Estados Unidos.",
    year: 2023,
    rating: 8.6,
    genres: [GENRES.drama, GENRES.ciencia, GENRES.aventura],
    cast: [
      ["Pedro Pascal", "Joel Miller"],
      ["Bella Ramsey", "Ellie"],
      ["Anna Torv", "Tess"],
      ["Gabriel Luna", "Tommy"],
    ],
    seasons: 2,
    episodesPerSeason: 9,
  },
  {
    id: 204,
    slug: "shogun",
    type: "tv",
    title: "Shōgun",
    overview:
      "En el Japón feudal de 1600, un marinero inglés naufragado se ve implicado en las luchas de poder entre señores de la guerra.",
    year: 2024,
    rating: 8.6,
    genres: [GENRES.drama, GENRES.aventura],
    cast: [
      ["Hiroyuki Sanada", "Toranaga"],
      ["Cosmo Jarvis", "Blackthorne"],
      ["Anna Sawai", "Mariko"],
    ],
    seasons: 1,
    episodesPerSeason: 10,
  },
  {
    id: 205,
    slug: "dark",
    type: "tv",
    title: "Dark",
    overview:
      "La desaparición de dos niños en un pueblo alemán saca a la luz los secretos, mentiras y vínculos entre cuatro familias.",
    year: 2017,
    rating: 8.4,
    genres: [GENRES.ciencia, GENRES.drama, GENRES.misterio],
    cast: [
      ["Louis Hofmann", "Jonas Kahnwald"],
      ["Lisa Vicari", "Martha Nielsen"],
      ["Oliver Masucci", "Ulrich Nielsen"],
    ],
    seasons: 1,
    episodesPerSeason: 10,
  },
  {
    id: 206,
    slug: "arcane",
    type: "tv",
    title: "Arcane",
    overview:
      "Dos hermanas acaban en lados opuestos de una guerra entre ciudades mientras una tecnología mágica altera el destino de Piltover y Zaun.",
    year: 2021,
    rating: 8.7,
    genres: [GENRES.animacion, GENRES.ciencia, GENRES.aventura],
    cast: [
      ["Hailee Steinfeld", "Vi"],
      ["Ella Purnell", "Jinx"],
      ["Kevin Alejandro", "Jayce"],
    ],
    seasons: 1,
    episodesPerSeason: 9,
  },
];

function buildCast(list: [string, string][]): CastMember[] {
  return list.map(([name, character], index) => ({
    id: index + 1,
    name,
    character,
    profilePath: null,
  }));
}

function buildSeasons(input: DemoInput): Season[] | undefined {
  if (input.type !== "tv" || !input.seasons) return undefined;
  const seasons: Season[] = [];
  for (let s = 1; s <= input.seasons; s += 1) {
    const count = input.episodesPerSeason || 8;
    const episodes: Episode[] = [];
    for (let e = 1; e <= count; e += 1) {
      episodes.push({
        episodeNumber: e,
        seasonNumber: s,
        name: `T${s}:E${e} · ${input.title}`,
        overview: `Episodio ${e} de la temporada ${s} de ${input.title}.`,
        runtime: 45 + ((e * 3) % 12),
        airDate: `${input.year}-${String(Math.min(12, e)).padStart(2, "0")}-${String(((e * 3) % 27) + 1).padStart(2, "0")}`,
        stillPath: null,
      });
    }
    seasons.push({
      seasonNumber: s,
      name: `Temporada ${s}`,
      episodeCount: count,
      airDate: `${input.year}-01-01`,
      posterPath: null,
      episodes,
    });
  }
  return seasons;
}

export function demoTitle(input: DemoInput, now = Date.now()): Title {
  return {
    id: input.id,
    tmdbId: input.id,
    slug: input.slug || slugify(`${input.title} ${input.year}`),
    type: input.type,
    title: input.title,
    originalTitle: input.originalTitle,
    overview: input.overview,
    year: input.year,
    releaseDate: `${input.year}-01-01`,
    runtime: input.runtime,
    certification: input.certification || (input.type === "tv" ? "12" : "16"),
    rating: input.rating,
    voteCount: Math.round(input.rating * 1200),
    popularity: Math.round(input.rating * 100),
    genres: input.genres,
    posterPath: null,
    backdropPath: null,
    logoPath: null,
    cast: buildCast(input.cast),
    seasons: buildSeasons(input),
    createdAt: now,
    updatedAt: now,
    demo: true,
  };
}

export function demoCatalog(): Title[] {
  const now = Date.now();
  return [...MOVIES, ...SERIES].map((item) => demoTitle(item, now));
}
