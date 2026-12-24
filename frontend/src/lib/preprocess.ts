// İngilizce tweet'ler için ön işleme. Backend'deki Python ön işlemesiyle aynı kuralları
// izlemesi hedeflenir; arayüzde "Metinde bulunanlar" alanı ve demo modeli bunu kullanır.
import type { TextFeatures } from './types';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };
const ENTITY_RE = /&(amp|lt|gt|quot|apos|#39);/g;

export const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;
export const MENTION_RE = /(^|[^\w])@(\w{1,15})/g;
export const HASHTAG_RE = /(^|[^\w&])#(\w+)/g;
export const EMOJI_RE = /\p{Extended_Pictographic}/gu;
// :) :-) :D ;) :P <3 :( :'( :/ :| =)
export const EMOTICON_RE = /(^|\s)(<3|[:;=][-']?[)(DPp\/|\]\[])(?=\s|$|[.,!?])/g;
const ELONGATED_WORD_RE = /\b[a-z]*([a-z])\1{2,}[a-z]*\b/gi;

export const POSITIVE_EMOTICONS = new Set([':)', ':-)', ':D', ':-D', ';)', ';-)', ':P', ':p', ':-P', '<3', ':]', '=)', '=D']);

export function decodeEntities(text: string): string {
  return text.replace(ENTITY_RE, (m) => ENTITIES[m] ?? m);
}

export function squeeze(word: string, keep = 2): string {
  const re = /([a-z])\1{2,}/gi;
  return word.replace(re, (_, ch: string) => ch.repeat(keep));
}

export function extractFeatures(raw: string): TextFeatures {
  const text = decodeEntities(raw);
  const withoutUrls = text.replace(URL_RE, ' ');
  const emoticons = [...withoutUrls.matchAll(EMOTICON_RE)].map((m) => m[2]);
  const elongations = [...withoutUrls.matchAll(ELONGATED_WORD_RE)].map((m) => ({ from: m[0], to: squeeze(m[0]) }));
  return {
    urls: (text.match(URL_RE) || []).length,
    mentions: [...text.matchAll(MENTION_RE)].length,
    hashtags: [...text.matchAll(HASHTAG_RE)].map((m) => m[2]),
    emojis: (text.match(EMOJI_RE) || []).length,
    emoticons,
    exclamations: (text.match(/!/g) || []).length,
    elongations,
    htmlEntities: (raw.match(ENTITY_RE) || []).length,
  };
}

// Modele verilecek normalleştirilmiş metin.
export function normalize(raw: string): string {
  // Tweet'lerde ve telefon klavyelerinde kesme işareti farklı yazılabilir: can`t, can’t
  let t = decodeEntities(raw).replace(/[`´‘’]/g, "'");
  t = t.replace(URL_RE, ' <url> ');
  t = t.replace(MENTION_RE, '$1 <user> ');
  t = t.replace(HASHTAG_RE, '$1$2');
  t = t.replace(EMOTICON_RE, (_, pre: string, emo: string) => `${pre} ${POSITIVE_EMOTICONS.has(emo) ? '<smile>' : '<sad>'} `);
  t = t.replace(EMOJI_RE, ' <emoji> ');
  t = squeeze(t);
  return t.toLowerCase().replace(/\s+/g, ' ').trim();
}
