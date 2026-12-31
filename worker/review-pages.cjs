// Fill gaps after a full or partial site generation. Keep the generated Japanese
// form as the template, and never reuse a recipe's ratings, author or comments.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || '.');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const write = (p,s) => fs.writeFileSync(path.join(root,p),s);
const check = (ok,msg) => { if(!ok) throw Error(msg); };
const locales = {gb:'uk/recipes',fr:'fr/recettes',es:'es/recetas',ja:'recipes', en:'en/recipes', it:'it/ricette'};
const text = {
  gb: ['Reviews','Rate this recipe','How did it turn out?'],
  fr: ['Avis','Évaluer cette recette','Vous avez essayé cette recette ?'],
  es: ['Opiniones','Valorar esta receta','¿Cómo te ha quedado?'],
  ja: ['評価','この料理を評価する','作ったら、仕上がりを教えてください。'],
  en: ['Reviews','Rate this recipe','How did it turn out?'],
  it: ['Recensioni','Valuta la ricetta','Come ti è venuto il piatto?']
};
const labels = [
 ['ユーザーレビュー','Reader reviews','Recensioni dei lettori'],
 ['READER REVIEWS','REVIEWS','RECENSIONI'],
 ['まだレビューはありません。作ったら、最初のレビューを書いてみませんか。','No reviews yet. Be the first to rate this recipe.','Ancora nessuna recensione. Dai il primo voto a questa ricetta.'],
 ['この料理を作った感想を教えてください','How did this recipe turn out?','Come ti è venuta questa ricetta?'],
 ['作ってみた感想やアレンジなど','How it turned out or what you changed','Come è andata? Hai cambiato qualcosa?'],
 ['お名前（表示用・任意）','Display name (optional)','Nome da mostrare (facoltativo)'],
 ['コメントを送る','Submit comment','Invia il commento'],
 ['コメントを受け付けました。確認後に公開されます。','Thank you. Your comment will appear after review.','Grazie. Il commento sarà pubblicato dopo la verifica.'],
 ['書き直す','Edit comment','Modifica il commento'],
 ['コメント','Comment','Commento'],
 ['匿名','Anonymous','Anonimo']
];
const messages = [
 ['評価 ','Rating ','Voto '],
 ['送信に失敗しました。通信環境をご確認のうえ、もう一度お試しください。','Check your connection and try again.','Controlla la connessione e riprova.'],
 ['もう一度評価を選んでください。','Please select a rating again.','Seleziona di nuovo un voto.'],
 ['送信に失敗しました。しばらくしてからもう一度お試しください。','Unable to submit. Please try again later.','Invio non riuscito. Riprova più tardi.'],
 ['コメントは','Please enter at least ','Scrivi almeno '],
 ['文字以上で書いてください。',' characters.',' caratteri.'],
 ['本日は既に投稿済みです。','You already rated this recipe today.','Hai già votato questa ricetta oggi.'],
];
const translations = {
  fr: ['Avis des lecteurs','AVIS','Aucun avis pour le moment. Donnez votre avis sur cette recette.','Comment avez-vous trouvé cette recette ?','Votre résultat ou vos adaptations','Nom affiché (facultatif)','Envoyer le commentaire','Merci. Votre commentaire sera publié après vérification.','Modifier le commentaire','Commentaire','Anonyme','Note ','Vérifiez votre connexion et réessayez.','Veuillez sélectionner une nouvelle note.','Envoi impossible. Réessayez plus tard.','Veuillez saisir au moins ',' caractères.','Vous avez déjà noté cette recette aujourd’hui.'],
  es: ['Opiniones de los lectores','OPINIONES','Aún no hay opiniones. Sé la primera persona en valorar esta receta.','¿Qué te ha parecido esta receta?','Cómo te ha quedado o qué has cambiado','Nombre visible (opcional)','Enviar comentario','Gracias. Tu comentario se publicará tras la revisión.','Editar comentario','Comentario','Anónimo','Valoración ','Comprueba tu conexión e inténtalo de nuevo.','Vuelve a seleccionar una valoración.','No se pudo enviar. Inténtalo más tarde.','Escribe al menos ',' caracteres.','Ya has valorado esta receta hoy.']
};
[...labels,...messages].forEach((row,i)=>row.push(translations.fr[i],translations.es[i]));
function translate(s,lang,table) {
  if(lang==='ja') return s;
  for(const row of table) s=s.replaceAll(row[0],row[({en:1,gb:1,it:2,fr:3,es:4})[lang]]);
  return s;
}
function client(source,lang) {
  const count = lang==='fr'?[' avis',' avis']:lang==='es'?[' valoración',' valoraciones']:lang==='it'?[' voto',' voti']:[' rating',' ratings'];
  const anon=translate('匿名',lang,labels);
  const localized = source
    .replace("language: 'ja'", "language: '"+lang+"'")
    .replace('turnstileToken: token', "turnstileToken: token, locale: '"+lang+"'")
    .replace("review.authorDisplayName || '匿名'", "(!review.authorDisplayName || review.authorDisplayName === '匿名') ? '"+anon+"' : review.authorDisplayName")
    .replace("count + '件の評価</span>'", "count + (count === 1 ? '"+count[0]+"' : '"+count[1]+"') + '</span>'")
    .replaceAll("result.body.message || ", "result.code === 409 ? '本日は既に投稿済みです。' : ");
  const out=translate(translate(localized,lang,messages),lang,[labels[2]]);
  check(out.includes("locale: '"+lang+"'") && out.includes("language: '"+lang+"'") && !out.includes('result.body.message') && !out.includes('件の評価</span>'), 'Unexpected reviews.js format');
  return out;
}
function files(dir) {
  return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).filter(e=>e.isDirectory())
    .map(e=>dir+'/'+e.name+'/index.html').filter(p=>fs.existsSync(path.join(root,p)));
}
const json = (html,key) => {
  const tag='<script type="application/json" id="'+key+'">';
  const i=html.indexOf(tag);
  return i<0 ? null : JSON.parse(html.slice(i+tag.length, html.indexOf('</script>',i)));
};
const start='<section class="reviews-section" id="reviews">';
const dataTag='<script type="application/json" id="recipe-review-data">';
const template=files('recipes').find(p=>{
  const s=read(p);
  return s.includes(start)&&s.includes('id="review-quick"')&&json(s,'recipe-review-data')?.aggregate.reviewCount===0;
});
check(template,'Missing empty review template');
const sample=read(template);
const block=sample.slice(sample.indexOf(start),sample.indexOf(dataTag));
const config=json(sample,'recipe-review-data').recipe;
check(!block.includes('class="review-card"')&&config.turnstileSiteKey&&config.supabaseAnonKey&&config.getRatingUrl.endsWith('/get-recipe-rating')&&config.submitReviewUrl.endsWith('/submit-recipe-review'),'Unexpected template');
const scriptTags=sample.match(/<script src="https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit" async defer><\/script>\s*<script src="\/recipes\/reviews\.js\?v=\d+" defer><\/script>/)?.[0];
check(scriptTags,'Missing review scripts');
function insert(h,id,lang) {
  const [nav,action,lead]=text[lang];
  const data={recipe:{id,submitReviewUrl:config.submitReviewUrl,getRatingUrl:config.getRatingUrl,supabaseAnonKey:config.supabaseAnonKey,turnstileSiteKey:config.turnstileSiteKey},aggregate:{averageRating:0,reviewCount:0,ratingDistribution:{1:0,2:0,3:0,4:0,5:0}},reviews:[]};
  const section=translate(block,lang,labels)+dataTag+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>\n      </section>';
  const scripts=lang==='ja'?scriptTags:scriptTags.replace('/recipes/reviews.js','/recipes/reviews-'+lang+'.js');
  const prompt='<aside class="cooked-prompt"><p class="cooked-prompt-lead">'+lead+'</p><a class="cooked-prompt-link" href="#reviews">'+action+' <span aria-hidden="true">→</span></a></aside>';
  h=h.replace(/<nav class="recipe-jump-nav"[^>]*>[\s\S]*?<\/nav>/,m=>m.replace('</nav>','<a href="#reviews" class="recipe-jump-more">'+nav+'</a></nav>'));
  h=h.replace(/<section class="recipe-steps" id="steps">[\s\S]*?<\/section>(?=\s*<\/div>\s*<\/div>\s*<div class="recipe-share-end")/,m=>m.slice(0,-10)+prompt+'</section>');
  if(!h.includes('class="cooked-prompt"')) h=h.replace(/<section class="recipe-steps" id="steps">[\s\S]*?<\/section>/,m=>m.slice(0,-10)+prompt+'</section>');
  const i=h.lastIndexOf('</article>');
  check(i>h.indexOf('class="recipe-share-end"'),'Missing recipe article');
  return (h.slice(0,i)+section+'\n      '+h.slice(i)).replace('</body>',()=>scripts+'\n</body>');
}
// Publish only the reviewed static web editions. Retain existing recipe bodies and live rating data.
const archive=path.join(__dirname,'editions.json.br');
const editionPages=JSON.parse(require('node:zlib').brotliDecompressSync(fs.readFileSync(archive)).toString());
for(const [p,entry] of Object.entries(editionPages)){
  check(/^[a-zA-Z0-9_.\/-]+$/.test(p)&&!p.startsWith('/')&&!p.includes('..')&&!p.startsWith('worker/'),p);
  if(Array.isArray(entry)){
    const current=read(p);
    const h=current.replace(/<header class="site-header">[\s\S]*?<\/header>/,()=>entry[0])
      .replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g,'').replace('</head>',()=>entry[1]+'</head>');
    check(h.includes(entry[0])&&h.includes('id="steps"'),p+' header');
    write(p,h);
  }else{
    fs.mkdirSync(path.dirname(path.join(root,p)),{recursive:true});
    write(p,entry);
  }
}
const ids=new Set();
// Use the same satisfaction scale for existing and newly generated recipes.
const scales = {
  gb: ['How satisfied were you with this dish?','Not very','Very satisfied','Select a number to publish your rating.'],
  fr: ['Ce plat vous a plu ?','Très peu','Énormément','Sélectionnez un chiffre pour publier votre note.'],
  es: ['¿Cuánto te ha gustado el plato?','Poco','Muchísimo','Elige un número para publicar tu valoración.'],
  ja: ['この料理の満足度は？','いまひとつ','大満足','数字を押すと評価が公開されます。'],
  en: ['How satisfied were you with this dish?','Not very','Very satisfied','Select a number to publish your rating.'],
  it: ['Quanto ti è piaciuto il piatto?','Poco','Moltissimo','Scegli un numero per pubblicare il voto.']
};
const css = `
#review-quick {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));width:min(100%,15.15rem);row-gap:.4rem}
#review-quick label {display:grid;place-items:center;width:100%;font-size:1.125rem;font-weight:700;color:inherit}
#review-quick input:checked + label,#review-quick label:has(~ input:checked) {background:#8f2f24;color:white}
@media (hover:hover) {
  #review-quick:has(label:hover) label {background:#e9e0d3;color:inherit}
  #review-quick:has(label:hover) label:hover,#review-quick:has(label:hover) label:has(~ label:hover) {background:#8f2f24;color:white}
}
#review-scale-ends {grid-column:1/-1;display:flex;justify-content:space-between;font-size:.8125rem}
#review-scale-note {margin:.8rem 0 0;font-size:.8125rem}
`;
if(!fs.existsSync(path.join(root,'recipes/review-scale.css')) || read('recipes/review-scale.css')!==css) write('recipes/review-scale.css',css);
function scale(html,lang,p) {
  const [title,low,high,note]=scales[lang];
  const link='<link rel="stylesheet" href="/recipes/review-scale.css">';
  let h=html.replace(/(<h3 id="review-rating-label">)[^<]*(<\/h3>)/, '$1'+title+'$2');
  if(!h.includes(link)) h=h.replace('</head>',link+'</head>');
  if(!h.includes('id="review-scale-ends"')) {
    h=h.replace('aria-labelledby="review-rating-label"', 'aria-labelledby="review-rating-label" aria-describedby="review-scale-ends review-scale-note"')
      .replace(/(<label for="review-rating-([1-5])"[^>]*>)<\/label>/g,'$1$2</label>')
      .replace(/(for="review-rating-5"[^>]*>5<\/label>)/,'$1<span id="review-scale-ends"><span>'+low+'</span> <span>'+high+'</span></span>')
      .replace('<p class="review-form-error" id="review-quick-error"', '<p id="review-scale-note">'+note+'</p><p class="review-form-error" id="review-quick-error"');
  }
  h=h.replace(/<span id="review-scale-ends"><span>[^<]*<\/span> <span>[^<]*<\/span><\/span>/,
    ()=>'<span id="review-scale-ends"><span>'+low+'</span> <span>'+high+'</span></span>')
    .replace(/<p id="review-scale-note">[^<]*<\/p>/,()=>'<p id="review-scale-note">'+note+'</p>');
  check(h.includes(title)&&h.includes(link)&&h.includes(note)&&h.includes('id="review-scale-ends"')&&[1,2,3,4,5].every(n=>h.includes('for="review-rating-'+n+'" aria-label="'+n+' / 5">'+n+'</label>')),p+' invalid scale');
  return h;
}
const source=read('recipes/reviews.js');
for(const [lang,dir] of Object.entries(locales)) {
  const seen=new Set();
  let added=0;
  if(lang!=='ja') {
    const file='recipes/reviews-'+lang+'.js';
    const js=client(source,lang==='gb'?'en':lang);
    if(!fs.existsSync(path.join(root,file))||read(file)!==js) write(file,js);
  }
  for(const p of files(dir)) {
    const before=read(p);
    if(!before.includes('id="steps"')&&!before.includes('"Recipe"'))continue;
    const original=lang==='ja'?before:read('recipes/'+path.basename(path.dirname(p))+'/index.html');
    const originalId=json(original,'recipe-interaction-data')?.recipe.id || json(original,'recipe-review-data')?.recipe.id;
    const id=json(before,'recipe-interaction-data')?.recipe.id || before.match(/data-recipe-id="([^"]+)"/)?.[1] || originalId;
    check(id===originalId,p+' mismatched source ID');
    check(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)&&!seen.has(id),p+' invalid recipe ID');
    seen.add(id); ids.add(id);
    const h=scale(before.includes(start)?before:insert(before,id,lang),lang,p);
    for(const token of [start,dataTag,'id="review-quick"','class="cooked-prompt"','class="recipe-jump-nav"','id="review-comment-form"','/turnstile/v0/api.js?render=explicit','/recipes/reviews'+(lang==='ja'?'':'-'+lang)+'.js?']) {
      check(h.split(token).length===2,p+' expected one '+token);
    }
    const data=json(h,'recipe-review-data');
    check(data.recipe.id===id && ['turnstileSiteKey','getRatingUrl','submitReviewUrl','supabaseAnonKey'].every(k=>data.recipe[k]===config[k]),p+' mismatched configuration');
    check(h.split('href="#reviews"').length===3 && h.split('name="rating"').length===6 && !h.includes('id="review-form"'),p+' rating controls');
    if(before!==h) {write(p,h);added++}
  }
  check(seen.size>0,dir+' empty');
  console.log(lang,seen.size,'verified,',added,'added');
}
console.log('Distinct recipes:',ids.size);

