/* Travel Checklist — PWA
   - Items con dos checks: Empacado + Devuelto
   - localStorage persistente
   - Buscar / filtrar / categorías
   - Export/Import JSON
*/

const LS_KEY = "travel_checklist_v1";

const $ = (id) => document.getElementById(id);

const state = load() || {
  items: [
    // ejemplo
    // { id, name, category, packed:false, returned:false, createdAt }
  ]
};

const els = {
  addForm: $("addForm"),
  itemName: $("itemName"),
  itemCategory: $("itemCategory"),

  packedList: $("packedList"),
  returnedList: $("returnedList"),
  emptyPacked: $("emptyPacked"),
  emptyReturned: $("emptyReturned"),

  searchPacked: $("searchPacked"),
  filterPacked: $("filterPacked"),
  catPacked: $("catPacked"),

  searchReturned: $("searchReturned"),
  filterReturned: $("filterReturned"),
  catReturned: $("catReturned"),

  statTotal: $("statTotal"),
  statPacked: $("statPacked"),
  statReturned: $("statReturned"),
  statMissing: $("statMissing"),

  btnResetAll: $("btnResetAll"),
  btnMarkAllPacked: $("btnMarkAllPacked"),
  btnUnmarkAllPacked: $("btnUnmarkAllPacked"),
  btnMarkAllReturned: $("btnMarkAllReturned"),
  btnUnmarkAllReturned: $("btnUnmarkAllReturned"),

  btnExport: $("btnExport"),
  btnImport: $("btnImport"),
  importFile: $("importFile"),

  btnInstall: $("btnInstall"),
};

// ---------- Init ----------
renderAll();
bindEvents();
registerSW();
setupInstallButton();

// ---------- Events ----------
function bindEvents(){
  els.addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = els.itemName.value.trim();
    const category = els.itemCategory.value;
    if(!name) return;

    state.items.unshift({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2),
      name,
      category,
      packed: false,
      returned: false,
      createdAt: Date.now()
    });

    els.itemName.value = "";
    save();
    renderAll();
  });

  // filtros y búsquedas
  ["searchPacked","filterPacked","catPacked","searchReturned","filterReturned","catReturned"]
    .forEach(k => els[k].addEventListener("input", renderAll));

  // reset
  els.btnResetAll.addEventListener("click", () => {
    if(confirm("¿Borrar TODO? (ítems y checks)")) {
      state.items = [];
      save();
      renderAll();
    }
  });

  // marcar/desmarcar masivo
  els.btnMarkAllPacked.addEventListener("click", () => bulkSet("packed", true));
  els.btnUnmarkAllPacked.addEventListener("click", () => bulkSet("packed", false));
  els.btnMarkAllReturned.addEventListener("click", () => bulkSet("returned", true));
  els.btnUnmarkAllReturned.addEventListener("click", () => bulkSet("returned", false));

  // export/import
  els.btnExport.addEventListener("click", exportJSON);
  els.btnImport.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", importJSON);
}

function bulkSet(field, value){
  state.items.forEach(it => it[field] = value);
  save(); renderAll();
}

// ---------- Render ----------
function renderAll(){
  fillCategoryFilters();
  renderList("packed");
  renderList("returned");
  renderStats();
}

function fillCategoryFilters(){
  const cats = Array.from(new Set(state.items.map(i => i.category))).sort((a,b)=>a.localeCompare(b));
  const makeOptions = (selectEl, currentValue) => {
    selectEl.innerHTML = `<option value="all">Categorías</option>` + cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    // mantener selección si existe
    if(currentValue && Array.from(selectEl.options).some(o => o.value === currentValue)){
      selectEl.value = currentValue;
    }
  };
  makeOptions(els.catPacked, els.catPacked.value);
  makeOptions(els.catReturned, els.catReturned.value);
}

