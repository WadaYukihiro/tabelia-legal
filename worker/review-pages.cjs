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
// Keep Japanese releases newer than the overseas archive, including new images and recipes.
const pickerJP=/<details class="language-switcher">[\s\S]*?<\/details>/;
const sharedMenu=editionPages['recipes/index.html'].match(pickerJP)[0];
function withPicker(html,menu){
  let h=pickerJP.test(html)?html.replace(pickerJP,()=>menu):html.replace(/<a class="header-search header-search-link"[^>]*>[\s\S]*?<\/a>/,a=>a+menu);
  if(!h.includes('src="/language-switcher.js"'))h=h.replace('</body>','<script src="/language-switcher.js" defer></script></body>');
  return h;
}
for(const [file,html] of Object.entries(editionPages)){
  if(typeof html!=='string'||!/^((recipes|articles|features)\/.*)?index\.html$/.test(file)||!fs.existsSync(path.join(root,file)))continue;
  const menu=html.match(pickerJP)?.[0];
  if(!menu)continue;
  const alt=html.match(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g);
  let current=withPicker(read(file),menu);
  if(alt)current=current.replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g,'').replace('</head>',()=>alt.join('\n')+'</head>');
  editionPages[file]=current;
}
for(const {slug} of JSON.parse(read('recipes/search-index.json'))){
  const file='recipes/'+slug+'/index.html';
  if(!editionPages[file] && !pickerJP.test(read(file)))write(file,withPicker(read(file),sharedMenu));
}
const locs=xml=>new Map([...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)].map(x=>[x[1],x[0]]));
const sitemap=editionPages['sitemap.xml'],urls=locs(sitemap);
for(const [url,node] of locs(read('sitemap.xml'))){
  const prev=urls.get(url);
  if(!prev)urls.set(url,node);
  else if(!/^https:\/\/tabelia.app\/(en|uk|fr|es|it)\//.test(url)){
    const alt=prev.match(/<xhtml:link[^>]*>/g);
    urls.set(url,alt?node.replace(/<xhtml:link[^>]*>/g,'').replace('</url>',()=>alt.join('')+'</url>'):node);
  }
}
editionPages['sitemap.xml']=sitemap.slice(0,sitemap.indexOf('<url>'))+[...urls.values()].join('\n  ')+'\n</urlset>\n';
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

