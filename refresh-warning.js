(function(){
  function cartHasUnsavedItems(){
    // The cart count is updated by the customer app whenever items are added/removed.
    const countEl=document.getElementById("cartCount");
    const count=countEl ? Number(String(countEl.textContent||"").replace(/[^0-9]/g,"")) : 0;
    if(Number.isFinite(count) && count>0)return true;

    // Fallback to the rendered cart rows if the badge is unavailable.
    const rows=document.querySelectorAll("#cartItems .cart-item, #cartItems [data-cart-item]");
    if(rows.length>0)return true;

    // app.js keeps the cart in its own lexical state; inspect its rendered product cards as a fallback.
    const cartItems=document.querySelector("#cartItems");
    return !!(cartItems && cartItems.querySelector(".cart-item, [data-cart-item]"));
  }

  function hasUnsavedChanges(){
    if(cartHasUnsavedItems())return true;

    // Checkout details and notes are not saved until the order is submitted successfully.
    const fields=["customerName","customerPhone","orderNote"];
    return fields.some(function(id){
      const el=document.getElementById(id);
      return !!(el && typeof el.value==="string" && el.value.trim());
    });
  }

  window.addEventListener("beforeunload",function(event){
    if(!hasUnsavedChanges())return;
    // Browsers show their own confirmation dialog; its wording is controlled by the browser.
    event.preventDefault();
    event.returnValue="";
  });
})();