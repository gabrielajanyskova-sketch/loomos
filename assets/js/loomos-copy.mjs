import { faqs } from "./site.mjs";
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
