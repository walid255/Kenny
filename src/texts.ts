/**
 * Every short text on the public site that is not a page body, FAQ, guide or address.
 * The values here are the originals. Anything changed under "Site text" in the admin panel is stored
 * in the settings table as "t.<key>" and wins over the original.
 *
 * kind "list": one item on each line, with parts separated by "|".
 */
type Def = { label: string; value: string; kind?: "long" | "list"; hint?: string };
type Group = { title: string; about: string; items: Record<string, Def> };
const LINK_HINT = "One link on each line, written as: Words | address. For example: FAQ | /faq";

const GROUPS = {
  brand: {
    title: "Name, logo words and menu", about: "Shown at the top of every page, in the app and in search results.",
    items: {
      "brand.name": { label: "Site name", value: "BK Investment" },
      "brand.tagline": { label: "Words under the name", value: "Insurance and currency exchange" },
      "brand.description": { label: "One-sentence description", value: "Motor vehicle insurance and currency exchange in Kigamboni, Dar es Salaam.", kind: "long", hint: "Used when the site is installed as an app." },
      "menu.links": { label: "Top menu", kind: "list", hint: LINK_HINT, value: "Home | /\nAbout us | /about-us\nServices | /services\nAdvice | /advice\nFAQ | /faq\nContacts | /contacts" },
      "menu.button": { label: "Top button", value: "Get a quote | /contacts?topic=insurance", hint: "Written as: Words | address" },
      "tabs.home": { label: "Phone bar: home", value: "Home" }, "tabs.rates": { label: "Phone bar: rates", value: "Rates" }, "tabs.insure": { label: "Phone bar: insurance", value: "Insure" },
      "tabs.help": { label: "Help button", value: "Help" }, "tabs.contact": { label: "Contact button", value: "Contact" },
    },
  },
  home: {
    title: "Home page", about: "The main heading and introduction are under Pages, Home.",
    items: {
      "home.primary": { label: "First button", value: "Insure a vehicle | /contacts?topic=insurance", hint: "Written as: Words | address" },
      "home.secondary": { label: "Second button", value: "See today's rates | /services/currency-exchange", hint: "Written as: Words | address" },
      "home.tab_money": { label: "Tool tab: money", value: "Change money" }, "home.tab_vehicle": { label: "Tool tab: vehicle", value: "Insure a vehicle" },
      "home.vehicle_intro": { label: "Vehicle tool text", value: "Give us the plate number and we will work out a quote.", kind: "long" },
      "home.vehicle_button": { label: "Vehicle tool button", value: "Ask for a quote" },
      "home.vehicle_link": { label: "Vehicle tool link", value: "Compare the kinds of cover | /services/motor-insurance", hint: "Written as: Words | address" },
      "home.business_title": { label: "Services heading", value: "Three counters, one owner" },
      "home.ins_title": { label: "Insurance block: name", value: "Kenny Lian Insurance" },
      "home.ins_text": { label: "Insurance block: text", value: "Third party, third party with fire and theft, or comprehensive. We explain what each one pays for, prepare the papers, and help you when you claim.", kind: "long" },
      "home.ins_links": { label: "Insurance block: links", kind: "list", hint: LINK_HINT, value: "Compare the kinds of cover | /services/motor-insurance\nWhat to do after an accident | /advice/after-a-road-accident\nCheck that a policy is real | /advice/check-motor-insurance-is-real" },
      "home.exc_title": { label: "Exchange block: name", value: "ZENA and GAMBINO Bureau de Change" },
      "home.exc_link": { label: "Exchange block: link", value: "All currencies | /services/currency-exchange", hint: "Written as: Words | address" },
      "home.places_title": { label: "Addresses heading", value: "Two addresses in Kigamboni" },
      "home.advice_title": { label: "Advice heading", value: "Worth reading before you need it" },
      "home.advice_link": { label: "Advice link", value: "All advice | /advice", hint: "Written as: Words | address" },
    },
  },
  services: {
    title: "Services pages", about: "Main text for each service is under Pages.",
    items: {
      "services.exc_title": { label: "Exchange heading", value: "Currency exchange" },
      "services.exc_text": { label: "Exchange text", kind: "long", value: "ZENA at SIDO and GAMBINO at Kisiwani buy and sell foreign money. Use the Bank of Tanzania rates to see where the market is, then ask the counter for today's price." },
      "services.exc_button": { label: "Exchange button", value: "All rates and what to bring" },
      "services.ins_title": { label: "Insurance heading", value: "Motor vehicle insurance" },
      "services.ins_text": { label: "Insurance text", kind: "long", value: "Kenny Lian Insurance at SIDO arranges cover for private and commercial vehicles, and helps you with the paperwork when you claim." },
      "services.ins_links": { label: "Insurance links", kind: "list", hint: LINK_HINT, value: "Compare third party and comprehensive cover | /services/motor-insurance#compare-cover\nAsk for a quote | /contacts?topic=insurance\nWhat to do after an accident | /advice/after-a-road-accident" },
      "motor.button": { label: "Motor insurance page: button", value: "Ask for a quote" },
      "motor.table_title": { label: "Cover table: heading", value: "What each kind of cover pays for" },
      "motor.table": { label: "Cover table", kind: "list", hint: "The first line names the three kinds of cover. Each line after it is: What happens | answer | answer | answer", value: "Third party | Fire and theft | Comprehensive\nInjury or death of other people | Yes | Yes | Yes\nDamage to other people's property | Usually | Usually | Usually\nYour own vehicle: fire and theft | No | Yes | Yes\nYour own vehicle: accident damage | No | No | Yes" },
      "motor.table_note": { label: "Cover table: note", kind: "long", value: "A general guide. Fire and theft cover includes third party. Limits, exclusions and the part you pay yourself are set out in the policy, so read it or ask us to go through it with you." },
      "motor.faq_title": { label: "Motor insurance page: questions heading", value: "Insurance questions" },
      "exchange.places_title": { label: "Exchange page: addresses heading", value: "Where to change money" },
    },
  },
  rates: {
    title: "Rates and converter", about: "The figures come from the Bank of Tanzania and cannot be typed in here. Your own prices are under Counter rates.",
    items: {
      "rates.main": { label: "Currencies on the home and services pages", value: "USD, EUR, GBP, KES, AED, CNY", hint: "Currency codes separated by commas." },
      "rates.title": { label: "Table heading", value: "Bank of Tanzania rates" },
      "rates.note": { label: "Table note", value: "Dated {date}. Shillings for one unit of each currency.", hint: "{date} becomes the Bank's date." },
      "rates.currency": { label: "Column: currency", value: "Currency" }, "rates.buying": { label: "Column: buying", value: "Buying" }, "rates.selling": { label: "Column: selling", value: "Selling" }, "rates.mean": { label: "Column: mean", value: "Mean" },
      "rates.we_buy": { label: "Column: your buying rate", value: "We buy today" }, "rates.we_sell": { label: "Column: your selling rate", value: "We sell today" }, "rates.ask": { label: "When you have no rate for a currency", value: "Ask us" },
      "rates.empty": { label: "When no rates can be shown", kind: "long", value: "The rates could not be read from the Bank of Tanzania just now. See the Bank's own site, or ask at the counter." },
      "rates.source": { label: "Link to the Bank", value: "See the source" },
      "conv.title": { label: "Converter heading", value: "Work out an amount" },
      "conv.foreign": { label: "Converter: bringing foreign money", value: "I have foreign money" }, "conv.shillings": { label: "Converter: bringing shillings", value: "I have shillings" },
      "conv.amount": { label: "Converter: amount", value: "Amount you have" }, "conv.currency": { label: "Converter: currency", value: "Foreign currency" },
      "conv.about": { label: "Answer, middle words", hint: "As in: 100 USD is about 270,000 shillings", value: "is about" }, "conv.word": { label: "Answer, name of our money", value: "shillings" }, "conv.empty": { label: "When the amount is not a number", value: "Type an amount in numbers." },
      "conv.note": { label: "Converter note", kind: "long", value: "An estimate at the Bank of Tanzania rate. The counter sets the final rate." },
    },
  },
  places: {
    title: "Sketch maps", about: "Names, directions and hours are under Addresses. A photo added there replaces the sketch.",
    items: {
      "place.call": { label: "Phone link", hint: "The number follows.", value: "Call" }, "place.map": { label: "Map link", value: "Open in maps" }, "place.copy": { label: "Copy button", value: "Copy address" },
      "map.caption": { label: "Words under each sketch", value: "A sketch to help you find the door. It is not to scale." },
      "map.sido_area": { label: "First sketch: area", value: "SIDO" }, "map.sido_near": { label: "First sketch: landmark", value: "GSM car yard (depot)" },
      "map.sido_a": { label: "First sketch: left counter", value: "Kenny Lian | Insurance", hint: "Written as: Name | second line" }, "map.sido_b": { label: "First sketch: right counter", value: "ZENA | Bureau de Change", hint: "Written as: Name | second line" },
      "map.kisiwani_area": { label: "Second sketch: area", value: "Kisiwani industrial area" }, "map.kisiwani_near": { label: "Second sketch: landmark", value: "Mkwabi supermarket" },
      "map.kisiwani_a": { label: "Second sketch: counter", value: "GAMBINO | Bureau de Change", hint: "Written as: Name | second line" },
    },
  },
  contact: {
    title: "Contact form", about: "Phone, WhatsApp and email are under Settings.",
    items: {
      "contact.title": { label: "Form heading", value: "Send a message" }, "contact.places_title": { label: "Directions heading", value: "Directions" },
      "contact.topic": { label: "Question: subject", value: "What is it about?" },
      "contact.topic_insurance": { label: "Subject 1", value: "Insure or renew a vehicle" }, "contact.topic_claim": { label: "Subject 2", value: "Help after an accident" }, "contact.topic_exchange": { label: "Subject 3", value: "Changing money" }, "contact.topic_other": { label: "Subject 4", value: "Something else" },
      "contact.name": { label: "Question: name", value: "Your name" }, "contact.phone": { label: "Question: phone", value: "Phone number" }, "contact.email": { label: "Question: email", value: "Email" }, "contact.either": { label: "Note under phone and email", value: "Give a phone number, an email, or both." },
      "contact.plate": { label: "Question: plate", value: "Plate number, if this is about a vehicle" }, "contact.plate_hint": { label: "Plate example", value: "For example T 123 ABC" }, "contact.message": { label: "Question: message", value: "Message" },
      "contact.privacy": { label: "Privacy note", kind: "long", value: "We use what you write only to answer you. Do not send ID copies or card numbers." }, "contact.button": { label: "Button", value: "Send message" },
      "contact.sent_title": { label: "After sending: heading", value: "Your message has been sent" }, "contact.sent_text": { label: "After sending: text", kind: "long", value: "We will reply using the phone number or email you gave. Sending a message does not start any insurance cover." },
    },
  },
  faq: {
    title: "FAQ and advice", about: "Questions and guides have their own sections in this panel.",
    items: {
      "faq.insurance": { label: "FAQ group 1", value: "Motor insurance" }, "faq.exchange": { label: "FAQ group 2", value: "Changing money" }, "faq.visit": { label: "FAQ group 3", value: "Visiting us" },
      "faq.more": { label: "Line under the questions", value: "Something else? Send us your question. | /contacts", hint: "Written as: Words | address" }, "faq.open": { label: "Button: open all", value: "Open all answers" }, "faq.close": { label: "Button: close all", value: "Close all answers" },
      "faq.all": { label: "Link to all questions", value: "All questions" },
      "advice.share": { label: "Share heading", value: "Share this guide" }, "advice.more": { label: "More guides heading", value: "More advice" }, "advice.empty": { label: "When there are no guides", value: "No guides have been published yet." },
    },
  },
  help: {
    title: "Help, search, cookie notice and app", about: "Small windows and notices.",
    items: {
      "help.title": { label: "Help window heading", value: "What do you need help with?" }, "help.contact_title": { label: "Contact window heading", value: "Contact us" }, "help.form": { label: "Link to the contact form", value: "Send a message here" },
      "search.label": { label: "Search box", value: "What are you looking for?" }, "search.title": { label: "Search page heading", value: "Search" }, "search.button": { label: "Search button", value: "Search" },
      "search.none": { label: "When nothing is found", value: "Nothing matches. Try one word, such as theft or dollar." },
      "cookie.text": { label: "Cookie notice", kind: "long", value: "May we remember which link or advert brought you here? Nothing else is tracked." }, "cookie.yes": { label: "Cookie notice: yes", value: "Allow" }, "cookie.change": { label: "Link that opens the notice again", value: "Cookie choice" }, "cookie.no": { label: "Cookie notice: no", value: "No thanks" },
      "app.install": { label: "Install button", value: "Install the app" }, "app.ios": { label: "How to install on iPhone", kind: "long", value: "On iPhone: press Share in Safari, then Add to Home Screen." },
      "app.offline": { label: "Notice when offline", kind: "long", value: "You are offline. Pages and rates are from your last visit." },
      "offline.title": { label: "Offline page heading", value: "You are offline" }, "offline.text": { label: "Offline page text", kind: "long", value: "This page has not been saved on your device. Pages you have already opened still work." },
      "lost.title": { label: "404 page heading", value: "There is no page at this address" }, "lost.text": { label: "404 page text", kind: "long", value: "The link may be old or mistyped. Search for what you need, or pick one of these." },
      "lost.links": { label: "404 page links", kind: "list", hint: LINK_HINT, value: "Today's exchange rates | /services/currency-exchange\nMotor insurance | /services/motor-insurance\nContacts and directions | /contacts\nHome page | /" },
    },
  },
  footer: {
    title: "Footer and newsletter", about: "The bottom of every page.",
    items: {
      "news.title": { label: "Newsletter heading", value: "Get our newsletter by email" }, "news.text": { label: "Newsletter text", kind: "long", value: "Advice on motor insurance and changing money, and news from the three counters. Unsubscribe at any time." }, "news.label": { label: "Newsletter box", value: "Email address" }, "news.button": { label: "Newsletter button", value: "Subscribe" },
      "news.done_title": { label: "After signing up: heading", value: "You are on the list" }, "news.done_text": { label: "After signing up: text", kind: "long", value: "We will send the newsletter to the address you gave. Every issue has an unsubscribe link." },
      "footer.one_title": { label: "First column heading", value: "Services" }, "footer.one": { label: "First column links", kind: "list", hint: LINK_HINT, value: "Motor insurance | /services/motor-insurance\nCurrency exchange | /services/currency-exchange\nToday's rates | /services/currency-exchange#rates\nAsk for a quote | /contacts?topic=insurance" },
      "footer.two_title": { label: "Second column heading", value: "This site" }, "footer.two": { label: "Second column links", kind: "list", hint: LINK_HINT, value: "About us | /about-us\nAdvice | /advice\nFAQ | /faq\nContacts | /contacts\nSearch | /search" },
      "footer.three_title": { label: "Third column heading", value: "Legal" }, "footer.three": { label: "Third column links", kind: "list", hint: LINK_HINT, value: "Privacy policy | /privacy-policy\nTerms of service | /terms-of-service" },
      "footer.end": { label: "Last line", kind: "long", hint: "{year} becomes the current year.", value: "© {year} BK Investment. Kenny Lian Insurance, ZENA Bureau de Change and GAMBINO Bureau de Change, Kigamboni, Dar es Salaam." },
    },
  },
} as const satisfies Record<string, Group>;

