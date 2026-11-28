// Numbers as spoken Hindi words, so text to speech reads amounts the way people say them (1500 -> "पंद्रह सौ").
import { formatTusdc, MICRO } from "./money";

// 0 to 99 have their own words in Hindi; there is no pattern to build them from.
const UNDER_100 = (
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस " +
  "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस " +
  "चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ " +
  "साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी " +
  "अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानबे बानबे तिरानबे चौरानबे पचानबे छियानबे सत्तानबे अट्ठानबे निन्यानबे"
).split(" ");

/** A whole number in Hindi words, Indian grouping (हज़ार, लाख, करोड़). Round hundreds under 10,000 are said as hundreds: 1500 -> "पंद्रह सौ". */
export function hindiNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error(`not a whole number: ${n}`);
  if (n < 100) return UNDER_100[n];
  if (n < 10_000 && n % 100 === 0 && n % 1000 !== 0) return `${UNDER_100[n / 100]} सौ`;
  const parts: string[] = [];
  for (const [size, word] of [[10_000_000, "करोड़"], [100_000, "लाख"], [1000, "हज़ार"], [100, "सौ"]] as const) {
    if (n >= size) {
      parts.push(`${hindiNumber(Math.floor(n / size))} ${word}`);
      n %= size;
    }
  }
  if (n > 0) parts.push(UNDER_100[n]);
  return parts.join(" ");
}

/** A tUSDC amount (micro units) as Hindi words when it is whole, else the digits as written. */
export function hindiTusdc(micro: bigint): string {
  return micro % MICRO === 0n ? hindiNumber(Number(micro / MICRO)) : formatTusdc(micro);
}
