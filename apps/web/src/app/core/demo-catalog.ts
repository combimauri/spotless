/**
 * Real songs for the example Wrapped ("Ver un ejemplo"), so it plays 30-second previews
 * like a real one. Metadata from the public Deezer catalog; previews are streamed through
 * the API's /api/preview/deezer/:id redirect (Deezer preview URLs expire).
 * Regenerate with a Deezer search if a track disappears from the catalog.
 */
export interface DemoTrack {
  title: string;
  artist: string;
  album: string;
  deezerId: number;
  artworkUrl: string;
}

export const DEMO_TRACKS: DemoTrack[] = [
  { title: "DtMF", artist: "Bad Bunny", album: "DeBÍ TiRAR MáS FOToS", deezerId: 3171003131, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/d98eaccfbb945bdf68241d6de7fe6a49/1000x1000-000000-80-0-0.jpg" },
  { title: "BIRDS OF A FEATHER", artist: "Billie Eilish", album: "HIT ME HARD AND SOFT", deezerId: 2801558052, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/5d284b31cb9ddeb1a0c79aede5a94e1c/1000x1000-000000-80-0-0.jpg" },
  { title: "DESPECHÁ", artist: "ROSALÍA", album: "DESPECHÁ", deezerId: 1841999507, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/b805ed7967bdc65386883cc3790459e7/1000x1000-000000-80-0-0.jpg" },
  { title: "Si Antes Te Hubiera Conocido", artist: "KAROL G", album: "Si Antes Te Hubiera Conocido", deezerId: 2846442802, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/8d2d13e0170f7eccc31f6b1038a870d5/1000x1000-000000-80-0-0.jpg" },
  { title: "Do I Wanna Know?", artist: "Arctic Monkeys", album: "AM", deezerId: 70322130, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/64e54e307bd5e2bdb27ffeb662fd910d/1000x1000-000000-80-0-0.jpg" },
  { title: "Not Like Us", artist: "Kendrick Lamar", album: "Not Like Us", deezerId: 2783963122, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/84345d29bc2ed8e713112425f8417e97/1000x1000-000000-80-0-0.jpg" },
  { title: "Espresso", artist: "Sabrina Carpenter", album: "Espresso", deezerId: 2743578151, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/e3221287a77eb262944e6528766eeba4/1000x1000-000000-80-0-0.jpg" },
  { title: "Soltera", artist: "Shakira", album: "Soltera", deezerId: 3002724121, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/a65e26ab33bd4cd8f649825146f8e162/1000x1000-000000-80-0-0.jpg" },
  { title: "Get Lucky", artist: "Daft Punk", album: "Get Lucky (Radio Edit - feat. Pharrell Williams and Nile Rodgers)", deezerId: 66609426, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/bc49adb87758e0c8c4e508a9c5cce85d/1000x1000-000000-80-0-0.jpg" },
  { title: "Blinding Lights", artist: "The Weeknd", album: "After Hours", deezerId: 908604612, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/fd00ebd6d30d7253f813dba3bb1c66a9/1000x1000-000000-80-0-0.jpg" },
  { title: "Houdini", artist: "Dua Lipa", album: "Houdini", deezerId: 2525537871, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/12c05200e9097af48e0ad4fc259cee25/1000x1000-000000-80-0-0.jpg" },
  { title: "The Less I Know The Better", artist: "Tame Impala", album: "Currents", deezerId: 103052662, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/de5b9b704cd4ec36f8bf49beb3e17ba2/1000x1000-000000-80-0-0.jpg" },
  { title: "De Música Ligera", artist: "Soda Stereo", album: "Me Verás Volver (Hits & Más)", deezerId: 13247459, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/c8740ff412c45180d98441c84159f232/1000x1000-000000-80-0-0.jpg" },
  { title: "Cruel Summer", artist: "Taylor Swift", album: "Lover", deezerId: 737967292, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/6111c5ab9729c8eac47883e4e50e9cf8/1000x1000-000000-80-0-0.jpg" },
  { title: "As It Was", artist: "Harry Styles", album: "As It Was", deezerId: 1703487577, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/b0e936124f59e669ddba02ebe5893f95/1000x1000-000000-80-0-0.jpg" },
  { title: "Hasta la Raíz", artist: "Natalia Lafourcade", album: "Hasta la Raíz (Edición Especial)", deezerId: 112662876, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/4bf97fe30266786d0e00d6fc0ffb71ca/1000x1000-000000-80-0-0.jpg" },
  { title: "Viva La Vida", artist: "Coldplay", album: "Viva La Vida or Death and All His Friends", deezerId: 3157972, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/eede3cd0dc3a5a87c7a5b1085b022e2d/1000x1000-000000-80-0-0.jpg" },
  { title: "Normal", artist: "Feid", album: "Normal", deezerId: 1809961297, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/66daee7acd7efdb8462bef0d0f14d0e5/1000x1000-000000-80-0-0.jpg" },
  { title: "good 4 u", artist: "Olivia Rodrigo", album: "SOUR", deezerId: 1378342622, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/e68da86fd7976135c2d2d1715afaef7c/1000x1000-000000-80-0-0.jpg" },
  { title: "Dreams", artist: "Fleetwood Mac", album: "Rumours", deezerId: 63480987, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/9732751ce91d786dcf30069853697078/1000x1000-000000-80-0-0.jpg" },
  { title: "LALA", artist: "Myke Towers", album: "LA VIDA ES UNA", deezerId: 2159990627, artworkUrl: "https://cdn-images.dzcdn.net/images/cover/c9e44eae3791dd967caedc538696887b/1000x1000-000000-80-0-0.jpg" },
];

/** Artist photos by artist name. */
export const DEMO_ARTIST_PHOTOS: Record<string, string> = {
  "Bad Bunny": "https://cdn-images.dzcdn.net/images/artist/044a3f315b041864887a8dd8709e6926/1000x1000-000000-80-0-0.jpg",
  "Billie Eilish": "https://cdn-images.dzcdn.net/images/artist/8eab1a9a644889aabaca1e193e05f984/1000x1000-000000-80-0-0.jpg",
  "ROSALÍA": "https://cdn-images.dzcdn.net/images/artist/96636156440182f1e7db3f77d39e6545/1000x1000-000000-80-0-0.jpg",
  "KAROL G": "https://cdn-images.dzcdn.net/images/artist/5b0aab23f8d2856951a92f3a9faf70e3/1000x1000-000000-80-0-0.jpg",
  "Arctic Monkeys": "https://cdn-images.dzcdn.net/images/artist/6c03e4c7c36800897fd468633286db24/1000x1000-000000-80-0-0.jpg",
  "Kendrick Lamar": "https://cdn-images.dzcdn.net/images/artist/be0a7c550567f4af0ed202d7235b74d6/1000x1000-000000-80-0-0.jpg",
  "Sabrina Carpenter": "https://cdn-images.dzcdn.net/images/artist/4a9cdc7737e2a0e59b4917b47884b859/1000x1000-000000-80-0-0.jpg",
  "Shakira": "https://cdn-images.dzcdn.net/images/artist/69c569506a8ff6ab0edfecbd1adf94b0/1000x1000-000000-80-0-0.jpg",
  "Daft Punk": "https://cdn-images.dzcdn.net/images/artist/638e69b9caaf9f9f3f8826febea7b543/1000x1000-000000-80-0-0.jpg",
  "The Weeknd": "https://cdn-images.dzcdn.net/images/artist/581693b4724a7fcfa754455101e13a44/1000x1000-000000-80-0-0.jpg",
  "Dua Lipa": "https://cdn-images.dzcdn.net/images/artist/877872aaf75694f11d53c318700ab2b5/1000x1000-000000-80-0-0.jpg",
  "Tame Impala": "https://cdn-images.dzcdn.net/images/artist/879015e713cc6ad6ffaeec154c027505/1000x1000-000000-80-0-0.jpg",
  "Soda Stereo": "https://cdn-images.dzcdn.net/images/artist/7c8fb9b4135ea113a18d7380686bc764/1000x1000-000000-80-0-0.jpg",
  "Taylor Swift": "https://cdn-images.dzcdn.net/images/artist/cc2495870fe1a792ad0cdb05501ad5ec/1000x1000-000000-80-0-0.jpg",
  "Harry Styles": "https://cdn-images.dzcdn.net/images/artist/1151dba9b3edc0633adf35b64c21713f/1000x1000-000000-80-0-0.jpg",
  "Natalia Lafourcade": "https://cdn-images.dzcdn.net/images/artist/f5fbaaae3d6a033115868dc7058c5538/1000x1000-000000-80-0-0.jpg",
  "Coldplay": "https://cdn-images.dzcdn.net/images/artist/3087954bca22f306324912e5ac8375c3/1000x1000-000000-80-0-0.jpg",
  "Feid": "https://cdn-images.dzcdn.net/images/artist/e629c93e03b3c225d8d52a42bae71537/1000x1000-000000-80-0-0.jpg",
  "Olivia Rodrigo": "https://cdn-images.dzcdn.net/images/artist/2c9e480317183c037eaebcd7ba96daf4/1000x1000-000000-80-0-0.jpg",
  "Fleetwood Mac": "https://cdn-images.dzcdn.net/images/artist/ef23278cf3a67a3ca8404ddaa38699d4/1000x1000-000000-80-0-0.jpg",
  "Myke Towers": "https://cdn-images.dzcdn.net/images/artist/d3a7418b4e44bf8ee3ae268067a86f09/1000x1000-000000-80-0-0.jpg",
};
