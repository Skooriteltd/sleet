import { KIND_GROUPS, type Kind } from "./model.ts";

/** Marks the public site can talk about. Only `live` marks can be created. */
export const MARKS = [
  { id: "qr", name: "QR code", live: true, line: "The camera on the phone already opens it." },
  { id: "code128", name: "Barcode", live: false, line: "Code 128, for a tracked path on a label. Not in the studio yet." },
  { id: "datamatrix", name: "Data Matrix", live: false, line: "A compact mark for a small label. Not in the studio yet." },
] as const;

export type MarkId = (typeof MARKS)[number]["id"];

export type TypeStory = {
  kind: Kind;
  outcome: string;
  use: string;
  print: string;
};

/** One page per code type the studio can actually create. A missing kind fails the build. */
export const TYPE_STORY: Record<Kind, TypeStory> = {
  link: {
    kind: "link",
    outcome: "Send a scan to a page you can replace later.",
    use: "A poster, a pack, a magazine ad, or a shop window. The printed code stays. The page does not have to.",
    print: "Tracked by default. Change the address, pause it, or let a scheduled page take over.",
  },
  video: {
    kind: "video",
    outcome: "Put a film on the pack without locking the pack to one upload.",
    use: "A carton, a hang tag, or a retail display that should open YouTube.",
    print: "Always tracked. Swap the video after the print run.",
  },
  social: {
    kind: "social",
    outcome: "Point a scan at the profile you want people on this month.",
    use: "A flyer, a badge, or packaging that should open Facebook or X.",
    print: "Always tracked. The profile can change. The ink does not.",
  },
  place: {
    kind: "place",
    outcome: "Get someone from a poster to the door.",
    use: "A window, a billboard, or a card that should open the map for one shop.",
    print: "Tracked. The visit is recorded, then the phone continues to the map.",
  },
  smart: {
    kind: "smart",
    outcome: "Send an iPhone, an Android phone, and a laptop to different pages.",
    use: "An app install or a store listing that only makes sense on one device.",
    print: "Always tracked. The route is chosen when the code is scanned.",
  },
  offer: {
    kind: "offer",
    outcome: "Hand over a coupon you can retire without reprinting.",
    use: "A receipt, a shelf talker, a mailer, or a menu insert.",
    print: "Tracked. The phone shows the current code. Ending the offer does not need new print.",
  },
  vcard: {
    kind: "vcard",
    outcome: "Let a scan save the contact instead of typing it.",
    use: "A badge, a card, or a nameplate.",
    print: "The contact is in the ink. A new number needs a new print.",
  },
  event: {
    kind: "event",
    outcome: "Put the event on the phone’s calendar.",
    use: "An invitation, a poster, or a lanyard.",
    print: "The time and place are in the ink. A date change needs a new print.",
  },
  wifi: {
    kind: "wifi",
    outcome: "Join the guest network from the table card.",
    use: "A café, a showroom, a hotel room, or a meeting room.",
    print: "The network name and password are in the ink. A password change needs a new print.",
  },
  text: {
    kind: "text",
    outcome: "Show a short note and nothing else.",
    use: "A label or a card that should not open a website.",
    print: "The text is in the ink.",
  },
  phone: {
    kind: "phone",
    outcome: "Start a call to one number.",
    use: "A service card, a vehicle, or a poster.",
    print: "The number is in the ink.",
  },
  sms: {
    kind: "sms",
    outcome: "Open a text with the message already written.",
    use: "A poster that should start a booking or a support thread.",
    print: "The number and the draft are in the ink.",
  },
  email: {
    kind: "email",
    outcome: "Open a draft to the right address.",
    use: "A pack that should start a warranty note, or a poster that should start an enquiry.",
    print: "The address and the draft are in the ink.",
  },
  gs1: {
    kind: "gs1",
    outcome: "One code on the pack for the product page and the instructions.",
    use: "A GTIN already printed on the product. The same code can serve more than one page.",
    print: "Always tracked. You do not reprint the pack to change the page.",
  },
};

export const LIVE_GROUPS = KIND_GROUPS;

