/* Colours chosen when the first rider and vagrants are cloned. The kingdom's
   banner is an input: its own creation precedes the map's random stream. */
(() => {
  'use strict';
  const f = Math.fround;
  function colour(hue,saturation,brightness) {
    // Both initial palettes occupy the first sector of the hue wheel.
    const chroma = f(brightness * saturation), low = f(brightness - chroma);
    const degrees = f(hue * 360);
    return [brightness,f(f(f(degrees * chroma) / 60) + low),low];
  }
  function skin(roll) {
    const hue = f(f(roll * 20) / 360), saturation = f(f(.19) + f(roll / 5));
    const brightness = f(f(.97) - f(roll * f(.65)));
    return colour(hue,saturation,brightness);
  }
  function hex(rgb) {
    return '#' + rgb.map(c=>Math.round(c * 255).toString(16).padStart(2,'0')).join('');
  }
  function rider(player,primaryColour) {
    const result = {gender:player.model === 1 ? 'king' : 'queen',skinColor:hex(skin(player.skin))};
    if (primaryColour) result.outfitColor = typeof primaryColour === 'string' ? primaryColour : hex(primaryColour);
    return result;
  }
  function vagrant(villager) {
    return {skinColor:hex(skin(villager.skin)),beggarColor:hex(colour(villager.hue,f(.24),villager.brightness))};
  }
  const api = {rider,vagrant};
  globalThis.classicInitialColours = api;
  if (typeof module!=='undefined' && module.exports) module.exports = api;
})();