// Match overseas page layouts to the Japanese templates.
;"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // ../../scripts/lib/edition-home-layout.cjs
  var require_edition_home_layout = __commonJS({
    "../../scripts/lib/edition-home-layout.cjs"(exports, module) {
      "use strict";
      var words = {
        en: {
          hero: "The more time you give it,<br><span>the richer the table becomes.</span>",
          lead: "Cook the dishes of Italy, France, Spain and Japan at home. Follow the recipes step by step, discover the people behind them and plan a meal with the Tabelia app.",
          holiday: "Japanese New Year",
          carbonara: "A classic from Rome",
          today: "Cook today",
          recipes: "recipes",
          all: "All recipes",
          regions: ["Italian cooking", "French cooking", "Spanish cooking", "Japanese cooking"],
          notes: ["From the first aperitivo to dessert, explore the kitchens of the north, south and islands.", "Bistro favourites and slow-cooked family dishes from across France.", "Coastal rice dishes, mountain stews and small plates to share.", "Seasonal dishes, from clear broths to rice cooked with local ingredients."],
          articles: "Life and culture beyond the table",
          read: "All articles",
          series: "Series",
          lessons: "lessons",
          app: "A whole menu,<br>one cooking plan.",
          appNote: "Bring your recipes together in one shopping list. Follow a single timeline for every dish and ask Chef Authen a question while you cook.",
          shots: ["Menu", "Shopping list", "Cooking timeline"],
          free: "Free to download for iPhone",
          display: "Japanese interface shown",
          why: "Traditional cooking,<br>in your own kitchen.",
          philosophy: "Our starting point is the way each dish is made where it comes from. When ingredients change, we explain what that means for the flavour and the method.",
          values: [["The full method", "Look for changes in texture and colour to know when to move on."], ["The story of the dish", "Discover the places, seasons and traditions that give a dish its character."], ["In your kitchen", "Adjust quantities and timing for your ingredients and the people at your table."]],
          collections: "Collections",
          featured: "More recipes to explore",
          more: "Explore the collections",
          about: "About Tabelia"
        },
        it: {
          hero: "Pi\xF9 tempo ci dedichi,<br><span>pi\xF9 la tavola si arricchisce.</span>",
          lead: "Porta in tavola i piatti di Italia, Francia, Spagna e Giappone. Segui le ricette passo passo, scopri le tradizioni locali e organizza il tuo men\xF9 con l\u2019app Tabelia.",
          holiday: "Il capodanno giapponese",
          carbonara: "Un classico romano",
          today: "Da cucinare oggi",
          recipes: "ricette",
          all: "Tutte le ricette",
          regions: ["Italia", "Cucina francese", "Cucina spagnola", "Cucina giapponese"],
          notes: ["Dall\u2019aperitivo al dolce, un viaggio fra le cucine del Nord, del Sud e delle isole.", "Dai classici dei bistrot agli stufati della cucina di famiglia.", "I piatti di riso della costa, gli stufati dell\u2019entroterra e le tapas.", "Brodi limpidi, riso e piatti che seguono il ritmo delle stagioni."],
          articles: "A tavola, tra storie e tradizioni",
          read: "Tutti gli articoli",
          series: "Serie",
          lessons: "lezioni",
          app: "Un intero men\xF9,<br>un solo programma.",
          appNote: "Riunisci gli ingredienti in un\u2019unica lista della spesa. Segui in ordine le preparazioni di tutti i piatti e chiedi consiglio a Chef Authen mentre cucini.",
          shots: ["Men\xF9", "Lista della spesa", "Preparazioni"],
          free: "Download gratuito per iPhone",
          display: "Schermate in giapponese",
          why: "La cucina della tradizione,<br>anche a casa.",
          philosophy: "Partiamo da come si prepara ogni piatto nella sua terra. Se sostituisci un ingrediente, ti spieghiamo che cosa cambia nel sapore e nella preparazione.",
          values: [["Tutti i passaggi", "Osserva come cambiano colore e consistenza per capire quando proseguire."], ["La storia del piatto", "Scopri luoghi, stagioni e usanze che accompagnano ogni ricetta."], ["Nella tua cucina", "Adatta dosi e tempi agli ingredienti che hai e al numero di commensali."]],
          collections: "Speciali",
          featured: "Altre ricette da scoprire",
          more: "Scopri gli speciali",
          about: "Chi siamo"
        },
        fr: {
          hero: "Le temps de cuisiner,<br><span>le plaisir de partager.</span>",
          lead: "Retrouvez chez vous les saveurs de l\u2019Italie, de la France, de l\u2019Espagne et du Japon. Suivez nos recettes pas \xE0 pas, d\xE9couvrez les traditions locales et pr\xE9parez votre menu avec l\u2019application Tabelia.",
          holiday: "Le Nouvel An japonais",
          carbonara: "Un classique romain",
          today: "\xC0 cuisiner aujourd\u2019hui",
          recipes: "recettes",
          all: "Toutes les recettes",
          regions: ["Cuisine italienne", "France", "Cuisine espagnole", "Cuisine japonaise"],
          notes: ["De l\u2019aperitivo au dessert, des cuisines du Nord \xE0 celles du Sud et des \xEEles.", "Les classiques du bistrot et les plats mijot\xE9s en famille, r\xE9gion par r\xE9gion.", "Du riz du littoral aux rago\xFBts de l\u2019int\xE9rieur des terres, sans oublier les tapas.", "Bouillons limpides, riz et plats de saison au fil de l\u2019ann\xE9e."],
          articles: "Les histoires et les coutumes de la table",
          read: "Tous les articles",
          series: "S\xE9ries",
          lessons: "le\xE7ons",
          app: "Tout un menu,<br>un seul planning.",
          appNote: "Regroupez les ingr\xE9dients dans une seule liste de courses. Suivez les pr\xE9parations dans l\u2019ordre, tous plats confondus, et demandez conseil \xE0 Chef Authen en cuisine.",
          shots: ["Menu", "Liste de courses", "Pr\xE9parations"],
          free: "T\xE9l\xE9chargement gratuit sur iPhone",
          display: "\xC9crans en japonais",
          why: "Les gestes de la tradition,<br>dans votre cuisine.",
          philosophy: "Nous partons de la fa\xE7on dont chaque plat se pr\xE9pare dans sa r\xE9gion. Pour chaque substitution, nous pr\xE9cisons ce qui change en bouche et en cuisine.",
          values: [["Le geste juste", "La couleur et la texture vous indiquent quand passer \xE0 l\u2019\xE9tape suivante."], ["L\u2019histoire du plat", "D\xE9couvrez les lieux, les saisons et les coutumes qui fa\xE7onnent chaque recette."], ["Chez vous", "Adaptez les quantit\xE9s et les temps de pr\xE9paration aux produits et au nombre de convives."]],
          collections: "Dossiers",
          featured: "D\u2019autres recettes \xE0 d\xE9couvrir",
          more: "Explorer les dossiers",
          about: "\xC0 propos de Tabelia"
        },
        es: {
          hero: "Tiempo para cocinar,<br><span>tiempo para compartir.</span>",
          lead: "Lleva a tu mesa los sabores de Italia, Francia, Espa\xF1a y Jap\xF3n. Sigue las recetas paso a paso, descubre las costumbres de cada lugar y organiza tu men\xFA con la aplicaci\xF3n Tabelia.",
          holiday: "El A\xF1o Nuevo japon\xE9s",
          carbonara: "Un cl\xE1sico romano",
          today: "Para cocinar hoy",
          recipes: "recetas",
          all: "Todas las recetas",
          regions: ["Cocina italiana", "Cocina francesa", "Espa\xF1a", "Cocina japonesa"],
          notes: ["Del aperitivo al postre, un recorrido por las cocinas del norte, el sur y las islas.", "Los cl\xE1sicos del bistrot y los guisos que se preparan en familia.", "Arroces de la costa, guisos del interior y tapas para compartir.", "Caldos claros, arroces y platos que cambian con las estaciones."],
          articles: "Historias y costumbres alrededor de la mesa",
          read: "Todos los art\xEDculos",
          series: "Series",
          lessons: "lecciones",
          app: "Un men\xFA entero,<br>un solo plan.",
          appNote: "Re\xFAne los ingredientes en una sola lista de la compra. Sigue los pasos de todos los platos en orden y consulta tus dudas con Chef Authen mientras cocinas.",
          shots: ["Men\xFA", "Lista de la compra", "Preparaci\xF3n"],
          free: "Descarga gratuita para iPhone",
          display: "Pantallas en japon\xE9s",
          why: "La cocina de siempre,<br>en tu casa.",
          philosophy: "Partimos de la manera de preparar cada plato en su lugar de origen. Si sustituyes un ingrediente, te explicamos c\xF3mo cambian el sabor y la elaboraci\xF3n.",
          values: [["Cada paso", "El color y la textura te indican cu\xE1ndo pasar al siguiente paso."], ["La historia del plato", "Descubre los lugares, las estaciones y las costumbres que hay detr\xE1s de cada receta."], ["En tu cocina", "Adapta cantidades y tiempos a los ingredientes y al n\xFAmero de comensales."]],
          collections: "Especiales",
          featured: "M\xE1s recetas para descubrir",
          more: "Ver los especiales",
          about: "Sobre Tabelia"
        }
      };
      words.uk = words.en;
      var regions = ["italian", "french", "spanish", "japanese"];
      var safe = (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
      var part = (s, re) => {
        const m = re.exec(s);
        if (!m) throw new Error("Expected home component " + re);
        return m[1];
      };
      function localToday() {
        const slot = document.querySelector("[data-home-hodie]");
        const daily = window.TabeliaHodieDaily;
        if (!slot || !daily) return;
        const pool = JSON.parse(document.getElementById("home-hodie-pool").textContent);
        const now = /* @__PURE__ */ new Date();
        const chosen = daily.choose(pool, daily.dayIndexOf(now), "");
        if (!chosen) return;
        const link = slot.querySelector("a");
        link.href = slot.dataset.homeHodie + chosen.slug + "/";
        link.dataset.hodieSlug = chosen.slug;
        const photo = slot.querySelector("img");
        photo.src = chosen.photo;
        photo.alt = chosen.title;
        for (const k of ["title", "course", "time", "note"]) slot.querySelector(".hodie-today-" + k).textContent = chosen[k === "course" ? "region" : k];
        slot.querySelector(".hodie-today-date").textContent = now.toLocaleDateString(document.documentElement.lang, { weekday: "short", month: "short", day: "numeric" });
      }
      var time = (value) => {
        const [, hours, minutes] = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(value || "") || [];
        return [hours && hours + " h", minutes && minutes + " min"].filter(Boolean).join(" ");
      };
      function dailyCard(read, root, menu, t) {
        const pool = [];
        for (const { slug, cuisine, course } of JSON.parse(read("recipes/hodie-daily.json")).recipes) {
          if (!menu.has(slug)) continue;
          const entry = menu.get(slug);
          const page = read(root.slice(1) + slug + "/index.html");
          const recipe = Array.from(page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), (m) => JSON.parse(m[1])).find((item) => item["@type"] === "Recipe");
          if (!recipe || !entry.hero || !recipe.name) continue;
          pool.push({ slug, cuisine, course, photo: entry.hero, title: recipe.name, time: time(recipe.totalTime), region: t.regions[regions.indexOf(cuisine.toLowerCase())], note: recipe.description || "" });
        }
        if (!pool.length) throw new Error("No local Hodie candidate in " + root);
        const first = pool[0];
        return `<div id="hodie" class="hodie-today home-hodie" data-home-hodie="${root}">
    <a class="hodie-today-card" href="${root}${first.slug}/" data-hodie-slug="${first.slug}">
      <span class="hodie-today-media"><img src="${safe(first.photo)}" alt="${safe(first.title)}" width="720" height="480" loading="lazy" decoding="async"></span>
      <span class="hodie-today-body">
        <span class="hodie-today-eyebrow"><span class="hodie-name" lang="la">Hodie</span><span class="hodie-gloss">${t.today}</span><span class="hodie-today-date"></span></span>
        <span class="hodie-today-course">${first.region}</span><span class="hodie-today-title">${safe(first.title)}</span>
        <span class="hodie-today-time">${first.time}</span><span class="hodie-today-note">${safe(first.note)}</span>
      </span>
    </a>
  </div>
  <script type="application/json" id="home-hodie-pool">${JSON.stringify(pool).replaceAll("<", "\\u003c")}</script>
  <script src="/recipes/hodie-daily.js" defer></script>
  <script>document.addEventListener('DOMContentLoaded',${localToday.toString()},{once:true});</script>`;
      }
      module.exports = function home(html, market, read) {
        if (market === "ja") return html.includes('id="hodie"') ? html : html.replace('<div class="hodie-today home-hodie"', '<div id="hodie" class="hodie-today home-hodie"');
        const jp = read("index.html");
        const t = words[market];
        const folder = "/" + market + "/";
        const recipes = folder + ({ it: "ricette", fr: "recettes", es: "recetas" }[market] || "recipes") + "/";
        const articles = folder + ({ it: "articoli", es: "articulos" }[market] || "articles") + "/";
        const collections = folder + ({ it: "speciali", fr: "dossiers", es: "especiales" }[market] || "collections") + "/";
        const holiday = { en: "/en/recipes/japanese/feature/oshogatsu/", it: "/it/ricette/giapponesi/speciali/capodanno/" }[market] || collections + "japanese/oshogatsu/";
        const page = (url) => read(url.slice(1) + "index.html");
        const menu = /* @__PURE__ */ new Map();
        for (const row of JSON.parse(read("recipes/search-index.json"))) {
          try {
            if (page(recipes + row.slug + "/")) menu.set(row.slug, row);
          } catch (e) {
            if (e.code !== "ENOENT") throw e;
          }
        }
        const arrow = part(jp, /(<svg class="link-arrow"[\s\S]*?<\/svg>)/);
        const more = (href, text) => `<a class="home-more-link" href="${href}">${text}${arrow}</a>`;
        const cards = Array.from(jp.matchAll(/<a class="cuisine-card" href="\/recipes\/([a-z]+)\/"[\s\S]*?<\/a>/g), ([card, code]) => {
          const i = regions.indexOf(code);
          const count = Array.from(menu.values()).filter((v) => v.cuisineCode.toLowerCase() === code).length;
          if (!count) throw new Error("No recipes for " + market + " " + code);
          return card.replace(">\u548C\u98DF<", ">Washoku<").replace(/href="[^"]+"/, 'href="' + recipes + code + '/"').replace(/aria-label="[^"]+"/, 'aria-label="' + t.regions[i] + '"').replace(/(class="cuisine-card-title">)[^<]*/, "$1" + t.regions[i]).replace(/(class="cuisine-card-tagline">)[^<]*/, "$1" + t.notes[i]).replace(/(class="cuisine-card-count">)[^<]*/, "$1" + count + " " + t.recipes + " ");
        });
        if (cards.length !== 4) throw new Error("Expected four cuisine cards");
        const featured = Array.from(jp.matchAll(/<a class="home-article" href="\/articles\/([a-z0-9-]+)\/">[\s\S]*?<\/a>/g), ([card, slug]) => {
          const url = articles + slug + "/";
          const article = page(url);
          const labels = part(article, /<p class="eyebrow">([^<]+)<\/p>/).split(" \xB7 ");
          const title = part(article, /<h1[^>]*>([^<]+)<\/h1>/);
          const lead = part(article, /<p class="learn-tagline">([^<]+)<\/p>/);
          return `<a class="home-article" href="${url}">${part(card, /(<img [^>]+>)/)}
      <span class="home-article-labels">${labels.map((l) => "<span>" + l + "</span>").join("")}</span>
      <strong class="home-article-title">${title}</strong><span class="home-article-tagline">${lead}</span></a>`;
        });
        const series = Array.from(jp.matchAll(/class="home-series-link" href="\/articles\/series\/([a-z-]+)\/">\s*<span class="home-series-count">全(\d+)回/g), ([, slug, count]) => {
          const url = articles + "series/" + slug + "/";
          return `<a class="home-series-link" href="${url}"><span class="home-series-count">${count} ${t.lessons}</span><strong>${part(page(url), /<h1[^>]*>([^<]+)<\/h1>/)}</strong>${arrow}</a>`;
        });
        if (!featured.length || series.length !== 3) throw new Error("Missing articles or series on " + market);
        const hero = part(jp, /(<a class="home-hero-image"[\s\S]*?<\/a>)/).replace('href="/recipes/', 'href="' + recipes).replace(/aria-label="[^"]+"/, 'aria-label="Spaghetti alla Carbonara"').replace(/alt="[^"]+"/, 'alt="Spaghetti alla Carbonara"').replace(/<small>[^<]+<\/small>/, "<small>" + t.carbonara + "</small>");
        const badge = part(jp, /(<a href="https:\/\/apps.apple.com[^>]*class="appstore-badge"[\s\S]*?<\/a>)/).replace("apps.apple.com/jp/app", "apps.apple.com/app").replace("web_home_ja", "web_home_" + market);
        let image = 0, caption = 0;
        const shots = part(jp, /(<div class="home-app-shots">[\s\S]*?<\/div>)/).replace(/alt="[^"]+"/g, () => 'alt="Tabelia \xB7 ' + t.shots[image++] + '"').replace(/<figcaption>[^<]+<\/figcaption>/g, () => "<figcaption>" + t.shots[caption++] + "</figcaption>");
        const us = (text) => market === "en" ? text.replaceAll("flavour", "flavor").replaceAll("colour", "color").replaceAll("favourites", "favorites") : text;
        const about = { en: "/en/about/", uk: "/uk/about/", it: "/it/chi-siamo/" }[market];
        const section = (key, kicker, title, href, text, body) => `<section class="home-section" aria-labelledby="home-${key}-title"><div class="section-heading-row"><div><p class="eyebrow">${kicker}</p><h2 id="home-${key}-title">${title}</h2></div>${more(href, text)}</div>${body}</section>`;
        const main = `<main>
    <section class="home-hero"><div class="home-hero-copy"><p class="eyebrow">TABELIA</p>
      <h1>${t.hero}</h1><p class="home-hero-lead">${t.lead}</p>
      <p><a class="text-link" href="${holiday}">${t.holiday} <span aria-hidden="true">\u2192</span></a></p>
    </div>${hero}</section>
    ${dailyCard(read, recipes, menu, t)}
    <p class="hodie-today-more"><a href="${collections}">${t.more}</a></p>
    ${section("recipes", "RECIPES", menu.size + " " + t.recipes, recipes, t.all, '<div class="cuisine-grid">' + us(cards.join("")) + "</div>")}
    ${section("articles", "ARTICLES", t.articles, articles, t.read, '<div class="home-article-grid">' + featured.join("") + '</div><nav class="home-series" aria-label="' + t.series + '">' + series.join("") + "</nav>")}
    <section class="home-app" aria-labelledby="home-app-title"><div class="home-app-copy">
      <p class="eyebrow">TABELIA APP</p><h2 id="home-app-title">${t.app}</h2>
      <p>${t.appNote}</p>${badge}<p class="home-app-note">${t.free} \xB7 ${t.display}</p>
    </div>${shots}</section>
    <section class="home-philosophy" aria-labelledby="home-philosophy-title"><div class="home-philosophy-copy">
      <p class="eyebrow">WHY TABELIA</p><h2 id="home-philosophy-title">${t.why}</h2>
      <p>${us(t.philosophy)}</p>${about ? more(about, t.about) : more(collections, t.more)}
    </div><ol class="home-values">${t.values.map(([heading, text], i) => `<li><span>0${i + 1}</span><div><strong>${heading}</strong><p>${us(text)}</p></div></li>`).join("")}</ol></section>
  </main>`;
        const assets = Array.from(jp.matchAll(/<link [^>]*rel="stylesheet"[^>]*>/g), (m) => m[0]).filter((tag) => !html.includes(tag)).join("\n");
        return html.replace(/<body>/, '<body class="home-page">').replace("container container-recipe recipe-list-page", "container container-recipe").replace(/<main\b[^>]*>[\s\S]*?<\/main>/, () => main).replace("</head>", () => assets + "\n<style>.home-page #hodie{scroll-margin-top:8rem}.home-page .home-hero h1{overflow-wrap:break-word;text-wrap:balance}.home-page .home-hero-copy,.home-page .home-hero-image{min-width:0}.home-page .home-section .section-heading-row{flex-wrap:wrap;row-gap:.75rem}.home-page .home-series-link{flex-wrap:wrap}.home-page .home-series-link strong{flex-basis:10rem}.home-page .home-app-shots figcaption{overflow-wrap:anywhere}</style></head>");
      };
      module.exports.words = words;
      module.exports.dailyCard = dailyCard;
    }
  });

  // ../../scripts/lib/edition-catalog-layout.cjs
  var require_edition_catalog_layout = __commonJS({
    "../../scripts/lib/edition-catalog-layout.cjs"(exports, module) {
      "use strict";
      var texts = {
        en: [
          "Recipes",
          "Traditional recipes,",
          "in your kitchen.",
          "Cook dishes from Italy, France, Spain and Japan with precise quantities and a guide to how each step should look, smell and feel.",
          "recipes",
          "Japanese New Year",
          "Find a recipe",
          "Search by dish or ingredient",
          "Try carbonara, saffron or miso",
          "Explore by cuisine",
          "Choose a cuisine",
          ["Italian cooking", "French cooking", "Spanish cooking", "Japanese cooking"],
          ["From aperitivo to dolce, across the peninsula and its islands.", "Bistro classics, regional stews and the art of pastry.", "Rice by the coast, slow braises inland and tapas to share.", "Dashi, simmered dishes and the changing seasons."],
          "Our editorial standard",
          "What makes a Tabelia recipe?",
          "We start with the way a dish is made in its home region. When a step takes time, we explain what happens as you wait.",
          ["Regional roots", "Beyond the timer", "Ingredient swaps"],
          ["Start with the ingredients and techniques of the place the dish comes from.", "Check the color, aroma and texture to decide when to move on.", "See how a locally available alternative changes the flavor or texture."],
          "In season",
          "What to cook now",
          "Today\u2019s dish",
          "All recipes",
          "No matching recipes. Try another ingredient.",
          "Breadcrumb"
        ],
        it: [
          "Ricette",
          "Ricette di tradizione,",
          "nella tua cucina.",
          "Dall\u2019Italia al Giappone, passando per Francia e Spagna. Oltre a dosi e tempi, scopri quale profumo, colore e consistenza cercare in ogni passaggio.",
          "ricette",
          "Capodanno giapponese",
          "Trova una ricetta",
          "Cerca per piatto o ingrediente",
          "Prova con carbonara, zafferano o miso",
          "Cucine del mondo",
          "Scegli una cucina",
          ["Italia", "Cucina francese", "Cucina spagnola", "Cucina giapponese"],
          ["Dall\u2019aperitivo al dolce, lungo la penisola e nelle isole.", "Piatti da bistrot, stufati regionali e grandi classici della pasticceria.", "Risi della costa, stufati dell\u2019entroterra e tapas da condividere.", "Brodo dashi, cotture lente e sapori di stagione."],
          "Il metodo di Tabelia",
          "Come nasce una ricetta",
          "Partiamo dalla cucina del territorio. Se un passaggio richiede tempo, spieghiamo cosa cambia durante l\u2019attesa.",
          ["Il territorio", "Oltre i minuti", "Le sostituzioni"],
          ["Usiamo come riferimento ingredienti e tecniche del luogo d\u2019origine.", "Colore, profumo e consistenza aiutano a capire quando proseguire.", "Indichiamo come cambia il piatto con ingredienti reperibili in Italia."],
          "Di stagione",
          "Cosa cucinare adesso",
          "Il piatto di oggi",
          "Tutte le ricette",
          "Nessuna ricetta trovata. Prova con un altro ingrediente.",
          "Percorso"
        ],
        fr: [
          "Recettes",
          "Recettes de tradition,",
          "chez vous.",
          "Explorez les cuisines italienne, fran\xE7aise, espagnole et japonaise. Les quantit\xE9s et les temps de cuisson s\u2019accompagnent de rep\xE8res de couleur, de parfum et de texture.",
          "recettes",
          "Nouvel An japonais",
          "Trouver une recette",
          "Chercher par plat ou ingr\xE9dient",
          "Carbonara, safran, miso\u2026",
          "Cuisines du monde",
          "Choisir une cuisine",
          ["Cuisine italienne", "France", "Cuisine espagnole", "Cuisine japonaise"],
          ["De l\u2019aperitivo au dolce, de la p\xE9ninsule aux \xEEles.", "Classiques du bistrot, mijot\xE9s r\xE9gionaux et p\xE2tisseries.", "Riz du littoral, rago\xFBts de l\u2019int\xE9rieur et tapas \xE0 partager.", "Bouillon dashi, plats mijot\xE9s et saveurs de saison."],
          "Notre d\xE9marche",
          "Comment nous \xE9crivons nos recettes",
          "Nous partons des usages de la r\xE9gion d\u2019origine. Quand une \xE9tape demande du temps, nous expliquons ce qui se passe pendant cette attente.",
          ["Le terroir", "Au-del\xE0 du minuteur", "Les substitutions"],
          ["Les ingr\xE9dients et gestes de la r\xE9gion servent de r\xE9f\xE9rence.", "La couleur, le parfum et la texture indiquent quand passer \xE0 la suite.", "Nous pr\xE9cisons comment un produit disponible en France modifie le go\xFBt ou la texture."],
          "De saison",
          "Que cuisiner en ce moment ?",
          "Le plat du jour",
          "Toutes les recettes",
          "Aucun r\xE9sultat. Essayez un autre ingr\xE9dient.",
          "Fil d\u2019Ariane"
        ],
        es: [
          "Recetas",
          "Recetas de siempre,",
          "en tu cocina.",
          "Descubre las cocinas de Italia, Francia, Espa\xF1a y Jap\xF3n. Junto a las cantidades y los tiempos, te indicamos qu\xE9 color, aroma y textura buscar en cada paso.",
          "recetas",
          "A\xF1o Nuevo japon\xE9s",
          "Buscar una receta",
          "Busca por plato o ingrediente",
          "Prueba con carbonara, azafr\xE1n o miso",
          "Cocinas del mundo",
          "Elige una cocina",
          ["Cocina italiana", "Cocina francesa", "Espa\xF1a", "Cocina japonesa"],
          ["Del aperitivo al dolce, por la pen\xEDnsula y las islas.", "Cl\xE1sicos de bistr\xF3, guisos regionales y reposter\xEDa.", "Arroces de la costa, guisos de interior y tapas para compartir.", "Caldo dashi, guisos y sabores de temporada."],
          "Nuestro criterio",
          "C\xF3mo preparamos las recetas",
          "Partimos de la forma de cocinar de la regi\xF3n de origen. Si un paso lleva tiempo, explicamos qu\xE9 cambia durante la espera.",
          ["El origen", "M\xE1s all\xE1 del reloj", "Las alternativas"],
          ["Tomamos como referencia los ingredientes y las t\xE9cnicas de cada lugar.", "El color, el aroma y la textura indican cu\xE1ndo seguir con el siguiente paso.", "Explicamos c\xF3mo cambia el resultado al usar ingredientes disponibles en Espa\xF1a."],
          "De temporada",
          "Qu\xE9 cocinar ahora",
          "El plato de hoy",
          "Todas las recetas",
          "No hay resultados. Prueba con otro ingrediente.",
          "Ruta de navegaci\xF3n"
        ]
      };
      texts.uk = texts.en.map((v) => Array.isArray(v) ? v.map((s) => s.replace("color", "colour").replace("flavor", "flavour")) : v);
      var escape = (v) => String(v).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      var safe = (v) => JSON.stringify(v).replaceAll("<", "\\u003c");
      var courseNames = {
        antipasto: "Antipasti",
        primo: "Primi piatti",
        secondo: "Secondi piatti",
        contorno: "Contorni",
        dolce: "Dolci",
        entree: "Entr\xE9es",
        plat: "Plats",
        accompagnement: "Accompagnements",
        dessert: "Desserts",
        entrante: "Entrantes",
        "primer-plato": "Primeros platos",
        "segundo-plato": "Segundos platos",
        guarnicion: "Guarniciones",
        postre: "Postres",
        sakizuke: "Sakizuke",
        wanmono: "Wanmono",
        tsukuri: "Tsukuri",
        yakimono: "Yakimono",
        nimono: "Nimono",
        agemono: "Agemono",
        shokuji: "Shokuji"
      };
      var regionNames = {
        italian: { nord: "Italia settentrionale", centro: "Italia centrale", sud: "Italia meridionale", isole: "Italia insulare" },
        french: { "nord-est": "Alsace et Nord-Est", ouest: "Bretagne et Ouest", centre: "Paris et Centre", "centre-est": "Lyon et Bourgogne", "sud-ouest": "Pays basque et Sud-Ouest", "sud-est": "Provence et Sud-Est" },
        spanish: { noroeste: "Galicia y noroeste", norte: "Pa\xEDs Vasco y norte", noreste: "Catalu\xF1a y noreste", levante: "Valencia y Levante", centro: "Madrid e interior", sur: "Andaluc\xEDa y sur", baleares: "Islas Baleares", canarias: "Islas Canarias" },
        japanese: { "hokkaido-tohoku": "Hokkaid\u014D \xB7 T\u014Dhoku", kanto: "Kant\u014D", "hokuriku-koshinetsu": "Hokuriku \xB7 K\u014Dshin\u2019etsu", tokai: "T\u014Dkai", kinki: "Kinki", "chugoku-shikoku": "Ch\u016Bgoku \xB7 Shikoku", "kyushu-okinawa": "Ky\u016Bsh\u016B \xB7 Okinawa" }
      };
      var facetTitles = {
        en: ["Browse by course", "Browse by region"],
        uk: ["Browse by course", "Browse by region"],
        it: ["Scegli per portata", "Scegli per regione"],
        fr: ["Par service", "Par r\xE9gion"],
        es: ["Por tipo de plato", "Por regi\xF3n"]
      };
      var labels = {
        en: [
          "Chef Authen\u2019s notes",
          "Menu centrepieces",
          "Tabelia\u2019s cooking coach",
          "Chef Authen shares the stories behind the dishes and helps you judge the heat, timing and texture as you cook.",
          "Most saved this month",
          "Saved by {n}",
          "Cooks who saved a recipe",
          "Search results"
        ],
        it: [
          "Le curiosit\xE0 di Chef Authen",
          "Piatti protagonisti del menu",
          "La tua guida in cucina",
          "Chef Authen racconta le storie dei piatti e ti aiuta a regolare la fiamma, valutare la cottura e riconoscere la consistenza giusta.",
          "Le ricette pi\xF9 salvate del mese",
          "Salvataggi: {n}",
          "Persone che hanno salvato una ricetta",
          "Risultati della ricerca"
        ],
        fr: [
          "Les anecdotes de Chef Authen",
          "Les plats vedettes du menu",
          "Votre guide en cuisine",
          "Chef Authen raconte l\u2019histoire des plats et vous aide \xE0 r\xE9gler le feu, \xE0 surveiller la cuisson et \xE0 reconna\xEEtre la bonne texture.",
          "Les recettes les plus enregistr\xE9es du mois",
          "Enregistrements : {n}",
          "Personnes ayant enregistr\xE9 une recette",
          "R\xE9sultats de recherche"
        ],
        es: [
          "Curiosidades de Chef Authen",
          "Platos protagonistas del men\xFA",
          "Tu gu\xEDa en la cocina",
          "Chef Authen cuenta la historia de cada plato y te ayuda a regular el fuego, controlar la cocci\xF3n y reconocer la textura justa.",
          "Las recetas m\xE1s guardadas del mes",
          "Veces guardada: {n}",
          "Personas que han guardado una receta",
          "Resultados de b\xFAsqueda"
        ]
      };
      labels.uk = labels.en;
      labels.en = labels.en.map((s) => s.replace("centrepieces", "centerpieces"));
      function required(html, pattern) {
        const match = html.match(pattern);
        if (!match) throw Error("Missing recipe hub component " + pattern);
        return match[1];
      }
      var heading = (k, t) => '<div class="hub-section-heading"><div><p class="eyebrow">' + k + "</p><h2>" + t + "</h2></div></div>";
      var dish = (row) => '<a class="recipe-card" href="' + row.href + '">' + row.body + "</a>";
      var link = (href, title) => '<a href="' + href + '">' + title + "</a>";
      function pool(html, id) {
        const data = html.match(new RegExp('id="hub-' + id + '-data">([^<]+)</script>'));
        return data && JSON.parse(data[1]);
      }
      function picks(html, id, index, render = dish) {
        const data = pool(html, id);
        if (!data) return "";
        const cards = [];
        const used = /* @__PURE__ */ new Set();
        for (const item of data.items) {
          const row = index.get(required(item, /href="\/recipes\/([^/]+)\//));
          if (row) {
            const card = render(row, item);
            if (card) {
              cards.push(card);
              used.add(row.slug);
            }
          }
        }
        if (id === "notes" && cards.length < data.size) {
          for (const row of index.values()) {
            if (used.has(row.slug)) continue;
            const card = render(row);
            if (card) cards.push(card);
            if (cards.length === data.size) break;
          }
        }
        if (!cards.length) return "";
        const grid = { notes: "note-grid", hodie: "recipe-grid hodie-grid" }[id] || "recipe-grid";
        return '<div class="' + grid + '" data-picks="' + data.size + '">' + cards.join("") + "</div>";
      }
      function browse(config) {
        const main = document.querySelector("main[data-recipe-catalog]");
        const params = new URLSearchParams(location.search);
        const old = params.get("cuisine");
        if (config.keys?.includes(old)) {
          const type = ["course", "region"].find((name) => config.routes.includes(old + "/" + name + "/" + params.get(name) + "/"));
          const path = old + "/" + (type ? type + "/" + params.get(type) + "/" : "");
          for (const key of ["cuisine", "course", "region"]) params.delete(key);
          location.replace(location.pathname + path + (params.size ? "?" + params : "") + location.hash);
          return;
        }
        const input = main.querySelector("[data-catalog-query]");
        const output = main.querySelector("[data-result-count]");
        const results = main.querySelector("#recipe-results");
        const cards = Array.from(main.querySelector("template[data-search-index]").content.children);
        const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[’']/g, "").trim();
        const items = cards.map((card) => ({ card, text: fold([card.textContent, card.dataset.ingredients, card.pathname.replace(/-/g, " ")].join(" ")) }));
        function show() {
          const q = fold(input.value);
          const found = q ? items.filter((item) => item.text.includes(q)) : [];
          results.hidden = !q;
          main.querySelectorAll(":scope > section:not(.hub-discovery):not(#recipe-results),:scope > .app-cta").forEach((el) => {
            el.hidden = !!q || el.hasAttribute("data-unavailable");
          });
          results.querySelector(".recipe-grid").replaceChildren(...found.map((item) => item.card));
          output.textContent = found.length ? String(found.length) : config.empty;
        }
        function sample(rows, size) {
          for (let i = rows.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [rows[i], rows[j]] = [rows[j], rows[i]];
          }
          return rows.slice(0, size);
        }
        for (const grid of main.querySelectorAll("[data-picks]")) {
          grid.replaceChildren(...sample(Array.from(grid.children), Number(grid.dataset.picks)));
        }
        if (config.seasonal) {
          const { months, min, size } = config.seasonal;
          const month = (/* @__PURE__ */ new Date()).getMonth() + 1;
          const slugs = new Set(months[month] || []);
          const available = cards.filter((card) => slugs.has(card.dataset.catalogItem));
          const section = main.querySelector("#hub-seasonal");
          if (available.length < min) section.setAttribute("data-unavailable", "");
          else section.querySelector(".recipe-grid").replaceChildren(...sample(available, size).map((card) => card.cloneNode(true)));
        }
        input.value = params.get("q") || "";
        input.addEventListener("input", show);
        show();
        if (input.value) main.querySelector(".hub-discovery").scrollIntoView();
      }
      function directoryPage(html, suffix, title, lead, rows) {
        const pageTitle = title + " | Tabelia";
        const url = "https://tabelia.app" + rows[0].href.replace(/[^/]+\/$/, "") + suffix;
        const schema = {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: title,
          url,
          mainEntity: { "@type": "ItemList", numberOfItems: rows.length, itemListElement: rows.map((r, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: "https://tabelia.app" + r.href
          })) }
        };
        return html.replace(/<title>[^<]*<\/title>/, () => "<title>" + pageTitle + "</title>").replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "").replace("</head>", () => '<script type="application/ld+json">' + safe(schema) + "</script></head>").replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*/g, (tag, start, key) => {
          const values = {
            "og:url": url,
            "og:title": pageTitle,
            "twitter:title": pageTitle,
            "og:image:alt": title,
            "og:image": rows[0].photo,
            "twitter:image": rows[0].photo,
            "og:description": lead,
            description: lead,
            "twitter:description": lead
          };
          return Object.hasOwn(values, key) ? start + values[key] : tag;
        }).replace(
          /<link rel="(?:canonical|alternate)"[^>]*>|<details class="language-switcher">[\s\S]*?<\/details>/g,
          (block) => block.replace(/href="([^"]+)"/g, (_, href) => 'href="' + href + suffix + '"')
        );
      }
      module.exports = function catalog(html, market, read, directories) {
        const m = market === "gb" ? "uk" : market;
        const root = "/" + m + "/";
        const base = root + ({ it: "ricette", fr: "recettes", es: "recetas" }[m] || "recipes") + "/";
        const [label, line, accent, lead, unit, , find, search, placeholder, explore, choose, cuisines, taglines, standards, about, description, topics, notes, season, now, today, all, empty, breadcrumb] = texts[m];
        const [tips, mains, coach, bio, saved, saves, total, results] = labels[m];
        const home = require_edition_home_layout().words[m];
        const reference = read("recipes/index.html");
        const source = JSON.parse(read("recipes/search-index.json"));
        const bySlug = new Map(source.map((item) => [item.slug, item]));
        const keys = ["italian", "french", "spanish", "japanese"];
        const localized = /* @__PURE__ */ new Map();
        if (m === "it" || m === "en" || m === "uk") {
          for (const item of JSON.parse(read(base.slice(1) + "search-index.json"))) {
            const text = [...item.names, ...item.ingredients, item.subtitle].join(" ");
            localized.set(item.slug, { title: escape(item.title), terms: escape(text) });
          }
        }
        const translated = new RegExp("^" + base + "([a-z0-9-]+)/$");
        for (const [, url, attrs, inner] of html.matchAll(/<a class="recipe-card" href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>/g)) {
          const slug = url.match(translated)?.[1];
          const title = inner.match(/class="recipe-card-title">([^<]+)<\/span>/)?.[1];
          if (slug && title && !localized.has(slug)) localized.set(slug, { title, terms: attrs.match(/data-ingredients="([^"]*)"/)?.[1] || "" });
        }
        const rows = Array.from(localized, ([slug, data]) => {
          const original = bySlug.get(slug);
          if (!original) throw Error("Unknown recipe " + slug);
          const country = original.cuisineCode.toLowerCase();
          if (!keys.includes(country)) throw Error("Unknown cuisine " + country);
          const photo = escape(original.hero);
          const href = base + slug + "/";
          const title = data.title;
          const thumb = '<img src="' + photo + '" width="640" height="480" loading="lazy" alt="">';
          const body = thumb + '<span class="recipe-card-title">' + title + "</span>";
          const card = '<a class="recipe-card" href="' + href + '" data-catalog-item="' + slug + '" data-cuisine="' + country + '" data-ingredients="' + data.terms + '">' + body + "</a>";
          const visual = '<img src="' + photo + '" width="640" height="480" decoding="async" fetchpriority="high" alt=""><span><strong>' + title + "</strong></span>";
          return { slug, href, country, card, body, title, visual, course: original.course, photo };
        });
        if (!rows.length) throw Error("Empty catalogue " + market);
        const badge = required(reference, /(<a href="https:\/\/apps.apple.com[^>]*class="appstore-badge"[\s\S]*?<\/a>)/).replace("apps.apple.com/jp/app", "apps.apple.com/app").replace("web_hub_ja", "web_hub_" + m);
        const app = '<div class="app-cta"><img class="app-cta-chef" src="/chef/chef-authen-welcome.png" alt="Chef Authen" width="72" height="72" loading="lazy"><div class="app-cta-body"><p class="app-cta-kicker">Tabelia App</p><h2>' + home.app + '</h2><p class="app-cta-lead">' + home.appNote + "</p>" + badge + "</div></div>";
        const intro = '<section class="chef-intro"><img class="chef-portrait" src="/chef/chef-authen-welcome.png" alt="Chef Authen" width="128" height="128" loading="lazy"><div class="chef-intro-body"><p class="chef-intro-label">' + coach + '</p><h2 class="chef-intro-name">Chef Authen</h2><p class="chef-intro-desc">' + bio + "</p></div></section>";
        const page = (href) => read(href.slice(1) + "index.html");
        const crumbs = (...parts) => '<nav class="breadcrumb" aria-label="' + breadcrumb + '">' + parts.join(" / ") + "</nav>";
        const css = "<style>[data-recipe-catalog] [hidden]{display:none!important} [data-recipe-catalog] .recipe-hub-title-line{white-space:normal;text-wrap:balance} [data-recipe-catalog] .catalog-search input{width:100%;min-height:54px;border:0;padding:.7rem 1.1rem;scroll-margin-top:9rem} [data-recipe-catalog] .hub-discovery>*{min-width:0} [data-recipe-catalog] :is(h1,h2,.recipe-card-title,.feature-card,.note-card){overflow-wrap:anywhere}</style>";
        if (!html.includes("<main>")) throw Error("Unexpected catalogue layout " + base);
        const shell = (body, hub2 = true) => html.replace(/<main>[\s\S]*?<\/main>/, () => "<main data-recipe-catalog>" + body + "</main>").replace("container-recipe recipe-list-page", hub2 ? "container-recipe recipe-hub-page" : "container-recipe recipe-list-page").replace("</head>", () => css + "</head>");
        function add(suffix, title, summary, items, body, hub2 = false) {
          const url = base + suffix;
          if (directories.has(url)) throw Error("Duplicate catalog page " + url);
          let result = directoryPage(shell(body, hub2), suffix, title, summary, items);
          if (suffix === "hodie/") result = result.replace("container-recipe recipe-list-page", "container-recipe recipe-list-page hodie-page").replace("</head>", '<link rel="stylesheet" href="/recipes/hodie.css"><link rel="stylesheet" href="/recipes/hodie-today.css"></head>');
          directories.set(url, result);
        }
        function note(row) {
          const text = page(row.href).match(/<aside class="recipe-trivia">[\s\S]*?<\/div>\s*<p>([\s\S]*?)<\/p>/)?.[1];
          if (!text) return "";
          return '<a class="note-card" href="' + row.href + '"><span class="note-card-text">' + text.replace(/<[^>]+>/g, "") + '</span><span class="note-card-dish"><img class="note-card-photo" src="' + row.photo + '" loading="lazy" alt=""><span class="note-card-names"><span class="note-card-title">' + row.title + "</span></span></span></a>";
        }
        function collections(jp) {
          const cards2 = Array.from(jp.matchAll(/<a class="feature-card" href="([^"]+)">[\s\S]*?<\/a>/g), ([card, href]) => {
            const picker = required(page(href), /(<details class="language-switcher">[\s\S]*?<\/details>)/);
            const local = required(picker, new RegExp('href="(' + root + '[^"]+)"'));
            const feature = page(local);
            const title = required(feature, /<h1[^>]*>([^<]+)<\/h1>/);
            const summary = required(feature, /<p class="recipe-index-lead">([^<]+)<\/p>/);
            const count = (feature.match(/<a class="recipe-card" href=/g) || []).length;
            return '<a class="feature-card" href="' + local + '">' + required(card, /(<p class="eyebrow">[^<]+<\/p>)/) + "<strong>" + title + '</strong><span class="feature-card-count">' + count + " " + unit + '</span><span class="feature-card-lead">' + summary + "</span></a>";
          });
          return cards2.length ? '<section class="hub-section">' + heading("COLLECTIONS", home.collections) + '<div class="feature-grid">' + cards2.join("") + "</div></section>" : "";
        }
        function savedRecipes(index) {
          const cards2 = Array.from(reference.matchAll(/<a class="recipe-card" href="\/recipes\/([^/]+)\/" data-recipe-save-card="([^"]+)">[\s\S]*?<\/a>/g), ([card, slug, id]) => {
            const row = index.get(slug);
            if (!row) return "";
            const n = required(card, /class="recipe-card-caption">[^<]*?(\d+)/);
            return '<a class="recipe-card" href="' + row.href + '" data-recipe-save-card="' + id + '">' + row.body + '<span class="recipe-card-caption">' + saves.replace("{n}", n) + "</span></a>";
          }).join("");
          return cards2 ? '<section class="hub-section hub-feature-section" id="hub-saved" data-recipe-save-summary data-days="30" data-one="' + saves + '" data-other="' + saves + '" data-number-locale="' + (m === "uk" ? "en-GB" : m) + '">' + heading("TABELISTAS\u2019 PICKS", saved) + '<div class="recipe-grid">' + cards2 + "</div></section>" : "";
        }
        function categories(key, jp, items, name) {
          const links2 = [];
          const usedPhotos = /* @__PURE__ */ new Set();
          const sections2 = ["course", "region"].map((type, i) => {
            const pattern = new RegExp('<a class="' + type + '-card" href="/recipes/' + key + "/" + type + '/([a-z-]+)/"', "g");
            const cards2 = Array.from(jp.matchAll(pattern), ([, slug]) => {
              const suffix = key + "/" + type + "/" + slug + "/";
              const title = type === "course" ? courseNames[slug] : regionNames[key][slug];
              if (!title) throw Error("Missing category label " + suffix);
              const ids = new Set(Array.from(read("recipes/" + suffix + "index.html").matchAll(/<a class="recipe-card" href="\/recipes\/([^/]+)\/"/g), (match) => match[1]));
              const matches = items.filter((row) => ids.has(row.slug));
              if (!matches.length) throw Error("Empty category " + m + "/" + suffix);
              const full = title + " \xB7 " + name;
              const count = matches.length + " " + unit;
              add(
                suffix,
                full,
                full + " \xB7 " + count,
                matches,
                crumbs(link(base, label), link(base + key + "/", name), title) + '<h1 class="page-title display-serif">' + full + '</h1><p class="recipe-index-lead">' + count + '</p><div class="recipe-grid" id="recipe-results">' + matches.map(dish).join("") + "</div>" + app
              );
              const href = base + suffix;
              links2.push(link(href, title));
              const cover = matches.find((row) => !usedPhotos.has(row.photo)) || matches[0];
              usedPhotos.add(cover.photo);
              return '<a class="' + type + '-card" href="' + href + '"><span class="' + type + `-card-photo" style="background-image:url('` + cover.photo + `')" role="img" aria-label="` + title + '"></span><span class="' + type + '-card-body"><span class="' + type + '-card-title">' + title + '</span><span class="' + type + '-card-count">' + count + ' <span aria-hidden="true">\u2192</span></span></span></a>';
            });
            return '<section class="hub-section">' + heading("EXPLORE BY " + type.toUpperCase(), facetTitles[m][i]) + '<div class="' + type + '-grid">' + cards2.join("") + "</div></section>";
          });
          return { links: links2.join(""), sections: sections2.join("") };
        }
        const hodieTitle = '<span class="hodie-name" lang="la">Hodie</span><span class="hodie-gloss">' + home.today + "</span>";
        function hodieCard(row, item, showCourse = false) {
          const minutes = required(item, /data-minutes="(\d+)"/);
          const cuisine = bySlug.get(row.slug).cuisineCode;
          const course = showCourse ? '<span class="hodie-card-course">' + courseNames[row.course] + "</span>" : "";
          return '<a class="recipe-card hodie-card" href="' + row.href + '" data-cuisine="' + cuisine + '" data-minutes="' + minutes + '">' + row.body.replace('<span class="recipe-card-title">', course + '<span class="recipe-card-title">') + '<span class="hodie-card-time">' + minutes + " min</span></a>";
        }
        function hodieDirectory() {
          const jp = read("recipes/hodie/index.html");
          const index = new Map(rows.map((row) => [row.slug, row]));
          const selected = [], links2 = [], groups = [];
          const time = { it: "Tutte le durate", fr: "Toutes les dur\xE9es", es: "Cualquier duraci\xF3n" }[m] || "Any duration";
          for (const [, id, cuisine, section] of jp.matchAll(/<section class="hodie-group" id="([^"]+)" data-cuisine="(\w+)"[^>]*>([\s\S]*?)<\/section>/g)) {
            const cards2 = [];
            for (const [item, slug] of section.matchAll(/<a class="recipe-card hodie-card" href="\/recipes\/([^/]+)\/"[^>]*>/g)) {
              const row = index.get(slug);
              if (!row) continue;
              cards2.push(hodieCard(row, item));
              selected.push(row);
            }
            if (!cards2.length) continue;
            const name = cuisines[keys.indexOf(cuisine.toLowerCase())];
            const title = courseNames[id.slice(cuisine.length + 1)];
            const numeral = required(section, /(<span class="hodie-numeral">[^<]+<\/span>)/);
            links2.push(link("#" + id, numeral + title + "<small>" + name + "</small>"));
            groups.push('<section class="hodie-group" id="' + id + '"><h2 class="hodie-group-title">' + numeral + '<span class="hodie-group-label">' + title + '</span><span class="hodie-group-cuisine">' + name + '</span><span class="hodie-group-count"></span></h2><div class="recipe-grid">' + cards2.join("") + "</div></section>");
          }
          const filter = required(jp, /(<script>\(function\(\)\{\s*var root=document.getElementById\('hodie-list'\)[\s\S]*?<\/script>)/).replaceAll("+'\u54C1'", "+' " + unit + "'");
          const chips = (type, choices2) => '<div class="hodie-chips' + (type === "time" ? " hodie-chips-time" : "") + '" role="group" aria-label="' + choices2[0][1] + '">' + choices2.map(([key, name]) => '<button type="button" class="hodie-chip" data-hodie-filter="' + type + '" data-key="' + key + '">' + name + ' <span class="hodie-chip-count"></span></button>').join("") + "</div>";
          const choices = [...new Set(selected.map((r) => bySlug.get(r.slug).cuisineCode))].map((key) => [key, cuisines[keys.indexOf(key.toLowerCase())]]);
          const menu = new Map(selected.map((row) => [row.slug, bySlug.get(row.slug)]));
          const daily = require_edition_home_layout().dailyCard(read, base, menu, home);
          add(
            "hodie/",
            home.today,
            home.today + " \xB7 " + selected.length + " " + unit,
            selected,
            crumbs(link(base, label), home.today) + '<header class="hodie-hero"><h1 class="hodie-title">' + hodieTitle + '</h1><p class="hodie-hero-stat"><strong>' + selected.length + "</strong><span>" + unit + "</span></p></header>" + daily + '<div class="hodie-filters">' + chips("cuisine", [["", all], ...choices]) + chips("time", [["", time], ["60", "\u2264 60 min"], ["120", "\u2264 120 min"], ["over120", "> 120 min"]]) + '<nav class="hodie-course-nav">' + links2.join("") + '</nav><p class="hodie-result" aria-live="polite" id="hodie-result-count"></p></div><div id="hodie-list">' + groups.join("") + '<p id="hodie-empty" hidden>' + empty + "</p></div>" + app + filter
          );
          return selected.length;
        }
        const hodieCount = hodieDirectory();
        function hub(jp, items, name, summary, nav) {
          const index = new Map(items.map((row) => [row.slug, row]));
          const hero = index.get(required(jp, /class="recipe-hub-visual" href="\/recipes\/([^/]+)\//)) || items[0];
          const seasonal = pool(jp, "seasonal");
          const config = { empty, seasonal };
          if (!name) {
            config.keys = keys;
            config.routes = Array.from(directories.keys(), (url) => url.slice(base.length));
          }
          const totalCount = !name && jp.match(/data-recipe-save-total-value>([\d,]+)</)?.[1];
          const totalLine = totalCount ? '<p class="recipe-hub-saves" data-recipe-save-total data-min="50">' + total + " <strong data-recipe-save-total-value>" + totalCount + "</strong></p>" : "";
          const chefNotes = picks(jp, "notes", index, note);
          if (!chefNotes) throw Error("No localized notes for " + m + " " + name);
          const main = picks(jp, "main-dishes", index);
          const hodie = picks(jp, "hodie", index, (row, item) => hodieCard(row, item, true));
          return (name ? crumbs(link(base, label), name) : crumbs(link(root, "Tabelia"), label)) + '<section class="recipe-hub-hero"><div class="recipe-hub-copy"><p class="eyebrow">TABELIA \xB7 ' + label.toUpperCase() + '</p><h1><span class="recipe-hub-title-line">' + (name || line) + '</span> <span class="recipe-hub-title-line recipe-hub-title-accent">' + accent + "</span></h1><p>" + summary + '</p><p class="recipe-hub-stat"><strong>' + items.length + "</strong><span>" + unit + "</span></p>" + totalLine + '</div><a class="recipe-hub-visual" href="' + hero.href + '">' + hero.visual + '</a></section><section class="hub-discovery" aria-labelledby="hub-search-title"><div><p class="eyebrow">' + find + '</p><h2 id="hub-search-title">' + search + '</h2></div><div class="catalog-search" role="search"><input type="search" id="search" data-catalog-query class="header-search-input" placeholder="' + placeholder + '" autocomplete="off" aria-label="' + search + '"></div><nav class="hub-quick-links" aria-label="' + (name ? facetTitles[m].join(" \xB7 ") : choose) + '">' + nav.links + '</nav></section><section class="hub-section" id="recipe-results" hidden><div class="hub-section-heading"><h2>' + results + '</h2><output aria-live="polite" data-result-count></output></div><div class="recipe-grid"></div></section>' + (!name ? nav.sections : "") + '<section class="hub-principles"><div class="hub-principles-copy"><p class="eyebrow">' + standards + "</p><h2>" + about + "</h2><p>" + description + '</p></div><ol class="hub-principle-list">' + topics.map((t, i) => "<li><span>0" + (i + 1) + "</span><div><h3>" + t + "</h3><p>" + notes[i] + "</p></div></li>").join("") + "</ol></section>" + (seasonal ? '<section class="hub-section hub-feature-section" id="hub-seasonal" hidden>' + heading(season, now) + '<div class="recipe-grid"></div></section>' : "") + (hodie ? '<section class="hub-section hodie-section" id="hub-hodie"><div class="hub-section-heading"><h2 class="hodie-title">' + hodieTitle + "</h2></div>" + hodie + '<p class="hodie-more">' + link(base + "hodie/", today + " \xB7 " + hodieCount + " " + unit + " \u2192") + "</p></section>" : "") + (!name ? "<!-- weekly -->" + savedRecipes(index) : "") + '<section class="hub-section" id="hub-notes">' + heading("CHEF\u2019S NOTES", tips) + chefNotes + "</section>" + (name ? nav.sections + collections(jp) : "") + (main ? '<section class="hub-section" id="hub-main-dishes">' + heading("MAIN DISHES", mains) + main + "</section>" : "") + intro + app + "<template data-search-index>" + items.map((r) => r.card).join("") + "</template><script>(" + browse.toString() + ")(" + safe(config) + ")</script>";
        }
        const cards = [], links = [];
        for (const [i, key] of keys.entries()) {
          const jp = read("recipes/" + key + "/index.html");
          const items = rows.filter((row) => row.country === key);
          const name = cuisines[i], suffix = key + "/";
          const nav = categories(key, jp, items, name);
          add(suffix, name, taglines[i], items, hub(jp, items, name, taglines[i], nav), true);
          links.push(link(base + suffix, name));
          const card = required(reference, new RegExp('(<a class="cuisine-card" href="/recipes/' + key + '/"[\\s\\S]*?</a>)'));
          cards.push(card.replace(">\u548C\u98DF<", ">Washoku<").replace("/recipes/" + suffix, base + suffix).replace(/aria-label="[^"]+"/, 'aria-label="' + name + '"').replace(/(class="cuisine-card-title">)[^<]*/, "$1" + name).replace(/(class="cuisine-card-tagline">)[^<]*/, "$1" + taglines[i]).replace(/(class="cuisine-card-count">)[^<]*/, "$1" + items.length + " " + unit + " "));
        }
        const sections = '<section class="hub-section">' + heading(explore, choose) + '<div class="cuisine-grid">' + cards.join("") + "</div></section>";
        return shell(hub(reference, rows, null, lead, { links: links.join(""), sections })).replace("</head>", '<link rel="stylesheet" href="/recipes/hodie.css"></head>').replace("</body>", () => required(reference, /(<script type="application\/json" id="recipe-save-config">[^<]+<\/script>)/) + '<script src="/recipe-save.js" defer></script></body>');
      };
    }
  });

  // ../../scripts/lib/edition-detail-layout.cjs
  var require_edition_detail_layout = __commonJS({
    "../../scripts/lib/edition-detail-layout.cjs"(exports, module) {
      "use strict";
      var roots = { en: "en/recipes", uk: "uk/recipes", it: "it/ricette", fr: "fr/recettes", es: "es/recetas" };
      var english = {
        recipes: "Recipes",
        authentic: "Authentic recipe",
        difficulty: "Difficulty",
        total: "Total",
        serves: "Serves",
        prep: "Prep",
        cook: "Cook",
        wait: "Rest",
        save: "Want to cook",
        by: "Tabelia Editorial Team",
        score: "Authenticity",
        scoreNote: "The score is for the original ingredients and method. Substitutions can change the flavour or texture.",
        share: "Share this recipe",
        copy: "Copy link",
        copied: "Link copied",
        failed: "Select and copy the link",
        more: "Related recipes",
        trivia: "Did you know?",
        italian: "Italian cuisine",
        japanese: "Japanese cuisine",
        spanish: "Spanish cuisine",
        french: "French cuisine"
      };
      var words = {
        en: { ...english, scoreNote: english.scoreNote.replace("flavour", "flavor") },
        uk: english,
        it: {
          recipes: "Ricette",
          authentic: "Ricetta tradizionale",
          difficulty: "Difficolt\xE0",
          total: "Totale",
          serves: "Porzioni",
          prep: "Preparazione",
          cook: "Cottura",
          wait: "Riposo",
          save: "Da provare",
          by: "Redazione di Tabelia",
          score: "Autenticit\xE0",
          scoreNote: "Il punteggio si riferisce agli ingredienti e al procedimento originali. Le sostituzioni possono cambiare il sapore o la consistenza.",
          share: "Condividi la ricetta",
          copy: "Copia link",
          copied: "Link copiato",
          failed: "Seleziona e copia il link",
          more: "Ricette correlate",
          trivia: "Lo sapevi?",
          italian: "Cucina italiana",
          japanese: "Cucina giapponese",
          spanish: "Cucina spagnola",
          french: "Cucina francese"
        },
        fr: {
          recipes: "Recettes",
          authentic: "Recette traditionnelle",
          difficulty: "Difficult\xE9",
          total: "Total",
          serves: "Personnes",
          prep: "Pr\xE9paration",
          cook: "Cuisson",
          wait: "Repos",
          save: "\xC0 essayer",
          by: "La r\xE9daction de Tabelia",
          score: "Authenticit\xE9",
          scoreNote: "La note correspond aux ingr\xE9dients et \xE0 la m\xE9thode d\u2019origine. Une substitution peut modifier le go\xFBt ou la texture.",
          share: "Partager la recette",
          copy: "Copier le lien",
          copied: "Lien copi\xE9",
          failed: "S\xE9lectionnez et copiez le lien",
          more: "Recettes associ\xE9es",
          trivia: "Le saviez-vous ?",
          italian: "Cuisine italienne",
          japanese: "Cuisine japonaise",
          spanish: "Cuisine espagnole",
          french: "Cuisine fran\xE7aise"
        },
        es: {
          recipes: "Recetas",
          authentic: "Receta tradicional",
          difficulty: "Dificultad",
          total: "Total",
          serves: "Raciones",
          prep: "Preparaci\xF3n",
          cook: "Cocci\xF3n",
          wait: "Reposo",
          save: "Quiero cocinarla",
          by: "Redacci\xF3n de Tabelia",
          score: "Autenticidad",
          scoreNote: "La puntuaci\xF3n corresponde a los ingredientes y al m\xE9todo originales. Las sustituciones pueden cambiar el sabor o la textura.",
          share: "Compartir la receta",
          copy: "Copiar enlace",
          copied: "Enlace copiado",
          failed: "Selecciona y copia el enlace",
          more: "Recetas relacionadas",
          trivia: "\xBFSab\xEDas que\u2026?",
          italian: "Cocina italiana",
          japanese: "Cocina japonesa",
          spanish: "Cocina espa\xF1ola",
          french: "Cocina francesa"
        }
      };
      function escape(value) {
        return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      }
      function schema(html) {
        for (const [, text] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
          const item = JSON.parse(text);
          if (item["@type"] === "Recipe") return item;
        }
      }
      function minutes(time) {
        const match = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(time);
        return match ? Number(match[1] || 0) * 60 + Number(match[2] || 0) : null;
      }
      function duration(n) {
        return [n >= 60 && Math.floor(n / 60) + " h", (n % 60 > 0 || !n) && n % 60 + " min"].filter(Boolean).join(" ");
      }
      function facts(data, stars, t) {
        const total = minutes(data.totalTime), prep = minutes(data.prepTime), cook = minutes(data.cookTime);
        const parts = prep !== null && cook !== null && prep + cook <= total ? [["prep", prep], ["cook", cook], ["inactive", total - prep - cook]].filter(([, n]) => n > 0) : [];
        const rows = [
          [t.total, duration(total), ""],
          [t.difficulty, stars, ' class="recipe-facts-stars"'],
          [t.serves, escape(data.recipeYield).replace(/^(\d+)\s+(?:servings?|persone|porzioni|personnes?|personas?|raciones)$/i, "$1"), " data-recipe-servings"]
        ];
        const cells = rows.map(([label2, v, attrs]) => '<div class="recipe-facts-cell"><dt>' + label2 + "</dt><dd" + attrs + ">" + v + "</dd></div>").join("");
        const label = (k) => k === "inactive" ? t.wait : t[k];
        const legend = parts.length > 1 ? '<div class="recipe-facts-bar" aria-hidden="true">' + parts.map(([k, n]) => '<span class="is-' + k + '" style="flex-grow:' + n + '"></span>').join("") + '</div><ul class="recipe-facts-legend">' + parts.map(([k, n]) => '<li class="is-' + k + '">' + label(k) + " " + duration(n) + "</li>").join("") + "</ul>" : "";
        const chips = [[t.difficulty, stars], [t.total, duration(total)], ...parts.map(([k, n]) => [label(k), duration(n)]), [t.serves, rows[2][1]]];
        return {
          facts: '<div class="recipe-facts"><dl class="recipe-facts-row">' + cells + "</dl>" + legend + "</div>",
          meta: '<div class="recipe-meta">' + chips.map(([k, v]) => '<span class="meta-chip"><span class="meta-chip-label">' + k + "</span>" + v + "</span>").join("") + "</div>"
        };
      }
      var cardCache = /* @__PURE__ */ new Map();
      function related(original, root, read, t) {
        const section = original.match(/<section class="related-section">[\s\S]*?<\/section>/)?.[0] || "";
        const cards = [];
        const urls = /* @__PURE__ */ new Set();
        for (const [, slug] of section.matchAll(/href="\/recipes\/([a-z0-9-]+)\/"/g)) {
          const url = "/" + root + "/" + slug + "/";
          if (urls.has(url)) continue;
          urls.add(url);
          if (!cardCache.has(url)) {
            let page;
            try {
              page = read(url.slice(1) + "index.html");
            } catch (err) {
              if (err.code !== "ENOENT") throw err;
            }
            const data = page && schema(page);
            const src = page?.match(/<img class="recipe-hero" src="([^"]+)"/)?.[1];
            cardCache.set(url, data && src ? '<a class="recipe-card" href="' + url + '"><img class="recipe-card-photo" src="' + src + '" width="480" height="320" style="object-fit:cover;width:100%;height:auto;aspect-ratio:3/2" alt="" loading="lazy"><span class="recipe-card-title">' + escape(data.name) + "</span></a>" : "");
          }
          if (cardCache.get(url)) cards.push(cardCache.get(url));
          if (cards.length === 3) break;
        }
        return cards.length ? '<section class="related-section"><div class="related-group"><h2>' + t.more + '</h2><div class="recipe-grid">' + cards.join("") + "</div></div></section>" : "";
      }
      module.exports = function detail(html, market, read, slug) {
        if (!html.includes('class="recipe-article"') || html.includes("data-edition-detail")) return html;
        const root = roots[market], t = words[market], data = schema(html);
        if (!data || !root || !/^[a-z0-9-]+$/.test(slug)) throw Error("Invalid localized recipe " + market + " " + slug);
        const original = read("recipes/" + slug + "/index.html");
        const cuisine = original.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0].match(/href="\/recipes\/(italian|japanese|french|spanish)\/"/)?.[1];
        const stars = original.match(/class="recipe-facts-stars">([★☆]{5})</)?.[1];
        if (!cuisine || !stars || minutes(data.totalTime) === null) throw Error("Missing recipe facts: " + slug);
        const name = escape(data.name);
        const existingCrumb = html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0];
        const course = existingCrumb?.match(/<a href="\/[a-z]{2}\/(?:recipes|ricette)\/(?:course|portata)\/[a-z-]+\/">[^<]+<\/a>/)?.[0];
        const crumbs = '<nav class="breadcrumb" aria-label="' + t.recipes + '"><a href="/' + root + '/">' + t.recipes + '</a> / <a href="/' + root + "/" + cuisine + '/">' + t[cuisine] + "</a> / " + (course ? course + " / " : "") + name + "</nav>";
        const mobile = facts(data, stars, t);
        const legacy = html.includes('class="recipe-facts"');
        let h = html.replace(/<nav class="breadcrumb"[\s\S]*?<\/nav>/, "").replace('<article class="recipe-article">', () => crumbs + '<article class="recipe-article" data-edition-detail>');
        h = h.replace("</head>", "<style>.recipe-article[data-edition-detail] .recipe-title,.recipe-article[data-edition-detail] .recipe-facts dd{overflow-wrap:anywhere;white-space:normal}.recipe-article[data-edition-detail] .recipe-facts-stars{white-space:nowrap}</style></head>");
        if (legacy) return h.replace(/<div class="recipe-facts">[\s\S]*?<\/dl>(?:<div class="recipe-facts-bar"[\s\S]*?<\/ul>)?<\/div>/, () => mobile.facts);
        const originalName = original.match(/class="recipe-title-original">([^<]+)</)?.[1];
        const showOriginal = originalName && !/[ぁ-鿿]/.test(originalName) && originalName.toLowerCase() !== name.toLowerCase();
        const title = showOriginal ? '<span class="recipe-title-original">' + originalName + '</span><span class="recipe-subtitle">' + name + "</span>" : '<span class="recipe-title-original">' + name + "</span>";
        const save = original.match(/<button type="button" class="recipe-save"[^>]*>[\s\S]*?<\/button>/)?.[0];
        const config = original.match(/<script type="application\/json" id="recipe-save-config">[^<]+<\/script>/)?.[0];
        const button = save && config ? save.replace('data-locale="ja"', 'data-locale="' + (market === "uk" ? "en" : market) + '"').replace('data-number-locale="ja-JP"', 'data-number-locale="' + data.inLanguage + '"').replace(/<span class="recipe-save-label">[^<]+<\/span>/, '<span class="recipe-save-label">' + t.save + "</span>") : "";
        if (button) h = h.replace("</body>", () => config + '<script src="/recipe-save.js" defer></script></body>');
        h = h.replace(/<header class="recipe-heading">[\s\S]*?<\/header>/, () => '<header class="recipe-heading"><p class="eyebrow">' + t.authentic + '</p><h1 class="recipe-title display-serif">' + title + "</h1></header>" + mobile.facts + button).replace(/<div class="recipe-origin-body">\s*<p class="eyebrow">[^<]*<\/p>/, () => '<div class="recipe-origin-body">' + mobile.meta);
        const byline = '<div class="recipe-byline"><span>' + t.by + "</span></div>";
        const score = original.match(/class="authenticity-meter-value"[^>]*>(\d+)</)?.[1];
        const meter = score ? '<section class="recipe-customizer" aria-labelledby="customizer-title"><div class="authenticity-meter"><span class="authenticity-meter-value">' + score + '</span><span class="authenticity-meter-unit">/ 100</span></div><div class="recipe-customizer-copy"><h2 id="customizer-title">' + t.score + "</h2><p>" + t.scoreNote + "</p></div></section>" : "";
        h = h.replace('<nav class="recipe-jump-nav">', () => byline + meter + '<nav class="recipe-jump-nav">').replace(/(<div class="ingredients-heading"><h2>[^<]+)(<\/h2>)/, (_, start, end) => start + " (" + escape(data.recipeYield) + ")" + end);
        const share = '<div class="recipe-share-end" data-section-sentinel="steps_end"><div class="recipe-share" data-recipe-share role="group" aria-label="' + t.share + '" data-share-title="' + name + '" data-share-url="' + escape(data.url) + '" data-share-slug="' + slug + '" data-share-locale="' + (market === "uk" ? "en" : market) + '" data-share-copy-label="' + t.copy + '" data-share-copied="' + t.copied + '" data-share-failed="' + t.failed + '"></div><script src="/recipe-share.js" defer></script></div>';
        h = h.replace('<section class="recipe-story ', () => share + '<section class="recipe-story ');
        h = h.replace(/(<div class="recipe-story-copy">)([\s\S]*?)(<\/div>\s*<\/section>)/, (_, start, body, end) => {
          const paragraphs = body.match(/<p>[^<]*<\/p>/g);
          if (!paragraphs || paragraphs.length < 2 || !body.endsWith(paragraphs.at(-1))) return _;
          const trivia = paragraphs.at(-1);
          return start + body.slice(0, -trivia.length) + end + '<aside class="recipe-trivia"><div class="chef-trivia-head"><img class="chef-avatar" src="/chef/chef-authen-tip.png" alt="Chef Authen" width="52" height="52" loading="lazy"><h2>' + t.trivia + "</h2></div>" + trivia + "</aside>";
        });
        const cards = related(original, root, read, t);
        return h.replace('<section class="reviews-section"', () => cards + '<section class="reviews-section"');
      };
    }
  });

  // ../../scripts/lib/edition-page-layout.cjs
  var require_edition_page_layout = __commonJS({
    "../../scripts/lib/edition-page-layout.cjs"(exports, module) {
      "use strict";
      var fs = __require("node:fs");
      var path = __require("node:path");
      var home = require_edition_home_layout();
      var catalog = require_edition_catalog_layout();
      var detail = require_edition_detail_layout();
      var copy = {
        en: ["recipes", "collections", "articles", "Recipes", "Collections", "Articles", "Search recipes and ingredients", "All recipes", "Italian cooking", "French cooking", "Spanish cooking", "Japanese cooking", "For cooks who care about the details.", "About", "Support", "Privacy", "Terms", "Italy", "France", "Spain", "All topics", "Cooking basics", "Ingredients & tools", "Food & dining", "Daily life", "Festivals", "Crafts & trades", "Series", "All articles", "No matching articles.", "Clear filters", "More collections", "Lessons", "Topic", "Country", "Pages", "Cooking techniques, everyday meals, local traditions and the people behind them.", "All countries"],
        it: ["ricette", "speciali", "articoli", "Ricette", "Speciali", "Articoli", "Cerca ricette e ingredienti", "Tutte le ricette", "Cucina italiana", "Cucina francese", "Cucina spagnola", "Cucina giapponese", "Per chi cucina con cura.", "Chi siamo", "Assistenza", "Privacy", "Condizioni", "Italia", "Francia", "Spagna", "Tutti i temi", "Basi di cucina", "Ingredienti e utensili", "Cibo e convivialit\xE0", "Vita quotidiana", "Feste", "Arti e mestieri", "Serie", "Tutti gli articoli", "Nessun articolo trovato.", "Azzera filtri", "Altri speciali", "Lezioni", "Tema", "Paese", "Pagine", "Tecniche di cucina, tradizioni locali e storie di chi le porta in tavola.", "Tutti i paesi"],
        fr: ["recettes", "dossiers", "articles", "Recettes", "Dossiers", "Articles", "Rechercher une recette ou un ingr\xE9dient", "Toutes les recettes", "Cuisine italienne", "Cuisine fran\xE7aise", "Cuisine espagnole", "Cuisine japonaise", "Pour celles et ceux qui aiment prendre le temps de cuisiner.", "\xC0 propos", "Aide", "Confidentialit\xE9", "Conditions", "Italie", "France", "Espagne", "Tous les th\xE8mes", "Bases de la cuisine", "Ingr\xE9dients et ustensiles", "\xC0 table", "Vie quotidienne", "F\xEAtes", "Savoir-faire", "S\xE9ries", "Tous les articles", "Aucun article trouv\xE9.", "Effacer les filtres", "Autres dossiers", "Le\xE7ons", "Th\xE8me", "Pays", "Pages", "Les gestes en cuisine, les traditions locales et les histoires de celles et ceux qui les font vivre.", "Tous les pays"],
        es: ["recetas", "especiales", "articulos", "Recetas", "Especiales", "Art\xEDculos", "Buscar recetas e ingredientes", "Todas las recetas", "Cocina italiana", "Cocina francesa", "Cocina espa\xF1ola", "Cocina japonesa", "Para quienes disfrutan cocinando con esmero.", "Sobre Tabelia", "Ayuda", "Privacidad", "Condiciones", "Italia", "Francia", "Espa\xF1a", "Todos los temas", "T\xE9cnicas b\xE1sicas", "Ingredientes y utensilios", "En la mesa", "Vida cotidiana", "Fiestas", "Artes y oficios", "Series", "Todos los art\xEDculos", "No hay art\xEDculos que coincidan.", "Borrar filtros", "Otros especiales", "Lecciones", "Tema", "Pa\xEDs", "P\xE1ginas", "T\xE9cnicas de cocina, costumbres locales e historias de quienes mantienen vivas las tradiciones.", "Todos los pa\xEDses"]
      };
      var cuisine = ["Italian", "French", "Spanish", "Japanese"];
      var topics = ["basics", "ingredients-tools", "culture", "life-customs", "festivals", "crafts"];
      var link = (url, label) => '<a href="' + url + '">' + label + "</a>";
      var strip = (s) => s.replace(/<[^>]*>/g, "").trim();
      var navbar = /<header class="site-header">[\s\S]*?<\/header>/;
      var picker = /<details class="language-switcher">[\s\S]*?<\/details>\s*<script src="\/language-switcher.js" defer><\/script>/;
      var part = (s, re) => {
        const a = s.match(re);
        if (!a) throw Error("Missing " + re);
        return a[1] || a[0];
      };
      var asset = (s, href) => s.includes('href="' + href + '"') ? s : s.replace("</head>", '<link rel="stylesheet" href="' + href + '"></head>');
      var crumb = (...parts) => '<nav class="breadcrumb">' + parts.join(" / ") + "</nav>";
      function frame(source, ctx, counts) {
        const { base, r, f, a, l, m } = ctx;
        const header = part(source, navbar);
        const brand = part(header, /<a href="\/" class="wordmark">[\s\S]*?<\/a>/).replace('href="/"', 'href="' + base + '"');
        const search = part(header, /<a class="header-search [^>]+>[\s\S]*?<\/a>/).replaceAll("\u6599\u7406\u540D\u30FB\u6750\u6599\u540D\u3092\u691C\u7D22", l[6]).replace("/recipes/search/", r + "#search");
        const today = { en: "Today\u2019s dish", uk: "Today\u2019s dish", it: "Il piatto del giorno", fr: "Le plat du jour", es: "El plato del d\xEDa" }[m];
        const panel = part(header, /<details class="recipe-menu">[\s\S]*?<\/details>/).replace("\u30EC\u30B7\u30D4", l[3]).replace(/<a class="recipe-menu-row recipe-menu-hodie"[\s\S]*?<\/a>/, (row) => row.replace("/recipes/hodie/", r + "hodie/").replace("\u4ECA\u65E5\u4F5C\u308B", today).replace(/<span class="recipe-menu-count">.*?<\/span>/, "").replace('data-cuisine=""', "")).replace(/<a class="recipe-menu-row" data-cuisine="(\w+)"[^>]+>[\s\S]*?<\/a>/g, (row, c) => {
          const i = cuisine.indexOf(c);
          if (i < 0) throw Error("Unknown cuisine " + c);
          return row.replace("data-cuisine=", "data-market-cuisine=").replace(/href="[^"]+"/, 'href="' + r + c.toLowerCase() + '/"').replace(/class="recipe-menu-label">[^<]*/, 'class="recipe-menu-label">' + l[i + 8]).replace(/class="recipe-menu-count">.*?<\/span>/, 'class="recipe-menu-count">' + counts[c] + "</span>");
        }).replace("\u3059\u3079\u3066\u306E\u30EC\u30B7\u30D4", l[7]).replace('href="/recipes/"', 'href="' + r + '"').replace(/class="recipe-menu-total">[^<]+/, 'class="recipe-menu-total">' + counts.total);
        const nav = '<nav class="site-nav">' + panel + link(f, l[4]) + link(a, l[5]) + "</nav>";
        const about = ["uk", "en", "it"].includes(m) ? link(base + (m === "it" ? "chi-siamo/" : "about/"), l[13]) : "";
        const footer = '<footer class="site-footer"><div class="footer-brand">' + brand + "<p>" + l[12] + '</p></div><nav class="footer-nav">' + link(r, l[3]) + link(f, l[4]) + link(a, l[5]) + about + link("/support/", l[14]) + link("/privacy/", l[15]) + link("/terms/", l[16]) + '</nav><p class="footer-copy">\xA9 2026 Tabelia</p></footer>';
        return (html) => {
          const language = part(html, picker);
          let next = html.replace(navbar, () => '<header class="site-header">' + brand + search + nav + language + "</header>").replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, () => footer);
          if (!next.includes('class="site-footer"')) next = next.replace("</main>", () => "</main>" + footer);
          return asset(next, part(source, /<link[^>]*href="(https:\/\/fonts.googleapis.com\/css2[^"]+)"/));
        };
      }
      function articleDirectory(html, { base, a, l, locale }, read) {
        const master = read("articles/index.html");
        const docs = /* @__PURE__ */ new Map();
        function article(url) {
          if (!docs.has(url)) docs.set(url, read(url.slice(1) + "index.html"));
          return docs.get(url);
        }
        const categories = Object.fromEntries(topics.map((k, i) => [k, l[21 + i]]));
        const countries = { Italian: l[17], French: l[18], Spanish: l[19], common: l[37] };
        function chips(labels, key) {
          return Object.entries(labels).map(([id, text]) => '<button type="button" class="article-chip' + (!id ? " is-active" : "") + '" data-filter-' + key + '="' + id + '" aria-pressed="' + !id + '">' + text + "</button>").join("");
        }
        const search = part(html, /<input type="search"[^>]*>/).replace('class="edition-search"', 'class="edition-search" data-reading-query');
        const filters = search + '<div class="article-filters" data-article-filters><div class="article-filter-row" role="group" aria-label="' + l[33] + '">' + chips({ "": l[20], ...categories }, "category") + '</div><div class="article-filter-row" role="group" aria-label="' + l[34] + '">' + chips(countries, "cuisine") + "</div></div>";
        const rows = Array.from(master.matchAll(/<article class="article-card" data-category="([^"]+)" data-cuisines="([^"]*)">[\s\S]*?<\/article>/g), ([block, topic, regions]) => {
          const url = a + part(block, /href="\/articles\/([^"]+)"/);
          const post = article(url);
          const title = strip(part(post, /<h1[^>]*>([\s\S]*?)<\/h1>/));
          const intro = strip(post.match(/<p class="learn-tagline">([\s\S]*?)<\/p>/)?.[1] || "");
          const date = block.match(/datetime="([^"]+)"/)?.[1];
          const formatted = date ? new Date(date).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "Asia/Tokyo" }) : "";
          const region = regions ? regions.split(",").map((c) => countries[c]).join(" \xB7 ") : countries.common;
          return '<article class="article-card" data-category="' + topic + '" data-cuisines="' + regions + '"><a class="article-card-main" href="' + url + '"><span class="article-card-copy"><span class="article-card-labels"><span class="article-card-category">' + categories[topic] + '</span><span class="article-card-genre">' + region + '</span></span><strong class="article-card-title">' + title + '</strong><span class="article-card-tagline">' + intro + '</span><span class="article-card-meta">' + formatted + "</span></span>" + part(block, /<span class="article-card-thumbnail">[\s\S]*?<\/span>/) + "</a></article>";
        });
        const series = Array.from(master.matchAll(/<article class="article-series-card" data-series-card>[\s\S]*?<\/article>/g), ([block]) => {
          const url = a + part(block, /href="\/articles\/([^"]+)"/);
          const seriesPage = article(url);
          const members = block.match(/<span hidden data-series-member[^>]*><\/span>/g) || [];
          for (const [, href] of seriesPage.matchAll(/class="article-card-main" href="([^"]+)"/g)) article(href);
          return '<article class="article-series-card" data-series-card><a href="' + url + '">' + part(block, /<img [^>]*>/) + '<span class="article-series-kicker">' + l[32] + " \xB7 " + members.length + '</span><strong class="article-series-title">' + strip(part(seriesPage, /<h1[^>]*>(.*?)<\/h1>/)) + '</strong><span class="article-series-description">' + strip(part(seriesPage, /<p class="recipe-index-lead">(.*?)<\/p>/)) + "</span></a>" + members.join("") + "</article>";
        });
        for (const [, url] of html.matchAll(/<a class="recipe-card" href="([^"]+)"/g)) if (!docs.has(url)) throw Error("Missing article " + url);
        const body = crumb(link(base, "Tabelia"), l[5]) + '<p class="eyebrow">TABELIA</p><h1 class="page-title display-serif">' + l[5] + '</h1><p class="recipe-index-lead">' + l[36] + "</p>" + filters + '<div class="article-index-layout"><aside class="article-series-directory" data-series-directory><h2 class="article-section-heading">' + l[27] + '</h2><div class="article-series-rail">' + series.join("") + '</div></aside><div class="article-reading-directory"><section class="article-list"><h2 class="article-section-heading">' + l[28] + '</h2><p class="article-empty" data-article-empty hidden>' + l[29] + ' <button type="button" class="article-chip" data-filter-clear>' + l[31] + '</button></p><div class="article-rows" data-article-list>' + rows.join("") + '</div><nav class="article-pagination" data-article-pagination aria-label="' + l[35] + '" hidden></nav></section></div></div>';
        return asset(html.replace(/<main>[\s\S]*?<\/main>/, () => "<main>" + body + '<script src="/articles/edition-filter.js" defer></script></main>'), "/articles/index.css");
      }
      function collection(html, { base, f, l }, url, cards) {
        const index = url === f;
        const title = strip(part(html, /<h1[^>]*>(.*?)<\/h1>/));
        const trail = index ? crumb(link(base, "Tabelia"), l[4]) : crumb(link(base, "Tabelia"), link(f, l[4]), title);
        html = html.replace("<main>", () => "<main>" + trail);
        if (index) return html;
        const related = cards.filter((c) => !c.includes('href="' + url + '"'));
        if (related.length !== cards.length - 1) throw Error("Collection not indexed " + url);
        return html.replace(
          /<section class="feature-course-section"><h2>(.*?)<\/h2>/g,
          '<section class="feature-course-section"><div class="hub-section-heading"><h2>$1</h2></div>'
        ).replace("</main>", () => '<nav class="feature-crosslinks" aria-label="' + l[31] + '"><h2>' + l[31] + "</h2>" + related.map((c) => link(part(c, /href="([^"]+)"/), strip(c)).replace("<a ", '<a class="feature-crosslink" ')).join("") + "</nav></main>");
      }
      function applyLayouts(root) {
        const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
        const write = (file, s) => fs.writeFileSync(path.join(root, file), s);
        const live = (url) => fs.existsSync(path.join(root, url, "index.html"));
        const filter = read("articles/filter.js").replace("function matches(card) {", 'function matches(card) { if (card.matches(".article-card") && !card.textContent.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().includes(query())) return false;').replace("var state = ", 'var input=document.querySelector("[data-reading-query]"); function query(){return input.value.trim().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase()} input.addEventListener("input",function(){state.page=1;apply()}); var state = ').replace("state.category = null;", "input.value=''; state.category = null;");
        if (!filter.includes("query()") || !filter.includes("data-reading-query")) throw Error("Missing article filters");
        write("articles/edition-filter.js", filter);
        const source = read("index.html");
        const recipes = JSON.parse(read("recipes/search-index.json"));
        const folders = { en: "en-US", it: "it-IT", uk: "en-GB", fr: "fr-FR", es: "es-ES" };
        for (const [m, locale] of Object.entries(folders)) {
          let visit2 = function(dir) {
            for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
              const file = dir + "/" + item.name;
              if (item.isDirectory()) {
                visit2(file);
                continue;
              }
              if (item.name !== "index.html") continue;
              const url = "/" + file.slice(0, -10);
              let h = read(file), kind = "other";
              if (!h.includes('class="language-switcher"')) continue;
              if (url === base) {
                h = home(h, m, read);
                kind = "home";
              } else if (url === r) {
                h = catalog(h, m, read, directories);
                kind = "catalog";
              } else if (url === a) {
                h = articleDirectory(h, ctx, read);
                kind = "directory";
              } else if (url === f || sets.has(url)) {
                h = collection(h, ctx, url, cards);
                kind = "collection";
              } else if (recipeUrls.has(url)) {
                h = detail(h, m, read, recipeUrls.get(url));
                kind = "recipe";
              } else if (url.startsWith(a)) {
                const series = url.includes("/series/");
                kind = series ? "series" : "article";
                if (!series) h = h.replace('class="container container-recipe recipe-list-page"', 'class="container"');
                if (!h.includes('class="breadcrumb"')) h = h.replace("<main>", () => "<main>" + crumb(link(base, "Tabelia"), link(a, l[5]), strip(part(h, /<h1[^>]*>([\s\S]*?)<\/h1>/))));
                if (!series && !h.includes("data-article-share")) {
                  const [share, copyLabel, copied, failed] = { it: ["Condividi", "Copia il link", "Link copiato", "Copia il link manualmente"], fr: ["Partager", "Copier le lien", "Lien copi\xE9", "Copiez le lien manuellement"], es: ["Compartir", "Copiar enlace", "Enlace copiado", "Copia el enlace manualmente"] }[m] || ["Share", "Copy link", "Link copied", "Copy the link manually"];
                  const title = strip(part(h, /<h1[^>]*>([\s\S]*?)<\/h1>/)).replaceAll('"', "&quot;");
                  const slug = url.slice(a.length, -1);
                  const jp = read("articles/" + slug + "/index.html");
                  const date = jp.match(/class="learn-meta">.*?<time datetime="([^"]+)"/)?.[1];
                  const published = date ? '<p class="learn-meta"><time datetime="' + date + '">' + new Date(date).toLocaleDateString(locale, { dateStyle: "long", timeZone: "Asia/Tokyo" }) + "</time></p>" : "";
                  const actions = '<div class="recipe-share" data-article-share role="group" aria-label="' + share + '" data-share-title="' + title + '" data-share-url="https://tabelia.app' + url + '" data-share-slug="' + slug + '" data-share-locale="' + locale + '" data-share-copy-label="' + copyLabel + '" data-share-copied="' + copied + '" data-share-failed="' + failed + '"></div>';
                  h = h.replace(/(<header class="learn-article-head">[\s\S]*?)<\/header>/, (_, head) => head + published + actions + "</header>");
                  if (h.includes("data-article-share") && !h.includes("/recipe-share.js")) h = h.replace("</body>", '<script src="/recipe-share.js" defer></script></body>');
                }
                if (series) h = asset(h, "/articles/index.css");
              }
              h = render(h);
              if (!h.includes('src="/navigation.js"')) h = h.replace("</head>", '<script src="/navigation.js" defer></script></head>');
              if (h.split('class="language-name"').length !== 7 || !h.includes('class="header-search header-search-link"') || h.includes(">undefined<")) throw Error("Invalid layout " + url);
              totals[kind] = (totals[kind] || 0) + 1;
              write(file, h);
            }
          };
          var visit = visit2;
          const l = copy[m] || copy.en;
          const base = "/" + m + "/";
          const [r, f, a] = l.slice(0, 3).map((folder) => base + folder + "/");
          const ctx = { base, r, f, a, l, m, locale };
          const counts = { total: 0 };
          const recipeUrls = /* @__PURE__ */ new Map();
          for (const row of recipes) {
            const url = r + row.slug + "/";
            if (!live(url)) continue;
            recipeUrls.set(url, row.slug);
            counts[row.cuisineCode] = (counts[row.cuisineCode] || 0) + 1;
            counts.total++;
          }
          const render = frame(source, ctx, counts);
          const cards = Array.from(read(f.slice(1) + "index.html").matchAll(/<a class="recipe-card" href="[^"]+"[^>]*>[\s\S]*?<\/a>/g), (v) => v[0]);
          const sets = new Set(cards.map((c) => part(c, /href="([^"]+)"/)));
          const totals = {};
          const directories = /* @__PURE__ */ new Map();
          visit2(m);
          for (const [url, page] of directories) {
            if (live(url)) throw Error("Directory collides with published page " + url);
            fs.mkdirSync(path.join(root, url), { recursive: true });
            write(url + "index.html", render(page));
          }
          console.log(m, totals);
          if (totals.recipe !== counts.total || totals.collection !== sets.size + 1 || totals.home !== 1 || totals.catalog !== 1 || totals.directory !== 1) throw Error("Incomplete edition " + m);
        }
        write("index.html", home(source, "ja", read));
        const localLinks = (file, suffix) => write(file, read(file).replace(picker, (menu) => menu.replace(/href="(\/(?:en|uk|fr|it|es)\/(?:recipes|recettes|ricette|recetas)\/)"/g, 'href="$1' + suffix + '"')));
        localLinks("recipes/hodie/index.html", "hodie/");
        for (const key of cuisine) {
          const name = key.toLowerCase();
          const folder = "recipes/" + name + "/";
          for (const suffix of ["index.html", ...["course", "region"].flatMap((group) => fs.readdirSync(path.join(root, folder, group), { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => group + "/" + x.name + "/index.html"))]) {
            const file = folder + suffix;
            const [group, slug] = suffix.split("/");
            const filter2 = slug ? group + "/" + slug + "/" : "";
            localLinks(file, name + "/" + filter2);
          }
        }
      }
      module.exports = applyLayouts;
    }
  });

  // start.cjs
  var require_start = __commonJS({
    "start.cjs"() {
      require_edition_page_layout()(process.argv[2] || ".");
    }
  });
  require_start();
})();

