// Vídeos só carregam perto da tela e param fora dela; o botão da abertura para todos.
const economia = matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData;
const videos = [...document.querySelectorAll("video[data-src]")], botao = document.querySelector(".parar");
let tocando = !economia;
const ver = new Set();
function aplicar(v) {
  if (tocando && ver.has(v)) { if (!v.src) v.src = innerWidth < 820 && v.dataset.movel || v.dataset.src; v.play().catch(() => {}); } else v.pause();
}
const olho = new IntersectionObserver(es => es.forEach(e => { ver[e.isIntersecting ? "add" : "delete"](e.target); aplicar(e.target); }), { rootMargin: "200px 0px" });
videos.forEach(v => olho.observe(v));
if (botao) {
  const texto = () => botao.textContent = tocando ? botao.dataset.pausar : botao.dataset.tocar;
  botao.hidden = false; texto();
  botao.onclick = () => { tocando = !tocando; texto(); videos.forEach(aplicar); };
}

// idioma escolhido à mão vale mais que o do navegador
document.querySelectorAll("[data-idioma]").forEach(a => a.addEventListener("click", () => { try { localStorage.idioma = a.dataset.idioma; } catch {} }));
document.querySelectorAll("#menu a").forEach(a => a.addEventListener("click", () => { const m = document.getElementById("menu"); if (m.matches?.(":popover-open")) m.hidePopover(); }));

// edital: o campo e o trecho de onde ele veio acendem juntos
document.querySelectorAll("[data-edital]").forEach(ed => {
  const marca = k => ed.querySelectorAll("[data-k]").forEach(e => e.classList.toggle("sim", e.dataset.k === k));
  for (const [ev, f] of [["pointerover", e => marca(e.target.closest("[data-k]")?.dataset.k)], ["focusin", e => marca(e.target.dataset.k)], ["pointerleave", () => marca()], ["focusout", () => marca()]]) ed.addEventListener(ev, f);
});
