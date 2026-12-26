// Read one Japanese recipe from the same public deployment as the recipe page.
// Never proxy an arbitrary URL, forward request credentials or return the raw page.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
function fail(status) {
  return new Response('{}', {status, headers: {...headers, 'Cache-Control': 'no-store'}});
}
export async function teacherRecipe(request, assets) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405);
  const url = new URL(request.url);
  const match = /^\/kit-recipes\/v1\/([a-z0-9][a-z0-9-]{0,119})$/.exec(url.pathname);
  if (!match || url.search) return fail(404);
  const slug = match[1];
  try {
    const path = '/recipes/' + slug + '/';
    const page = await assets.fetch(new Request(url.origin + path, {redirect:'manual'}));
    if (page.status !== 200) return fail(page.status >= 500 ? 503 : 404);
    const html = await page.text();
    if (!html.includes('<link rel="canonical" href="https://tabelia.app' + path + '">')) return fail(404);
    const block = /<script type="application\/json" id="recipe-interaction-data">([\s\S]*?)<\/script>/.exec(html);
    if (!block) return fail(404);
    const {recipe, ingredients, steps} = JSON.parse(block[1]);
    if (!recipe.nameJa || !recipe.baseServings || !ingredients.length || !steps.length) return fail(502);
    const payload = {
      version: 1, slug, name: recipe.nameJa, servings: recipe.baseServings,
      ingredients: ingredients.map(({nameJa, quantity, unit, role, scalingBehavior, notes}) =>
        ({nameJa, quantity, unit, role, scalingBehavior, notes})),
      steps: steps.map(({stepNumber, title, sectionTitle, durationMinutes, instruction, actionItems,
                         parallelItems, completionCriteria, cautionItems, tipItems}) =>
        ({stepNumber, title, sectionTitle, durationMinutes, instruction, actionItems,
          parallelItems, completionCriteria, cautionItems, tipItems})),
    };
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(payload),
      {headers: {...headers, 'Cache-Control': 'public, max-age=300'}});
  } catch {
    return fail(502);
  }
}