function renderList(mode){
  // mode: packed o returned -> renderiza la lista con su checkbox correspondiente
  const isPacked = mode === "packed";
  const listEl = isPacked ? els.packedList : els.returnedList;
  const emptyEl = isPacked ? els.emptyPacked : els.emptyReturned;

  const q = (isPacked ? els.searchPacked.value : els.searchReturned.value).trim().toLowerCase();
  const status = isPacked ? els.filterPacked.value : els.filterReturned.value; // all | checked | unchecked
  const cat = isPacked ? els.catPacked.value : els.catReturned.value; // all | X

  const items = state.items
    .filter(it => {
      if(q && !(it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q))) return false;

      const checked = isPacked ? it.packed : it.returned;
      if(status === "checked" && !checked) return false;
      if(status === "unchecked" && checked) return false;

      if(cat !== "all" && it.category !== cat) return false;
      return true;
    });

  listEl.innerHTML = items.map(it => itemRow(it, isPacked)).join("");
  emptyEl.hidden = state.items.length !== 0;

  // bind actions per item (delegación simple)
  listEl.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      const action = btn.getAttribute("data-action");
      if(action === "delete") removeItem(id);
      if(action === "toggle") toggleItem(id, isPacked ? "packed" : "returned");
    });
  });

  // bind checkbox changes
  listEl.querySelectorAll("input[type=checkbox][data-id]").forEach(cb => {
    cb.addEventListener("change", () => {
      const id = cb.getAttribute("data-id");
      setCheck(id, isPacked ? "packed" : "returned", cb.checked);
    });
  });
}

function itemRow(it, isPacked){
  const checked = isPacked ? it.packed : it.returned;
  const title = escapeHtml(it.name);
  const category = escapeHtml(it.category);

  // "faltante": si ya empacó pero no devolvió, lo marcamos bonito en regreso
  const missingFlag = (it.packed && !it.returned);

  const badge = isPacked
    ? (it.packed ? `<span class="badge">✅ Empacado</span>` : `<span class="badge">⬜ Pendiente</span>`)
    : (it.returned ? `<span class="badge">✅ Devuelto</span>` : `<span class="badge">${missingFlag ? "⚠️ Faltante" : "⬜ Pendiente"}</span>`);

  return `
    <li class="item">
      <div class="item-left">
        <input class="check" type="checkbox" data-id="${it.id}" ${checked ? "checked" : ""} aria-label="check" />
        <div class="item-main">
          <div class="item-name">${title}</div>
          <div class="item-meta">
            <span class="badge">${category}</span>
            ${badge}
          </div>
        </div>
      </div>

      <div class="item-actions">
        <button class="icon-btn" data-action="toggle" data-id="${it.id}" title="Alternar">
          ${checked ? "↩" : "✓"}
        </button>
        <button class="icon-btn" data-action="delete" data-id="${it.id}" title="Borrar">🗑</button>
      </div>
    </li>
  `;
}

function renderStats(){
  const total = state.items.length;
  const packed = state.items.filter(i => i.packed).length;
  const returned = state.items.filter(i => i.returned).length;
  const missing = state.items.filter(i => i.packed && !i.returned).length;

  els.statTotal.textContent = total;
  els.statPacked.textContent = packed;
  els.statReturned.textContent = returned;
  els.statMissing.textContent = missing;
}

// ---------- Mutations ----------
function toggleItem(id, field){
  const it = state.items.find(x => x.id === id);
  if(!it) return;
  it[field] = !it[field];
  save(); renderAll();
}

function setCheck(id, field, value){
  const it = state.items.find(x => x.id === id);
  if(!it) return;
  it[field] = value;
  save(); renderAll();
}

function removeItem(id){
  const idx = state.items.findIndex(x => x.id === id);
  if(idx === -1) return;
  state.items.splice(idx, 1);
  save(); renderAll();
}

// ---------- Storage ----------
function save(){
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}
function load(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(!raw) return null;
    return JSON.parse(raw);
  }catch(_){
    return null;
  }
}

// ---------- Export / Import ----------
function exportJSON(){
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:"application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `checklist-viaje-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importJSON(e){
  const file = e.target.files?.[0];
  if(!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(String(reader.result || "{}"));
      if(!data || !Array.isArray(data.items)) throw new Error("Formato inválido");

      // normalizar
      state.items = data.items.map(it => ({
        id: it.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
        name: String(it.name || "").trim() || "Sin nombre",
        category: String(it.category || "Otros"),
        packed: Boolean(it.packed),
        returned: Boolean(it.returned),
        createdAt: Number(it.createdAt || Date.now())
      }));

      save();
      renderAll();
      alert("Importado ✅");
    }catch(err){
      alert("Ese archivo no parece una exportación válida 😅");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
}

// ---------- PWA ----------
function registerSW(){
  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("./service-worker.js").catch(()=>{});
  }
}

let deferredPrompt = null;
function setupInstallButton(){
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    els.btnInstall.hidden = false;
  });

  els.btnInstall.addEventListener("click", async () => {
    if(!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    els.btnInstall.hidden = true;
  });
}

// ---------- Utils ----------
function escapeHtml(str){
  return String(str)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}
