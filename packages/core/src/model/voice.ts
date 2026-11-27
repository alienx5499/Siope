// Words the voice features say. Hindi first: during a shutdown a voice note still reaches the worker.
import { formatTusdc } from "./money";

export function payoutVoiceText(district: string, amount: bigint): string {
  return `${district} में इंटरनेट बंद होने की पुष्टि हुई है। आपके वॉलेट में ${formatTusdc(amount)} टेस्ट यूएसडीसी भेज दिए गए हैं। ${district} shutdown confirmed, ${formatTusdc(amount)} tUSDC paid to your wallet.`;
}

export function buyTxSummary(input: { district: string; days: number; dailyCover: bigint; premium: bigint; startsAt: string }): string {
  const d = formatTusdc(input.dailyCover);
  const p = formatTusdc(input.premium);
  return `यह लेनदेन ${input.district} के लिए ${input.days} दिन का कवर खरीदेगा: इंटरनेट बंद होने पर हर दिन ${d} टेस्ट यूएसडीसी, कुल प्रीमियम ${p}। कवर ${input.startsAt} से शुरू होगा। This transaction buys ${input.days} days of cover for ${input.district}: ${d} tUSDC per shutdown day, premium ${p} tUSDC, starting ${input.startsAt}. You sign it in your wallet; the assistant never signs.`;
}
