// Woordenschatpakketten ("Meu Vocabulário"). Een pakket bevat 1.000 unieke items.
// Items zijn stabiel geïdentificeerd: voortgang verwijst altijd naar `id`,
// nooit naar positie, zodat nieuwe pakketten of herordening niets overschrijven.

export type VocabCefr = "A0" | "A1" | "A2";
export type VocabPos =
  | "nm" | "nf" | "nmf" // zelfstandig naamwoord (mannelijk/vrouwelijk/beide)
  | "v" | "adj" | "adv" | "prep" | "conj" | "pron" | "num" | "interj" | "exp";

/** Vervoeging: [eu, você/ele/ela/a gente, nós, vocês/eles/elas] */
export type VerbForms4 = [string, string, string, string];

export interface VocabItem {
  id: string; // "w-0001" (bestaand) of "v1-0301" (nieuw)
  pt: string; // Braziliaanse schrijfwijze
  nl: string; // Nederlandse betekenis
  theme: string; // thema-id uit VOCAB_THEMES
  pos: VocabPos;
  cefr: VocabCefr;
  exPt: string; // voorbeeldzin (Braziliaans Portugees)
  exNl: string; // vertaling voorbeeldzin
  plural?: string;
  feminine?: string; // vrouwelijke vorm (bij personen/bijvoeglijke nw.)
  prep?: string; // vaste voorzetselcombinatie, bv. "de" bij gostar
  reflexive?: boolean;
  conj?: { pres: VerbForms4; pret: VerbForms4 };
  /** Oude id's die in dit item zijn opgegaan (voor migratie van voortgang). */
  aliases?: string[];
}

export interface VocabTheme {
  id: string;
  nameNl: string;
  namePt: string;
  icon: string;
  quota: number;
}

export interface VocabPack {
  id: string; // "pack1"
  nameNl: string;
  namePt: string;
  order: number;
}
