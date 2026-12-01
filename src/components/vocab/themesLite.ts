export interface ThemeLite { id: string; nameNl: string; icon: string; quota: number }
// Zelfde thema's als scripts/build-vocab.mjs (zonder het hele pakket te laden).
export const VOCAB_THEMES_LITE: ThemeLite[] = [
  { id: "dagelijks", nameNl: "Dagelijks leven en basiswoorden", icon: "🌞", quota: 100 },
  { id: "familie", nameNl: "Familie en relaties", icon: "👨‍👩‍👧‍👦", quota: 60 },
  { id: "huis", nameNl: "Huis en wonen", icon: "🏠", quota: 60 },
  { id: "eten", nameNl: "Eten en drinken", icon: "🍽️", quota: 80 },
  { id: "reizen", nameNl: "Reizen en vervoer", icon: "✈️", quota: 80 },
  { id: "werk", nameNl: "Werk en studie", icon: "💼", quota: 70 },
  { id: "lichaam", nameNl: "Lichaam en gezondheid", icon: "🩺", quota: 60 },
  { id: "sport", nameNl: "Sport en vrije tijd", icon: "⚽", quota: 50 },
  { id: "emoties", nameNl: "Emoties en karakter", icon: "😊", quota: 60 },
  { id: "stad", nameNl: "Stad, winkels en diensten", icon: "🏙️", quota: 70 },
  { id: "natuur", nameNl: "Natuur en weer", icon: "🌴", quota: 40 },
  { id: "bijvoeglijk", nameNl: "Bijvoeglijke naamwoorden", icon: "✨", quota: 80 },
  { id: "werkwoorden", nameNl: "Werkwoorden", icon: "⚡", quota: 100 },
  { id: "bijwoorden", nameNl: "Bijwoorden en verbindingswoorden", icon: "🔗", quota: 50 },
  { id: "voorzetsels", nameNl: "Voorzetsels en vaste uitdrukkingen", icon: "💬", quota: 40 },
];
