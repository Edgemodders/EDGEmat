// Every click on a button shows at once for 0.1 s, a hand's or a script's: the script media/buttons.css asks
// for, once per page. That file is EDGEfx's, shared by the EDGE tools and taken as it is. Caught on the way
// down (capture), since the setup editor's buttons stop their clicks from reaching the layer's row.

document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest("button");
  if (!b || b.disabled) return;
  b.classList.add("hit");
  setTimeout(() => b.classList.remove("hit"), 100);
}, true);
