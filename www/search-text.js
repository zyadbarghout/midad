export function normalizeSearch(text){
  return String(text).normalize('NFKD').replace(/\p{M}/gu,'').replace(/ـ/g,'').replace(/[ىی]/g,'ي').replace(/ک/g,'ك').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
