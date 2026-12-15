import { faqs } from "./site.mjs";
import { SIZES } from "./keychain-config.mjs";
import { PENCIL_SIZES } from "./pastelkovnik-config.mjs";
export const brandDescription =
  "Personalizované výrobky z 3D tisku, klíčenky se jménem a zakázková výroba. Duhové lapače slunce, polepy a ručně vyráběné sójové svíčky.";
export const candleFaqs = faqs.slice(0, 6);
export const homeFaqs = [
  {
    question: "Jak objednám klíčenku se jménem?",
    answer:
      "V konfigurátoru vyberete jméno, písmo, velikost a dvě barvy. Náhled se upraví podle vašeho zadání a hotovou konfiguraci můžete vložit do košíku.",
  },
  {
    question: "Co mohu vybrat u pastelkovníku?",
    answer:
      "Tři přihrádky za 349 Kč nebo čtyři za 399 Kč. Zvolíte vlastní jméno, barvu těla a nápisu z dostupných filamentů. Písmo je Pacifico. Výroba je na přání a finální návrh zašlu ke schválení.",
  },
  {
    question: "Mohu si nechat vytisknout vlastní návrh?",
    answer:
      "Ano, vyplňte poptávku 3D tisku a popište, co potřebujete. Cena a termín závisí na materiálu, rozměrech, náročnosti modelu a aktuální vytíženosti. Domluvíme se před zahájením výroby.",
  },
  ...faqs.slice(6, 8),
  {
    question: "Co dalšího nabízíte?",
    answer:
      "Duhové lapače slunce na okno a ručně vyráběné sójové svíčky. Připravuji také polepy, potisky a samolepky.",
  },
];

// Shared product facts for the server-rendered FAQs, metadata and llms.txt.
// Prices are taken from the same configuration as checkout, never duplicated.
const keychainOptions = Object.entries(SIZES).map(([size, price]) => ({
  name: `${size} mm`,
  price,
}));
const pencilOptions = Object.values(PENCIL_SIZES).map(({ label, price }) => ({
  name: label,
  price,
}));
const priceText = (options) =>
  options.map(({ name, price }) => `${name} – ${price} Kč`).join("; ");
const timing = {
  question: "Kdy bude výrobek hotový?",
  answer:
    "Výrobek vyrábím na přání. Finální návrh zašlu ke schválení a termín upřesním podle dostupnosti barev a aktuální vytíženosti. Pokud máte pevný termín, napište mi před objednáním.",
};
export const personalizedProducts = {
  keychain: {
    name: "Klíčenka se jménem na přání",
    category: "Personalizované klíčenky",
    description: `Dvoubarevná 3D tištěná klíčenka s vlastním jménem, výběrem písma a umístění očka. ${priceText(keychainOptions)}. Kroužek je v ceně.`,
    options: keychainOptions,
    faqs: [
      {
        question: "Kolik stojí klíčenka se jménem?",
        answer: `${priceText(keychainOptions)}. Kovový kroužek je v ceně; doprava se počítá samostatně.`,
      },
      {
        question: "Co si mohu vybrat?",
        answer:
          "Jméno nebo krátký text do 16 znaků, písmo z aktuální nabídky, dvě odlišné dostupné barvy, maximální délku a očko vlevo nebo nahoře. Delší jména potřebují větší klíčenku.",
      },
      {
        question: "Jak velká bude klíčenka?",
        answer:
          "Zvolíte maximální délku 70, 95 nebo 120 mm. Tloušťka je 5 mm. Přesná šířka a výška závisí na jménu a písmu; zobrazí se v náhledu.",
      },
      timing,
      {
        question: "Jak o klíčenku pečovat?",
        answer:
          "Chraňte ji před vysokou teplotou, silným ohýbáním a nárazy. Čistěte ji měkkým vlhkým hadříkem. Klíčenka slouží jako doplněk, nikoli hračka pro malé děti.",
      },
    ],
  },
  pencil: {
    name: "Pastelkovník se jménem na přání",
    category: "Personalizované organizéry na psací stůl",
    material: "PLA",
    description: `3D tištěný pastelkovník z PLA s vlastním jménem v písmu Pacifico a dvěma barvami. ${priceText(pencilOptions)}. Pastelky nejsou součástí.`,
    options: pencilOptions,
    faqs: [
      {
        question: "Kolik stojí pastelkovník se jménem?",
        answer: `${priceText(pencilOptions)}. Jméno a výběr dvou barev jsou v ceně. Pastelky nejsou součástí; doprava se počítá samostatně.`,
      },
      {
        question: "Jaké má pastelkovník rozměry?",
        answer:
          "Tělo se třemi přihrádkami měří 18 × 6,6 × 6,8 cm, se čtyřmi 20,5 × 6,6 × 6,8 cm. Rozměry jsou bez přesahu jména.",
      },
      {
        question: "Z čeho se vyrábí a co lze změnit?",
        answer:
          "Pastelkovník tisknu z PLA. Zvolíte jméno do 16 znaků, dvě odlišné dostupné barvy a počet přihrádek. Jméno má psací písmo Pacifico.",
      },
      timing,
      {
        question: "Jak pastelkovník používat a čistit?",
        answer:
          "Je určený jako organizér na psací potřeby. Položte jej na rovný povrch a chraňte před vysokou teplotou. Otírejte měkkým vlhkým hadříkem, nedávejte do myčky.",
      },
    ],
  },
};