;"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // ../../scripts/lib/edition-trending.cjs
  var require_edition_trending = __commonJS({
    "../../scripts/lib/edition-trending.cjs"(exports, module) {
      "use strict";
      var fs = __require("node:fs");
      var path = __require("node:path");
      var paths = { ja: "recipes", en: "en/recipes", it: "it/ricette", uk: "uk/recipes", fr: "fr/recettes", es: "es/recetas" };
      var titles = { ja: "\u3088\u304F\u898B\u3089\u308C\u305F\u30EC\u30B7\u30D4", en: "Most viewed recipes", it: "Le ricette pi\xF9 viste", uk: "Most viewed recipes", fr: "Les recettes les plus consult\xE9es", es: "Las recetas m\xE1s vistas" };
      function select(rows, index, published) {
        const groups = {};
        for (const [market, prefix] of Object.entries(paths)) {
          const bySlug = /* @__PURE__ */ new Map();
          for (const row of rows) {
            const url = row.dimensionValues[0].value;
            if (!url.startsWith("/" + prefix + "/")) continue;
            const slug = url.slice(prefix.length + 2).replace(/\/$/, "");
            if (!index.has(slug) || !published(market, slug)) continue;
            const [views, users] = row.metricValues.map((x) => Number(x.value));
            if (!Number.isFinite(views + users)) throw Error("Invalid GA4 metrics");
            const item = bySlug.get(slug) || { slug, views: 0, users: 0 };
            item.views += views;
            item.users += users;
            bySlug.set(slug, item);
          }
          const sorted = [...bySlug.values()].filter((x) => x.views >= 5).sort((a, b) => b.views - a.views || b.users - a.users || a.slug.localeCompare(b.slug));
          groups[market] = {};
          for (const key of ["all", "italian", "french", "spanish", "japanese"]) {
            const picks = sorted.filter((x) => key === "all" || index.get(x.slug) === key).slice(0, 3);
            if (picks.length === 3) groups[market][key] = picks.map((x) => x.slug);
          }
        }
        return groups;
      }
      function render(root, report) {
        const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
        const idx = new Map(JSON.parse(read("recipes/search-index.json")).map((r) => [r.slug, r]));
        const start = new Date(report.start), end = new Date(report.end);
        if (end - start !== 6 * 864e5) throw Error("Expected seven days");
        const style = "<style>[data-weekly] .recipe-grid.trending-grid{grid-template-columns:repeat(3,minmax(0,1fr))}[data-weekly] .recipe-card-title{overflow-wrap:anywhere}@media(max-width:600px){[data-weekly] .recipe-grid.trending-grid{grid-template-columns:minmax(0,1fr);gap:.9rem}}</style>";
        let count = 0;
        function add(file, anchor, sections) {
          if (!sections) return;
          const html = read(file);
          if (!html.includes(anchor)) throw Error("Missing ranking anchor " + file);
          fs.writeFileSync(path.join(root, file), html.replace("</head>", style + "</head>").replace(anchor, () => sections + anchor));
        }
        for (const [m, prefix] of Object.entries(paths)) {
          const date = new Intl.DateTimeFormat(m === "uk" ? "en-GB" : m, { month: "short", day: "numeric", timeZone: "UTC" }).formatRange(start, end);
          const catalog = prefix + "/index.html";
          const local = new Map([...read(catalog).matchAll(/<a class="recipe-card" href="[^"]+"[^>]* data-catalog-item="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((x) => [x[1], x[2]]));
          let list = "";
          for (const [key, slugs] of Object.entries(report.groups[m])) {
            if (slugs.length !== 3 || new Set(slugs).size !== 3) throw Error("Invalid weekly ranking");
            const cards = slugs.map((slug) => {
              const item = idx.get(slug);
              if (!item || key !== "all" && item.cuisineCode.toLowerCase() !== key) throw Error("Wrong cuisine " + slug);
              const href = "/" + prefix + "/" + slug + "/";
              if (!fs.existsSync(path.join(root, href, "index.html"))) throw Error("Unpublished " + href);
              const escape = (s) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
              const content = m === "ja" ? '<img loading="lazy" src="' + escape(item.hero) + '" alt=""><span class="recipe-card-title">' + escape(item.nameJa || item.title) + "</span>" : local.get(slug);
              if (!content) throw Error("No card " + href);
              return '<a class="recipe-card" href="' + href + '">' + content + "</a>";
            }).join("");
            const block = (attrs) => '<section class="hub-section home-section" data-weekly="' + key + '" ' + attrs + '><div class="hub-section-heading"><div><p class="eyebrow">TRENDING NOW</p><h2>' + titles[m] + "</h2></div><p>" + date + '</p></div><div class="recipe-grid trending-grid">' + cards + "</div></section>";
            if (key === "all") add((m === "ja" ? "" : m + "/") + "index.html", '<section class="home-section" aria-labelledby="home-recipes-title">', block(""));
            if (m === "ja" && key !== "all") {
              const file = "recipes/" + key + "/index.html";
              const current = read(file);
              if (current.includes('id="hub-trending"')) {
                if (Date.now() < +end + 8 * 864e5) {
                  let i = 0;
                  const next = current.replace(/<section class="hub-section" id="hub-trending">[\s\S]*?<\/section>/, (section) => section.replace(/<a class="recipe-card"[\s\S]*?<\/a>/g, () => cards.match(/<a class="recipe-card"[\s\S]*?<\/a>/g)[i++]));
                  if (i !== 3) throw Error("Invalid Japanese ranking template");
                  fs.writeFileSync(path.join(root, file), next);
                }
              } else add(file, '<section class="hub-section" id="hub-notes">', block(""));
            } else if (key !== "all") {
              add(prefix + "/" + key + "/index.html", '<section class="hub-section" id="hub-notes">', block(""));
            } else list += block("");
            count++;
          }
          add(catalog, m === "ja" ? '<section class="hub-section hub-feature-section" id="hub-saved"' : "<!-- weekly -->", list);
        }
        console.log("Weekly ranking groups", count);
      }
      module.exports = { paths, select, render };
    }
  });

  // weekly.cjs
  var require_weekly = __commonJS({
    "weekly.cjs"() {
      require_edition_trending().render(process.argv[2] || ".", JSON.parse(__require("fs").readFileSync(__require("path").join(__dirname, "weekly.json"), "utf8")));
    }
  });
  require_weekly();
})();
