export const formats = [
  "Commander",
  "Standard",
  "Modern",
  "Legacy",
  "Pauper",
  "Pioneer",
  "Brawl",
  "Custom",
];
export const id = () => crypto.randomUUID();
export const legacy = ["🦉", "🐉", "🦊", "🐺", "🐙", "🦅", "🐍", "🦇"];
export const defaultProfile = {
  name: "Invitado",
  avatar: "owl",
  format: formats[0],
  compact: false,
  username: "",
  created: Date.now(),
};
export type Profile = typeof defaultProfile;
export const blank = {
  scryfall: "",
  image: "",
  metadata: "",
  name: "",
  set: "",
  number: "",
  rarity: "",
  color: "",
  identity: "",
  mana: "",
  mv: "",
  type: "",
  text: "",
  power: "",
  toughness: "",
  lang: "en",
  condition: "NM",
  finish: "nonfoil",
  price: "",
  source: "",
  quoted: "",
  location: "",
  date: "",
  notes: "",
  added: "",
};
export type Field = keyof typeof blank;
export type Card = typeof blank & { id: string; qty: number; rev: number };
export type Deck = {
  analysis?: import("./analysis.ts").Profile;
  updatedAt?: number;
  id: string;
  name: string;
  format: string;
  commander: string;
  items: Record<string, { name: string; n: number }>;
  rev: number;
};
export type Player = {
  uid: string;
  name: string;
  avatar: string;
  deck: string;
  commander: string;
};
export type Meta = {
  name: string;
  host: string;
  format: string;
  life: number;
  size: number;
  custom: string;
  created: number;
};
export const RAD = "Radiación" as const;
export type Change = {
  counter: string;
  before: number;
  after: number;
  delta: number;
};
export type Move = {
  battlefield?: {
    id: string;
    mode: import("./scenes.ts").Mode;
    version: number;
  };
  actionId?: string;
  matchId?: string;
  playerId?: string;
  changes?: Change[];
  seq?: number;
  previous?: string;

  by: string;
  kind:
    | "group"
    | "resolveRad"
    | "combat"
    | "marker"
    | "scene"
    | "counter"
    | "turn"
    | "roll"
    | "start"
    | "reset"
    | "finish";
  seat: number;
  key: string;
  value: number;
  time: number;
  undo: string;
};
export type Lobby = { ready: boolean; votes?: Record<string, number> };
export type Room = {
  lobby?: Record<number, Lobby>;
  metadata: Meta;
  players: Player[];
  actions?: Record<string, Move>;
  presence?: Record<string, Record<string, boolean>>;
};
export type Match = { id: string; room: Room; seat: number; rev: number };
export type Row = Card | Deck | Match | (Profile & { id: string; rev: number });
export type Bucket = "collection" | "decks" | "matches" | "settings";
export const worth = (cards: Card[]) =>
  cards.reduce((v, c) => v + c.qty * (Number(c.price) || 0), 0);
export const money = (v: number) =>
  v.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
export function download(data: BlobPart, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function report(error: unknown) {
  window.dispatchEvent(new CustomEvent("notice", { detail: String(error) }));
}
export const run = (p: Promise<unknown>) => void p.catch(report);
