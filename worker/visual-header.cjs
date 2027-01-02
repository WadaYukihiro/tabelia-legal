'use strict';

// Preserve reviewed overseas navigation while using the current Japanese catalogue.
const recipeMenu = /<details class="recipe-menu">[\s\S]*?<\/details>/;
function currentRecipeMenu(current, reviewedHeader) {
  const menu = current.match(recipeMenu)?.[0];
  if (!menu || !recipeMenu.test(reviewedHeader)) throw Error('Missing current or reviewed recipe menu');
  return reviewedHeader.replace(recipeMenu, () => menu);
}

// These are the six editions served by the build, not cuisine-card master colors.
const flagNames = ['white', 'jpRed', 'itGreen', 'itRed', 'usRed', 'usBlue',
  'gbBlue', 'gbRed', 'frBlue', 'frRed', 'esRed', 'esYellow'];
function editionFlagReferences(css) {
  const flags = {};
  for (const name of flagNames) {
    const property = '--edition-flag-' + name;
    if (!new RegExp(property + ':#[0-9a-f]{6};', 'i').test(css)) {
      throw Error('Missing shared flag token ' + property + '; regenerate the Japanese site first');
    }
    flags[name] = 'var(' + property + ')';
  }
  return flags;
}

module.exports = { currentRecipeMenu, editionFlagReferences };