export const SECTORS = [
  {
    id: "packaging",
    name: "Packaging",
    line: "The print run is finished. The page, the film, and the coupon are not.",
    point: "The code on the carton stays. You change the product page, the video, or the offer, and you see which placement was actually scanned.",
    kinds: ["gs1", "video", "offer", "email"],
  },
  {
    id: "retail",
    name: "Retail",
    line: "The window, the shelf, and the mailer are already in the street.",
    point: "A poster opens a page you can replace. A shelf talker hands over a coupon you can retire. A window opens the map for that shop.",
    kinds: ["link", "offer", "place", "smart"],
  },
  {
    id: "hospitality",
    name: "Hospitality",
    line: "The table card and the menu do not get reprinted every week.",
    point: "A table card joins the guest network. A menu code opens this week’s page. A window card sends a guest to the door.",
    kinds: ["wifi", "link", "place", "text"],
  },
  {
    id: "events",
    name: "Events",
    line: "The badge and the invitation are printed before the programme settles.",
    point: "A scan saves the contact, puts the session on the calendar, or opens the profile you want that week.",
    kinds: ["vcard", "event", "social"],
  },
  {
    id: "service",
    name: "Service",
    line: "The vehicle, the poster, and the pack need a person, not another website.",
    point: "A scan starts the call, opens the text already written, or drafts the warranty note to the right address.",
    kinds: ["phone", "sms", "email"],
  },
] as const satisfies readonly { id: string; name: string; line: string; point: string; kinds: readonly Kind[] }[];

export type SectorId = (typeof SECTORS)[number]["id"];

export function sectorById(id: string): (typeof SECTORS)[number] | undefined {
  return SECTORS.find((sector) => sector.id === id);
}

type Stage = "poster" | "pack" | "talker" | "badge" | "card" | "devices";

export type TypeScene = {
  stage: Stage;
  sector: SectorId;
  carrier: string;
  detail: string;
  phoneTitle: string;
  phoneBody: string;
};

/** What the printed object and the phone show for each type. */
export const TYPE_SCENE: Record<Kind, TypeScene> = {
  link: {
    stage: "poster",
    sector: "retail",
    carrier: "Window poster",
    detail: "Spring edit",
    phoneTitle: "This week’s page",
    phoneBody: "The address changed Tuesday. The poster did not.",
  },
  video: {
    stage: "pack",
    sector: "packaging",
    carrier: "Carton face",
    detail: "How it’s made",
    phoneTitle: "The current film",
    phoneBody: "A new cut replaced the launch film. The carton is unchanged.",
  },
  social: {
    stage: "poster",
    sector: "events",
    carrier: "Show flyer",
    detail: "Follow the stand",
    phoneTitle: "This month’s profile",
    phoneBody: "The flyer still opens Facebook or X. The profile is the one you set today.",
  },
  place: {
    stage: "poster",
    sector: "retail",
    carrier: "Shop window",
    detail: "Ikeja",
    phoneTitle: "Directions",
    phoneBody: "The visit is recorded, then the phone opens the map.",
  },
  smart: {
    stage: "devices",
    sector: "retail",
    carrier: "Install card",
    detail: "Get the app",
    phoneTitle: "The matching store",
    phoneBody: "An iPhone, an Android phone, and a laptop each leave for a different page.",
  },
  offer: {
    stage: "talker",
    sector: "retail",
    carrier: "Shelf talker",
    detail: "Weekend 20%",
    phoneTitle: "SLEET-20",
    phoneBody: "End the code in the studio. The talker stays on the shelf.",
  },
  vcard: {
    stage: "badge",
    sector: "events",
    carrier: "Badge",
    detail: "Ada Okonkwo",
    phoneTitle: "Contact saved",
    phoneBody: "Name, company, and phone. Nothing to type.",
  },
  event: {
    stage: "card",
    sector: "events",
    carrier: "Invitation",
    detail: "Thursday 18:00",
    phoneTitle: "On the calendar",
    phoneBody: "Title, place, start, and end. The date is in the ink.",
  },
  wifi: {
    stage: "card",
    sector: "hospitality",
    carrier: "Table card",
    detail: "Guest",
    phoneTitle: "Joined Guest",
    phoneBody: "The password is in the ink. A new password needs a new card.",
  },
  text: {
    stage: "card",
    sector: "hospitality",
    carrier: "Room card",
    detail: "Late checkout",
    phoneTitle: "The note",
    phoneBody: "Ask at the desk before 11. No page opens.",
  },
  phone: {
    stage: "card",
    sector: "service",
    carrier: "Service card",
    detail: "Roadside",
    phoneTitle: "Calling",
    phoneBody: "The number is in the ink. Scanning starts the call.",
  },
  sms: {
    stage: "poster",
    sector: "service",
    carrier: "Booking poster",
    detail: "Text to hold",
    phoneTitle: "Draft ready",
    phoneBody: "TABLE FOR 2 is already typed. The guest only sends it.",
  },
  email: {
    stage: "pack",
    sector: "packaging",
    carrier: "Pack flap",
    detail: "Warranty",
    phoneTitle: "Draft to support",
    phoneBody: "The address and the subject are in the ink.",
  },
  gs1: {
    stage: "pack",
    sector: "packaging",
    carrier: "Retail pack",
    detail: "GTIN on the face",
    phoneTitle: "Product page",
    phoneBody: "Instructions can replace the page later. The pack is not reprinted.",
  },
};

export function storyFor(kind: Kind): TypeStory {
  return TYPE_STORY[kind];
}
