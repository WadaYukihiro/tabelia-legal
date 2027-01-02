(function(){
var modules={"./formatQty": function(module, exports, require) {
"use strict";
// Unit-aware quantity formatter.
//
// Rounding policy (also documented in CLAUDE.md):
//   Count units  (枝/個/枚/本/片 …)  → integer, min 1
//   Spoon units  (大さじ/小さじ)      → 0.5 step
//   Cup          (カップ)             → 0.25 step
//   g / ml       ≥100                 → 5 step
//   g / ml        10–99               → 1 step
//   g / ml        <10                 → 0.5 step
//   Everything else                   → 1 decimal
Object.defineProperty(exports, "__esModule", { value: true });
exports.COUNT_UNITS = void 0;
exports.fmtQty = fmtQty;
exports.fmtQtyWithUnit = fmtQtyWithUnit;
exports.COUNT_UNITS = [
    '枝', '個', '枚', '本', '片', '束', '株', '房', '粒',
    '缶', 'パック', '袋', 'セット', '尾', '切れ', '羽', '頭', '茎', '杯',
    'ひとつまみ', 'ひとにぎり', '適量',
];
const COUNT_UNIT_SET = new Set(exports.COUNT_UNITS);
function step(n, s) {
    return Math.round(n / s) * s;
}
function fmt(n) {
    if (Number.isInteger(n))
        return String(n);
    // Show at most 1 decimal; strip trailing zero
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : String(r);
}
function fmtQty(n, unit) {
    if (n <= 0)
        return '少量';
    if (COUNT_UNIT_SET.has(unit)) {
        return String(Math.max(1, Math.round(n)));
    }
    if (unit === '大さじ' || unit === '小さじ') {
        const r = step(n, 0.5);
        return r <= 0 ? '少量' : fmt(r);
    }
    if (unit === 'カップ') {
        const r = step(n, 0.25);
        return r <= 0 ? '少量' : fmt(r);
    }
    if (unit === 'g' || unit === 'ml') {
        if (n >= 100)
            return String(step(n, 5));
        if (n >= 10)
            return String(Math.round(n));
        const r = step(n, 0.5);
        return r <= 0 ? '少量' : fmt(r);
    }
    // Fallback: 1 decimal
    return fmt(n);
}
// Units that already state the amount in words. A number in front of them
// reads as a typo (「塩1少々」), so they are shown on their own.
const AMOUNT_WORD_UNITS = new Set(['適量', '少々', '少量']);
// 「ひとつまみ」「ひとにぎり」 count by the pinch: 1 → the word itself, 2 → 「2つまみ」.
const HANDFUL_UNITS = { 'ひとつまみ': 'つまみ', 'ひとにぎり': 'にぎり' };
function fmtQtyWithUnit(n, unit) {
    if (AMOUNT_WORD_UNITS.has(unit))
        return unit;
    const qty = fmtQty(n, unit);
    if (!unit)
        return qty;
    // fmtQty returns 「少量」 for amounts that round to zero; a unit after it reads as 「少量g」.
    if (qty === '少量')
        return qty;
    const handful = HANDFUL_UNITS[unit];
    if (handful)
        return qty === '1' ? unit : `${qty}${handful}`;
    if (unit === '大さじ' || unit === '小さじ') {
        return `${unit}${qty}`;
    }
    return `${qty}${unit}`;
}

},
"./scaleRecipe": function(module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingredientScaleFactor = ingredientScaleFactor;
exports.scaleQty = scaleQty;
exports.scaleInstructionText = scaleInstructionText;
exports.scaleIngredientNotes = scaleIngredientNotes;
const formatQty_1 = require("./formatQty");
const QUANTITY_PATTERN = String.raw `\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?`;
const COUNT_UNIT_PATTERN = formatQty_1.COUNT_UNITS
    .map((unit) => unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length)
    .join('|');
const QUANTITY_RE = new RegExp(`(大さじ|小さじ|カップ)(${QUANTITY_PATTERN})|(${QUANTITY_PATTERN})(kg|g|ml|mL|L|リットル|cc|${COUNT_UNIT_PATTERN})`, 'g');
function ingredientName(value) {
    return value.replace(/（[^）]*）|\([^)]*\)/g, '').replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60)).trim();
}
// Match only a named ingredient immediately before the amount. Ambiguous names
// and unlabelled amounts retain the legacy proportional fallback.
function namedIngredient(prefix, ingredients) {
    var _a;
    const label = (_a = ingredientName(prefix).split(/[。\n、，,・]/).pop()) !== null && _a !== void 0 ? _a : '';
    const matches = ingredients.filter((item) => {
        const name = ingredientName(item.nameJa);
        return name && ['', 'を', 'の', 'は', '計', 'の残り'].some((particle) => label.endsWith(name + particle));
    });
    return matches.length === 1 ? matches[0] : undefined;
}
function comparableUnit(unit) {
    if (['ml', 'mL', 'L', 'リットル', 'cc'].includes(unit))
        return 'volume';
    if (['g', 'kg'].includes(unit))
        return 'mass';
    return unit;
}
function ingredientScaleFactor(ingredient, baseServings, targetServings) {
    var _a, _b, _c, _d;
    const base = (_a = ingredient.baseQuantity) !== null && _a !== void 0 ? _a : ingredient.quantity;
    return base > 0 ? scaleQty(base, baseServings, targetServings, (_b = ingredient.role) !== null && _b !== void 0 ? _b : 'essential', (_c = ingredient.roundingUnit) !== null && _c !== void 0 ? _c : ingredient.unit, (_d = ingredient.scalingBehavior) !== null && _d !== void 0 ? _d : undefined) / base : targetServings / baseServings;
}
function parseQuantityToken(token) {
    if (!token.includes('/'))
        return parseFloat(token);
    const [numerator, denominator] = token.split('/').map(Number);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
        return parseFloat(token);
    }
    return numerator / denominator;
}
// Scale a single ingredient quantity.
//
// When scalingBehavior is set explicitly it takes full precedence:
//   fixed     → quantity never changes regardless of servings
//   sublinear → ×ratio^0.75 (same as the flavor heuristic)
//   linear    → proportional
//
// When scalingBehavior is omitted the legacy heuristic applies:
//   ml ≥ 40 (cooking liquid) → linear regardless of role
//   role 'flavor'            → sublinear (×ratio^0.75)
//   everything else          → linear
function scaleQty(base, baseServings, target, role, unit, scalingBehavior) {
    const ratio = target / baseServings;
    if (scalingBehavior === 'fixed')
        return base;
    if (scalingBehavior === 'sublinear')
        return base * Math.pow(ratio, 0.75);
    if (scalingBehavior === 'linear')
        return base * ratio;
    // Legacy heuristic fallback
    if (unit === 'ml' && base >= 40)
        return base * ratio;
    if (role === 'flavor')
        return base * Math.pow(ratio, 0.75);
    return base * ratio;
}
// Scale quantity values embedded in step instruction text.
// Scales: weight/volume (g, kg, ml, L, cc), Japanese spoon/cup (大さじ, 小さじ, カップ),
//         and count units (個, 枚, 本, 片, 束, 株, 房, 粒, 缶, パック, 袋, セット, 尾, 切れ, 羽, 頭, 枝, 茎, 杯).
// Does NOT scale: time (分/時間), temperature (度/℃), size (cm/mm).
function scaleInstructionText(instruction, baseServings, targetServings, ingredients = []) {
    if (baseServings === targetServings)
        return instruction;
    const ratio = targetServings / baseServings;
    return instruction.replace(QUANTITY_RE, (match, spoon, spoonNumber, number, suffix, offset) => {
        // Vessel capacity is a specification, including the upper bound of a range.
        if (/容量\s*(?:\d+(?:\.\d+)?\s*[〜～–-]\s*)?$/.test(instruction.slice(0, offset)))
            return match;
        const unit = spoon || suffix;
        const amount = parseQuantityToken(spoonNumber || number);
        const ingredient = namedIngredient(instruction.slice(0, offset), ingredients);
        const factor = ingredient ? ingredientScaleFactor(ingredient, baseServings, targetServings) : ratio;
        const normalizedUnit = unit === 'mL' ? 'ml' : unit;
        const formatted = (0, formatQty_1.fmtQtyWithUnit)(amount * factor, normalizedUnit);
        return spoon === 'カップ' && formatted !== '少量' ? `${unit}${(0, formatQty_1.fmtQty)(amount * factor, unit)}` : formatted;
    });
}
/** Only scale an explicit partition of the listed amount; preserve ratios and piece sizes. */
function scaleIngredientNotes(text, ingredient, baseServings, targetServings) {
    var _a;
    if (baseServings === targetServings)
        return text;
    const quantities = [...text.matchAll(QUANTITY_RE)];
    if (quantities.length < 2 || quantities.some((m) => comparableUnit(m[1] || m[4]) !== comparableUnit(ingredient.unit)))
        return text;
    const unitMultiplier = (unit) => ['kg', 'L', 'リットル'].includes(unit) ? 1000 : 1;
    const total = quantities.reduce((sum, m) => sum + parseQuantityToken(m[2] || m[3]) * unitMultiplier(m[1] || m[4]), 0);
    if (Math.abs(total - ((_a = ingredient.baseQuantity) !== null && _a !== void 0 ? _a : ingredient.quantity) * unitMultiplier(ingredient.unit)) > 0.001)
        return text;
    const factor = ingredientScaleFactor(ingredient, baseServings, targetServings);
    return text.replace(QUANTITY_RE, (match, spoon, spoonNumber, number, suffix) => {
        const unit = spoon || suffix;
        if (comparableUnit(unit) !== comparableUnit(ingredient.unit))
            return match;
        const amount = parseQuantityToken(spoonNumber || number) * factor;
        const formatted = (0, formatQty_1.fmtQtyWithUnit)(amount, unit === 'mL' ? 'ml' : unit);
        return spoon === 'カップ' && formatted !== '少量' ? `${unit}${(0, formatQty_1.fmtQty)(amount, unit)}` : formatted;
    });
}

},
"./inactiveTime": function(module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveInactiveTimeMinutes = resolveInactiveTimeMinutes;
/** Shared by native detail and interactive Web; recompute from the standard baseline. */
function resolveInactiveTimeMinutes(baseline, patches) {
    let delta = 0;
    for (const patch of patches) {
        if (patch.action === 'append_note' || patch.inactiveTimeDeltaMinutes === undefined)
            continue;
        if (!Number.isSafeInteger(patch.inactiveTimeDeltaMinutes))
            return baseline;
        delta += patch.inactiveTimeDeltaMinutes;
    }
    if (delta === 0)
        return baseline;
    const minutes = (baseline !== null && baseline !== void 0 ? baseline : 0) + delta;
    // Corrupt or stale metadata must not erase the recipe's original waiting time.
    if (!Number.isSafeInteger(minutes) || minutes < 0)
        return baseline;
    return minutes === 0 ? null : minutes;
}

},
"./web-recipe-facts": function(module, exports, require) {
"use strict";
// レシピ詳細の先頭に置く「作れるか」の判断材料（合計時間・難易度・分量と、時間の内訳の帯）。
// SP（600px 以下）で時間・難易度のチップの代わりに出す。チップは PC とタブレット幅でそのまま使い、
// update-web-discovery.ts も難易度をチップから読むので DOM から外さない（scripts/web-recipe-layout.css）。
// 本格料理は合計時間が長くなるが、手を動かす時間と待つ時間を分けて見せれば「週末なら作れる」と判断できる。
Object.defineProperty(exports, "__esModule", { value: true });
exports.recipeFactsSegments = recipeFactsSegments;
exports.recipeFactsHtml = recipeFactsHtml;
function recipeFactsSegments(input) {
    var _a;
    const segments = [
        { kind: 'prep', minutes: input.prepMinutes, label: input.labels.prep },
        { kind: 'cook', minutes: input.cookMinutes, label: input.labels.cook },
        { kind: 'inactive', minutes: (_a = input.inactiveMinutes) !== null && _a !== void 0 ? _a : 0, label: input.labels.inactive },
    ];
    return segments.filter((segment) => segment.minutes > 0);
}
function recipeFactsHtml(input) {
    const { labels, escape: esc, formatMinutes } = input;
    const segments = recipeFactsSegments(input);
    const total = segments.reduce((sum, segment) => sum + segment.minutes, 0);
    const cell = (label, value, attrs = '') => `<div class="recipe-facts-cell"><dt>${esc(label)}</dt><dd${attrs}>${value}</dd></div>`;
    const cells = [
        total > 0 ? cell(labels.total, esc(formatMinutes(total))) : '',
        cell(labels.difficulty, esc(input.difficultyText), ' class="recipe-facts-stars"'),
        cell(labels.servings, esc(input.servingsText), ' data-recipe-servings'),
    ].join('');
    // 内訳が1種類だけなら帯は合計と同じことしか言わないので出さない
    const breakdown = segments.length > 1
        ? `<div class="recipe-facts-bar" aria-hidden="true">${segments.map((segment) => `<span class="is-${segment.kind}" style="flex-grow:${segment.minutes}"></span>`).join('')}</div>`
            + `<ul class="recipe-facts-legend">${segments.map((segment) => `<li class="is-${segment.kind}">${esc(segment.label)} ${esc(formatMinutes(segment.minutes))}</li>`).join('')}</ul>`
        : '';
    return `<div class="recipe-facts"><dl class="recipe-facts-row">${cells}</dl>${breakdown}</div>`;
}

}}, cache={};
function require(id){if(!cache[id]){var m=cache[id]={exports:{}};modules[id](m,m.exports,require);}return cache[id].exports;}
window.TabeliaRecipeScaling=Object.assign({},require('./formatQty'),require('./scaleRecipe'),require('./inactiveTime'),require('./web-recipe-facts'));
})();
window.TabeliaShopping={"products":{"caputo-semola":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fminpan%2Fminpan-semola%2F","pack":"1kg","name":"カプート セモラ・リマチナータ"},"ambrosi-parmigiano24":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Flandofharvest%2F11000562%2F","pack":"150g","name":"アンブロージ パルミジャーノ・レッジャーノ DOP 24か月熟成"},"lanicchia-capers":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbuono34%2Flnc100%2F","pack":"100g","name":"ラ・ニッキア ケッパーの塩漬け（パンテレリア島産IGP）"},"maille-dijon":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fe-sbfoods%2F10429%2F","pack":"215g","name":"マイユ ディジョンマスタード"},"mutti-paste":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fprofoods%2F10006796%2F","pack":"130g","name":"ムッティ トマトペースト（2倍濃縮）"},"dececco-penne":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fgetmarket%2F1302138%2F","pack":"500g","name":"ディ・チェコ ペンネ・リガーテ No.41"},"molisana-paccheri":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fprofoods%2F10014459%2F","pack":"500g","name":"ラ・モリサーナ パッケリ・ブロンズ No.316"},"zanetti-mascarpone":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fkashizairyo%2Fg2666%2F","pack":"250g","name":"ザネッティ マスカルポーネ"},"fdm-ricotta-salata":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffiordimaso%2Fricottasalata%2F","pack":"約350g","name":"フィオルディマーゾ リコッタ・サラータ"},"valrhona-caraibe":{"merchant":"rakuten","url":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ftomizawa%2F00387000%2F","pack":"1kg","name":"ヴァローナ カライブ 66% フェーブ"}},"rows":{"00b9f3c2-ad8d-49be-9ca7-5e7621a82617":{"4217a66c-ccd1-4174-8436-b72932f54882":["デュラム小麦のセモリナ粉（細挽き）","打ち粉と成形済みトルテッリの下敷き用。生地に練り込まない","caputo-semola"],"6881075f-0bc7-47d2-9c90-d4e0d529cdfc":["パルミジャーノ・レッジャーノ","24か月熟成をすりおろす。80gを詰め物、40gを仕上げに使う","ambrosi-parmigiano24"]},"00c84dcd-0921-4ab9-8fdc-91abebc28119":{"868760a4-16ed-4d0e-8299-88c7acfa071d":["スパゲッティ",null,"mancini-spaghetti"],"c3fe3e19-b54d-4b03-a828-3fa91d25c741":["ケッパー（塩漬け）","水で塩を洗い流す","lanicchia-capers"]},"01fe83af-4fe2-4874-98c1-80f288d40849":{"39e67280-8593-4f1b-93bb-eaac62732451":["スパゲッティ",null,"mancini-spaghetti"]},"03a149ce-93ef-469c-baae-bd8352ee06d4":{"7910a892-50bf-4395-be7d-99aa13adeac2":["パルミジャーノ・レッジャーノ","ピーラーで薄く削る","ambrosi-parmigiano24"]},"04ecbdac-da28-4ca9-b5c5-a3143879fd44":{"938f1306-ec22-4b7b-b8f6-7ef90684a653":["パルミジャーノ・レッジャーノ","すりおろす。ポレンタ仕上げ用","ambrosi-parmigiano24"]},"05c21d52-62c1-44c9-aba8-396dab13d8ce":{"78a282ac-13ac-4916-a67a-a21dde801071":["リガトーニ",null,"mancini-rigatoni"]},"0622a82b-3263-4d0f-9bf6-3f2f652ef350":{"099c78a3-6265-4771-9566-179b380c0f78":["ケッパー","塩抜きする","lanicchia-capers"]},"0d493666-41e5-4d0e-8ca8-ef0ecd539ad0":{"2215f756-6421-4f0a-8cbc-32703d95b142":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"0df403cf-e12e-40bc-b719-802a637cee28":{"374c9c3e-c2db-4df2-a61e-3738ac2f9163":["ダークチョコレート（65〜70%）","接着用","valrhona-caraibe"]},"0e3cfa39-a260-4ab8-95d3-535709655f38":{"7a73a170-8020-4bff-82f6-cc8c40cf990c":["カルナローリ米",null,"acquerello"],"fc4a5aac-7180-45c2-bdc3-fe6122c65035":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"0f733a8e-a21a-427b-a91b-423df233a308":{"9e9f46e2-49ae-4ab6-b3b7-9b5a4c695914":["スパゲッティ",null,"mancini-spaghetti"]},"1028c0d1-9d3f-4037-bb19-332108a4967b":{"f0386d69-6e51-464e-9116-27d62c52aae1":["カルナローリ米","洗わずにそのまま使う（表層の澱粉がとろみの源）","acquerello"],"57852bb6-67ee-493e-bf0c-68af7a7d3f82":["パルミジャーノ・レッジャーノ","使う直前にすりおろす","ambrosi-parmigiano24"]},"12361dcf-e285-4d47-9a11-9deeb1caca11":{"e2b0f2c1-2966-4fea-a969-4bb02ebe4a10":["セモリナ粉",null,"caputo-semola"]},"1289f29f-7782-46af-92c2-cbe8d0d63b19":{"0e68867b-f76c-44b2-8755-4e09437afc68":["スパゲッティ","スパゲッティーニでもよい","mancini-spaghetti"]},"12d8e0e8-fd22-4ecf-baaf-39d7d7027974":{"3c172dd0-c8c1-4a0f-b1ed-39dff60b09eb":["ディジョンマスタード","食卓で肉に付ける","maille-dijon"]},"18b2ed3c-118d-4d6f-ac21-b8580041b2f8":{"4c649333-71b2-4148-8d7e-ae7f76fafa8a":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"19401688-4b5a-46b9-a967-a88d458b1e74":{"bdf3bbf8-536c-41b7-a53b-758754a82f68":["スパゲッティ（乾燥）","1.8〜2.0mm太さ。細すぎると焦げが進みすぎる。茹でない","mancini-spaghettini"],"a86151af-f5b6-4da9-80a4-cf09d8f39181":["トマトペースト（ダブル）",null,"mutti-paste"]},"1a5e71f9-dd36-4a1b-b132-b454fec97434":{"f5d7cc77-01f9-44b1-a646-891893264222":["パルミジャーノ・レッジャーノ","細かくすりおろす","ambrosi-parmigiano24"]},"1b04ba19-1024-43ad-b224-c701166fab2f":{"f5956d7d-eb7f-47de-bd97-ffd4fcefc4fb":["リングイーネ",null,"mancini-linguine"],"65c481ef-515f-4fde-b148-ff7631461899":["パルミジャーノ・レッジャーノ","細かくすりおろす","ambrosi-parmigiano24"]},"1bc74c22-a4eb-44b7-9e35-ec5b6851f241":{"665e1ae0-bc21-4ca8-ba56-55851484f8ff":["ケッパー","塩抜きして一部を飾り用に残す","lanicchia-capers"]},"1d3b7bbb-bb5c-456a-92a8-e92fec6608ae":{"dd3d8343-3b59-45ca-8af8-73692269971d":["パルミジャーノ・レッジャーノ（すりおろし）","使う直前におろす","ambrosi-parmigiano24"]},"1ff19e14-e7d1-4b30-b6bc-59e941175235":{"0f2f9463-3fb9-4e8b-acee-270485b56bf1":["フジッリ",null,"mancini-fusilli"],"87f3ce01-b86d-4d24-af70-014733758ba3":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"22006c48-5bbc-411e-873f-cfb43de28c08":{"47950f88-2a3b-42a4-b0db-9a0c3a66fa0f":["パルミジャーノ・レッジャーノ（詰め物用・すりおろし）","使う直前におろす","ambrosi-parmigiano24"],"1442d4ab-de65-431a-9a74-52afa14b851e":["パルミジャーノ・レッジャーノ（ソース用・すりおろし）","摺り潰しの最後に加える","ambrosi-parmigiano24"],"1cd689ea-5f97-446d-8573-9c86e6088314":["セモリナ粉（打ち粉用）","生地を延ばす台と、成形したパンソッティを並べる布巾に振る。生地に練り込まない","caputo-semola"]},"23416c1e-ce2a-49c1-8ce5-b244119c9aa9":{"4eb7f471-43fa-4c48-bd46-0f1a4582015c":["ケッパー（塩漬け）",null,"lanicchia-capers"]},"25351026-577f-41b2-b67b-07ee539e19fa":{"2adacb81-3463-452c-a625-8706cfea63f7":["ディジョンマスタード","ヴィネグレットの乳化の要","maille-dijon"]},"2586d97b-691e-4fb3-a592-ee2d757ff302":{"1384c385-fc7d-4ddb-b51b-aefb8b7390e4":["パルミジャーノ・レッジャーノ（すりおろし）","仕上げに控えめに振る","ambrosi-parmigiano24"]},"2a74e83a-7e63-44e7-b94a-d2d10d566239":{"62eb9a04-3417-4df8-a109-e95c10f7e7fe":["ダークチョコレート（65〜70%）","細かく刻む","valrhona-caraibe"]},"2e413026-66cb-41cf-8afd-bcfb37fc5d1e":{"42afe206-d211-4bca-b582-7c972f4080b7":["ケッパー（塩漬け）","水で洗い、10分水に浸けて塩抜きする","lanicchia-capers"]},"2e587d2d-0080-47cd-858b-8250aa11ab9a":{"ee06ebfe-b7cb-45cd-a56f-22f41ff691b5":["ペンネ・リガーテ（溝付き）","溝付きペンネ（リスト）がソースをよく絡める","dececco-penne"]},"2ec12ca5-49d3-4b2e-b856-b1195b27e45c":{"91c67f43-1439-41cd-9a68-7d7fc555499e":["ディジョンマスタード","食卓で肉に付ける","maille-dijon"]},"330e51f8-fc29-4f8a-af8e-65300cf696c2":{"68650e92-aa97-41bc-81db-e443ed74919d":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"33de230c-af59-4718-a23f-b0a970f530c1":{"1a8bd6d9-0c93-44d7-9e46-5aa20895b1ce":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"34fdd150-fc5e-4cb3-89a8-33a91c73c176":{"e69aeeb8-d264-47ef-b8a0-45e0d67e4e44":["カルナローリ米",null,"acquerello"]},"354f7187-bd78-427b-b260-c33f63dbea07":{"103ccba0-e296-44bd-b193-50adc80ca2f8":["ディジョンマスタード","ヴィネグレットの乳化剤","maille-dijon"]},"35a27d8e-bc01-472c-a6d2-0bdac3bf0306":{"58843d9b-c987-4980-8549-ab37867deee2":["カルナローリ米またはヴィアローネ・ナーノ",null,"acquerello"],"789e3d26-bd89-4714-bb2c-03ea78853de9":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"39d7ed76-9ee0-4ac1-8421-8f25ca222c8c":{"65a41055-ed5a-49bf-8738-549d641ba8a9":["パルミジャーノ・レッジャーノ","各層と仕上げにかける用","ambrosi-parmigiano24"]},"3aee2039-9e34-483f-a9c8-3056d9a12775":{"c727b6b1-eff9-49b8-af7e-d61f3c1c173b":["カルナローリ米",null,"acquerello"],"bfd654ce-b102-49db-ab3b-ab1cab393948":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"3dd26c3e-bf77-4280-b069-368bc5a1f1e0":{"7a8fa8e1-0bcc-4522-b653-523653a905d1":["ダークチョコレート（カカオ60〜70%）",null,"valrhona-caraibe"]},"3e499e79-a884-4ab1-9135-f9ac8d0fccd3":{"b6cdd586-7f49-409d-bf65-d7ede8fee67e":["ディジョンマスタード","食卓で肉に添える","maille-dijon"]},"3ebd49d6-0048-4f78-92c2-891ae014b9e9":{"8bf405f9-f46e-42b8-b8bd-eb588fa31bc5":["パッケリ",null,"molisana-paccheri"],"5d50b981-550f-4d42-b182-994d93cd7598":["ケッパー（塩漬け）","水に10分浸けて塩抜きしてから使う","lanicchia-capers"]},"3f13ab89-d568-4ce6-96b6-52558a402be5":{"3160bfb3-0ad5-4045-b25d-794e19c6983c":["リガトーニ",null,"mancini-rigatoni"]},"42adc85d-ff72-466a-831f-1ec9cefbd036":{"03c92881-ce21-43e7-b0cf-4239316a9987":["パッケリ",null,"molisana-paccheri"],"d9f2f732-297b-4003-9792-5dd8bbf2667d":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"43298fac-4406-4bce-85bf-b41ab0d2b41f":{"c66d45c5-2611-4d8d-979a-2775d2f11571":["セモリナ粉（超細挽き）",null,"caputo-semola"]},"43f13482-00d2-440f-9a70-a69e5c383b55":{"b632b050-a06b-41b3-b466-566ab4361a9b":["スパゲッティ",null,"mancini-spaghetti"]},"4617f216-00c3-4e0d-813b-0ad40350c179":{"c5e6edc1-57ba-40df-be63-74f959a63510":["ケッパー（塩漬け、水洗い済み）",null,"lanicchia-capers"]},"48dac87c-fb62-4bea-a6d7-128957d2f475":{"23262dcb-8119-4396-b2ca-b6a188992d52":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"4c1bcf32-e731-422c-aab8-bbaf1697bd0b":{"4af677d8-5b04-437d-825f-4e8a123597c6":["パッケリ",null,"molisana-paccheri"]},"4ee7b218-c7f1-409b-8f55-ab8e81a911c1":{"ccb9c671-b2a4-43c6-9075-84ec102cf6e5":["パルミジャーノ・レッジャーノ","仕上げ用","ambrosi-parmigiano24"]},"4f2e8c80-a464-42ba-bd6c-c55309fd1b47":{"0e6ad610-9bd2-4fcf-a722-9de60d16f0d8":["パッケリまたはリガトーニ",null,"mancini-rigatoni"],"c6038878-a2b8-4803-8ff4-79f6aaf12734":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"4ff793f5-4c7f-4ebe-a208-2a39749ffd57":{"2e3e5ef7-d7d9-4c72-bc10-32b41fec8ec2":["ゴルゴンゾーラ・ドルチェ（甘口）","ドルチェ（甘口）を使う。ピカンテ（辛口）は味が強すぎる","igor-dolce"],"342f9874-077d-43ce-b355-34ad1041638e":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"50fbfe16-e978-4a49-9753-fdef34b852a8":{"04bb0bdd-ecd8-4cce-bee5-46f7abebdb5e":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"54913545-8308-408b-acbe-bb986fafa528":{"a56e08c9-050f-40a1-b86f-c422b801c309":["パルミジャーノ・レッジャーノ","細かくすりおろす","ambrosi-parmigiano24"]},"5491b97f-2027-4df3-826e-40ed397e9c6a":{"539135ea-96e3-4545-a62d-546d0d2f7411":["フジッリ",null,"mancini-fusilli"]},"5651720d-48ed-4177-9b5b-d18ba754b88e":{"171b9ecf-6193-435d-aee6-9847b5fd2fd6":["リガトーニ",null,"mancini-rigatoni"]},"572b7e8d-679a-4a12-996e-9b215c5fd906":{"ed0faa5d-50a0-4460-a1b2-579356294c49":["トマトペースト","煮込みに深みと色を加える","mutti-paste"]},"57be170d-edeb-4804-9e7a-333c3041036b":{"f66e45f9-17ea-4398-b15f-2bde31a5103b":["リングイネ",null,"mancini-linguine"]},"59ef9b1a-2909-42ea-aad9-d9f871bbc401":{"f8214577-004e-441f-8e2b-ba1e72bd535c":["トマトペースト","煮汁の色と旨みを補う","mutti-paste"]},"5a68d4d1-c12e-408b-a064-377684c1abfb":{"b7b046d1-1164-4958-8a59-80fb2b268ffd":["濃縮トマトペースト","大さじ1。パッサータに合わせて深みを出す","mutti-paste"],"9ea952ac-3411-4cb8-978f-c71eb07d93f2":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"5a6f4e44-44f8-4bd5-b412-6ba8bfa84c4e":{"4c9ecb6f-adb6-411f-867c-452e60c99610":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"5c621fcd-ed05-4c7c-a1e8-3518444107d9":{"9f7902a0-9c69-4271-82a5-39db1c64ab03":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"5cff08e7-fcd0-4591-a332-6484541552c8":{"75355100-1265-4546-ac30-c1f4455ccc83":["リガトーニ",null,"mancini-rigatoni"],"2814943f-c05b-4c30-a65f-3e2a2459cc39":["リコッタ・サラータ（塩漬けリコッタ）","すりおろして仕上げにかける","fdm-ricotta-salata"]},"64a9687a-576b-4bb0-8dba-1c2f1490f70b":{"9cdc7b59-2b34-445d-8d66-29f6a0989b95":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"66a176d9-13bd-43a3-94ec-35660560feba":{"616f35e1-a04b-4855-b9c1-2495a8d5e711":["パルミジャーノ・レッジャーノ（熟成24ヶ月以上）","フィリング用","ambrosi-parmigiano24"]},"66a236ef-2e05-4915-b27d-a67ef065ee9a":{"8bab88f1-fef8-46e9-bdec-fa449e5c4b37":["トマトペースト","ソフリットと一緒に焦がさず炒める","mutti-paste"]},"68525cde-71ee-471e-ab1f-eb7ed08228a0":{"213be262-4db8-4511-bb8f-980eb58295bd":["スパゲッティ（乾燥）","1.8mm前後。袋表示より1分短く茹でる","mancini-spaghettini"]},"68ba885f-6e88-4216-a956-782d843f0ad8":{"3aaa1d14-8c67-49ff-b4eb-ee75da9dcc2a":["パルミジャーノ・レッジャーノ","細かくすりおろす","ambrosi-parmigiano24"]},"693f496e-45b1-4cd6-84d8-5929ccc03b42":{"0e4a4489-fedb-4051-9756-eee18fb90b73":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"69436db3-be6c-45dc-ba31-c0b2fc565018":{"838c0d23-222b-44a9-806e-65e25bf8a5ab":["パルミジャーノ・レッジャーノ","70gは生地用にすりおろす。残り30gも同じようにすりおろし、仕上げ用に別の器に取り分けておく","ambrosi-parmigiano24"],"35a76e74-aed7-440d-aa2b-3f69b9914bfe":["セモリナ粉（細挽き）","約20×25cmのバット2枚に各175g（計350g）を厚さ5mmに敷き、150gは成形後に上からかけて覆う。50gは成形時の手粉。生地には混ぜない","caputo-semola"]},"6a1c53af-6ee8-4be7-9b74-af09867a0a43":{"e9730b92-64cf-4f6e-86d3-7c3194138b9c":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"6b059eb3-44c7-4b4a-96df-4d9282f15629":{"e7b1381c-d981-4f62-9e2c-088ab0074789":["パッケリ",null,"molisana-paccheri"],"d92c01ea-0fa1-4169-9e9d-1710abc40e25":["パルミジャーノ・レッジャーノ","仕上げにすりおろす","ambrosi-parmigiano24"]},"6c79ac3f-e3a9-466d-91ce-13d391500800":{"01d3073a-311b-47cd-b0e3-fe02034a2300":["ペンネ・リガーテ",null,"dececco-penne"],"8ce47370-e2fb-4064-88ea-e4bb23d8114f":["ゴルゴンゾーラ・ドルチェ（甘口）","小さくちぎる","igor-dolce"],"847dd503-757a-491f-87f1-c8a51445bbbb":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"6f76dea5-bc6d-4bde-bacc-4e1484289dec":{"42c194c9-d753-4af9-8fe2-b252061a519f":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"6fc062b1-ace3-48f8-b2a4-c3ae1d3df1c4":{"b10a4a21-edbe-41fa-b3ea-513552f57dba":["カルナローリ米","仕上げに加えて10分煮る","acquerello"]},"7405354b-e9b5-4d7c-a6da-7d07993d2878":{"791796e3-c6c0-4624-bbcd-8250963a184d":["スパゲッティ",null,"mancini-spaghetti"]},"76c2d201-5da0-4ab3-8236-99ed5f99f947":{"3f73ce43-f9eb-46a6-ae2c-8d6cb418afcc":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"771530d2-cabb-4cd1-9111-9dbaf1f03c80":{"aee0a8d9-4e41-44ef-8fb5-ace355e92a2c":["リガトーニまたはメッツェ・マニケ",null,"mancini-rigatoni"],"78e87015-feee-4593-acc2-eb2c136e3c45":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"78c6494f-adc5-4ebd-8917-09881d1635cb":{"5ac78bad-5ce3-4bce-91f6-442aa9466c2a":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"7ac5c0cb-6b50-42e9-89cb-73c0b0ca8571":{"fc86c739-74ac-4e60-b772-3f8d1ef3f4a0":["トマトペースト","イカの煮込みに加え、墨の苦味に丸みを与える","mutti-paste"]},"7baa779b-0d17-4bcd-82ef-a68baf4829de":{"8834577c-567e-4f40-a238-988dc5285ace":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"7c386567-fa44-4950-81c9-72720b4870a6":{"0cf10137-3823-41c0-bd85-84d6da441beb":["セモリナ粉（細びき）","手打ちオレキエッテ用。普通の小麦粉では代用不可","caputo-semola"]},"7c44420c-cbbb-4390-80ba-6c06dae2557d":{"f216072b-29e3-4c2c-ac68-5fba5e7aadaf":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"81a50aec-f4c6-4568-bc09-7196ea80dc04":{"db824a76-7c6e-42bd-b0d2-d1ca90551fcf":["トマトペースト","ソフリットと共に炒めて酸味を飛ばす","mutti-paste"]},"81cf6fc3-bac4-4ddc-b21f-35665e95dab4":{"64cf7347-e722-43c8-a706-4c80486fc121":["スパゲッティ","1.7-1.9mm推奨","mancini-spaghettini"]},"825bf1fc-3194-4e81-a209-7e9618fe1e21":{"5643cc1f-cb53-405f-892b-e4ddb0f67de4":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"826ffac9-dbc7-4e1c-8610-f69cd3849c26":{"809c927d-fbb6-4f1f-a640-816b825232e5":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"83ac4830-7903-4703-9e5a-1613c16f246e":{"8d1ddd60-dec7-49ad-b8d4-f0d2e39a64d1":["打ち粉用セモリナ粉","生地を延ばす台と生地の間、茹でた生地の間に使う","caputo-semola"],"590ef8af-10c9-4756-823a-4047547bf6b0":["パルミジャーノ・レッジャーノ（すりおろし）","24か月熟成。塊から使う直前におろす","ambrosi-parmigiano24"]},"83dc1f8f-d383-4fa8-ab4f-11bab977f357":{"e6ea5fbe-0b22-46c6-9125-5d76ed3549cf":["パルミジャーノ・レッジャーノ","すりおろす。仕上げに散らす","ambrosi-parmigiano24"]},"854f80b8-6589-4c59-b0fd-7f1fa90ad2b7":{"698be34b-a939-4144-8bcc-dd22d6eece6d":["ペンネ・リガーテ",null,"dececco-penne"],"3aa244f9-e571-4d3a-9126-94d7f17341ca":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"86a6e85f-ba91-468c-b5fa-aa4a6dbb159a":{"5f583fe8-5223-462f-9a47-5791204dbd63":["デュラム小麦粉（セモリナ粉）","ピーチの生地用。水と塩のみで打つ（卵なし）","caputo-semola"]},"8d34ef51-6a04-4623-9ce3-a5a0f116e340":{"cbefe80e-4c2e-4baa-9356-1f22c8058e27":["セモリナ粉（打ち粉・バット用）","成形したニョッキを並べるバットと作業台に振る。くっつき防止","caputo-semola"],"31a9a7e6-ddc7-4b5a-9636-1b06f71af844":["パルミジャーノ・レッジャーノ（すりおろし）","和える際に40g、卓上に20g","ambrosi-parmigiano24"]},"8d77a63d-a43a-4548-a495-585697cbe79a":{"72dbd838-438d-4ba6-b6ce-2797a0e098c1":["スパゲッティ",null,"mancini-spaghetti"]},"9003388c-6fc5-46a9-a9b0-b575371c3ef6":{"57100496-a03a-490b-892c-ae63751f0ba0":["セモリナ粉（超細挽き）",null,"caputo-semola"]},"91b1d2d3-9d3a-4011-ac87-ee17f9804e9a":{"c68cf2f2-cb3d-4e73-9df6-7e11f0bb1424":["パルミジャーノ・レッジャーノ（熟成24ヶ月以上）","細かくすりおろす（粗いと溶けない）","ambrosi-parmigiano24"]},"92ad6e0a-e12d-4dba-a8d4-0ee3fd230846":{"b32113dc-1a24-4f52-a335-0fd3c317b314":["リングイネ",null,"mancini-linguine"],"8d29f1c9-2170-49cd-99f2-17107b87a71f":["塩漬けケッパー","水で洗って塩を落とす","lanicchia-capers"]},"9a588535-7242-41d1-bc24-43c76a63fbc4":{"7fd6894a-f640-4a80-8373-780d39a94b47":["リングイネ",null,"mancini-linguine"]},"a00f45ed-e3f0-4a1c-8e3e-21e0329703c7":{"5d3c0ef0-1a94-4727-9f07-5ad330ede902":["デュラム小麦セモリナ（細挽き）","打ち粉と成形後の敷き粉","caputo-semola"],"c4501b05-708d-42d3-a087-ecfbdda047cf":["トマトペースト（濃縮）","ソフリットと一緒に炒めて甘みを引き出す","mutti-paste"]},"a07dc074-14c5-47bd-8893-598709494dd3":{"c38c9a49-7b2a-4662-b420-554f576bedfb":["ディジョンマスタード","乳化を安定させる乳化剤の役割も兼ねる","maille-dijon"]},"a2225606-f528-4e4f-a345-bc32db27103f":{"5c9fb203-7c86-412c-92a2-fb65bb1e50f2":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"a7e27d01-b217-4263-9f64-d97e2d5a3817":{"65b43f75-631a-42f1-b858-e885a487eed1":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"b9e0764e-451c-4e54-8670-78ee4f8453a2":{"6544a53d-0f8f-42a4-92a3-463c8ff9c252":["チョコレート（カカオ60〜70%）","製菓用のクーベルチュールが理想。細かく刻んで湯煎で溶かす","valrhona-caraibe"]},"bbd9dd16-bec8-4755-9068-f977d1597560":{"2dd1091c-ba7c-4528-b186-3393004c323b":["セモリナ粉（細挽き）","25gを成形したニョッキを並べるバットに、15gを上振り用に。くっつき防止","caputo-semola"],"66a03c74-4f01-43fc-aa12-642fcd623bca":["パルミジャーノ・レッジャーノ（すりおろし）","30gを和えに、30gを表面のチーズ層に","ambrosi-parmigiano24"]},"be58a032-d9ba-4969-9df7-81aaf684ca6f":{"533a8be1-675c-4942-a141-cdbd81d26cfb":["スパゲッティ",null,"mancini-spaghetti"]},"c135497c-ad1a-4f8d-a13d-4177f41d3858":{"8db1a449-9fef-4015-b747-8025af0e8fb0":["ケッパー（塩漬け）","水洗いして塩を落とす","lanicchia-capers"]},"c35beb68-6618-4b21-85f0-2a0be1985921":{"83551334-0005-4a95-a9b7-df1434863b52":["パルミジャーノ・レッジャーノ（詰め物用）","熟成24か月以上、使う直前にすりおろす","ambrosi-parmigiano24"],"787d8de8-afc7-402b-bc35-726396797436":["パルミジャーノ・レッジャーノ（仕上げ用）","細かくすりおろす。層に重ねる用20g×2、卓上用40gに分ける","ambrosi-parmigiano24"],"4c145ce6-2d41-4d79-bc54-4867b3184579":["セモリナ粉（デュラム小麦・細挽き）","打ち粉30gと、成形後のトルテッリを並べる布に振る用30g","caputo-semola"]},"c5080692-1930-40db-9c32-c1143b586e34":{"0eb666bb-94e9-4244-9618-1ee2114f9117":["スパゲッティ",null,"mancini-spaghetti"]},"c6a77b22-fa95-454e-a56d-7ce8eaa4efef":{"f037b9d0-c23f-4779-bebc-af17a8321eff":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"c72af803-ddb6-43ce-84e9-88c5a69a8f79":{"37134909-cbf6-45fd-ac81-82af2dfbbfcb":["スパゲッティ・アッラ・キタッラ（乾燥）",null,"mancini-chitarra"]},"c75b3ec3-c2d7-467f-b284-9f49554fded6":{"6914c1b7-0840-49b1-8a24-98020b90d0af":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"c7fa2ef7-45a4-417a-9ff5-21e7c98e1721":{"7136a236-b460-4868-82bc-8753669b2d0d":["ダークチョコレート（65〜70%）","細かく刻む","valrhona-caraibe"]},"c9dafab9-a329-4209-86c6-c879ab8c3ec6":{"9b70e164-a701-4cbb-a1bd-e4251801ba96":["カルナローリ米",null,"acquerello"],"d82bd763-d5bd-41ce-ae5d-732c227d644d":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"ca5cc5af-85a4-49af-b655-77d1ccbb6a09":{"ee4f2ca4-19dd-4447-8320-71d4955f2007":["トンナレッリ（またはスパゲッティ）","角断面のトンナレッリが本場。スパゲッティでも可","mancini-spaghetti"]},"cac09972-d40a-44ef-9cea-fdbf7d923f47":{"22006c22-6577-4676-993a-52b0a12b345a":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"ce98f062-e2b2-4e39-8e3c-836de14b4af9":{"055fcb4e-0b84-4849-997f-fbde4848f7fc":["ジーティまたはリガトーニ",null,"mancini-rigatoni"]},"cf0af0c4-c124-43dd-9e65-7267ebd5cd6c":{"90ca011c-3099-4a1c-8a1a-4e8c3a46ea6a":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"cf21a8cb-0306-498e-a03b-4baa47aeb2fc":{"d51ac812-daa1-4507-8168-895c687c79c7":["カルナローリ米",null,"acquerello"],"e8709ae0-d641-40c9-b287-1f8532da51b9":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"d052af2a-c52d-4a24-874b-988eb5c58f81":{"55bee344-6d64-44c0-9e4e-803a94e43dd6":["デュラム小麦のセモリナ（細挽き）","生地に200g、打ち粉と成形後の敷き粉に40g","caputo-semola"],"cf227371-24bc-4160-aafa-17896e8d46f5":["パルミジャーノ・レッジャーノ（すりおろし）","詰め物用。細かくおろす","ambrosi-parmigiano24"]},"d0bd3ac4-f1ff-4207-9b16-93c3ecd93124":{"9b4bfdc7-8700-4728-98cd-da957e8a4136":["パルミジャーノ・レッジャーノ","細かくすりおろす","ambrosi-parmigiano24"]},"d177df54-0131-440f-a83d-3beab7bb8b16":{"e532c02f-6b6e-4849-9590-aafff61b0921":["パルミジャーノ・レッジャーノ","すりおろす。仕上げの旨み補強","ambrosi-parmigiano24"]},"d3ebeb70-8304-4b1d-bdc4-1bea385843e1":{"0b8ea1bb-da9d-44c4-b015-cd6704ee0cab":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"d9c804ca-2caf-4704-af5f-04c4c97db628":{"dcc3a7b3-fe52-4b73-8e79-9bde7c533277":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"da5ac7ba-5566-413b-a4c9-0ee61b1b4881":{"feb8d32d-208c-4fc7-b14f-657e8aecacfa":["パッケリ（大型スムースパスタ管）","凹凸なしのスムースタイプ。リガトーニで代用しない","molisana-paccheri"]},"de570fd6-94b3-4f7d-8282-b9e195b06d38":{"81095639-d01b-498b-885f-6fe92cbe254d":["ケッパー（塩漬け）","水で塩を洗い流す","lanicchia-capers"]},"dfd624b1-9ba9-4633-b9e9-614ba87b46e0":{"3c7672b6-5adc-42c4-add5-5f8eeba76b58":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"e0e85b44-b639-45c3-a60b-4b668477d6c1":{"0244009c-756f-4352-8016-9db56db5b6d6":["フジッリ",null,"mancini-fusilli"],"39a9f96a-7b63-4933-b824-dc52299a7e43":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"e22e545b-0279-4184-9db3-58db815e56ed":{"b8fe2b1d-22c9-457c-a459-b5910016518e":["塩漬けケッパー",null,"lanicchia-capers"]},"e2f8c4c7-d48a-4f61-a440-97fe5fe00eca":{"c2b796dc-3f9a-4640-9af0-3f1f3cb294d3":["デュラム小麦のセモラ・リマチナータ","生地50g、打ち粉20gに分ける","caputo-semola"],"17880256-1ce0-4f61-a277-642bbc4ffaca":["トマトペースト","ソッフリットに加えて炒め、色と旨みを深める","mutti-paste"],"e9da5145-4865-4d75-8ce3-ec000e72023e":["パルミジャーノ・レッジャーノ（すりおろし）","半量を和え用、半量を供卓用に分ける","ambrosi-parmigiano24"]},"e39b1566-a6a1-46b5-9108-110da93a4814":{"adb24caa-a45e-440a-8530-3feda2727862":["パルミジャーノ・レッジャーノ",null,"ambrosi-parmigiano24"]},"e4713f13-f3b2-485a-8388-11ac52105949":{"45e1d263-1259-4604-a4a3-11560bf0b172":["パルミジャーノ・レッジャーノ","すりおろす","ambrosi-parmigiano24"]},"e47aca51-15bf-48a4-a643-19987ee9789c":{"88853580-340e-48ab-82ab-4a4a2d4520fc":["パルミジャーノ・レッジャーノ","生地用70gと、仕上げ用30gに分ける","ambrosi-parmigiano24"]},"ea019e89-6c1d-4e98-8ecf-036e13c49248":{"0e4b1352-d798-4635-afac-5af01f380d1f":["パルミジャーノ・レッジャーノ","24か月以上熟成。使う直前にすりおろす","ambrosi-parmigiano24"]},"ed05c556-22fd-4e13-9424-008f32e2e781":{"639d6c58-dbf0-4d31-bcd4-ea1ca0ee5826":["パルミジャーノ・レッジャーノ","ピーラーで薄く削ぐ","ambrosi-parmigiano24"]},"ed44688d-1145-48ff-a364-9ed6855c1e12":{"65f391dd-fd3f-43fb-bd0e-34e9adf37a0e":["パルミジャーノ・レッジャーノ","すりおろしてポレンタに混ぜ込む","ambrosi-parmigiano24"]},"edbd6601-b035-418e-a89a-194e90d97ef9":{"d1b7299e-c19b-4447-a80d-96490d58c7c0":["ケッパー","塩漬けのものは水で塩抜きする。みじん切り","lanicchia-capers"]},"efa81477-cf5d-40c4-86f7-34f17380adc3":{"a9c96b75-a5a9-4bd8-85b0-f4f06700d1a5":["スパゲッティまたはパスタ・ミスタ（混合パスタ）","パスタ・ミスタは食料庫の残り物を混ぜて使う伝統から来る","mancini-spaghetti"]},"f1871d6d-b76a-4026-8db2-56797ab48ec0":{"14c2fdc0-0d98-4626-beac-b7d2d242b814":["セモリナ粉（細挽き）","パスタ生地用","caputo-semola"]},"f80b0e77-05b8-48df-9150-0d3d3ef95300":{"2d4eb09a-3288-4ded-8575-d0109055c294":["ブカティーニまたはスパゲッティ",null,"mancini-spaghetti"]},"fa7a74c1-3454-4f28-a02d-7873887ae269":{"2faede46-545f-4372-9bcc-73a59951fc14":["リングイネ","ブロンズダイス（トラフィラータ・アル・ブロンゾ）の乾麺が望ましい","mancini-linguine"]},"fb087a8f-f3e2-4aa6-b5dc-05e4b2055d30":{"b52b583c-3eae-42bc-95e5-6bf371e28d5f":["パルミジャーノ・レッジャーノ（すりおろし）","表面の焼き色用","ambrosi-parmigiano24"]},"fda565f7-d896-43a2-812b-54242f691c94":{"9cfe226b-6b75-4aef-baa1-7c35d172d90d":["セモリナ粉（細挽き）","作業台用20g（生地をまとめる場所に5g、成形時に15g）、天板用20g","caputo-semola"]},"ffe5dd47-4ebe-4603-b2c2-1f2681b00526":{"b8a9e3d9-dd13-4a0c-bff5-bb1a021f6ab4":["マスカルポーネ","室温に戻しておく","zanetti-mascarpone"]}},"searches":{"サヴォイアルディ":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%95%E3%82%A3%E3%83%B3%E3%82%AC%E3%83%BC%E3%83%93%E3%82%B9%E3%82%B1%E3%83%83%E3%83%88%20%E3%83%86%E3%82%A3%E3%83%A9%E3%83%9F%E3%82%B9&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2595%25E3%2582%25A3%25E3%2583%25B3%25E3%2582%25AC%25E3%2583%25BC%25E3%2583%2593%25E3%2582%25B9%25E3%2582%25B1%25E3%2583%2583%25E3%2583%2588%2520%25E3%2583%2586%25E3%2582%25A3%25E3%2583%25A9%25E3%2583%259F%25E3%2582%25B9%2F"},"サヴォイアルディ（指ビスケット）":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%95%E3%82%A3%E3%83%B3%E3%82%AC%E3%83%BC%E3%83%93%E3%82%B9%E3%82%B1%E3%83%83%E3%83%88%20%E3%83%86%E3%82%A3%E3%83%A9%E3%83%9F%E3%82%B9&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2595%25E3%2582%25A3%25E3%2583%25B3%25E3%2582%25AC%25E3%2583%25BC%25E3%2583%2593%25E3%2582%25B9%25E3%2582%25B1%25E3%2583%2583%25E3%2583%2588%2520%25E3%2583%2586%25E3%2582%25A3%25E3%2583%25A9%25E3%2583%259F%25E3%2582%25B9%2F"},"ラルドン（燻製豚バラの角切り）":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%A9%E3%83%AB%E3%83%89%E3%83%B3%20%E3%83%99%E3%83%BC%E3%82%B3%E3%83%B3&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%25A9%25E3%2583%25AB%25E3%2583%2589%25E3%2583%25B3%2520%25E3%2583%2599%25E3%2583%25BC%25E3%2582%25B3%25E3%2583%25B3%2F"},"牛のブイヨン":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%93%E3%83%BC%E3%83%95%E3%83%96%E3%82%A4%E3%83%A8%E3%83%B3&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2593%25E3%2583%25BC%25E3%2583%2595%25E3%2583%2596%25E3%2582%25A4%25E3%2583%25A8%25E3%2583%25B3%2F"},"フィノッキオ（フェンネル）":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%95%E3%82%A7%E3%83%B3%E3%83%8D%E3%83%AB%20%E7%94%9F&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2595%25E3%2582%25A7%25E3%2583%25B3%25E3%2583%258D%25E3%2583%25AB%2520%25E7%2594%259F%2F"},"ポレンタ用とうもろこし粉":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%9D%E3%83%AC%E3%83%B3%E3%82%BF%20%E3%81%A8%E3%81%86%E3%82%82%E3%82%8D%E3%81%93%E3%81%97%E7%B2%89&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%259D%25E3%2583%25AC%25E3%2583%25B3%25E3%2582%25BF%2520%25E3%2581%25A8%25E3%2581%2586%25E3%2582%2582%25E3%2582%258D%25E3%2581%2593%25E3%2581%2597%25E7%25B2%2589%2F"},"マルサラワイン（辛口）":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%9E%E3%83%AB%E3%82%B5%E3%83%A9%20%E3%82%BB%E3%83%83%E3%82%B3&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%259E%25E3%2583%25AB%25E3%2582%25B5%25E3%2583%25A9%2520%25E3%2582%25BB%25E3%2583%2583%25E3%2582%25B3%2F"},"ハモン・セラーノ":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%8F%E3%83%A2%E3%83%B3%E3%82%BB%E3%83%A9%E3%83%BC%E3%83%8E%20%E7%94%9F%E3%83%8F%E3%83%A0&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%258F%25E3%2583%25A2%25E3%2583%25B3%25E3%2582%25BB%25E3%2583%25A9%25E3%2583%25BC%25E3%2583%258E%2520%25E7%2594%259F%25E3%2583%258F%25E3%2583%25A0%2F"},"モルタデッラ":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%A2%E3%83%AB%E3%82%BF%E3%83%87%E3%83%83%E3%83%A9%20%E3%83%8F%E3%83%A0&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%25A2%25E3%2583%25AB%25E3%2582%25BF%25E3%2583%2587%25E3%2583%2583%25E3%2583%25A9%2520%25E3%2583%258F%25E3%2583%25A0%2F"},"栗粉":{"amazon":"https://www.amazon.co.jp/s?k=%E6%A0%97%E7%B2%89%20%E8%A3%BD%E8%8F%93&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E6%25A0%2597%25E7%25B2%2589%2520%25E8%25A3%25BD%25E8%258F%2593%2F"},"コラトゥーラ・ディ・アリーチ":{"amazon":"https://www.amazon.co.jp/s?k=%E3%82%B3%E3%83%A9%E3%83%88%E3%82%A5%E3%83%BC%E3%83%A9%20%E9%AD%9A%E9%86%A4&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B3%25E3%2583%25A9%25E3%2583%2588%25E3%2582%25A5%25E3%2583%25BC%25E3%2583%25A9%2520%25E9%25AD%259A%25E9%2586%25A4%2F"},"チキンブロード":{"amazon":"https://www.amazon.co.jp/s?k=%E3%83%81%E3%82%AD%E3%83%B3%E3%83%96%E3%83%AD%E3%82%B9&tag=tabelia1123-22","rakuten":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2581%25E3%2582%25AD%25E3%2583%25B3%25E3%2583%2596%25E3%2583%25AD%25E3%2582%25B9%2F"}},"unavailable":["fdm-ricotta","bonomi-savoiardi","pellegrino-marsala"]};
(function(){var features={"table":{"enabled":true,"dishes":{"rabo-de-toro":{"wine":"rhone","heading":"骨のきわの肉と黒こしょう","why":"骨からほろりと外れる肉に、煮詰めたソースをたっぷりと。ローヌの赤を含むと、肉に利かせた黒こしょうと、ワインのスパイスの香りが重なります。","wineReason":"ギガルの赤には、シラーのスパイシーな香りに加えて、ふっくらとした果実味があります。骨のきわのとろりとした肉に負けない、こくのある一本です。","plate":"tivoli-pasta","use":"チボリの深いくぼみには、骨付きの牛テールがひとつ。ソースをたっぷり注いでも、肉をほぐすゆとりがあります。"},"porchetta-al-forno-versione-casalinga":{"wine":"chianti","heading":"皮がぱりっと割れたあとに","why":"皮のすぐ下には脂、その奥にはフェンネルとローズマリー。皮と肉を一緒にほおばってキャンティを含むと、酸味で脂の甘みがすっと引き、香草の香りが残ります。","wineReason":"ペポリの魅力は、さくらんぼを思わせる香りときれいな酸味。脂ののった豚バラ肉にも、フェンネルの甘い香りにもよく合います。","plate":"tivoli-oval","use":"長さ31cmの楕円皿に、少しずつずらして並べると、どの一切れにも、ぱりっと焼けた皮と香草の渦が見えます。"},"saumon-en-croute":{"wine":"chablis","heading":"パイの焼き目とレモンの余韻","why":"パイの端を少し割り、サーモンと一緒にソース・ムースリーヌをつけてひと口。ソースのレモンがほのかに残るうちにシャブリを含むと、柑橘の香りがいっそう鮮やかです。","wineReason":"バターをたっぷり使ったパイとムースリーヌには、ウィリアム フェーブルの辛口を。酸味がすっきりしていて、鮭の甘みも楽しめます。","plate":"sancerre","use":"幅のあるパイを一切れのせても、26cmの平皿なら脇にソースを添えられます。パイの底はさくさくのまま。"},"maiale-al-latte":{"wine":"rhone-blanc","heading":"煮詰めたミルクに白桃の香り","why":"豚肉をひと切れ、煮詰めたミルクのソースと一緒に。ローヌの白には熟れた白桃を思わせる香りがあり、ソースのほのかな甘みが際立ちます。","wineReason":"ギガルの白には、ヴィオニエの白い花の香りもふわり。ミルクのこくに負けないふくよかさがあり、セージの香りともよく合います。","plate":"teema","use":"淡いグレーのボウルなら、白いミルクのソースに豚肉の焼き目が映えます。少し深さがあるので、ソースもたっぷりと。"},"boeuf-bourguignon":{"wine":"bourgogne","heading":"鍋とグラスのブルゴーニュ","why":"鍋の中では、赤ワインが牛肉のうまみを含んで濃いソースに。グラスの中では、ピノ・ノワールの赤い果実の香りが鮮やかです。","wineReason":"ブルゴーニュの郷土料理に、同じ土地のピノ・ノワールを選びました。ルイ・ジャドのこの赤は渋みがやわらかく、赤ワインで煮込んだ牛肉にも、添えた小玉ねぎの甘みにもよく合います。","plate":"tivoli-pasta","use":"牛肉と小玉ねぎを中央のくぼみに寄せて、赤ワインのソースをたっぷりと。チボリの幅広い白い縁に、ソースの深い赤が映えます。"},"coq-au-vin":{"wine":"bourgogne","heading":"マッシュルームをひとつ頬張って","why":"鶏肉のそばに添えたマッシュルームにも、赤ワインのソースを絡めます。バターで焼いた香ばしさのあとに、ピノ・ノワールの赤い果実の香りが広がります。","wineReason":"煮込みに使うのと同じ、ブルゴーニュのピノ・ノワールをグラスにも。ルイ・ジャドのなめらかな口当たりが、バターと小麦粉でとろみをつけたソースによくなじみます。","plate":"tivoli-pasta","use":"骨付きのもも肉を中央に、小玉ねぎとマッシュルームをその周りに。深さがあるので、切り分けた鶏肉にそのつどソースを絡められます。"},"pate-de-campagne":{"wine":"bourgogne","heading":"一晩寝かせたパテの香り","why":"厚く切ったパテをかむと、粗挽き肉の脂がほどけ、キャトルエピスが香ります。ここでブルゴーニュの赤を含むと、スパイスの奥に果実の甘い香りを感じます。","wineReason":"鶏レバーのこくも、豚肉の脂の甘みも味わいたいパテ。ルイ・ジャドのこの赤は果実味が豊かで、渋みは穏やかです。","plate":"tivoli-flat","use":"厚切りのパテを一切れ、脇に小きゅうりのピクルスを少し。20cmの白い皿は、一人分の前菜にちょうどいい大きさです。"},"pate-en-croute":{"wine":"bourgogne","heading":"ジュレに忍ばせたポートワイン","why":"生地と肉の間に光るジュレにも、詰め物にも、ポートワインを使います。パテを味わってからピノ・ノワールをひと口。ポートワインの甘い余韻に赤い果実の香りが重なります。","wineReason":"ジュレのほのかな甘みを楽しめるよう、渋みのやわらかなルイ・ジャドの赤を選びました。なめらかな口当たりが、しっとりした鶏むね肉にもよく合います。","plate":"tivoli-oval","use":"薄く切ったパテを横一列に並べられる長い楕円皿です。白い磁器の上で、ピスタチオの緑と透き通ったジュレが引き立ちます。"},"bistecca-alla-fiorentina":{"wine":"chianti","heading":"炭火の焼き目にトスカーナの赤","why":"骨を挟んで片側はヒレ、もう片側はサーロイン。炭火で焼いた二つの部位を食べ比べてみてください。サーロインの脂の甘みが、キャンティの酸味で際立ちます。","wineReason":"フィレンツェの炭火焼きには、同じトスカーナのペポリを。サンジョヴェーゼの鮮やかな果実味が、香ばしく焼いた赤身のうまみを引き立てます。","plate":"paratiisi","use":"36cmの楕円皿なら、T字の骨を中央に、ヒレとサーロインを両側に並べられます。取り分けるたびに、果実や花の絵柄がのぞきます。"},"tagliatelle-al-ragu-ragu-alla-bolognese":{"wine":"chianti","heading":"手打ちの卵麺に、煮込んだ肉のうまみ","why":"手打ちのタリアテッレに牛肉と豚肉のラグーをたっぷり絡めて。キャンティの酸味が、トマトの甘酸っぱさを引き立てます。","wineReason":"じっくり煮た牛肉と豚肉に、ペポリのほどよい渋みがよく合います。麺をかむと広がる小麦の甘みに、ペポリのさくらんぼを思わせる香りが重なります。","plate":"tivoli-pasta","use":"チボリの中央のくぼみに、平打ち麺をふんわりと。麺の下にたまった細かな肉も、最後のひと巻きに絡めて。"},"gnocchi-alla-romana":{"wine":"rhone-blanc","heading":"焼き目の下のミルクの甘み","why":"パルミジャーノがこんがり焼けた縁と、牛乳で炊いたセモリナの柔らかな中心をひと口に。ローヌの白のふくよかな口当たりが、生地のなめらかさによくなじみます。","wineReason":"ギガルの白に使われるヴィオニエは、白桃を思わせる香りが魅力です。ミルクで炊いたセモリナのやさしい甘みを引き立てます。","plate":"staub-dish","use":"直径5cmに抜いたニョッキを何列かに並べやすい長方形の耐熱皿です。少しずつ重ねて焼き、熱々をそのまま食卓へ。"},"polpo-alla-luciana":{"wine":"chablis","heading":"タコの煮汁をひとさじ","why":"タコの煮汁に、ミニトマトの酸味とケッパーの塩気が溶け込んでいます。煮汁をすくって味わったあとには、シャブリの柑橘の香りがひときわ鮮やかです。","wineReason":"オリーブとケッパーの塩気が利いた煮汁には、ウィリアム フェーブルの辛口がよく合います。きりっとした酸味のあとに、タコの甘みが残ります。","plate":"teema","use":"ティーマの丸みに沿ってタコの足を盛ると、中央に煮汁がたまります。深さがあるので、オリーブやケッパーも一緒にすくえます。"},"piccata-di-pollo-al-limone":{"wine":"chablis","heading":"バターの奥にレモンの酸味","why":"鶏肉を切ったら、切り口で皿のソースをぬぐいます。バターで丸くなったレモンの酸味が、シャブリをひと口飲むともう一度くっきりと感じられます。","wineReason":"レモンを利かせた鶏肉には、柑橘の香りがするウィリアム フェーブルのシャブリを。軽やかな辛口ながら、バターのソースによく合うこくもあります。","plate":"tivoli-oval","use":"薄くたたいた鶏肉を少しずつ重ねて並べるなら、長さ31cmの楕円皿を。両端に輪切りのレモンを添える余白も残ります。"},"paella-de-marisco":{"wine":"chablis","heading":"えびの殻から、米の一粒まで","why":"殻付きのえびを焼いた油も、魚のあらで引いただしも、最後は米が吸い込みます。まずは米だけをひと口。続けてシャブリを含むと、レモンを搾ったように魚介の甘みが引き立ちます。","wineReason":"ウィリアム フェーブルのシャブリには、爽やかな酸味と、魚介のだしによく合うこくがあります。殻付きのえびを焼いた香ばしさも引き立つ辛口です。","plate":"ss-pan","use":"2人分の米200gを薄く広げて炊ける、直径30cmの浅い鉄鍋です。両手で運べるので、えびやムール貝を並べたまま食卓へ。"},"bisque-de-homard":{"wine":"rhone-blanc","heading":"オマール海老を二度味わう","why":"オマール海老の身とスープを、まずは別々に。身の甘みには白桃を思わせる香りが、バターを溶かし込んだビスクにはローヌの白ワインの豊かな味わいがよくなじみます。","wineReason":"ギガルの白を選んだのは、白い花の香りとまろやかな口当たりが、オマール海老の殻から引き出した濃いうまみによく合うからです。","plate":"teema","use":"淡いグレーに、ビスクの赤みが映えます。口が広く、中央に浮かべた海老の身もスプーンですくいやすいボウルです。"},"rigatoni-alla-gricia":{"wine":"chianti","heading":"溝に絡むグアンチャーレの脂","why":"グアンチャーレの脂がリガトーニの溝に入り、そこへペコリーノの塩気が重なります。キャンティをひと口含むと、脂の甘みがすっと引いて、粗挽きの黒こしょうが香ります。","wineReason":"ペコリーノの塩気とグアンチャーレのこくには、ペポリのいきいきとした果実味を。さくらんぼのような甘酸っぱい香りが黒こしょうにもよく合います。","plate":"tivoli-pasta","use":"転がりやすい筒形のリガトーニも、中央のくぼみにまとまります。仕上げのペコリーノが麺の上にふんわり積もります。"},"tartare-di-tonno":{"wine":"chablis","heading":"レモンの酸味のあとに、皮の香り","why":"マグロを和えるのは、レモンの果汁とすりおろした皮。果汁の酸味が残るうちにシャブリを含むと、皮の香りがもう一度鼻に抜けます。","wineReason":"角切りのマグロに添えたいのは、レモンの香りを生かす辛口の白。ウィリアム フェーブルのシャブリなら、赤身のうまみに合う厚みもあります。","plate":"tivoli-flat","use":"一人分を小さく丸く盛るなら、20cmの白い皿を。周りに白い余白ができ、マグロの赤とケッパーの緑が引き立ちます。"},"spezzatino-di-manzo-con-patate":{"wine":"chianti","heading":"煮汁を吸ったじゃがいもから","why":"牛肉の煮汁を吸ったじゃがいもを、フォークの背で少しくずします。とろりとしたソースをたっぷり絡めて味わったら、トスカーナの赤をひと口。","wineReason":"ペポリのさくらんぼを思わせる香りは、煮込んだトマトの甘酸っぱさとよく合います。ほどよい渋みも、ほろりとほぐれる牛肉にぴったりです。","plate":"tivoli-pasta","use":"くぼみの深いチボリなら、じゃがいもをフォークでくずしてもソースが広がりすぎず、牛肉と一緒にすくえます。"},"galette-complete":{"wine":"rhone-blanc","heading":"ガレットの四隅で黄身をすくう","why":"ぱりっと焼けた角をひと切れ取り、半熟の黄身をすくいます。そば粉とバターの香ばしさが残るところに、ふくよかなローヌの白を合わせます。","wineReason":"とろりとした卵黄とグリュイエールには、ギガルの丸みのある白を。白い花を思わせる香りが、そば粉の香ばしさを引き立てます。","plate":"sancerre","use":"四辺を折ったガレットがゆったり収まる26cmの丸皿です。白い余白に、そば粉の焼き色と卵黄の鮮やかな黄色が映えます。"},"pulpo-a-la-gallega":{"wine":"riesling","heading":"パプリカで赤く染まったオイル","why":"タコとじゃがいもを一緒に取り、パプリカで赤く染まったオイルをぬぐいます。タコをかむほどに甘みが出てきたら、リースリングをひと口。","wineReason":"トリンバックのリースリングは、酸味のきいた辛口です。オリーブオイルをたっぷりかけても、タコの甘みやパプリカの香りをすっきり楽しめます。","plate":"tivoli-oval","use":"長さ31cmの白い楕円皿なら、じゃがいもとタコをひと組ずつ並べて取り分けられます。仕上げのパプリカの赤も鮮やかに。"},"capunet":{"wine":"bourgogne","heading":"こんがり焼けた葉の中に","why":"焼き色のついたキャベツの葉にナイフを入れると、モルタデッラとパルミジャーノが香ります。葉の甘みと肉の塩気を一緒に味わったあと、ピノ・ノワールの赤い果実の香りを楽しみます。","wineReason":"モルタデッラとパルミジャーノの塩気には、ルイ・ジャドの豊かな果実味がよく合います。渋みが穏やかで、キャベツの甘みも楽しめる赤です。","plate":"tivoli-oval","use":"細長いチボリにキャベツの包みを一列に並べると、焼き目を上にしたまま、ひとつずつ取り分けられます。"},"gratin-dauphinois":{"wine":"rhone-blanc","heading":"焼き目も、ミルクを吸ったじゃがいもも","why":"こんがり焼けた表面から、ミルクを吸った一番下の層までを一緒にすくいます。ナツメグの香りが残るうちにローヌの白を含むと、白桃を思わせる甘い香りが重なります。","wineReason":"じゃがいもの層に染みた生クリームに合わせて、ギガルの白を。まろやかな口当たりのあとに、白い花を思わせる香りがふわりと残ります。","plate":"sancerre","use":"焼き色をつけたグラタンを一切れ。平らな白い皿にのせると、薄いじゃがいもが幾重にも重なった断面までよく見えます。"},"poires-belle-helene":{"wine":"asti","heading":"冷たい洋梨に温かいチョコレート","why":"温かいチョコレートがかかった洋梨を、バニラアイスと一緒に。梨の果汁が口に広がったところで、甘口のアスティをひと口。泡とともにマスカットが香ります。","wineReason":"洋梨とバニラアイスの甘みに合わせて、マスカットの甘みを残したサンテロのアスティを。チョコレートを味わったあとに、泡が心地よくはじけます。","plate":"teema","use":"洋梨とアイスを並べられる、口の広いボウルです。底で混ざったアイスとチョコレートも、最後までひとさじずつ。"},"patate-e-cipolla-al-forno":{"wine":"rhone-blanc","heading":"玉ねぎの甘みは焼き目の下に","why":"一番上の香ばしいじゃがいもと、下でとろりと焼けた玉ねぎをひと口に。ふくよかなローヌの白が、ゆっくり火の入った玉ねぎの甘みとよくなじみます。","wineReason":"タイムとローズマリーが香る焼きたてに、白い花を思わせるギガルの白を。まろやかな口当たりが、やわらかく焼けたじゃがいもによく合います。","plate":"tivoli-flat","use":"ひとり分を取り分けるなら、幅広の縁に指をかけて手渡せる小ぶりの皿を。白い磁器に、じゃがいもの焼き色が映えます。"},"pollo-alla-diavola":{"wine":"riesling","heading":"ひと口目に鶏皮が割れる音","why":"重しをして焼いた鶏皮がぱりっと割れると、肉汁と唐辛子の辛みが口に広がります。ローズマリーの香りが残るうちに、冷えたリースリングをひと口。","wineReason":"香ばしい皮にレモンをきゅっと搾ったら、トリンバックの辛口を。きりっとした酸味がレモンとよく合い、肉汁のこくもすっきりと味わえます。","plate":"paratiisi","use":"切り分けた丸鶏を、皮を上にして並べたいときに。長さ36cmの楕円皿なら、両端にレモンを置く場所も取れます。"},"choucroute-garnie":{"wine":"riesling","heading":"アルザスの鍋に二つの酸味","why":"ザワークラウトをのせた豚バラ肉をひと口。続いてリースリングを飲むと、発酵の酸味と果実の酸味を比べられます。","wineReason":"アルザスの郷土料理に、地元のトリンバックが造る辛口を選びました。ザワークラウトに合う酸味があり、燻製の豚バラ肉のあとも口の中がさっぱりします。","plate":"paratiisi","use":"36cmの大皿なら、中央にザワークラウトを山盛りにしても、両脇に豚肉とソーセージを並べられます。好きな組み合わせで取り分けてどうぞ。"},"scaloppine-di-maiale-al-limone":{"wine":"chablis","heading":"薄切りの豚肉でソースをぬぐう","why":"皿に残ったバターとレモンのソースを、薄い豚肉でぬぐいます。シャブリの引き締まった酸味が、仕上げに散らしたレモンの皮の香りを引き立てます。","wineReason":"ウィリアム フェーブルのシャブリは、香りが爽やかで、味わいにこくがあります。薄い豚肉にまとわせたバターとレモン、どちらの風味も楽しめる辛口です。","plate":"tivoli-oval","use":"薄切りの豚肉を少しずつずらして並べられる、細長い楕円皿です。どの一枚にもソースをかけやすく、レモンの皮の黄色も白に映えます。"},"arista-di-maiale-al-forno":{"wine":"chianti","heading":"ロースに詰めたローズマリー","why":"切り分けたロースは、ローズマリーとにんにくを詰めたところからひと口。香草の香りが残るうちにキャンティを含むと、肉の脂の甘みとワインの酸味が交互に感じられます。","wineReason":"トスカーナのローストには、同じ土地で育ったサンジョヴェーゼを使うペポリを。さくらんぼのような香りが、焼いた豚肉の甘みを引き立てます。","plate":"paratiisi","use":"長い楕円皿なら、どの一枚も切り口が見えるようにロースを少しずつ重ねて並べられます。肉の周りに、色鮮やかな果実の絵柄がのぞきます。"},"insalata-di-polpo":{"wine":"chablis","heading":"タコの歯ごたえとセロリの香り","why":"冷やしたじゃがいもに染みたレモンとオリーブオイル。タコをかむうちにセロリの香りが立つと、シャブリの柑橘の香りもいっそう爽やかです。","wineReason":"冷たいサラダには、ウィリアム フェーブルの軽やかな辛口を。きりっとした酸味が、じゃがいもに染み込んだオリーブオイルのこくを引き立てます。","plate":"teema","use":"タコとじゃがいもを一緒にすくえる、口の広いボウルです。底に残ったレモンとオイルもスプーンでかけながらどうぞ。"},"pommes-anna":{"wine":"rhone-blanc","heading":"バターの香る黄金色の渦","why":"黄金色の表面にナイフを入れると、中にはバターを含んだ柔らかな層が重なっています。端と中心を一緒に味わい、ふくよかなローヌの白をひと口。","wineReason":"ギガルの白は、ふくよかで白桃を思わせる香りがします。バターをたっぷり含んだじゃがいもの、ほくっと甘いところによく合います。","plate":"sancerre","use":"直径20cmに焼いたポム・アンナを、丸ごとのせる26cmの平皿です。周りに白い縁が残り、黄金色の渦が引き立ちます。"},"hachis-parmentier":{"wine":"rhone","heading":"パン粉の下に隠れた牛すね肉","why":"パン粉の焼き目からスプーンを入れ、じゃがいものピュレと牛すね肉をひとすくい。ローヌの赤に感じるスパイスの香りが、肉に利かせた黒こしょうと重なります。","wineReason":"牛すね肉の深いうまみと、バターを混ぜたピュレの両方に合わせて、ギガルの赤を選びました。しっかりとした味わいで、口当たりはまろやかです。","plate":"tivoli-pasta","use":"中央に深さがあるので、やわらかなピュレが広がりにくいお皿です。焼き目から下の牛肉まで、一緒にすくってみてください。"},"noisettes-de-chevreuil-sauce-grand-veneur":{"wine":"bourgogne","heading":"鹿肉に添えた赤すぐりの余韻","why":"鹿肉を食べたあとに残るのは、ソースに溶かした赤すぐりのジュレの甘酸っぱさ。そこにピノ・ノワールの赤い果実の香りが重なります。","wineReason":"赤すぐりの甘酸っぱさを生かしたくて、渋みが穏やかなルイ・ジャドの赤を選びました。なめらかな口当たりが、バターで仕上げたソースによく合います。","plate":"sancerre","use":"鹿肉の周りにソースをゆったり流せる、26cmの白い平皿です。つやのあるソースに、こんがりとした肉の焼き目が映えます。"},"schiacciata-alluva":{"wine":"asti","heading":"焼いたぶどうと泡立つぶどう","why":"生地にしみ込んだ黒ぶどうの果汁と、グラスの中のマスカット。焼いて凝縮した甘みのあとにアスティの泡がはじけると、二つのぶどうの香りを比べられます。","wineReason":"黒ぶどうの果汁をたっぷり吸ったパンには、マスカットの甘みが残るサンテロのアスティを。ローズマリーやアニスの香りともよく合います。","plate":"tivoli-flat","use":"四角く切った一切れに、小ぶりの丸皿を合わせました。白い磁器の上では、生地に染みた黒ぶどうの紫がひときわ鮮やかです。"},"brasato-al-barolo":{"wine":"barolo","heading":"煮詰めたバローロをひとさじ","why":"肉を煮たあとのワインをこし、半量まで煮詰めてソースに。牛肉をほぐしながら、煮詰めたソースとグラスのバローロで、渋みの違いを味わってみてください。","wineReason":"ピエモンテの煮込みに、同じ土地で大樽熟成させたフォンタナフレッダのバローロを。落ち着いた味わいが、赤ワインを煮詰めたソースのこくとよく合います。","plate":"tivoli-pasta","use":"ソースを半量まで煮詰めたら、一滴まで味わいたいもの。中央にくぼみがあるので、ほぐした牛肉にソースをたっぷり絡められます。"},"carpaccio-di-manzo":{"wine":"bourgogne","heading":"薄い牛肉でルッコラを包んで","why":"薄い牛肉でルッコラとパルミジャーノを一緒に包みます。ルッコラのほろ苦さとチーズの塩気に、ピノ・ノワールの軽やかな果実の香りが重なります。","wineReason":"薄く切った牛フィレ肉の繊細な甘みには、渋みのやわらかな赤を。ルイ・ジャドのこの一本なら、レモンを搾ったあとの爽やかさも楽しめます。","plate":"sancerre","use":"薄切りの牛肉を重ねずに広げたいので、平らな面の広い白い皿を。中央にルッコラをひとつかみのせると、肉の赤が引き立ちます。"},"focaccia-genovese":{"wine":"riesling","heading":"指でつけたくぼみに塩とオイル","why":"指でつけたくぼみにオリーブオイルと塩気が残ります。そこをちぎってかむと、小麦の甘みがじわり。リースリングをひと口飲むと、口の中がさっぱりして、またパンに手が伸びます。","wineReason":"塩とオリーブオイルを利かせた素朴なパンには、トリンバックの辛口を。しっかりした酸味があるので、オイルの染みたところも軽やかに味わえます。","plate":"tivoli-oval","use":"焼き目と、気泡の見える切り口を交互に見せたいので、長い楕円皿を選びました。食卓の真ん中に置くと、両側から手を伸ばせます。"},"millasson-landais":{"wine":"asti","heading":"柑橘の皮が香る一切れ","why":"卵と牛乳の甘い生地に、甘口の白いスパークリングを合わせます。柑橘の皮が香る一切れを、爽やかな泡と一緒に。","wineReason":"モスカート・ビアンコ100％、アルコール度数7.5％の一本です。ぶどうの甘みを残した軽い飲み口で、バターをたっぷり使うミヤスに合わせます。","plate":"sancerre","use":"一人用の平皿です。26cmの白い面に三角に切ったミヤスをのせ、焼き色と淡い黄色の断面を見せます。"}},"plates":{"tivoli-pasta":{"brand":"サタルニア","model":"チボリ　パスタボウル 23cm","id":"tivoli-pasta","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B5%25E3%2582%25BF%25E3%2583%25AB%25E3%2583%258B%25E3%2582%25A2%2520%25E3%2583%2581%25E3%2583%259C%25E3%2583%25AA%2520%25E3%2583%2591%25E3%2582%25B9%25E3%2582%25BF%25E3%2583%259C%25E3%2582%25A6%25E3%2583%25AB%252023%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83bbd6.aa05c479.5b83bbd7.2d3054f3/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fko-jo%2Fsatrunia_tivoli_pb_23%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"tivoli-oval":{"brand":"サタルニア","model":"チボリ　オーバルプレート 31cm","id":"tivoli-oval","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B5%25E3%2582%25BF%25E3%2583%25AB%25E3%2583%258B%25E3%2582%25A2%2520%25E3%2583%2581%25E3%2583%259C%25E3%2583%25AA%2520%25E3%2582%25AA%25E3%2583%25BC%25E3%2583%2590%25E3%2583%25AB%252031%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83bd2a.33c6ec40.5b83bd2b.6127683e/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fgarandou%2Fzw-004%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"sancerre":{"brand":"ピリヴィッツ","model":"サンセール　プレート 26cm","id":"sancerre","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2594%25E3%2583%25AA%25E3%2583%25B4%25E3%2582%25A3%25E3%2583%2583%25E3%2583%2584%2520%25E3%2582%25B5%25E3%2583%25B3%25E3%2582%25BB%25E3%2583%25BC%25E3%2583%25AB%2520%25E3%2583%2597%25E3%2583%25AC%25E3%2583%25BC%25E3%2583%2588%252026%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83bded.bccc7d1a.5b83bdee.f2593da6/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbutoukan%2Fpilli-03%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"teema":{"brand":"イッタラ","model":"ティーマ　ボウル 21cm パールグレー","id":"teema","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25A4%25E3%2583%2583%25E3%2582%25BF%25E3%2583%25A9%2520%25E3%2583%2586%25E3%2582%25A3%25E3%2583%25BC%25E3%2583%259E%2520%25E3%2583%259C%25E3%2582%25A6%25E3%2583%25AB%252021%2520%25E3%2583%2591%25E3%2583%25BC%25E3%2583%25AB%25E3%2582%25B0%25E3%2583%25AC%25E3%2583%25BC%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83be8c.4dcd1630.5b83be8d.47fa6805/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ftavola%2F02011001-a01ta%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"tivoli-flat":{"brand":"サタルニア","model":"チボリ　プレート 20cm","id":"tivoli-flat","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B5%25E3%2582%25BF%25E3%2583%25AB%25E3%2583%258B%25E3%2582%25A2%2520%25E3%2583%2581%25E3%2583%259C%25E3%2583%25AA%2520%25E3%2583%2597%25E3%2583%25AC%25E3%2583%25BC%25E3%2583%2588%252020%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83bd2a.33c6ec40.5b83bd2b.6127683e/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fgarandou%2Fzw-001%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"paratiisi":{"brand":"アラビア","model":"パラティッシ　オーバルプレート 36cm カラー","id":"paratiisi","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25A2%25E3%2583%25A9%25E3%2583%2593%25E3%2582%25A2%2520%25E3%2583%2591%25E3%2583%25A9%25E3%2583%2586%25E3%2582%25A3%25E3%2583%2583%25E3%2582%25B7%2520%25E3%2582%25AA%25E3%2583%25BC%25E3%2583%2590%25E3%2583%25AB%252036%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83bf73.02100501.5b83bf74.11d8e8c0/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fbelleseve%2Farabia_1005599%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"staub-dish":{"brand":"ストウブ","model":"セラミック レクタンギュラーディッシュ 27cm","id":"staub-dish","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B9%25E3%2583%2588%25E3%2582%25A6%25E3%2583%2596%2520%25E3%2583%25AC%25E3%2582%25AF%25E3%2582%25BF%25E3%2583%25B3%25E3%2582%25AE%25E3%2583%25A5%25E3%2583%25A9%25E3%2583%25BC%25E3%2583%2587%25E3%2582%25A3%25E3%2583%2583%25E3%2582%25B7%25E3%2583%25A5%252027%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5815a4d9.5c714d92.5815a4da.a0a59bd1/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fzwilling-shop%2F40508-590%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"ss-pan":{"brand":"SS","model":"鉄製両手パエリアパン 30cm","id":"ss-pan","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172712?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2FSS%2520%25E9%2589%2584%2520%25E3%2583%2591%25E3%2582%25A8%25E3%2583%25AA%25E3%2582%25A2%25E3%2583%2591%25E3%2583%25B3%252030%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83c07a.afdcc1f1.5b83c07b.e1e3d20d/_RTLink172713?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fauc-tyubou-byonho%2Fss-ppe03-30%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"}},"wines":{"bourgogne":{"kind":"red","origin":"フランス・ブルゴーニュ","name":"ピノ・ノワール","label":"ルイ・ジャド　ブルゴーニュ ルージュ クーヴァン・デ・ジャコバン","localName":"Bourgogne Pinot Noir","sparkling":false,"lang":"fr","id":"bourgogne","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%25AB%25E3%2582%25A4%2520%25E3%2582%25B8%25E3%2583%25A3%25E3%2583%2589%2520%25E3%2583%25AB%25E3%2583%25BC%25E3%2582%25B8%25E3%2583%25A5%2520%25E3%2582%25B8%25E3%2583%25A3%25E3%2582%25B3%25E3%2583%2590%25E3%2583%25B3%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83b940.ea9a88f8.5b83b941.bac05ea1/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fledled%2F1-lj-r-cou-jakobins-zz%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"rhone":{"kind":"red","origin":"フランス・ローヌ","name":"コート・デュ・ローヌ","label":"E.ギガル　コート・デュ・ローヌ ルージュ","localName":"Côtes du Rhône","sparkling":false,"lang":"fr","id":"rhone","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25AE%25E3%2582%25AC%25E3%2583%25AB%2520%25E3%2583%25AD%25E3%2583%25BC%25E3%2583%258C%2520%25E3%2583%25AB%25E3%2583%25BC%25E3%2582%25B8%25E3%2583%25A5%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83b9b3.659ee87a.5b83b9b4.f24cf75d/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fwine-naotaka%2F412795%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"chianti":{"kind":"red","origin":"イタリア・トスカーナ","name":"キャンティ・クラシコ","label":"アンティノリ　ペポリ キャンティ・クラシコ","localName":"Chianti Classico","sparkling":false,"lang":"it","id":"chianti","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%259A%25E3%2583%259D%25E3%2583%25AA%2520%25E3%2582%25AD%25E3%2583%25A3%25E3%2583%25B3%25E3%2583%2586%25E3%2582%25A3%2520%25E3%2582%25AF%25E3%2583%25A9%25E3%2582%25B7%25E3%2582%25B3%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83b940.ea9a88f8.5b83b941.bac05ea1/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fledled%2F1-ant-tig-pcc-zz%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"chablis":{"kind":"white","origin":"フランス・ブルゴーニュ","name":"シャブリ","label":"ウィリアム フェーブル　シャブリ","localName":"Chablis","sparkling":false,"lang":"fr","id":"chablis","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25A6%25E3%2582%25A3%25E3%2583%25AA%25E3%2582%25A2%25E3%2583%25A0%2520%25E3%2583%2595%25E3%2582%25A7%25E3%2583%25BC%25E3%2583%2596%25E3%2583%25AB%2520%25E3%2582%25B7%25E3%2583%25A3%25E3%2583%2596%25E3%2583%25AA%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83ba44.d1608916.5b83ba45.bd326597/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Flikaman%2F412799%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"rhone-blanc":{"kind":"white","origin":"フランス・ローヌ","name":"コート・デュ・ローヌ ブラン","label":"E.ギガル　コート・デュ・ローヌ ブラン","localName":"Côtes du Rhône Blanc","sparkling":false,"lang":"fr","id":"rhone-blanc","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25AE%25E3%2582%25AC%25E3%2583%25AB%2520%25E3%2583%25AD%25E3%2583%25BC%25E3%2583%258C%2520%25E3%2583%2596%25E3%2583%25A9%25E3%2583%25B3%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83b940.ea9a88f8.5b83b941.bac05ea1/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fledled%2F1-guigal-03%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"riesling":{"kind":"white","origin":"フランス・アルザス","name":"リースリング","label":"トリンバック　リースリング","localName":"Riesling","sparkling":false,"lang":"fr","id":"riesling","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2588%25E3%2583%25AA%25E3%2583%25B3%25E3%2583%2590%25E3%2583%2583%25E3%2582%25AF%2520%25E3%2583%25AA%25E3%2583%25BC%25E3%2582%25B9%25E3%2583%25AA%25E3%2583%25B3%25E3%2582%25B0%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83d897.36104e0b.5b83d898.90dec391/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fsakaz-r%2F10016825%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"barolo":{"kind":"red","origin":"イタリア・ピエモンテ","name":"バローロ","label":"フォンタナフレッダ　バローロ","localName":"Barolo","sparkling":false,"lang":"it","id":"barolo","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2595%25E3%2582%25A9%25E3%2583%25B3%25E3%2582%25BF%25E3%2583%258A%25E3%2583%2595%25E3%2583%25AC%25E3%2583%2583%25E3%2583%2580%2520%25E3%2583%2590%25E3%2583%25AD%25E3%2583%25BC%25E3%2583%25AD%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83b9b3.659ee87a.5b83b9b4.f24cf75d/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fwine-naotaka%2F415288%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"asti":{"kind":"white","origin":"イタリア・ピエモンテ","name":"アスティ","label":"サンテロ　天使のアスティ","localName":"Asti","sparkling":true,"lang":"it","id":"asti","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172710?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B5%25E3%2583%25B3%25E3%2583%2586%25E3%2583%25AD%2520%25E5%25A4%25A9%25E4%25BD%25BF%25E3%2581%25AE%25E3%2582%25A2%25E3%2582%25B9%25E3%2583%2586%25E3%2582%25A3%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83d92a.198157e6.5b83d92b.fc3f37c3/_RTLink172711?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ftochikame%2F1005000099%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"}},"tools":{"twine":{"brand":"貝印","model":"料理糸 綿100％ 20m","id":"twine","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E8%25B2%259D%25E5%258D%25B0%2520%25E6%2596%2599%25E7%2590%2586%25E7%25B3%25B8%252020m%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83c13d.c82af70c.5b83c13e.bc37b191/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Flivingut%2F542212%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"thermometer":{"brand":"タニタ","model":"デジタル温度計 TT-583","id":"thermometer","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25BF%25E3%2583%258B%25E3%2582%25BF%2520TT-583%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83c1ae.113ec9f7.5b83c1af.951e4986/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fakio%2Ftt-583%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"cocotte":{"brand":"ストウブ","model":"ピコ・ココット ラウンド 26cm ブラック","id":"cocotte","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B9%25E3%2583%2588%25E3%2582%25A6%25E3%2583%2596%2520%25E3%2582%25B3%25E3%2582%25B3%25E3%2583%2583%25E3%2583%2588%2520%25E3%2583%25A9%25E3%2582%25A6%25E3%2583%25B3%25E3%2583%2589%252026%2520%25E3%2583%2596%25E3%2583%25A9%25E3%2583%2583%25E3%2582%25AF%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5815a4d9.5c714d92.5815a4da.a0a59bd1/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fzwilling-shop%2F40509-310%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"zester":{"brand":"マイクロプレイン","model":"プレミアム ゼスターグレーター MP-0611","id":"zester","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%259E%25E3%2582%25A4%25E3%2582%25AF%25E3%2583%25AD%25E3%2583%2597%25E3%2583%25AC%25E3%2582%25A4%25E3%2583%25B3%2520%25E3%2582%25BC%25E3%2582%25B9%25E3%2582%25BF%25E3%2583%25BC%2520MP-0611%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83d9b6.7362689f.5b83d9b7.e922f083/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffirst23%2Febm-3592000%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"ring":{"brand":"浅井商店","model":"丸セルクル 直径8cm 高さ2cm","id":"ring","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E6%25B5%2585%25E4%25BA%2595%25E5%2595%2586%25E5%25BA%2597%2520%25E3%2582%25BB%25E3%2583%25AB%25E3%2582%25AF%25E3%2583%25AB%252080%252020%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5815a52d.46b1c85a.5815a52e.d2e22f39/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fasai-tool%2Fyk-0272%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"slicer":{"brand":"下村工業","model":"フルベジ 厚み調整スライサー FV-621","id":"slicer","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2583%2595%25E3%2583%25AB%25E3%2583%2599%25E3%2582%25B8%2520FV-621%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83da94.4f67dc5e.5b83da95.0d90646a/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fshimomura-kogyo%2F6396101%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"brush":{"brand":"OXO","model":"シリコン バスティング＆ペイストリーブラシ L","id":"brush","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2FOXO%2520%25E3%2583%259A%25E3%2582%25A4%25E3%2582%25B9%25E3%2583%2588%25E3%2583%25AA%25E3%2583%25BC%25E3%2583%2596%25E3%2583%25A9%25E3%2582%25B7%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83db60.406d6bbe.5b83db61.dd10de51/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Ffounder%2F13015627%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"pot":{"brand":"宮崎製作所","model":"ジオ・プロダクト パスタポット 21cm 6.8L","id":"pot","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B8%25E3%2582%25AA%2520%25E3%2583%2591%25E3%2582%25B9%25E3%2582%25BF%25E3%2583%259D%25E3%2583%2583%25E3%2583%2588%2520GEO-21P%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83ef7d.e366721f.5b83ef7e.b9fe3308/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fmiyazakimanufacturing%2Fgeo-p%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"peeler":{"brand":"貝印","model":"関孫六 ピーラー コンパクト DH3341","id":"peeler","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E9%2596%25A2%25E5%25AD%25AB%25E5%2585%25AD%2520DH3341%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b83efa5.68261e27.5b83efa6.686d095e/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fkai%2F000dh3341%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"}},"uses":{"rabo-de-toro":{"id":"cocotte","word":"厚手の鍋","use":"骨付きのテールを二度に分けて焼くのに、底の広い鋳鉄の鍋を選びました。鍋底に残った肉のうまみも、赤ワインに溶かしてソースに。"},"porchetta-al-forno-versione-casalinga":{"id":"twine","word":"タコ糸","use":"豚バラ肉を端から2〜3cmおきに縛るので、好きな長さに切れる綿の料理糸を。焼き上がりの断面もきれいな円形に。"},"saumon-en-croute":{"id":"thermometer","word":"温度計","use":"鮭とムースをパイ生地で包む前に、中心まで冷えたか確かめたいところ。細いセンサーなら、形をくずさずに測れます。"},"maiale-al-latte":{"id":"twine","word":"タコ糸","use":"かたまりのロース肉には、長さを合わせて切れる綿の糸を。丸く縛ってから煮ると、切り分けたときの形がそろいます。"},"boeuf-bourguignon":{"id":"cocotte","word":"厚手の鍋","use":"牛肉を焼きつけた鍋底にも、うまみが残ります。熱をよく保つ鋳鉄鍋なら、同じ鍋で赤ワインを加えて弱火でじっくり煮込めます。"},"coq-au-vin":{"id":"cocotte","word":"厚手の鍋","use":"皮を焼きつけた鍋底のうまみも、コニャックでソースに溶かし込みます。熱をよく保つ厚手の鋳鉄は、続けて弱火で煮込むのにも向いています。"},"pate-de-campagne":{"id":"thermometer","word":"湯煎焼き","use":"湯煎でゆっくり焼いたパテは、中心の火の通りが気になるところ。竹串での確認に加えて、細いセンサーで温度も測れます。"},"pate-en-croute":{"id":"thermometer","word":"中心温度","use":"生地がきつね色になっても、気になるのは詰め物の焼き加減。細いセンサーを差し込むと、切り分ける前に中心温度が分かります。"},"tagliatelle-al-ragu-ragu-alla-bolognese":{"id":"zester","word":"パルミジャーノ","use":"細かな刃でパルミジャーノを削ると、ふわっと軽い仕上がりに。熱いラグーの上で溶けて、幅広の麺によく絡みます。"},"gnocchi-alla-romana":{"id":"zester","word":"パルミジャーノ","use":"硬いパルミジャーノも、細かな刃で削るとふんわり。熱いセモリナの生地に混ぜたときに、むらなく溶け込みます。"},"polpo-alla-luciana":{"id":"cocotte","word":"鋳鉄鍋","use":"タコとトマトの水分だけで煮る料理です。土鍋の代わりに、重いふたで蒸気を逃がしにくい鋳鉄鍋もよく合います。"},"bisque-de-homard":{"id":"cocotte","word":"厚手の大鍋","use":"殻ごと炒めるオマール海老は2尾。底の広い鋳鉄鍋なら、殻を返しながら香ばしく炒めて、そのままブイヨンで煮出せます。"},"rigatoni-alla-gricia":{"id":"zester","word":"ペコリーノ","use":"硬いペコリーノを細かな刃でふわふわに削ると、ゆで汁になじみやすく、麺を包むなめらかなソースに仕上がります。"},"tartare-di-tonno":{"id":"ring","word":"セルクル","use":"スプーンでも丸く整えられます。角切りのマグロは、直径8cmの型で側面を整え、上はふんわりと山形に。"},"spezzatino-di-manzo-con-patate":{"id":"cocotte","word":"厚手の鍋","use":"牛肉を何度かに分けて焼いたあと、じゃがいもも加えて煮込むので、底が広く、深さもある26cmの鋳鉄鍋を選びました。"},"galette-complete":{"id":"zester","word":"グリュイエール","use":"グリュイエールを細い糸のように削れるので、白身の上に薄く広げられます。生地を焼く間にチーズもとろり。"},"pulpo-a-la-gallega":{"id":"pot","word":"大鍋","use":"4人分のタコは1.2kg。3.5Lの湯に丸ごと沈められる深さがあり、ゆで汁を残してじゃがいももゆでられる鍋を選びました。"},"capunet":{"id":"twine","word":"たこ糸","use":"葉の大きさに合わせて、必要な分だけ切れる綿の料理糸です。軽く結んでおくと、焼いている間も包みが開きにくくなります。"},"poires-belle-helene":{"id":"brush","word":"レモン汁","use":"軸を残した洋梨にレモン汁を塗るときは、しなやかなシリコンの刷毛を。丸みに沿って、軸のきわまで届きます。"},"pollo-alla-diavola":{"id":"thermometer","word":"内部温度","use":"丸鶏は、胸とももで厚みが違います。先の細い温度計なら、骨を避けながら、それぞれの厚いところを測れます。"},"choucroute-garnie":{"id":"cocotte","word":"厚手の鍋","use":"4人分でザワークラウトは1kg。豚肉を上下から包むように重ね、ふたをして煮込める深さの鋳鉄鍋を選びました。"},"scaloppine-di-maiale-al-limone":{"id":"zester","word":"レモンの皮","use":"ソースに添えたいのは、レモンの皮の香り。細かな刃で表面を軽くなでると、苦みのある白い部分を残して黄色い皮だけを削れます。"},"arista-di-maiale-al-forno":{"id":"thermometer","word":"内部温度","use":"ロースのかたまりは、切り分ける前に焼き加減を知りたいもの。細長いセンサーなら、横から差して中心の温度を確かめられます。"},"insalata-di-polpo":{"id":"zester","word":"にんにく","use":"細かな刃でにんにくをすりおろすと、レモン果汁とオイルにすっとなじみ、サラダ全体に香りが行き渡ります。"},"pommes-anna":{"id":"slicer","word":"スライサー","use":"何枚も重ねるじゃがいもは、厚さをそろえると火の通りも均一に。レシピに合わせて約2mmに調整できるものを選びました。"},"hachis-parmentier":{"id":"cocotte","word":"牛すね肉","use":"すね肉をやわらかくゆでる間は、湯面がわずかに揺れるくらいの弱火。熱をじんわり保つ厚手の鋳鉄鍋が向いています。"},"noisettes-de-chevreuil-sauce-grand-veneur":{"id":"thermometer","word":"肉の中心","use":"厚さ3cmに切った鹿肉は、焼き色だけでは中の様子が分かりません。細いセンサーなら、側面から中心を狙って差し込めます。"},"schiacciata-alluva":{"id":"brush","word":"刷毛","use":"生地をのせる天板は30×20cmほど。幅のあるシリコンの刷毛なら、広い面にも四隅にもオリーブオイルを薄く塗れます。"},"brasato-al-barolo":{"id":"cocotte","word":"厚手の鍋","use":"1kgのかたまり肉を転がしながら焼くので、底の広い26cmの鋳鉄鍋を。焼きついた肉のうまみも、バローロに溶かし込めます。"},"carpaccio-di-manzo":{"id":"peeler","word":"ピーラー","use":"斜めの刃をパルミジャーノの角に当てると、薄く幅広に削れます。ひらりとのせて、牛肉と一緒にひと口でどうぞ。"},"focaccia-genovese":{"id":"brush","word":"オイル20mlを広げ","use":"底まで香ばしく焼くために、天板にはオリーブオイルをまんべんなく。幅広の刷毛なら、しなる毛先で四隅まで塗りやすくなります。"},"millasson-landais":{"id":"zester","word":"細かくすりおろす","use":"オレンジとレモンの皮0.5個分ずつを、長いステンレス刃で細かく薄く削れます。手持ちのおろし金でも、白いわたを削らなければ代用できます。"}},"existingTools":[{"productId":"925e4c84-0ce1-4ed6-8124-35c0b1cc626b","label":"STAUB セラミック レクタンギュラーディッシュ 27×20cm","byDish":{"gratin-dauphinois":"4人分のじゃがいもを牛乳ごと焼くのに、深さのある2.4Lの耐熱皿を。こんがり焼けたら、そのまま食卓へどうぞ。","patate-e-cipolla-al-forno":"4人分のじゃがいもと玉ねぎを、交互に重ねて並べられる長方形の耐熱皿です。一番上のじゃがいもをこんがり焼いて、そのまま食卓へ。"},"id":"staub-blue","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%25E3%2582%25B9%25E3%2583%2588%25E3%2582%25A6%25E3%2583%2596%252040508-591%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/5815a4d9.5c714d92.5815a4da.a0a59bd1/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fzwilling-shop%2F40508-591%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},{"productId":"6580890f-4aa2-49bb-958f-735bb7eb7586","label":"Weber オリジナルケトル チャコールグリル 57cm","byDish":{"bistecca-alla-fiorentina":"厚切りのTボーンを炭火で焼くなら、直径57cmの屋外用グリルを。炭を片側に寄せると、火が強いときに肉を移せる場所も残ります。"},"id":"grill","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2FWeber%25201341308%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/582df0d9.c1a7652c.582df0da.246a0167/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fweber-japan%2F1341308%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},{"productId":"268f9cf9-dd4d-4606-9005-ce46a6c3c8ec","label":"Weber ラピッドファイヤー チムニースターター","byDish":{"bistecca-alla-fiorentina":"厚い肉にしっかり焼き目をつけたいときに。筒の中で木炭に火が回るので、まとまった量の炭をおこせます。グリルで直接火をおこしてもかまいません。"},"id":"starter","A":"https://hb.afl.rakuten.co.jp/hgc/54ba49bc.2624912a.54ba49bd.915ec7d4/_RTLink172714?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2FWeber%25207416%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9","B":"https://hb.afl.rakuten.co.jp/ichiba/582df0d9.c1a7652c.582df0da.246a0167/_RTLink172715?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fweber-japan%2F7416%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"}],"start":"2026-12-27","disclosure":"この欄にはアフィリエイトリンクが含まれます。"},"css":"\n@font-face{font-family:\"PlayfairDisplay_400Regular\";src:url(/assets/PlayfairDisplay_400Regular.ttf);font-display:swap}\n@font-face{font-family:\"DMSans_400Regular\";src:url(/assets/DMSans_400Regular.ttf);font-display:swap}\n#table-pairing,.pack-match{color:#1C1714;font-family:\"DMSans_400Regular\",\"Hiragino Kaku Gothic ProN\",\"Yu Gothic\",sans-serif}\n#table-pairing{padding-block:24px;margin-block:32px;border-block:1px solid #D4C9B8;font-size:15px;line-height:1.8;container-type:inline-size}\n#table-pairing .tp-head{display:grid;gap:4px;margin-bottom:16px}\n#table-pairing h2,#table-pairing h3{font-family:\"PlayfairDisplay_400Regular\",\"Hiragino Mincho ProN\",\"Yu Mincho\",serif;line-height:1.5;margin:0;padding:0;border:0;color:#1A3A2E;letter-spacing:.025em}\n#table-pairing h2{font-size:22px;text-wrap:balance;line-break:strict}\n#table-pairing h3{font-size:clamp(22px,4cqi,28px);text-wrap:balance}\n#table-pairing p{font-size:inherit;line-height:inherit;margin:0;color:inherit}\n#table-pairing .tp-kicker{color:#6B5F55;font-size:13px}\n#table-pairing .tp-kicker span{font-family:\"PlayfairDisplay_400Regular\",serif;letter-spacing:.09em;color:#B85C38}\n#table-pairing .tp-pair{display:grid;grid-template-columns:min(32%,280px) 1fr;gap:32px;align-items:center}\n#table-pairing img{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:12px}\n#table-pairing .tp-type{color:#6B5F55;font-size:13px;margin-bottom:4px}\n#table-pairing .tp-why{margin-top:8px;max-width:37em}\n#table-pairing .tp-more{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-block:8px}\n#table-pairing details{border-top:1px solid #D4C9B8;min-width:0}\n#table-pairing summary{cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;color:#1A3A2E;font-weight:600;min-height:44px;padding-top:4px}\n#table-pairing summary::-webkit-details-marker{display:none}\n#table-pairing summary::after{content:\"+\";line-height:1;text-align:center;min-width:1em;margin-inline-end:.4em;font-size:22px;color:#B85C38;font-weight:400;transition:transform .18s}\n#table-pairing details[open] summary::after{transform:rotate(45deg)}\n#table-pairing .tp-row{font-size:13px;margin-bottom:8px}\n#table-pairing .tp-row strong{display:block;font-size:15px;line-height:1.6;margin-bottom:4px}\n#table-pairing .tp-row+.tp-row{padding-top:16px;border-top:1px solid #D4C9B8}\n#table-pairing .tp-brand{display:block;color:#6B5F55;font-size:13px}\n#table-pairing .tp-size{white-space:nowrap}\n#table-pairing p.tp-notes{margin-top:8px;color:#6B5F55;font-size:13px}\n#table-pairing a,.pack-match a{color:#1A3A2E;font-weight:600;text-underline-offset:.24em;text-decoration:underline;text-decoration-color:#B85C38;transition:opacity .15s}\n#table-pairing a:hover,.pack-match a:hover{opacity:.76}\n#table-pairing a{display:inline-block;padding-block:8px}\n.ingredient-list .pack-match{display:block;grid-column:1/-1;flex-basis:100%;margin:8px 0 4px;padding:8px 8px 8px 16px;border-left:2px solid #B85C38;background:#FDFBF7;font-size:13px;line-height:1.8}\n@container(max-width:520px){\n #table-pairing .tp-pair{grid-template-columns:30% 1fr;gap:8px 16px}\n #table-pairing .tp-text{display:contents}\n #table-pairing .tp-why{grid-column:1/-1;margin-top:4px}\n #table-pairing .tp-more{grid-template-columns:1fr;gap:0;margin-bottom:8px}\n #table-pairing h2{font-size:clamp(17px,6cqi,22px)}\n}\n@media print{#table-pairing,.pack-match{display:none!important}}","trial":{"product":"ambrosi-parmigiano24","pack":"150g","start":"2026-12-27","links":{"A":"https://hb.afl.rakuten.co.jp/ichiba/5b830d66.324eaa76.5b830d67.be7b13dd/_RTLink172668?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Flandofharvest%2F11000562%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9","B":"https://hb.afl.rakuten.co.jp/ichiba/5b830d66.324eaa76.5b830d67.be7b13dd/_RTLink172669?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Flandofharvest%2F11000562%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9"},"end":"2027-03-27"}};
function tablePairing(config, page, recipe, track, esc) {
  var slug = page.recipe_slug;
  if (!config.enabled || page.page_type !== 'recipe' || document.documentElement.lang !== 'ja' ||
      location.pathname !== '/recipes/' + slug + '/' || !Object.prototype.hasOwnProperty.call(config.dishes, slug)) return;
  var dish = config.dishes[slug], wine = config.wines[dish.wine];
  var plate = config.plates[dish.plate];
  var anchor = document.querySelector('[data-section-sentinel="steps_end"]');
  if (!anchor || !wine || !plate || document.getElementById('table-pairing') ||
      document.querySelector('.recipe-products [data-product-kind="wine"]')) return;
  var match = config.uses[slug];
  var tool = match && recipe.steps.some(function(step) {
    return [step.instruction, step.title].concat(step.actionItems || []).join(' ').includes(match.word);
  }) && config.tools[match.id];
  var box = document.createElement('section');
  box.id = 'table-pairing';
  box.setAttribute('aria-labelledby', 'tp-title');
  var choices = [];
  var day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
  function purchase(kind, offer) {
    choices.push({ kind: kind, offer: offer, roll: Math.random(), arm: 'A', seen: false });
    return '<a data-affiliate="rakuten" data-source="recipe_products" data-product-kind="' + kind +
      '" data-product-id="' + esc(offer.id) + '" rel="nofollow sponsored noopener" target="_blank"></a>';
  }
  function row(offer, use, kind) {
    return '<div class="tp-row"><span class="tp-brand">' + esc(offer.brand) + '</span><strong>' +
      esc(offer.model).replace(/\d+cm/g, '<span class="tp-size">$&</span>') + '</strong><p>' +
      esc(use) + '</p>' + purchase(kind, offer) + '</div>';
  }
  box.innerHTML = '<div class="tp-head"><span class="tp-kicker">' +
    (wine.kind === 'red' ? '赤' : wine.sparkling ? '甘口のスパークリング' : '白') + 'ワイン　<span lang="' + wine.lang + '">' +
    esc(wine.localName) + '</span></span><h2 id="tp-title">' + esc(dish.heading) + '</h2></div>' +
    '<div class="tp-pair"><img src="/assets/table-' + wine.kind + '.webp" alt="" width="540" height="540" loading="lazy">' +
    '<div class="tp-text"><div><p class="tp-type">' +
    esc(wine.origin) + '</p><h3>' + esc(wine.name) + '</h3></div><p class="tp-why">' + esc(dish.why) + '</p></div></div>' +
    '<p class="tp-notes">' + esc(config.disclosure) + '</p>' +
    '<div class="tp-more"><details data-part="wine"><summary>Tabeliaが選んだ銘柄</summary><div class="tp-row"><strong>' +
    esc(wine.label) + '</strong><p>' + esc(dish.wineReason) + '</p>' + purchase('wine', wine) + '</div></details>' +
    '<details data-part="setting"><summary>' + (tool ? '器と道具' : plate.id === 'ss-pan' ? '食卓に出せるパエリア鍋' : '盛り付けの器') + '</summary>' +
    row(plate, dish.use, 'plate') + (tool ? row(tool, match.use, 'tool') : '') +
    '</details></div>';
  // Keep the existing card, product ID, icon and click attribution for previously published tools.
  config.existingTools.forEach(function(offer) {
    var a = document.querySelector('.recipe-products a[data-product-kind="tool"][data-product-id="' + offer.productId + '"]');
    if (!a || !a.firstChild || a.firstChild.nodeType !== 3 ||
        new URL(a.href).searchParams.get('pc') !== new URL(offer.B).searchParams.get('pc')) return;
    var relation = a.closest('.product-card')?.querySelector('.product-relation');
    if (relation && offer.byDish[slug]) relation.textContent = offer.byDish[slug];
    choices.push({kind:'tool',offer:offer,roll:Math.random(),arm:'A',seen:false,a:a,external:true});
  });
  function assign(policy) {
    choices.forEach(function(c) {
      var kind = c.kind;
      if (c.seen || (!c.external && c.a && c.a.closest('details').open)) return;
      var share = policy ? policy.direct[kind] : 50;
      c.arm = day >= config.start && c.roll * 100 < share ? 'B' : 'A';
      c.a = c.a || box.querySelector('a[data-product-kind="' + kind + '"]');
      var text = c.arm === 'A' ? '楽天市場で探す' : '楽天市場で商品を見る';
      var label = c.offer.label || c.offer.brand + ' ' + c.offer.model;
      c.a.setAttribute('aria-label', label + '　' + text);
      c.a.href = c.offer[c.arm];
      if (c.external) c.a.firstChild.nodeValue = text;
      else c.a.innerHTML = text + '<span aria-hidden="true"> ↗</span>';
    });
  }
  assign(null);
  anchor.after(box);
  // A late policy update must never change a link the reader has already opened.
  if (day >= config.start && typeof fetch === 'function') {
    fetch('/assets/table-plan.json', {credentials:'omit',cache:'no-cache'}).then(function(r) {
      if (r.ok) return r.json();
    }).then(function(p) {
      if (p && p.start === config.start && typeof p.until === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(p.until) && day < p.until && p.direct &&
          ['wine','plate','tool'].every(function(kind) { return [20,50,80].includes(p.direct[kind]); })) assign(p);
    }).catch(function() { /* The embedded 50/50 plan still uses official links. */ });
  }
  function event(action, id) {
    track('table_' + action, {recipe_slug: slug, product_id:id || dish.wine});
  }
  var observer;
  function record(a, clicked) {
    var kind = a.dataset.productKind, c = choices.find(function(x) { return x.a === a; });
    if (!c || (!c.external && !a.closest('details').open)) return;
    var prefix = 'v1_' + kind + '_' + c.arm.toLowerCase() + '_';
    if (!c.seen) {
      c.seen = true;
      if (day >= config.start) event(prefix + 'view', c.offer.id);
      if (observer) observer.unobserve(a);
    }
    if (clicked) {
      event(kind + '_click', c.offer.id);
      if (day >= config.start) event(prefix + 'click', c.offer.id);
    }
  }
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(function(entries) {
      entries.forEach(function(e) {
        if (!e.isIntersecting) return;
        if (e.target === box) { event('view'); observer.unobserve(box); }
        else if (e.intersectionRatio >= 0.5) record(e.target, false);
      });
    }, {threshold: [0,0.5]});
    observer.observe(box);
  }
  choices.forEach(function(c) {
    if (!c.external) return;
    if (observer) observer.observe(c.a);
    c.a.addEventListener('click',function() { record(c.a, true); });
  });
  box.querySelectorAll('details').forEach(function(details) {
    details.addEventListener('toggle', function() {
      if (details.open) event(details.dataset.part + '_open', details.dataset.part === 'wine' ? wine.id : plate.id);
      details.querySelectorAll('a[data-product-kind]').forEach(function(a) {
        if (!details.open || choices.some(function(c) { return c.a === a && c.seen; })) return;
        if (observer) observer.observe(a);
        else record(a, false);
      });
    });
  });
  box.addEventListener('click', function(e) {
    var a = e.target.closest('a[data-product-kind]');
    if (a) record(a, true);
  });
}

// Bind an impression to the same official link for the lifetime of one page.
function packTrial(config, page, recipe, assignments, shopping, track, esc, format, refresh) {
  var slug = page.recipe_slug, id = config.product;
  if (!shopping || document.documentElement.lang !== 'ja' || location.pathname !== '/recipes/' + slug + '/' || !shopping.products[id] ||
      shopping.products[id].pack !== config.pack || !Object.values(assignments).some(function(r) { return r[2] === id; }) ||
      typeof fetch !== 'function') return;
  var pick, arm, mode, viewed = false, seen = false, observer;
  var day = function() { return new Date(Date.now() + 32400000).toISOString().slice(0,10); };
  function event(action) {
    if (mode === 'trial') track('pack01_' + arm + '_' + action, { recipe_slug: slug, product_id: id });
  }
  function active() { return pick && day() >= config.start && (mode === 'on' || day() < config.end); }
  function matches(item) {
    return active() && !item.isSubstituted && item.standardIngredientId === pick.ingredient &&
      item.unit === 'g' && item.quantity === pick.grams;
  }
  fetch('/assets/pack-plan.json', { credentials: 'omit', cache: 'no-cache' })
    .then(function(res) { if (res.ok) return res.json(); })
    .then(function(plan) {
      if (!plan || plan.start !== config.start || !['trial','on'].includes(plan.mode) ||
          (plan.mode === 'on' && day() < config.end)) return;
      var p = plan.picks[slug];
      if (!p || !assignments[p.ingredient] || assignments[p.ingredient][2] !== id || p.slug !== slug || p.product !== id || p.pack + 'g' !== config.pack ||
          p.servings !== recipe.baseServings || p.next === slug || !/^[a-z0-9][a-z0-9-]*$/.test(p.next) ||
          typeof p.title !== 'string' || !p.title.trim() || !Number.isInteger(p.grams) || p.grams <= 0 || !Number.isInteger(p.remaining) || p.remaining <= 0 ||
          p.remaining + p.grams !== p.pack) return;
      pick = p; mode = plan.mode;
      if (!active()) return;
      arm = mode === 'on' || Math.random() >= 0.5 ? 'b' : 'a';
      refresh();
    }).catch(function() { pick = null; });
  return {
    link: function(item, servings) {
      return matches(item) && servings === pick.servings && mode === 'trial' ? config.links[arm.toUpperCase()] : null;
    },
    extra: function(item, servings) {
      if (!matches(item) || servings !== pick.servings || arm !== 'b') return '';
      return '<span class="pack-match">残りの' + esc(format(pick.remaining, 'g')) +
        'で作れる一品　<a data-pack-next href="/recipes/' + pick.next + '/">' + esc(pick.title) +
        '（' + pick.servings + '人分）</a></span>';
    },
    observe: function(list) {
      if (observer) observer.disconnect();
      if (!active() || mode !== 'trial') return;
      var link = list.querySelector('[data-pack-arm]');
      if (!link) return;
      if (!viewed) { viewed = true; event('view'); }
      function markSeen() {
        if (seen) return;
        seen = true;
        event('seen');
        if (observer) observer.disconnect();
      }
      link.addEventListener('click', function() { markSeen(); event('click'); });
      var next = list.querySelector('[data-pack-next]');
      if (next) next.addEventListener('click', function() { event('next'); });
      if (seen || !('IntersectionObserver' in window)) return;
      observer = new IntersectionObserver(function(entries) {
        if (!seen && entries.some(function(e) { return e.isIntersecting && e.target.isConnected; })) {
          markSeen();
        }
      });
      observer.observe(link);
    }
  };
}

(function () {
  'use strict';

  var dataNode = document.getElementById('recipe-interaction-data');
  if (!dataNode) return;

  var data;
  try { data = JSON.parse(dataNode.textContent || '{}'); } catch (_) { return; }
  if (!data.recipe || !Array.isArray(data.ingredients) || !Array.isArray(data.steps)) return;

  var state = { servings: data.recipe.baseServings, selections: {} };
  // GA4 への明示イベント（analytics.js の tabeliaTrack）。人数変更と代替確定は Tabelia 固有の
  // 価値体験なので、拡張計測の form_submit に頼らず名前付きで送る（docs/ANALYTICS.md「Web」）
  var pageInfo = window.TABELIA_PAGE || {};
  window.TABELIA_ENGAGED = { servings: false, substitution: false };
  function track(name, params) {
    if (typeof window.tabeliaTrack === 'function') window.tabeliaTrack(name, params);
  }
  function changeServings(next) {
    if (next === state.servings) return;
    var from = state.servings;
    state.servings = next;
    window.TABELIA_ENGAGED.servings = true;
    track('servings_changed', { recipe_slug: pageInfo.recipe_slug || '', from: from, to: next });
    render();
  }
  var dialog = document.getElementById('substitution-dialog');
  var activeIngredientId = null;
  var lockedScrollY = 0;
  var scaling = window.TabeliaRecipeScaling;
  var fmtQtyWithUnit = scaling.fmtQtyWithUnit;
  var currentIngredients = [];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtMinutes(minutes) {
    var hours = Math.floor(minutes / 60), rest = minutes % 60;
    if (hours && rest) return hours + '時間' + rest + '分';
    if (hours) return hours + '時間';
    return minutes + '分';
  }
  function scaleQty(base, role, unit, behavior) {
    return scaling.scaleQty(base, data.recipe.baseServings, state.servings, role, unit, behavior);
  }
  function scaleInstruction(text) {
    return scaling.scaleInstructionText(text || '', data.recipe.baseServings, state.servings, currentIngredients);
  }

  function selectedOptions() {
    var selected = [];
    data.ingredients.forEach(function (ingredient) {
      var selectedId = state.selections[ingredient.id];
      if (!selectedId) return;
      var option = ingredient.substitutionOptions.find(function (item) { return item.id === selectedId; });
      if (option) selected.push({ ingredientId: ingredient.id, option: option });
    });
    return selected;
  }

  // A changed ingredient never inherits the original product, including note-only patches.
  var shopping = document.documentElement.lang === 'ja' && window.TabeliaShopping;
  var assignments = (shopping && shopping.rows[data.recipe.id]) || {};
  var pack;
  if (shopping && typeof features !== 'undefined') {
    var style = document.createElement('style');
    style.textContent = features.css;
    document.head.appendChild(style);
    tablePairing(features.table, pageInfo, data, track, esc);
    pack = packTrial(features.trial, pageInfo, data.recipe, assignments, shopping, track, esc, fmtQtyWithUnit, function() {
      renderIngredients(currentIngredients);
    });
  }
  function productFor(item) {
    var row = assignments[item.standardIngredientId];
    if (!row || item.isSubstituted || row[0] !== item.nameJa || row[1] !== (item.notes == null ? null : item.notes)) return null;
    return row[2];
  }
  function buyLinksHtml(item) {
    if (!item.buy) return '';
    var id = productFor(item);
    var product = id && shopping.products[id];
    var search = (shopping && shopping.searches[item.nameJa]) || item.buy;
    function link(merchant, store) {
      var direct = product && product.merchant === merchant;
      var measured = direct && pack && pack.link(item, state.servings);
      var href = measured || (direct ? product.url : search[merchant]);
      var label = direct ? store + 'で' + product.pack + '入りを見る' : store + 'で探す';
      var attrs = direct ? ' data-product-id="' + esc(id) + '" aria-label="' + esc(product.name + ' ' + label) + '"' : '';
      if (measured) attrs += ' data-pack-arm';
      return '<a href="' + esc(href) + '" data-affiliate="' + merchant + '" data-ingredient="' + esc(item.nameJa) +
        '"' + attrs + ' rel="nofollow sponsored noopener" target="_blank">' + esc(label) + '</a>';
    }
    return '<span class="ingredient-buy">' + link('amazon', 'Amazon') + link('rakuten', '楽天市場') + '</span>' + (pack && product ? pack.extra(item, state.servings) : '');
  }

  function findIngredientIndex(items, patch) {
    if (patch.targetStandardIngredientId) {
      var byId = items.findIndex(function (item) { return item.standardIngredientId === patch.targetStandardIngredientId; });
      if (byId >= 0) return byId;
    }
    if (!patch.targetNameJa) return -1;
    return items.findIndex(function (item) { return item.standardNameJa === patch.targetNameJa || item.nameJa === patch.targetNameJa; });
  }

  function adaptedIngredients(options) {
    var items = data.ingredients.map(function (ingredient) {
      var selectedId = state.selections[ingredient.id] || null;
      var option = ingredient.substitutionOptions.find(function (candidate) { return candidate.id === selectedId; });
      return {
        standardIngredientId: ingredient.id, standardNameJa: ingredient.nameJa,
        nameJa: option ? option.nameJa : ingredient.nameJa, baseQuantity: ingredient.quantity,
        unit: ingredient.unit, role: ingredient.role, scalingBehavior: ingredient.scalingBehavior,
        notes: option ? null : ingredient.notes, isSubstituted: Boolean(option), substitutionOptionId: selectedId,
        buy: option ? (option.buy || null) : (ingredient.buy || null)
      };
    });
    options.forEach(function (selected) {
      (selected.option.ingredientPatches || []).forEach(function (patch) {
        if (patch.action === 'add') {
          items.push({
            standardIngredientId: patch.targetStandardIngredientId || 'variant:' + selected.option.id + ':' + items.length,
            standardNameJa: patch.nameJa || '', nameJa: patch.nameJa || '', baseQuantity: patch.quantity || 0,
            unit: patch.unit || '', role: patch.role || 'essential', scalingBehavior: patch.scalingBehavior || null,
            notes: patch.notes || null, isSubstituted: true, substitutionOptionId: selected.option.id,
            buy: patch.buy || null
          });
          return;
        }
        var index = findIngredientIndex(items, patch);
        if (index < 0) return;
        if (patch.action === 'remove') { items.splice(index, 1); return; }
        var current = items[index];
        items[index] = Object.assign({}, current, {
          nameJa: patch.nameJa != null ? patch.nameJa : current.nameJa,
          buy: patch.nameJa != null ? (patch.buy || null) : current.buy,
          baseQuantity: patch.quantity != null ? patch.quantity : current.baseQuantity,
          unit: patch.unit != null ? patch.unit : current.unit,
          role: patch.role != null ? patch.role : current.role,
          scalingBehavior: patch.scalingBehavior === null ? null : (patch.scalingBehavior || current.scalingBehavior),
          notes: patch.notes !== undefined ? patch.notes : (patch.nameJa != null && patch.nameJa !== current.nameJa ? null : current.notes),
          isSubstituted: true, substitutionOptionId: selected.option.id
        });
      });
    });
    return items.map(function (item) {
      item.quantity = scaleQty(item.baseQuantity, item.role, item.unit, item.scalingBehavior);
      return item;
    });
  }

  function cloneStep(step) {
    return Object.assign({}, step, {
      actionItems: (step.actionItems || []).slice(), parallelItems: (step.parallelItems || []).slice(),
      completionCriteria: (step.completionCriteria || []).slice(), cautionItems: (step.cautionItems || []).slice(),
      tipItems: (step.tipItems || []).slice()
    });
  }
  function stripParenthetical(value) { return String(value || '').replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim(); }
  function stepText(step) {
    return [step.instruction, step.title, step.sectionTitle].concat(step.actionItems, step.parallelItems, step.completionCriteria, step.cautionItems, step.tipItems).filter(Boolean).join('\n');
  }
  function appendUnique(items, additions) {
    var next = items.slice(); (additions || []).forEach(function (item) { item = item.trim(); if (item && next.indexOf(item) < 0) next.push(item); }); return next;
  }
  function replaceNames(step, names, replacement) {
    function replace(value) {
      names.forEach(function (name) {
        // Match the app's renaming rule: protect names already supplied by a
        // previous alias pass or an explicit substitution step patch.
        value = replacement.indexOf(name) >= 0
          ? String(value || '').split(replacement).map(function (segment) { return segment.split(name).join(replacement); }).join(replacement)
          : String(value || '').split(name).join(replacement);
      });
      return value;
    }
    var next = cloneStep(step); next.instruction = replace(next.instruction); next.title = next.title ? replace(next.title) : next.title;
    next.sectionTitle = next.sectionTitle ? replace(next.sectionTitle) : next.sectionTitle;
    ['actionItems','parallelItems','completionCriteria','cautionItems','tipItems'].forEach(function (key) { next[key] = next[key].map(replace); }); return next;
  }
  function adaptedSteps(options) {
    var steps = data.steps.map(cloneStep);
    options.forEach(function (selected) {
      (selected.option.stepPatches || []).forEach(function (patch) {
        var index = steps.findIndex(function (step) { return step.stepNumber === patch.stepNumber; });
        if (index < 0) return;
        if (patch.action === 'remove') { steps.splice(index, 1); return; }
        var current = steps[index];
        if (patch.action === 'append_note') {
          current.tipItems = current.tipItems.concat(patch.tipItems || []); current.changeReason = patch.changeReason || selected.option.nameJa; return;
        }
        var inferredWaiting = patch.instruction && /半解凍/.test(patch.instruction);
        steps[index] = Object.assign({}, current, {
          instruction: patch.instruction != null ? patch.instruction : current.instruction,
          title: patch.title !== undefined ? patch.title : current.title,
          actionItems: patch.actionItems || (patch.instruction != null ? [] : current.actionItems),
          parallelItems: patch.parallelItems || current.parallelItems,
          completionCriteria: patch.completionCriteria || current.completionCriteria,
          cautionItems: patch.cautionItems || current.cautionItems,
          tipItems: patch.tipItems || current.tipItems,
          durationMinutes: patch.durationMinutes != null ? patch.durationMinutes : (inferredWaiting ? 30 : current.durationMinutes),
          attentionLevel: patch.attentionLevel || (inferredWaiting ? 'waiting' : current.attentionLevel),
          sectionTitle: patch.sectionTitle !== undefined ? patch.sectionTitle : current.sectionTitle,
          changedFrom: current.instruction, changeReason: patch.changeReason || selected.option.nameJa
        });
      });
    });
    options.forEach(function (selected) {
      var option = selected.option;
      if ((option.procedureChanges || []).length && !(option.stepPatches || []).length) {
        var target = (option.affectedStepNumbers || []).find(function (number) { return steps.some(function (step) { return step.stepNumber === number; }); });
        var ingredient = data.ingredients.find(function (item) { return item.id === selected.ingredientId; });
        if (target == null) {
          var names = [ingredient && ingredient.nameJa, ingredient && stripParenthetical(ingredient.nameJa), option.nameJa, stripParenthetical(option.nameJa)].filter(Boolean);
          var matched = steps.find(function (step) { return names.some(function (name) { return stepText(step).indexOf(name) >= 0; }); });
          target = matched ? matched.stepNumber : (steps[0] && steps[0].stepNumber);
        }
        steps = steps.map(function (step) {
          if (step.stepNumber !== target) return step;
          var next = cloneStep(step); next.tipItems = appendUnique(next.tipItems, option.procedureChanges); next.changeReason = next.changeReason || option.nameJa + 'に合わせた手順補足'; return next;
        });
      }
      var original = data.ingredients.find(function (item) { return item.id === selected.ingredientId; });
      if (!original || /[＋+]|省略/.test(option.nameJa)) return;
      var removes = (option.ingredientPatches || []).some(function (p) { return p.action === 'remove' && (!p.targetNameJa || p.targetNameJa === original.nameJa); });
      if (removes) return;
      var hasAddRemove = (option.ingredientPatches || []).some(function (p) { return p.action === 'add' || p.action === 'remove'; });
      var update = (option.ingredientPatches || []).find(function (p) { return p.action === 'update' && p.nameJa && (!p.targetNameJa || p.targetNameJa === original.nameJa); });
      if (hasAddRemove && !update) return;
      var replacement = update ? update.nameJa : option.nameJa;
      var names = [original.nameJa, stripParenthetical(original.nameJa)].filter(function (name, index, array) { return name && name.length >= 2 && array.indexOf(name) === index; }).sort(function (a,b) { return b.length-a.length; });
      steps = steps.map(function (step) { return replaceNames(step, names, replacement); });
    });
    return steps.map(function (step, index) { step.stepNumber = index + 1; return step; });
  }

  function splitUnits(instruction) {
    return String(instruction || '').split('\n').flatMap(function (line) {
      var trimmed = line.trim().replace(/^・\s*/, ''); if (!trimmed) return [];
      return line.trim().startsWith('・') ? [trimmed] : trimmed.split(/(?<=。)/).map(function (s) { return s.trim(); }).filter(Boolean);
    });
  }
  function normalizeMatch(text) { return String(text || '').replace(/^（[^）]*(?:間に|あいだに)[^）]*）/, '').replace(/^・\s*/, '').replace(/\s+/g, '').replace(/[。.,，、]+$/g, '').trim(); }
  function orderedItems(step) {
    var actions = (step.actionItems || []).filter(Boolean), parallels = (step.parallelItems || []).filter(Boolean);
    if (!parallels.length || !step.instruction) return actions.map(function (text) { return {kind:'action',text:text}; }).concat(parallels.map(function (text) { return {kind:'parallel',text:text}; }));
    var usedA = new Set(), usedP = new Set(), ordered = [];
    function match(unit, items, used) { var n=normalizeMatch(unit), partial=-1; for(var i=0;i<items.length;i++){if(used.has(i))continue;var m=normalizeMatch(items[i]);if(m===n)return i;if(partial<0&&(n.indexOf(m)>=0||m.indexOf(n)>=0))partial=i;}return partial; }
    splitUnits(step.instruction).forEach(function (unit) { var p=match(unit,parallels,usedP), a=match(unit,actions,usedA); if(p>=0&&(/間に|あいだに/.test(unit)||a<0)){usedP.add(p);ordered.push({kind:'parallel',text:parallels[p]});}else if(a>=0){usedA.add(a);ordered.push({kind:'action',text:actions[a]});}else if(p>=0){usedP.add(p);ordered.push({kind:'parallel',text:parallels[p]});} });
    actions.forEach(function(text,i){if(!usedA.has(i))ordered.push({kind:'action',text:text});}); parallels.forEach(function(text,i){if(!usedP.has(i))ordered.push({kind:'parallel',text:text});}); return ordered;
  }

  // 料理用語を説明ダイアログのボタンにする。生成器（generate-web-recipes.ts の glossHtml）と同じ規則:
  // この料理に現れる用語の表記だけを data.glossary で受け取り、長い表記から順に、カタカナ語は語境界を見て照合する。
  // context のある語（「休ませる」）は、ステップ全体（renderStepBody の stepContext）に対象（生地・肉）が出ているときだけ照合する。
  var KATAKANA = /[ァ-ヶー]/;
  var glossaryMatchers = (data.glossary || []).flatMap(function (term) {
    var context = term.context ? new RegExp(term.context) : null;
    var fixed = term.surfaces.map(function (surface) { return { id: term.id, surface: surface, length: surface.length, context: context }; });
    if (!term.match) return fixed;
    var regex = new RegExp(term.match, 'y');
    return [{ id: term.id, regex: regex, length: term.surfaces[0].length + 1, context: context }].concat(fixed.slice(1));
  }).sort(function (a, b) { return b.length - a.length; });
  function glossaryMatchAt(text, index, matcher) {
    if (matcher.regex) { matcher.regex.lastIndex = index; var m = matcher.regex.exec(text); return m && m.index === index ? m[0].length : 0; }
    if (text.substr(index, matcher.surface.length) !== matcher.surface) return 0;
    if (/^[ァ-ヶー・]+$/.test(matcher.surface)) {
      var before = text[index - 1], after = text[index + matcher.surface.length];
      if ((before && KATAKANA.test(before)) || (after && KATAKANA.test(after))) return 0;
    }
    return matcher.surface.length;
  }
  function glossHtml(text, context) {
    text = String(text || '');
    if (context == null) context = text;
    if (!glossaryMatchers.length) return esc(text);
    var matchers = glossaryMatchers.filter(function (m) { return !m.context || m.context.test(context); });
    var html = '', plainStart = 0, i = 0;
    while (i < text.length) {
      var hit = null;
      for (var k = 0; k < matchers.length; k++) { var len = glossaryMatchAt(text, i, matchers[k]); if (len > 0) { hit = { id: matchers[k].id, length: len }; break; } }
      if (!hit) { i++; continue; }
      html += esc(text.slice(plainStart, i)) + '<button type="button" class="term" data-glossary-trigger="' + esc(hit.id) + '" aria-haspopup="dialog" aria-controls="glossary-dialog">' + esc(text.slice(i, i + hit.length)) + '</button>';
      i += hit.length; plainStart = i;
    }
    return html + esc(text.slice(plainStart));
  }

  function supportBlock(label, items, context) {
    if (!items || !items.length) return '';
    return '<div class="support-block"><p class="step-block-heading">' + esc(label) + '</p>' + items.map(function (item) { return '<p class="support-text">' + glossHtml(scaleInstruction(item), context) + '</p>'; }).join('') + '</div>';
  }
  // 用語の文脈条件はステップ全体で判定する（生成器の stepGlossaryContext と同じ構成）
  function stepContext(step) {
    return [step.title, step.instruction].concat(step.actionItems, step.parallelItems, step.completionCriteria, step.cautionItems, step.tipItems).filter(Boolean).join('\n');
  }
  function renderStepBody(step) {
    var context = stepContext(step);
    var structured = step.title || step.actionItems.length || step.parallelItems.length || step.completionCriteria.length || step.cautionItems.length || step.tipItems.length;
    if (!structured) return '<p>' + glossHtml(scaleInstruction(step.instruction), context) + '</p>';
    var html = step.title ? '<p class="step-title">' + esc(step.title) + '</p>' : '';
    var items = orderedItems(step);
    if (items.length) html += '<ul class="action-list">' + items.map(function (item, index) {
      var text = scaleInstruction(item.text);
      return '<li class="action-item"><span class="action-item-number">' + (index + 1) + '</span><span class="action-item-body">' + (item.kind === 'parallel' ? '<span class="parallel-label">並行</span>' : '') + '<span class="action-item-text">' + glossHtml(text, context) + '</span></span></li>';
    }).join('') + '</ul>'; else if (step.instruction) html += '<p>' + glossHtml(scaleInstruction(step.instruction), context) + '</p>';
    return html + supportBlock('完了の目安', step.completionCriteria, context) + supportBlock('注意点', step.cautionItems, context) + supportBlock('補足', step.tipItems, context);
  }

  function renderIngredients(items) {
    var list = document.querySelector('.ingredient-list'); if (!list) return;
    list.innerHTML = items.map(function (item) {
      var standard = data.ingredients.find(function (ingredient) { return ingredient.id === item.standardIngredientId; });
      var hasOptions = standard && standard.substitutionOptions.length;
      return '<li data-ingredient-row="' + esc(item.standardIngredientId) + '" class="' + (item.isSubstituted ? 'is-substituted' : '') + '">' +
        '<span class="ingredient-name" data-ingredient-name>' + esc(item.nameJa) + '</span><span class="ingredient-qty" data-ingredient-qty>' + esc(fmtQtyWithUnit(item.quantity, item.unit)) + '</span>' +
        (item.notes ? '<span class="ingredient-notes">' + esc(scaling.scaleIngredientNotes(item.notes, item, data.recipe.baseServings, state.servings)) + '</span>' : '') +
        buyLinksHtml(item) +
        (hasOptions ? '<button type="button" class="substitution-trigger" data-substitution-trigger="' + esc(item.standardIngredientId) + '"><span>' + (item.isSubstituted ? '代替：' + esc(item.nameJa) : '代わりに使える食材を選ぶ') + '</span><span aria-hidden="true">›</span></button>' : '') +
        impactHtml(standard, item) + '</li>';
    }).join('');
    bindSubstitutionTriggers();
    if (pack) pack.observe(list);
    var section = document.querySelector('.recipe-shopping-products');
    if (section && shopping) {
      var active = new Set(items.map(productFor));
      var reviewed = new Set(Object.values(assignments).map(function (row) { return row[2]; }));
      var visible = 0;
      section.querySelectorAll('.shopping-purchase').forEach(function (link) {
        var id = link.dataset.productId;
        var hide = shopping.unavailable.includes(id) || (reviewed.has(id) && !active.has(id));
        link.closest('.shopping-product').style.display = hide ? 'none' : '';
        if (!hide) visible++;
      });
      section.hidden = visible === 0;
    }
    // 開示注記はリンクがあるときだけ
    var note = document.querySelector('.ingredient-affiliate-note');
    if (note) note.hidden = !list.querySelector('a[data-affiliate]');
  }
  // 代替を選んだ行に、本格度・味・手順への影響を出す（SP だけ。PC はスコアの説明カードに並ぶ。web-recipe-layout.css）。
  // 表記は「代わりに使える食材」節（generate-web-recipes.ts の substitutionReferenceHtml）と揃える
  function impactHtml(standard, item) {
    // その行の食材そのものを代えたときだけ出す（別の代替の材料パッチで書き換わった行・足された行には出さない）
    if (!standard || !item.isSubstituted || item.substitutionOptionId !== state.selections[item.standardIngredientId]) return '';
    var option = standard.substitutionOptions.find(function (candidate) { return candidate.id === item.substitutionOptionId; });
    if (!option) return '';
    var impact = standard.role === 'garnish' ? 0 : option.authenticityImpact;
    var steps = (option.affectedStepNumbers || []).filter(function (n, i, all) { return all.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
    var changes = (option.procedureChanges || []).filter(Boolean);
    return '<span class="ingredient-impact"><span class="ingredient-impact-score impact-' + (impact === 0 ? 'none' : impact >= -10 ? 'minor' : 'major') + '">' + (impact === 0 ? '本格度: 変化なし' : '本格度: ' + impact + ' pts') + '</span>' +
      (option.flavorImpact ? '<span class="ingredient-impact-text">' + esc(option.flavorImpact) + '</span>' : '') +
      (changes.length ? '<span class="ingredient-impact-steps">' + (steps.length ? '工程' + steps.join('・') + '：' : '') + esc(changes.join('／')) + '</span>' : '') +
      '</span>';
  }
  function renderSteps(steps, isAdapted) {
    var section = document.getElementById('steps'); if (!section) return;
    var html = '<h2>作り方</h2>', lastSection = null;
    steps.forEach(function (step) {
      if (step.sectionTitle && step.sectionTitle !== lastSection) { html += '<h3 class="step-section"><span class="step-section-accent"></span>' + esc(step.sectionTitle) + '</h3>'; lastSection = step.sectionTitle; }
      html += '<div class="step-card ' + (step.changeReason ? 'is-adapted' : '') + '" id="step-' + step.stepNumber + '"><div class="step-card-head"><span class="step-number">' + step.stepNumber + '</span>' + (step.durationMinutes ? '<span class="step-duration">約' + fmtMinutes(step.durationMinutes) + '</span>' : '') + (step.changeReason ? '<span class="adapted-step-label">代替に合わせて変更</span>' : '') + '</div>' + (step.imageHtml || '') + (step.imageHtml && isAdapted ? '<p class="step-image-note">標準レシピでの見た目です' + (step.changeReason ? '。手順が一部異なります' : '') + '</p>' : '') + renderStepBody(step) + (step.changeReason ? '<p class="adapted-step-reason">' + esc(step.changeReason) + '</p>' : '') + '</div>';
    }); section.innerHTML = html;
  }
  function scoreFor(options) { return Math.max(0, Math.min(100, 100 + options.reduce(function (sum, selected) { var ingredient=data.ingredients.find(function(item){return item.id===selected.ingredientId;}); return ingredient && ingredient.role === 'garnish' ? sum : sum + selected.option.authenticityImpact; }, 0))); }
  function scoreLabel(score) { return score >= 90 ? '本場そのもの' : score >= 80 ? '本場に近い' : score >= 70 ? '悪くはない' : 'もはや別料理'; }
  function renderScore(options) {
    var score = scoreFor(options), value = document.getElementById('authenticity-score'), description = document.getElementById('authenticity-description'), selected = document.getElementById('selected-substitutions');
    if (value) value.textContent = String(score);
    // SP の材料見出しの本格度（generate-web-recipes.ts の ingredientsScoreHtml）と、標準レシピとの差の1行
    document.querySelectorAll('[data-authenticity-score]').forEach(function (el) { el.textContent = String(score); });
    document.querySelectorAll('[data-score-ring]').forEach(function (el) { el.style.setProperty('--score', String(score)); });
    var diff = document.querySelector('[data-authenticity-diff]');
    if (diff) {
      diff.hidden = !options.length;
      diff.innerHTML = options.length ? '<span class="ingredients-diff-label">標準レシピとの差</span><span class="ingredients-diff-items">' + options.map(function (item) { var ingredient=data.ingredients.find(function(candidate){return candidate.id===item.ingredientId;});var impact=ingredient&&ingredient.role==='garnish'?0:item.option.authenticityImpact;return '<span>' + esc(item.option.nameJa) + ' <strong>' + (impact === 0 ? '±0' : impact) + '</strong></span>'; }).join('') + '</span>' : '';
    }
    if (description) description.textContent = options.length ? scoreLabel(score) + '。選んだ食材による味・食感・手順の変化を、材料欄と作り方に反映しています。' : 'このスコアは、標準レシピの食材と手順で作った場合の値です。代わりに使える食材を選ぶと、味・食感・工程への影響とあわせてスコアが変わります。';
    if (selected) { selected.hidden = !options.length; selected.innerHTML = options.map(function (item) { var ingredient=data.ingredients.find(function(candidate){return candidate.id===item.ingredientId;});var impact=ingredient&&ingredient.role==='garnish'?0:item.option.authenticityImpact;return '<span>' + esc(item.option.nameJa) + ' <strong>' + (impact === 0 ? '±0' : impact) + '</strong></span>'; }).join(''); }
  }
  function renderTiming(options) {
    var baseline = data.recipe.timing;
    if (!baseline) return;
    var patches = [];
    options.forEach(function (item) { patches = patches.concat(item.option.stepPatches || []); });
    var inactive = scaling.resolveInactiveTimeMinutes(baseline.inactiveMinutes, patches);
    var chip = document.querySelector('[data-recipe-inactive-chip]');
    if (chip) {
      chip.style.display = inactive ? '' : 'none';
      var value = chip.querySelector('[data-recipe-inactive-value]');
      if (value) value.textContent = fmtMinutes(inactive || 0);
    }
    var facts = document.querySelector('.recipe-facts');
    if (facts) facts.outerHTML = scaling.recipeFactsHtml(Object.assign({}, baseline, {
      inactiveMinutes: inactive, servingsText: state.servings + '人分', formatMinutes: fmtMinutes, escape: esc
    }));
  }
  function render() {
    var options = selectedOptions();
    renderTiming(options);
    currentIngredients = adaptedIngredients(options);
    renderIngredients(currentIngredients); renderSteps(adaptedSteps(options), options.length > 0); renderScore(options);
    ['ingredient-servings-label','servings-output'].forEach(function (id) { var el=document.getElementById(id); if(el)el.textContent=String(state.servings); });
    var meta=document.getElementById('recipe-meta-servings'); if(meta)meta.textContent=state.servings+'人分';
    document.querySelectorAll('[data-recipe-servings]').forEach(function (el) { el.textContent = state.servings + '人分'; });
    var minus=document.getElementById('servings-minus'), plus=document.getElementById('servings-plus'); if(minus)minus.disabled=state.servings<=data.recipe.minServings;if(plus)plus.disabled=state.servings>=data.recipe.maxServings;
  }

  function optionHtml(ingredient, option, selectedId) {
    var impact = option ? option.authenticityImpact : 0;
    var label = option ? option.nameJa : ingredient.nameJa;
    var sub = option ? option.flavorImpact : '標準（本場の食材）';
    var details = option ? [].concat(option.textureImpact || [], option.procedureChanges || [], option.notes || []).filter(Boolean) : [];
    details = details.filter(function (detail, index) {
      if (details.indexOf(detail) !== index) return false;
      var primary = String(sub || '').trim(), text = String(detail).trim();
      if (!text || !primary.endsWith(text)) return !!text;
      var prefix = primary.slice(0, -text.length).trim();
      return !!prefix && !/[。.!?！？]$/.test(prefix);
    });
    var value = option ? option.id : '';
    return '<label class="substitution-option ' + (selectedId === value ? 'is-selected' : '') + '"><input type="radio" name="substitution" value="' + esc(value) + '" ' + (selectedId === value ? 'checked' : '') + '><span class="substitution-option-main"><strong>' + esc(label) + '</strong><small>' + esc(sub) + '</small>' + (details.length ? '<em>' + esc(details.join('／')) + '</em>' : '') + '</span><span class="substitution-impact impact-' + (impact === 0 ? 'none' : impact >= -10 ? 'minor' : 'major') + '">' + (impact === 0 ? '変化なし' : impact + ' pts') + '</span></label>';
  }
  function openDialog(ingredientId) {
    var ingredient = data.ingredients.find(function (item) { return item.id === ingredientId; }); if (!ingredient || !dialog) return;
    activeIngredientId = ingredientId;
    document.getElementById('substitution-dialog-title').textContent = ingredient.nameJa;
    document.getElementById('substitution-dialog-subtitle').textContent = ingredient.nameOriginal || '';
    var selectedId = state.selections[ingredientId] || '';
    var variants = ingredient.substitutionOptions.filter(function (o) { return o.variantType === 'authentic_variant'; });
    var substitutes = ingredient.substitutionOptions.filter(function (o) { return o.variantType !== 'authentic_variant'; });
    var html = '<section><h3>標準食材</h3>' + optionHtml(ingredient, null, selectedId) + '</section>';
    if (variants.length) html += '<section><h3>本場のバリエーション</h3>' + variants.map(function (o) { return optionHtml(ingredient,o,selectedId); }).join('') + '</section>';
    if (substitutes.length) html += '<section><h3>代わりに使える食材</h3>' + substitutes.map(function (o) { return optionHtml(ingredient,o,selectedId); }).join('') + '</section>';
    document.getElementById('substitution-options').innerHTML = html;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open','');
    lockPageScroll();
  }

  var glossaryDialog = document.getElementById('glossary-dialog');
  var glossaryTrigger = null;
  var activeTerm = null;
  function openGlossary(trigger) {
    var term = (data.glossary || []).find(function (item) { return item.id === trigger.getAttribute('data-glossary-trigger'); });
    if (!term || !glossaryDialog) return;
    glossaryTrigger = trigger;
    activeTerm = term;
    document.getElementById('glossary-dialog-title').textContent = term.term;
    document.getElementById('glossary-dialog-gloss').textContent = term.gloss;
    document.getElementById('glossary-dialog-description').textContent = term.description;
    var learnLink = document.getElementById('glossary-dialog-learn');
    learnLink.hidden = !term.learn;
    if (term.learn) {
      learnLink.textContent = term.learn.title + ' →';
      learnLink.setAttribute('href', term.learn.path);
    } else {
      learnLink.removeAttribute('href');
      learnLink.textContent = '';
    }
    lockPageScroll();
    glossaryDialog.showModal();
    track('glossary_term_opened', { recipe_id: data.recipe.id, recipe_slug: pageInfo.recipe_slug || '', term: term.term, source: 'recipe_step' });
  }
  // Event delegation also covers steps rebuilt after serving or substitution changes.
  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-glossary-trigger]');
    if (trigger) openGlossary(trigger);
  });
  if (glossaryDialog) {
    glossaryDialog.addEventListener('close', function () {
      unlockPageScroll();
      if (glossaryTrigger && glossaryTrigger.isConnected) glossaryTrigger.focus({ preventScroll: true });
      activeTerm = null;
    });
    glossaryDialog.addEventListener('click', function (event) {
      if (event.target !== glossaryDialog) return;
      var bounds = glossaryDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) glossaryDialog.close();
    });
    document.getElementById('glossary-dialog-learn').addEventListener('click', function () {
      if (activeTerm && activeTerm.learn) track('glossary_learn_opened', { recipe_id: data.recipe.id, recipe_slug: pageInfo.recipe_slug || '', term: activeTerm.term, series_slug: activeTerm.learn.seriesSlug });
    });
  }

  function lockPageScroll() {
    if (document.documentElement.classList.contains('dialog-open')) return;
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add('dialog-open');
    document.body.classList.add('dialog-open');
    document.body.style.top = '-' + lockedScrollY + 'px';
  }

  function unlockPageScroll() {
    if (!document.documentElement.classList.contains('dialog-open')) return;
    document.documentElement.classList.remove('dialog-open');
    document.body.classList.remove('dialog-open');
    document.body.style.top = '';
    window.scrollTo(0, lockedScrollY);
  }
  function bindSubstitutionTriggers() {
    document.querySelectorAll('[data-substitution-trigger]').forEach(function (button) { button.onclick = function () { openDialog(button.getAttribute('data-substitution-trigger')); }; });
  }

  var minus = document.getElementById('servings-minus'), plus = document.getElementById('servings-plus');
  if (minus) minus.addEventListener('click', function () { changeServings(Math.max(data.recipe.minServings, state.servings - 1)); });
  if (plus) plus.addEventListener('click', function () { changeServings(Math.min(data.recipe.maxServings, state.servings + 1)); });
  if (dialog) dialog.addEventListener('close', function () {
    if (dialog.returnValue === 'confirm' && activeIngredientId != null) {
      var chosen = dialog.querySelector('input[name="substitution"]:checked');
      var chosenId = chosen && chosen.value ? chosen.value : null;
      var ingredient = data.ingredients.find(function (item) { return item.id === activeIngredientId; });
      var option = ingredient && chosenId ? ingredient.substitutionOptions.find(function (o) { return o.id === chosenId; }) : null;
      var previous = state.selections[activeIngredientId] || null;
      state.selections[activeIngredientId] = chosenId;
      // 標準食材以外を確定したときだけ送る（標準に戻す操作は価値体験ではなく取り消し）
      if (option && chosenId !== previous) {
        window.TABELIA_ENGAGED.substitution = true;
        // 代替が伝わった瞬間にだけアプリ導線を出す（標準に戻したときは出さない）。
        // Android はアプリが未リリースで App Store からインストールできないため出さない
        // （オーガニック流入の約23%。Android 版を出したらこの判定を消す）。
        var inlineCta = document.querySelector('.ingredient-app-cta');
        if (inlineCta && !/Android/i.test(navigator.userAgent)) inlineCta.hidden = false;
        track('substitution_selected', {
          recipe_slug: pageInfo.recipe_slug || '',
          ingredient_name: ingredient.nameJa,
          option_name: option.nameJa,
          option_type: option.variantType === 'authentic_variant' ? 'authentic_variant' : 'substitute',
          authenticity_impact: ingredient.role === 'garnish' ? 0 : option.authenticityImpact,
        });
      }
      render();
    }
    unlockPageScroll();
    // Confirming rebuilds the list, replacing the dialog's original trigger.
    // Restore keyboard focus without moving the independently scrolled rail.
    var trigger = Array.from(document.querySelectorAll('[data-substitution-trigger]')).find(function (button) {
      return button.getAttribute('data-substitution-trigger') === activeIngredientId;
    });
    if (trigger) trigger.focus({ preventScroll: true });
  });
  render();
})();

})();

(function showGuideSamples(config) {
  var page = window.TABELIA_PAGE || {};
  var slug = page.recipe_slug;
  var starter = page.recipe_cuisine === 'Italian' && page.recipe_course === 'antipasto';
  var menu = Object.prototype.hasOwnProperty.call(config.menus, slug) && config.menus[slug];
  var hodie = document.querySelector('[data-hodie-today="recipe"]');
  if ((!starter && !menu) || !hodie || !slug || document.documentElement.lang !== 'ja' ||
      page.page_type !== 'recipe' || location.pathname !== '/recipes/' + slug + '/' ||
      document.getElementById('guide-sample')) return;
  var anchor = hodie.nextElementSibling;
  if (!anchor || !anchor.matches('.hodie-today-more')) anchor = hodie;

  // All markup and copy come from the checked-in catalogue, never page or query values.
  var section = document.createElement('aside');
  section.id = 'guide-sample';
  section.setAttribute('aria-label', '教材の見本');
  function menuPreview() {
    function page(name, alt, label) {
      var url = '/assets/menu-' + name + '.webp';
      return '<a href="' + url + '" target="_blank" rel="noopener">' +
        '<img loading="lazy" decoding="async" width="1202" height="1700" src="' + url + '" alt="' + alt + '">' +
        label + '</a>';
    }
    return '<figure class="gs-preview">' +
      page('cover', 'サーモンのパイ包みを大皿に盛った献立集の表紙', '表紙を拡大') +
      page('page', '牛テールとじゃがいもの献立と調理の段取り', '誌面を拡大') +
      '<figcaption>画像はイメージです。実際のPDFとは内容やデザインが異なる場合があります。</figcaption></figure>';
  }
  function offer(key, sample, summary) {
    var guide = config.guides[key];
    var price = guide.price.toLocaleString('ja-JP') + '円';
    var survey = key === 'menu'
      ? menuPreview() +
        '<p>次に誰かを招く日のために、この一冊を手元に置きたいと思ったら、下のボタンでお知らせください。</p>' +
        '<p>みなさんの声をもとに、発売するかどうかを決めます。</p>' +
        '<button type="button">' + price + 'なら買ってみたい</button>' +
        '<p>※ ボタンを押しても、予約やお支払いは発生しません。</p>'
      : '<p>発売を検討中です。ボタンを押すと、購入を検討していると回答したことになります。予約や支払いは発生しません。</p>' +
        '<button type="button">' + price + 'なら購入を検討すると回答する</button>';
    return '<div data-guide="' + key + '">' + sample +
      '<details><summary>' + summary + '　予定価格 ' + price + '</summary>' +
      '<p>' + guide.description + '</p>' + survey + '<p role="status"></p></details></div>';
  }

  var sample;
  if (starter) {
    sample = '<div class="gs-sample"><small>盛り付けの見本　4人分</small><strong>前菜3品を一皿に</strong>' +
      '<div class="gs-board">' + config.diagram +
      '<p>大皿の奥に小鉢を2つ置き、<a href="/recipes/insalata-di-ceci/">ひよこ豆のサラダ</a>と<a href="/recipes/peperoni-arrostiti/">焼きパプリカ</a>をそれぞれに入れます。食卓に出す直前に、手前に<a href="/recipes/bruschetta-al-pomodoro/">トマトのブルスケッタ</a>を1人1枚ずつ並べます。小鉢に分けておくと、漬け汁がパンにしみません。</p></div></div>';
    section.innerHTML = offer('platter', sample, '盛り合わせ教材の内容') +
      '<details class="gs-teacher"><summary>料理教室の講師の方へ</summary>' +
      offer('kit', '<div class="gs-sample"><small>レシピの取り込み例　8人・1卓4人</small>' +
        '<strong>8人分を作り、12時に試食を始めるには</strong>' +
        '<p>キットにTabeliaの<a href="/recipes/caprese/">カプレーゼサラダ</a>のURLを貼ると、材料、分量、作り方を取り込めます。参加人数を8人にすると、2人分で2個のトマトは8個に。1卓の人数を4人に設定し、大皿を1卓1枚と入力すると、2卓で2枚です。</p>' +
        '<dl><div><dt>11時20分</dt><dd>下ごしらえと実演（30分）</dd></div><div><dt>11時50分</dt><dd>盛り付け（10分）</dd></div>' +
        '<div><dt>12時</dt><dd>試食</dd></div></dl><p>試食の時刻と作業にかかる時間を入力すると、各作業の開始時刻が分かります。</p></div>', '授業準備キットの内容') + '</details>';
  } else {
    sample = '<div class="gs-sample"><small>段取りの見本　' + menu.serves + '人分・19時に食卓へ</small><strong>' +
      menu.title + '</strong><dl>' + menu.timeline.map(function (row) {
        return '<div><dt>' + row[0] + '</dt><dd>' + row[1] + '</dd></div>';
      }).join('') + '</dl><a href="/recipes/' + menu.side + '/">' + menu.sideName + 'のレシピを見る</a></div>';
    section.innerHTML = offer('menu', sample, '主菜別の献立5例と段取り');
  }
  var style = document.createElement('style');
  style.textContent = config.css;
  section.prepend(style);
  anchor.after(section);
  var isEligible = function () {
    try {
      return location.origin === 'https://tabelia.app' && typeof window.tabeliaTrack === 'function' &&
        !navigator.globalPrivacyControl && localStorage.getItem('tabelia-internal') !== '1' &&
        localStorage.getItem('tabelia-consent') !== 'denied' && !document.querySelector('.consent-banner');
    } catch (_) { return false; }
  };

  section.querySelectorAll('[data-guide]').forEach(function (block) {
    var key = block.dataset.guide;
    var details = block.querySelector('details');
    var button = block.querySelector('button');
    var feedback = block.querySelector('[role="status"]');
    var viewed = false, opened = false;
    var vote = 'tabelia-guide-v1-' + key + '-' + config.guides[key].price;
    function track(action) {
      if (!isEligible()) return false;
      try {
        window.tabeliaTrack('guide_' + (config.guides[key].eventKey || key) + '_' + action, { recipe_slug: slug, price_jpy: config.guides[key].price });
        return true;
      } catch (_) { return false; }
    }
    function view() {
      if (!viewed) viewed = track('view');
      return viewed;
    }
    function open() {
      if (!opened && details.open && view()) opened = track('open');
      return opened;
    }
    if (typeof IntersectionObserver === 'function') {
      var observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting && entry.intersectionRatio >= 0.5; }) && view()) {
          observer.disconnect();
        }
      }, { threshold: 0.5 });
      observer.observe(block.querySelector('.gs-sample'));
    }
    details.addEventListener('toggle', open);
    function answered() {
      try { return localStorage.getItem(vote) === '1'; } catch (_) { return false; }
    }
    function done() {
      button.disabled = true;
      button.textContent = '回答済み';
      feedback.textContent = 'ご回答ありがとうございます。';
    }
    if (answered()) done();
    button.addEventListener('click', function () {
      if (!details.open || button.disabled) return;
      if (answered()) { done(); return; }
      if (!open() || !track('interest')) {
        feedback.textContent = 'この環境では回答を記録できません。';
        return;
      }
      try { localStorage.setItem(vote, '1'); } catch (_) { /* per-page only */ }
      done();
    });
  });
})({"guides":{"platter":{"label":"イタリア前菜の盛り合わせ","price":1500,"description":"前菜3品の組み合わせを3通り。盛り付け図、人数別の分量表、仕込みの順番を1冊のPDFにまとめる予定です。"},"kit":{"label":"料理教室の授業準備キット","price":3000,"description":"パソコンのブラウザで使うキットです。ご自身の献立に合わせて材料や作業を入力し、準備表、進行表、生徒用の記入シートを印刷できます。前菜3品の実習例をPDFで添えます。"},"menu":{"label":"週末の献立集","price":300,"eventKey":"menu300","description":"牛テール、ポルケッタ、サーモンのパイ包み、牛肉の赤ワイン煮、豚肉のミルク煮に合わせた献立と段取りを1冊のPDFにまとめる予定です。"}},"menus":{"rabo-de-toro":{"serves":4,"side":"patatas-a-lo-pobre","sideName":"じゃがいものオイル煮","title":"牛テールの赤ワイン煮に、じゃがいものオイル煮を添えて","timeline":[["14:30","牛テールの下ごしらえを始める。煮込みには3時間を見ておく。"],["18:00","牛テールが骨からほぐれ始めたら、じゃがいもを切ってオイル煮を作り始める。"],["仕上げ","煮汁をソースに仕立てる。じゃがいもは油を切って温かいうちに添える。"]]},"porchetta-al-forno-versione-casalinga":{"serves":6,"side":"insalata-mista","sideName":"季節の野菜サラダ","title":"ポルケッタと季節の野菜サラダ","timeline":[["前夜","ハーブを巻き込んだ肉を糸で縛り、冷蔵庫で一晩乾かす。"],["16:45","予熱したオーブンで肉を焼き始める。焼いている間に野菜を洗い、水気を切る。"],["仕上げ","肉を10分休ませる間にサラダを和える。休ませた肉を切り分ける。"]]},"saumon-en-croute":{"serves":6,"side":"insalata-di-rucola-con-grana","sideName":"ルッコラのサラダ","title":"サーモンのパイ包みとルッコラのサラダ","timeline":[["15:00","パイシートの解凍を始める。鮭とムースをラップで包み、火を通してから包みごと冷やす。"],["焼く前","魚を冷やす間にルッコラの水気を切り、チーズを削る。冷えた魚をラップから出してパイで包む。"],["18:25","パイを20〜25分焼く間にソースを作る。"],["仕上げ","焼き上がったパイを5分休ませる間にサラダを和える。"]]},"boeuf-bourguignon":{"serves":4,"side":"puree-de-pommes-de-terre","sideName":"じゃがいものピュレ","title":"牛肉の赤ワイン煮とじゃがいものピュレ","timeline":[["前夜","牛肉と野菜をワインに漬け、冷蔵庫で一晩置く。"],["14:30","肉の水気を拭き、焼き付けて煮込む。煮ている間に小玉ねぎときのこを炒めておく。"],["18:00","牛肉が柔らかくなってきたら、別の鍋でじゃがいもをゆで始める。"],["仕上げ","肉の鍋で煮汁を煮詰め、具材を戻す。ピュレは牛乳で固さを整える。"]]},"maiale-al-latte":{"serves":4,"side":"carote-in-agrodolce-alla-siciliana","sideName":"にんじんの甘酢煮","title":"豚肉のミルク煮とにんじんの甘酢煮","timeline":[["16:45","豚ロースの下ごしらえを始める。煮込みには90分を見ておく。"],["17:45","肉を煮込む間ににんじんを蒸し煮にし、甘酢を絡める。"],["仕上げ","にんじんに30分ほど味をなじませる間に、肉のソースを仕上げる。"]]}},"css":"#guide-sample{margin:2.5rem 0;padding:1.4rem 0 0;border-block:1px solid #d8cebc;font-size:.94rem;line-height:1.8;color:#352c21}\n#guide-sample small{display:block;color:#8f2f24;font-weight:600;letter-spacing:.06em;font-size:.82rem}\n#guide-sample strong{display:block;font-family:\"Hiragino Mincho ProN\",\"Yu Mincho\",serif;font-size:1.28rem;line-height:1.55;margin:.4rem 0 .6rem;text-wrap:balance}\n#guide-sample p{margin:.6rem 0;font-size:inherit;color:inherit;line-height:inherit}\n#guide-sample p:empty{margin:0}\n#guide-sample a{color:#8f2f24;text-decoration:underline;text-underline-offset:.2em}\n#guide-sample .gs-board{display:grid;grid-template-columns: minmax(0,1fr) minmax(0,1fr);align-items:center;gap:1.3rem}\n#guide-sample svg{width:100%;max-width:320px;display:block;margin:auto}\n#guide-sample dl{display:grid;gap:.5rem;margin:.8rem 0}\n#guide-sample dl div{display:grid;grid-template-columns:4.6em auto}\n#guide-sample dt{font-weight:650;font-variant-numeric:tabular-nums}\n#guide-sample dd{margin:0}\n#guide-sample details{margin:.9rem 0 0;border-top:1px solid #e6ded1;padding:0}\n#guide-sample details[open]{padding-bottom:.9rem}\n#guide-sample summary{cursor:pointer;color:#8f2f24;padding:.85rem 0;font-weight:600;line-height:1.55;display:list-item}\n#guide-sample .gs-preview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem 1rem;margin:1rem auto;max-width:34rem}\n#guide-sample .gs-preview a{text-align:center;cursor:zoom-in}\n#guide-sample .gs-preview img{display:block;width:100%;height:auto;margin:0 0 .4rem;box-shadow:0 1px 5px color-mix(in srgb,currentColor 18%,transparent)}\n#guide-sample .gs-preview figcaption{grid-column:1/-1;font-size:.88rem;line-height:1.65;color:inherit;text-align:left}\n#guide-sample .gs-teacher{margin-top:0}\n#guide-sample .gs-teacher>summary{font-size:.85rem;color:#645848}\n#guide-sample button{display:block;border:none;border-radius:8px;background:#8f2f24;color:white;font:inherit;font-weight:600;min-height:48px;min-width:44px;padding:.7rem 1rem;margin:.8rem 0;cursor:pointer;transition:opacity .15s}\n#guide-sample button:active{opacity:.72}\n#guide-sample button:disabled{background:#ede8df;color:#4c453e;cursor:default}\n@media(max-width:640px){#guide-sample .gs-board{grid-template-columns:1fr;gap:.2rem}#guide-sample button{width:100%}}\n@media print{#guide-sample{display:none}}\n","diagram":"<svg viewBox=\"0 0 302 180\" role=\"img\" aria-label=\"大皿の奥に小鉢を2つ、手前にブルスケッタを4枚並べた図\" xmlns=\"http://www.w3.org/2000/svg\">\n<rect x=\"2\" y=\"2\" width=\"298\" height=\"176\" rx=\"78\" fill=\"#f5ecd9\" stroke=\"#c2ab89\"/>\n<rect x=\"9\" y=\"9\" width=\"284\" height=\"162\" rx=\"72\" fill=\"#fffdf8\" stroke=\"#bfa785\"/>\n<g fill=\"#f8f3e7\" stroke=\"#678477\" stroke-width=\"2\"><circle cx=\"91\" cy=\"58\" r=\"32\"/><circle cx=\"211\" cy=\"58\" r=\"32\"/></g>\n<circle cx=\"91.0\" cy=\"58.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"101.0\" cy=\"58.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"96.0\" cy=\"66.7\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"86.0\" cy=\"66.7\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"81.0\" cy=\"58.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"86.0\" cy=\"49.4\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"96.0\" cy=\"49.3\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"111.0\" cy=\"58.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"108.3\" cy=\"68.0\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"101.0\" cy=\"75.3\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"91.0\" cy=\"78.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"81.0\" cy=\"75.3\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"73.7\" cy=\"68.0\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"71.0\" cy=\"58.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"73.7\" cy=\"48.0\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"81.0\" cy=\"40.7\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"91.0\" cy=\"38.0\" r=\"5\" fill=\"#ebbe70\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"101.0\" cy=\"40.7\" r=\"5\" fill=\"#f6d992\" stroke=\"#995d2c\" stroke-width=\".6\"/><circle cx=\"108.3\" cy=\"47.9\" r=\"5\" fill=\"#d79a46\" stroke=\"#995d2c\" stroke-width=\".6\"/><path d=\"M192 40 q-6 10 0 17 t0 18\" fill=\"none\" stroke=\"#d0522d\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M200 40 q-6 10 0 17 t0 18\" fill=\"none\" stroke=\"#eda636\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M208 40 q-6 10 0 17 t0 18\" fill=\"none\" stroke=\"#d0522d\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M216 40 q-6 10 0 17 t0 18\" fill=\"none\" stroke=\"#eda636\" stroke-width=\"6\" stroke-linecap=\"round\"/><path d=\"M224 40 q-6 10 0 17 t0 18\" fill=\"none\" stroke=\"#d0522d\" stroke-width=\"6\" stroke-linecap=\"round\"/>\n<path d=\"M80 49q9 -8 15 2q-6 4 -15 -2 M202 56q10 -12 17 -5q-5 10 -17 5\" fill=\"#496d3d\"/>\n<g font-size=\"12\" font-weight=\"600\" text-anchor=\"middle\" fill=\"#513a2a\"><text x=\"91\" y=\"107\">ひよこ豆</text><text x=\"211\" y=\"107\">焼きパプリカ</text></g>\n<g transform=\"translate(67 136) rotate(-8)\"><rect x=\"-23\" y=\"-14\" width=\"46\" height=\"28\" rx=\"11\" fill=\"#eac077\" stroke=\"#ac633a\" stroke-width=\"2.6\"/><path d=\"M-16 -5h9v10h-9z M-5 -8h10v8h-10z M8 -5h9v11h-9z M-4 2h9v7h-9z\" fill=\"#c94c30\"/><path d=\"M-12 0q6 -10 14 -3q-6 9 -14 3 M3 3q7 -7 11 -3q-3 7 -11 3\" fill=\"#426037\"/></g><g transform=\"translate(123 136) rotate(-4)\"><rect x=\"-23\" y=\"-14\" width=\"46\" height=\"28\" rx=\"11\" fill=\"#eac077\" stroke=\"#ac633a\" stroke-width=\"2.6\"/><path d=\"M-16 -5h9v10h-9z M-5 -8h10v8h-10z M8 -5h9v11h-9z M-4 2h9v7h-9z\" fill=\"#c94c30\"/><path d=\"M-12 0q6 -10 14 -3q-6 9 -14 3 M3 3q7 -7 11 -3q-3 7 -11 3\" fill=\"#426037\"/></g><g transform=\"translate(179 136) rotate(4)\"><rect x=\"-23\" y=\"-14\" width=\"46\" height=\"28\" rx=\"11\" fill=\"#eac077\" stroke=\"#ac633a\" stroke-width=\"2.6\"/><path d=\"M-16 -5h9v10h-9z M-5 -8h10v8h-10z M8 -5h9v11h-9z M-4 2h9v7h-9z\" fill=\"#c94c30\"/><path d=\"M-12 0q6 -10 14 -3q-6 9 -14 3 M3 3q7 -7 11 -3q-3 7 -11 3\" fill=\"#426037\"/></g><g transform=\"translate(235 136) rotate(8)\"><rect x=\"-23\" y=\"-14\" width=\"46\" height=\"28\" rx=\"11\" fill=\"#eac077\" stroke=\"#ac633a\" stroke-width=\"2.6\"/><path d=\"M-16 -5h9v10h-9z M-5 -8h10v8h-10z M8 -5h9v11h-9z M-4 2h9v7h-9z\" fill=\"#c94c30\"/><path d=\"M-12 0q6 -10 14 -3q-6 9 -14 3 M3 3q7 -7 11 -3q-3 7 -11 3\" fill=\"#426037\"/></g><text x=\"151\" y=\"166\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"600\" fill=\"#513a2a\">ブルスケッタ</text></svg>\n"});