// Normalize country links after adding the static editions.
;"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // scripts/lib/edition-menus.ts
  var import_node_fs = __toESM(__require("node:fs"));
  var import_node_path = __toESM(__require("node:path"));

  // src/constants/theme.ts
  var Colors = {
    editionFlags: {
      white: "#fff",
      jpRed: "#bc002d",
      itGreen: "#009246",
      itRed: "#ce2b37",
      usRed: "#b22234",
      usBlue: "#3c3b6e",
      gbBlue: "#012169",
      gbRed: "#C8102E",
      frBlue: "#000091",
      frRed: "#E1000F",
      esRed: "#AA151B",
      esYellow: "#F1BF00"
    },
    // ── Core brand ──────────────────────────────────────────────────────────────
    primary: "#1A3A2E",
    // deep forest green — editorial authority
    accent: "#B85C38",
    // terracotta — CTAs, interactive elements
    gold: "#B89A68",
    // antique gold — premium signals, score highlights
    // ── Surfaces ─────────────────────────────────────────────────────────────────
    background: "#F5F0E8",
    // aged parchment — main bg (not white)
    surface: "#FDFBF7",
    // warm white — cards, sheets
    surfaceAlt: "#EDE8DF",
    // mid tone — chip bg, dividers, placeholders
    border: "#D4C9B8",
    // warm border, slightly visible
    // ── Text ─────────────────────────────────────────────────────────────────────
    text: {
      primary: "#1C1714",
      // warm near-black
      secondary: "#6B5F55",
      // warm mid-grey
      disabled: "#B0A89E",
      inverse: "#F5F0E8",
      // on dark backgrounds
      gold: "#B89A68"
      // gold text for premium moments
    },
    // ── Authenticity score ───────────────────────────────────────────────────────
    score: {
      high: "#1A3A2E",
      // 90+ — brand green
      mid: "#B85C38",
      // 50-89 — terracotta
      low: "#8B2A1A"
      // <50 — dark red
    },
    // ── Impact / status ──────────────────────────────────────────────────────────
    impact: {
      none: "#6B5F55",
      negative: "#8B2A1A"
    },
    attention: {
      active: "#8B2A1A",
      passive: "#B85C38",
      waiting: "#B0A89E"
    },
    // ── Multi-dish palette ───────────────────────────────────────────────────────
    // 同一タイムラインに並ぶ料理を見分けるための色。先頭ほど色相が離れるよう並べる
    // （実運用は2〜3品が中心）。緑系・淡色は後方に置く。
    dish: [
      "#1A3A2E",
      // forest green
      "#B85C38",
      // terracotta
      "#3A5A8A",
      // slate blue
      "#8B2A1A",
      // dark red
      "#4A7C68",
      // sage
      "#7A4A2E",
      // brown
      "#B89A68",
      // antique gold
      "#2C5F4A"
      // mid green
    ]
  };

  // src/lib/webRecipeNavigation.ts
  function renderFlag(locale) {
    const flags = Colors.editionFlags;
    let shapes;
    if (locale === "ja") {
      shapes = `<rect width="60" height="40" fill="${flags.white}"/><circle cx="30" cy="20" r="12" fill="${flags.jpRed}"/>`;
    } else if (locale === "fr") {
      shapes = `<rect width="60" height="40" fill="${flags.white}"/><path d="M0 0h20v40H0z" fill="${flags.frBlue}"/><path d="M40 0h20v40H40z" fill="${flags.frRed}"/>`;
    } else if (locale === "es") {
      shapes = `<rect width="60" height="40" fill="${flags.esRed}"/><path d="M0 10h60v20H0z" fill="${flags.esYellow}"/>`;
    } else if (locale === "gb") {
      shapes = `<rect width="60" height="40" fill="${flags.gbBlue}"/><path d="M0 0l60 40M0 40L60 0" stroke="${flags.white}" stroke-width="8"/><path d="M0 0l30 20M60 40L30 20M0 40L30 20M60 0L30 20" stroke="${flags.gbRed}" stroke-width="3"/><path d="M30 0v40M0 20h60" stroke="${flags.white}" stroke-width="13"/><path d="M30 0v40M0 20h60" stroke="${flags.gbRed}" stroke-width="8"/>`;
    } else if (locale === "it") {
      shapes = `<rect width="60" height="40" fill="${flags.white}"/><path d="M0 0h20v40H0z" fill="${flags.itGreen}"/><path d="M40 0h20v40H40z" fill="${flags.itRed}"/>`;
    } else {
      const stripeHeight = 40 / 13;
      const stripes = Array.from({ length: 7 }, (_, row) => `<rect y="${(row * 2 * stripeHeight).toFixed(3)}" width="60" height="${stripeHeight.toFixed(3)}"/>`).join("");
      const stars = Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 === 0 ? 6 : 5 }, (_2, column) => {
        const x = (column * 2 + (row % 2 === 0 ? 1 : 2)) * 2;
        const y = (row + 1) * (stripeHeight * 7 / 10);
        return `<path transform="translate(${x} ${y.toFixed(3)})" d="M0-.8.18-.25h.58L.29.09.47.64 0 .3-.47.64-.29.09-.76-.25h.58Z"/>`;
      }).join("")).join("");
      shapes = `<rect width="60" height="40" fill="${flags.white}"/><g fill="${flags.usRed}">${stripes}</g><rect width="24" height="${(stripeHeight * 7).toFixed(3)}" fill="${flags.usBlue}"/><g fill="${flags.white}">${stars}</g>`;
    }
    return `<svg class="language-flag" data-flag="${locale}" viewBox="0 0 60 40" width="24" height="16" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${shapes}</svg>`;
  }

  // src/lib/webEditions.ts
  var markets = ["ja", "en", "it", "gb", "fr", "es"];
  var edition = {
    ja: ["ja-JP", "/", "recipes", "features", "articles", "\u56FD\u3092\u9078\u629E", "\u30EC\u30B7\u30D4", "\u7279\u96C6", "\u8A18\u4E8B", "\u65E5\u672C\u8A9E", "\u82F1\u8A9E"],
    en: [
      "en-US",
      "/en/",
      "recipes",
      "collections",
      "articles",
      "Country",
      "Recipes",
      "Collections",
      "Articles",
      "Japanese",
      "English"
    ],
    it: [
      "it-IT",
      "/it/",
      "ricette",
      "speciali",
      "articoli",
      "Paese",
      "Ricette",
      "Speciali",
      "Articoli",
      "Giapponese",
      "Inglese"
    ],
    gb: [
      "en-GB",
      "/uk/",
      "recipes",
      "collections",
      "articles",
      "Country",
      "Recipes",
      "Collections",
      "Articles",
      "Japanese",
      "English"
    ],
    fr: [
      "fr-FR",
      "/fr/",
      "recettes",
      "dossiers",
      "articles",
      "Pays",
      "Recettes",
      "Dossiers",
      "Articles",
      "Japonais",
      "Anglais"
    ],
    es: [
      "es-ES",
      "/es/",
      "recetas",
      "especiales",
      "articulos",
      "Pa\xEDs",
      "Recetas",
      "Especiales",
      "Art\xEDculos",
      "Japon\xE9s",
      "Ingl\xE9s"
    ]
  };
  var countryNames = {
    ja: "\u65E5\u672C",
    en: "United States",
    it: "Italia",
    gb: "United Kingdom",
    fr: "France",
    es: "Espa\xF1a"
  };
  function route(m, section, slug = "") {
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(slug))
      throw Error("Invalid edition slug");
    const [, root, recipes, features, articles] = edition[m];
    if (section === "home") return root;
    if (section === "features" && slug) {
      if (slug === "japanese/oshogatsu" && m === "it") return "/it/ricette/giapponesi/speciali/capodanno/";
      if (m === "ja" || slug === "japanese/oshogatsu" && m === "en")
        return root + recipes + "/" + slug.replace("/", "/feature/") + "/";
    }
    return root + { recipes, features, articles }[section] + "/" + (slug ? slug + "/" : "");
  }
  function editionSwitcher(m, destinations) {
    const label = edition[m][5];
    const links = markets.map((key) => {
      const url = destinations[key];
      if (!url) return "";
      if (!/^\/(?:[a-z0-9-]+\/)*$/.test(url)) throw Error("Invalid edition path");
      return `<a href="${url}" hreflang="${edition[key][0]}"${key === m ? ' aria-current="page"' : ""} lang="${edition[key][0]}">${renderFlag(key)}<span class="language-name">${countryNames[key]}</span><span class="language-check" aria-hidden="true">${key === m ? "\u2713" : ""}</span></a>`;
    });
    return `<details class="language-switcher"><summary class="language-trigger" aria-label="${label}: ${countryNames[m]}" aria-controls="language-options">${renderFlag(m)}</summary><nav id="language-options" class="language-options" aria-label="${label}">${links.join("")}</nav></details><script src="/language-switcher.js" defer></script>`;
  }
  var british = {
    zucchini: "courgette",
    zucchinis: "courgettes",
    eggplant: "aubergine",
    eggplants: "aubergines",
    cilantro: "coriander leaves",
    scallions: "spring onions",
    scallion: "spring onion",
    arugula: "rocket",
    cornstarch: "cornflour",
    "powdered sugar": "icing sugar",
    "confectioners\u2019 sugar": "icing sugar",
    "all-purpose flour": "plain flour",
    "aluminum foil": "aluminium foil",
    skillet: "frying pan",
    skillets: "frying pans",
    "plastic wrap": "cling film",
    "paper towels": "kitchen paper",
    "parchment paper": "baking parchment",
    canned: "tinned",
    chili: "chilli",
    chilies: "chillies",
    savory: "savoury",
    flavor: "flavour",
    flavors: "flavours",
    flavored: "flavoured",
    color: "colour",
    colored: "coloured",
    center: "centre",
    caramelize: "caramelise",
    caramelized: "caramelised",
    caramelization: "caramelisation"
  };
  var vocabulary = new RegExp("\\b(" + Object.keys(british).join("|") + ")\\b", "gi");

  // scripts/lib/edition-menus.ts
  var picker = /<details class="language-switcher">[\s\S]*?<\/details>\s*(?:<script src="\/language-switcher\.js" defer><\/script>)?/;
  var sections = ["recipes", "articles", "features"];
  function completeMenu(html, url, exists) {
    const old = html.match(picker)?.[0];
    if (!old) return html;
    const current = markets.find((m) => m !== "ja" && url.startsWith(edition[m][1])) ?? "ja";
    const section = sections.find((s) => url.startsWith(route(current, s)));
    const links = {};
    for (const [, href, code] of old.matchAll(/<a href="([^"]+)"[^>]*\bhreflang="([^"]+)"/g)) {
      const market = markets.find((m) => edition[m][0] === code || m === code);
      if (market && exists(href)) links[market] = href;
    }
    for (const m of markets) {
      const target = route(m, section ?? "home");
      const search = route(m, "recipes") + "search/";
      if (m === current && exists(url)) links[m] = url;
      else if (url.endsWith("/search/") && exists(search)) links[m] = search;
      else if (!links[m]) links[m] = target;
      if (!exists(links[m])) throw Error("Missing menu destination " + links[m] + " on " + url);
    }
    return html.replace(picker, () => editionSwitcher(current, links));
  }
  function completeSiteMenus(root) {
    const pages = /* @__PURE__ */ new Map();
    function collect(dir) {
      for (const item of import_node_fs.default.readdirSync(dir, { withFileTypes: true })) {
        if (item.name.startsWith(".") || ["node_modules", "worker"].includes(item.name)) continue;
        const file = import_node_path.default.join(dir, item.name);
        if (item.isDirectory()) collect(file);
        else if (item.name === "index.html" || item.name === "404.html")
          pages.set("/" + import_node_path.default.relative(root, file).split(import_node_path.default.sep).join("/").replace(/index\.html$/, ""), file);
      }
    }
    collect(root);
    let count = 0;
    for (const [url, file] of pages) {
      const html = import_node_fs.default.readFileSync(file, "utf8");
      if (!html.includes('class="language-switcher"')) continue;
      const next = completeMenu(html, url, (p) => p !== "/404.html" && pages.has(p));
      if (next.split('class="language-name"').length !== 7) throw Error("Invalid country menu " + url);
      if (html !== next) import_node_fs.default.writeFileSync(file, next);
      count++;
    }
    console.log("Six-country menus verified:", count);
  }

  // .cache/edition-publish/bundle.ts
  completeSiteMenus(process.argv[2] || ".");
})();
