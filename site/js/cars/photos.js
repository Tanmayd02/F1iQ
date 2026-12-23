// Real photos of the cars, from Wikimedia Commons. Only freely licensed ones are used, each with its credit.
// The pictures load from Commons in the browser; nothing is copied into this repo.
// A livery that isn't listed has no free photo that we could find.

/** livery is "" for the everyday look. file starts with the two characters Commons files it under. */
const photo = (livery, file, caption, artist, license, licenseUrl, focus = null) => ({ livery, file, caption, artist, license, licenseUrl, focus, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.slice(3))}` });

export const PHOTOS = {
  "2026/mercedes": [
    photo("", "11/2026_Chinese_GP_-_Mercedes_-_George_Russell_-_Qualifying.jpg", "George Russell, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    photo("Unleashing the beast", "31/Mercedes_W17_-_Kimi_Antonelli_approaches_Spoon_Curve_at_Suzuka_during_the_2026_Japanese_GP_(55194289192).jpg", "Kimi Antonelli, 2026 Japanese Grand Prix", "Martin Lee from London, UK", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Petronas green", "ce/2026_Bahrain_GP_-_Mercedes_-_Kimi_Antonelli_-_Race.jpg", "Kimi Antonelli, 2026 Bahrain Grand Prix at Sepang", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2026/ferrari": [
    photo("", "78/2026_Chinese_GP_-_Ferrari_-_Lewis_Hamilton_-_Qualifying.jpg", "Lewis Hamilton, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    photo("Schumacher tribute", "95/Leclerc_Italian_Grand_Prix_2026.jpg", "Charles Leclerc, 2026 Italian Grand Prix", "Gzzz", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2026/red-bull": [
    photo("", "40/2026_Chinese_GP_-_Red_Bull_-_Max_Verstappen_-_Qualifying.jpg", "Max Verstappen, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/mclaren": [
    photo("", "cf/2026_Chinese_GP_-_McLaren_-_Lando_Norris_-_Qualifying.jpg", "Lando Norris, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    photo("White and green", "d8/Lando_Norris_Mclaren_F1_(55383927449)_(cropped).jpg", "Lando Norris, 2026 British Grand Prix", "Jason Puddephatt", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("OKX takeover", "51/Piastri_Italian_Grand_Prix_2026.jpg", "Oscar Piastri, 2026 Italian Grand Prix", "Gzzz", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2026/racing-bulls": [
    photo("", "24/2026_Chinese_GP_-_Racing_Bulls_-_Liam_Lawson_-_Qualifying.jpg", "Liam Lawson, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/alpine": [
    photo("", "a9/2026_Chinese_GP_-_Alpine_-_Pierre_Gasly_-_Qualifying.jpg", "Pierre Gasly, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/haas": [
    photo("", "a9/2026_Chinese_GP_-_Haas_-_Oliver_Bearman_-_Qualifying.jpg", "Oliver Bearman, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/audi": [
    photo("", "3b/2026_Chinese_GP_-_Audi_-_Nico_Hulkenberg_-_Qualifying.jpg", "Nico Hülkenberg, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/williams": [
    photo("", "98/2026_Chinese_GP_-_Williams_-_Alex_Albon_-_Qualifying.jpg", "Alexander Albon, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    photo("Union Jack", "8b/Williams_F1_Car_(55383746491).jpg", "Carlos Sainz, 2026 British Grand Prix", "Jason Puddephatt", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2026/aston-martin": [
    photo("", "9b/2026_Chinese_GP_-_Aston_Martin_-_Fernando_Alonso_-_Qualifying.jpg", "Fernando Alonso, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2026/cadillac": [
    photo("", "d7/FIA_F1_Austria_2026_Nr._11_Perez_(1).jpg", "Sergio Pérez, 2026 Austrian Grand Prix", "Lukas Raich", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Launch look", "b5/2026_Chinese_GP_-_Cadillac_-_Valtteri_Bottas_-_Qualifying.jpg", "Valtteri Bottas, 2026 Chinese Grand Prix", "Liauzh", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
    photo("4th of July", "14/Cadillac_F1_Car_(55382810597).jpg", "Valtteri Bottas, 2026 British Grand Prix", "Jason Puddephatt", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2025/mclaren": [
    photo("", "1c/2025_Singapore_GP_-_McLaren_-_Lando_Norris_-_FP2.jpg", "Lando Norris, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("1960s retro", "6c/Piastri_2025_Espagne_Grand_Prix.jpg", "Oscar Piastri, 2025 Spanish Grand Prix", "Roro00713", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  ],
  "2025/mercedes": [
    photo("", "f3/2025_Singapore_GP_-_Mercedes_-_George_Russell_-_FP1.jpg", "George Russell, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2025/red-bull": [
    photo("", "86/2025_Singapore_GP_-_Red_Bull_-_Max_Verstappen_-_FP1.jpg", "Max Verstappen, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("White Bull", "87/2025_Japan_GP_-_Red_Bull_-_Max_Verstappen_-_Race.jpg", "Max Verstappen, 2025 Japanese Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2025/ferrari": [
    photo("", "54/2025_Singapore_GP_-_Ferrari_-_Charles_Leclerc_-_FP2.jpg", "Charles Leclerc, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Niki Lauda", "d6/Charles_Leclerc_2025_Italian_Grand_Prix_qualifying.jpg", "Charles Leclerc, 2025 Italian Grand Prix", "Eustace Bagge", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  ],
  "2025/williams": [
    photo("", "4e/2025_Singapore_GP_-_Williams_-_Carlos_Sainz_-_FP2.jpg", "Carlos Sainz, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Rovo black", "2d/Las_Vegas_Grand_Prix_(54942077386).jpg", "Carlos Sainz, 2025 Las Vegas Grand Prix", "US Department of Homeland Security", "Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"),
  ],
  "2025/racing-bulls": [
    photo("", "b2/2025_Singapore_GP_-_Racing_Bulls_-_Isack_Hadjar_-_FP2.jpg", "Isack Hadjar, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Holo card", "1b/Las_Vegas_Grand_Prix_(54942281918).jpg", "Liam Lawson, 2025 Las Vegas Grand Prix", "US Department of Homeland Security", "Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"),
  ],
  "2025/aston-martin": [
    photo("", "b0/2025_Singapore_GP_-_Aston_Martin_-_Fernando_Alonso_-_FP1.jpg", "Fernando Alonso, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2025/haas": [
    photo("", "d8/2025_Singapore_GP_-_Haas_-_Oliver_Bearman_-_FP1.jpg", "Oliver Bearman, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Sakura", "ac/2025_Japan_GP_-_Haas_-_Oliver_Bearman_-_FP2.jpg", "Oliver Bearman, 2025 Japanese Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  ],
  "2025/sauber": [
    photo("", "9e/2025_Japan_GP_-_Sauber_-_Nico_Hulkenberg_-_FP1.jpg", "Nico Hülkenberg, 2025 Japanese Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("Las Vegas special", "e1/Las_Vegas_Grand_Prix_(54942338669).jpg", "Nico Hülkenberg, 2025 Las Vegas Grand Prix", "US Department of Homeland Security", "Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"),
  ],
  "2025/alpine": [
    photo("", "6c/2025_Singapore_GP_-_Alpine_-_Franco_Colapinto_-_FP2.jpg", "Franco Colapinto, 2025 Singapore Grand Prix", "Liauzh", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
    photo("More pink", "6f/Las_Vegas_Grand_Prix_(54942281143).jpg", "Pierre Gasly, 2025 Las Vegas Grand Prix", "US Department of Homeland Security", "Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"),
  ],
};

/** The photo of a car in a special livery, or in its everyday look when none is given. */
export const photoFor = (car, special = null) => PHOTOS[`${car.season}/${car.id}`]?.find((p) => p.livery === (special?.title || "")) || null;

/** Commons only serves set widths: 250, 330, 500, 960, 1280 or 1920. */
export function photoUrl(photo, width) {
  const name = encodeURIComponent(photo.file.slice(3));
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${photo.file[0]}/${photo.file.slice(0, 2)}/${name}/${width}px-${name}`;
}
