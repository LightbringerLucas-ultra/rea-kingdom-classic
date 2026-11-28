'use strict';
function creationOrder(objects) {
  const order=objects.slice();
  function partition(lo,hi) {
    if(lo>=hi)return;
    let left=lo,right=hi;
    const rank=order[lo+((hi-lo)>>1)].create;
    while(left<=right){
      while(left<hi && order[left].create<rank)left++;
      while(right>lo && rank<order[right].create)right--;
      if(left>right)break;
      [order[left],order[right]]=[order[right],order[left]];
      left++;right--;
    }
    partition(lo,right);partition(left,hi);
  }
  partition(0,order.length-1);
  return order;
}
module.exports={creationOrder};