type Keys<G> = G extends { items: infer I } ? keyof I : never;
export type TextKey = { [K in keyof typeof GROUPS]: Keys<(typeof GROUPS)[K]> }[keyof typeof GROUPS] & string;
export const TEXT_GROUPS: Record<string, Group> = GROUPS;
const ORIGINAL: Record<string, string> = Object.fromEntries(Object.values(TEXT_GROUPS).flatMap((g) => Object.entries(g.items).map(([k, d]) => [k, d.value])));

/** Links typed by an editor: pages of this site, web addresses, phone and email. Anything else is left out. */
const okHref = (h: string) => /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(h);

export type Texts = {
  (key: TextKey, fill?: Record<string, string | number>): string;
  rows(key: TextKey): string[][];
  links(key: TextKey): { label: string; href: string }[];
};

export function makeTexts(settings: Record<string, string>): Texts {
  const get = (key: string) => settings[`t.${key}`] ?? ORIGINAL[key] ?? "";
  const t = ((key, fill) => get(key).replace(/\{(\w+)\}/g, (all, k) => String(fill?.[k] ?? all))) as Texts;
  t.rows = (key) => get(key).split("\n").map((l) => l.split("|").map((p) => p.trim())).filter((r) => r[0]);
  t.links = (key) => t.rows(key).filter((r) => r[1] && okHref(r[1])).map(([label, href]) => ({ label, href }));
  return t;
}
export const linkProblem = (def: Def, value: string) => {
  const linky = def.hint?.includes("address");
  if (!linky || !value) return null;
  const bad = value.split("\n").filter((l) => l.trim()).find((l) => { const p = l.split("|").map((x) => x.trim()); return p.length !== 2 || !p[0] || !okHref(p[1]); });
  return bad ? `"${def.label}" has a line that is not a link: ${bad.trim()}. Write it as: Words | /address` : null;
};
