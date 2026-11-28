// Compact appearance for a newly generated Classic tree. Its stump, trunk,
// four leaf layers and moss share the same sprite index and renderer flip.
(() => {
  'use strict';
  function classicTreeAppearance(tree){
    const {root}=tree;
    return {
      variant:root.pick+1,
      direction:Math.sign(tree.scaleX)*(root.flipX?-1:1),
      z:root.position[2],
      moss:tree.nodes['/1:Moss'].enabled
    };
  }
  globalThis.classicTreeAppearance=classicTreeAppearance;
  if(typeof module!=='undefined' && module.exports)module.exports=classicTreeAppearance;
})();
