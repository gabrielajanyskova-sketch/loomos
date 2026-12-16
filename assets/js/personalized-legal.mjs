import { KEYCHAIN_ID } from "./keychain-config.mjs";
import { PENCIL_ID } from "./pastelkovnik-config.mjs";

export const isPersonalized = (id) => id === KEYCHAIN_ID || id === PENCIL_ID;
export const personalizedTiming =
  "Výroba do 5 pracovních dnů od připsání platby a schválení finálního návrhu. Přeprava navíc, obvykle 1–3 pracovní dny.";
export const personalizedWithdrawal =
  "Výrobek s vlastním jménem nebo textem je personalizovaný; zákonné odstoupení do 14 dnů bez udání důvodu se na něj nevztahuje. Právo reklamovat vady zůstává.";
