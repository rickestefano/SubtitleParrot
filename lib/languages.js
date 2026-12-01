// code, English name, native name
export const LANGS = [
  ['en','English','English'],['es','Spanish','Español'],['pt','Portuguese (Brazil)','Português (Brasil)'],['pt-PT','Portuguese (Portugal)','Português (Portugal)'],['fr','French','Français'],['de','German','Deutsch'],
  ['it','Italian','Italiano'],['nl','Dutch','Nederlands'],['pl','Polish','Polski'],['ru','Russian','Русский'],['uk','Ukrainian','Українська'],
  ['tr','Turkish','Türkçe'],['ar','Arabic','العربية'],['he','Hebrew','עברית'],['fa','Persian','فارسی'],['hi','Hindi','हिन्दी'],
  ['bn','Bengali','বাংলা'],['ur','Urdu','اردو'],['ta','Tamil','தமிழ்'],['te','Telugu','తెలుగు'],['mr','Marathi','मराठी'],
  ['id','Indonesian','Bahasa Indonesia'],['ms','Malay','Bahasa Melayu'],['fil','Filipino','Filipino'],['vi','Vietnamese','Tiếng Việt'],['th','Thai','ไทย'],
  ['zh','Chinese (Simplified)','简体中文'],['zh-TW','Chinese (Traditional)','繁體中文'],['ja','Japanese','日本語'],['ko','Korean','한국어'],
  ['sv','Swedish','Svenska'],['no','Norwegian','Norsk'],['da','Danish','Dansk'],['fi','Finnish','Suomi'],['el','Greek','Ελληνικά'],
  ['cs','Czech','Čeština'],['ro','Romanian','Română'],['hu','Hungarian','Magyar'],['bg','Bulgarian','Български'],['sw','Swahili','Kiswahili'],['am','Amharic','አማርኛ'],
];
export const byCode = Object.fromEntries(LANGS.map((l) => [l[0], l]));
