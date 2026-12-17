let CATEGORY_LABELS = {};
let siteConfig = {};
const app = document.getElementById("app");
const grid = document.getElementById("project-grid");
const modal = document.getElementById("project-modal");
const modalContent = document.getElementById("modal-content");
const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightbox-image");
let projects = [], filtered = [], activeCategory = "all", activeImages = [], activeImageIndex = 0, lastFocus = null, pdfDoc = null, pdfScale = 1;

document.getElementById("year").textContent = new Date().getFullYear();

function safeText(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function assetUrl(path){return path || "";}
function categoryName(id){return CATEGORY_LABELS[id] || "Проект";}
function placeholder(title="PROJECT"){
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="100%" height="100%" fill="#e5e7ee"/><path d="M520 0L900 0 900 700 300 700Z" fill="#1737ed"/><circle cx="340" cy="320" r="155" fill="none" stroke="#111" stroke-width="2"/><text x="55" y="610" font-family="Arial" font-size="44" font-weight="bold" fill="#111">${safeText(title).slice(0,24)}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
function normalizeProject(p){
  if(!p || !p.id || !p.title || !CATEGORY_LABELS[p.category]) return null;
  const images = Array.isArray(p.images) ? p.images.filter(x=>typeof x==="string" && x.trim()) : [];
  return {...p, images, cover:p.cover || images[0] || "", year:p.year || "", order:Number.isFinite(+p.order)?+p.order:9999};
}
async function loadPortfolio(){
  try{
    const response=await fetch("./site-data.json",{cache:"no-store"});
    if(!response.ok) throw new Error("site data unavailable");
    const data=await response.json();
    siteConfig=data.site||{};
    CATEGORY_LABELS=Object.fromEntries((data.categories||[]).map(c=>[c.id,c.title]));
    projects=(Array.isArray(data.projects)?data.projects:[]).map(normalizeProject).filter(Boolean);
    applySiteContent();
    document.getElementById("data-note").textContent=projects.length ? "" : "Пока нет работ. Добавьте папку проекта в portfolio/works/ — сайт найдёт её автоматически.";
  }catch(error){
    projects=[];
    document.getElementById("data-note").textContent="Не удалось загрузить site-data.json. Проверьте настройки сайта и повторите публикацию.";
  }
  render();
  route();
}
function applySiteContent(){
  const setText=(selector,value)=>{const el=document.querySelector(selector);if(el&&value)el.textContent=value;};
  setText(".brand",siteConfig.name||"ПОРТФОЛИО");
  const brand=document.querySelector(".brand"); if(brand){const span=document.createElement("span");span.textContent=siteConfig.title||"дизайнер";brand.append(span);}
  setText(".hero h1",siteConfig.tagline||"ДИЗАЙН, КОТОРЫЙ ГОВОРИТ.");
  const hero=document.querySelector(".hero h1"); if(hero&&siteConfig.tagline){const lines=siteConfig.tagline.split("\n");hero.innerHTML=lines.map((line,i)=>i===lines.length-1?`<span>${safeText(line)}</span>`:safeText(line)).join("<br>");}
  setText(".hero-description",siteConfig.description);
  document.title=(siteConfig.name||"Портфолио")+" — "+(siteConfig.title||"дизайнер");
  const meta=document.querySelector('meta[name="description"]'); if(meta&&siteConfig.description)meta.content=siteConfig.description;
  setText(".section-note",siteConfig.intro);
  const approach=document.querySelector(".about-strip p:nth-of-type(2)");
  if(approach&&siteConfig.approach)approach.innerHTML=safeText(siteConfig.approach).replace(/\n/g,"<br>").replace(/Детали создают впечатление\./,"<strong>Детали создают впечатление.</strong>");
  const mail=document.querySelector('.social-links a[href^="mailto:"]'); if(mail){mail.href=`mailto:${siteConfig.email||""}`;}
  const bar=document.querySelector(".category-bar");
  if(bar){bar.innerHTML='<button class="category-chip active" data-category="all">Все работы <span>↗</span></button>'+(Object.entries(CATEGORY_LABELS).map(([id,label])=>`<button class="category-chip" data-category="${safeText(id)}">${safeText(label)}</button>`).join(""));}
}
function render(){
  const query=document.getElementById("search").value.trim().toLowerCase();
  const sort=document.getElementById("sort").value;
  filtered=projects.filter(p=>(activeCategory==="all"||p.category===activeCategory) && (!query || `${p.title} ${p.description||""} ${categoryName(p.category)}`.toLowerCase().includes(query)));
  if(sort==="newest") filtered.sort((a,b)=>(+b.year||0)-(+a.year||0));
  else if(sort==="oldest") filtered.sort((a,b)=>(+a.year||0)-(+b.year||0));
  else if(sort==="az") filtered.sort((a,b)=>a.title.localeCompare(b.title,"ru"));
  else filtered.sort((a,b)=>a.order-b.order);
  document.getElementById("project-count").textContent=String(filtered.length).padStart(2,"0");
  grid.innerHTML=filtered.map(p=>`
    <article class="project-card" tabindex="0" role="button" data-project="${safeText(p.id)}" aria-label="Открыть проект ${safeText(p.title)}">
      <div class="project-image"><img loading="lazy" decoding="async" src="${safeText(assetUrl(p.cover)||placeholder(p.title))}" alt="${safeText(p.coverAlt||p.title)}" onerror="this.src='${placeholder(p.title)}'"></div>
      <div class="project-meta"><div><h3 class="project-title">${safeText(p.title)}</h3><p class="project-category">${safeText(categoryName(p.category))}</p></div><span class="project-year">${safeText(p.year)}</span></div>
    </article>`).join("");
  document.getElementById("empty-state").hidden=filtered.length!==0;
  grid.querySelectorAll(".project-card").forEach(card=>{
    const open=()=>openProject(card.dataset.project);
    card.addEventListener("click",open);
    card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
  });
  document.querySelectorAll(".category-chip").forEach(b=>b.classList.toggle("active",b.dataset.category===activeCategory));
}
function openProject(id){
  const p=projects.find(x=>x.id===id); if(!p)return;
  lastFocus=document.activeElement;
  location.hash=`#/project/${encodeURIComponent(id)}`;
  const facts=[["КАТЕГОРИЯ",categoryName(p.category)],["ГОД",p.year||"—"],["РОЛЬ",p.role||"Дизайн"]];
  modalContent.innerHTML=`
    <div class="detail-head"><div><p class="detail-kicker">${safeText(categoryName(p.category))}</p><h2>${safeText(p.title)}</h2></div>
      <div><p class="detail-description">${safeText(p.description||"Визуальная концепция и дизайн проекта.")}</p><div class="detail-facts">${facts.map(f=>`<div class="fact">${f[0]}<b>${safeText(f[1])}</b></div>`).join("")}</div></div></div>
    ${p.category==="websites" && p.pdf ? renderPdfShell(p) : renderGallery(p)}
  `;
  modal.classList.add("open");modal.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";
  if(p.category==="websites"&&p.pdf) loadPdf(p.pdf);
}
function renderGallery(p){
  const imgs=p.images.length?p.images:[p.cover].filter(Boolean);
  if(!imgs.length)return `<p class="empty-state">Изображения проекта пока не добавлены.</p>`;
  activeImages=imgs;
  const mode=p.category==="tabletop"?"gallery--tabletop":p.category==="print"?"gallery--print":p.category==="websites"?"gallery--websites":"";
  return `<section class="project-gallery ${mode}" aria-label="Галерея проекта">
    <div class="gallery-carousel">
      <button class="gallery-nav gallery-prev" type="button" data-gallery-step="-1" aria-label="Предыдущее изображение" ${imgs.length<2?"disabled":""}>‹</button>
      <div class="gallery-viewport" tabindex="0" aria-label="Изображения проекта. Можно листать свайпом или стрелками">
        <div class="gallery-track">
          ${imgs.map((src,i)=>`<button class="gallery-slide" data-image-index="${i}" type="button" aria-label="Открыть изображение ${i+1}"><img loading="${i<2?"eager":"lazy"}" src="${safeText(src)}" alt="${safeText(p.title)} — изображение ${i+1}" onerror="this.style.opacity=.15"></button>`).join("")}
        </div>
      </div>
      <button class="gallery-nav gallery-next" type="button" data-gallery-step="1" aria-label="Следующее изображение" ${imgs.length<2?"disabled":""}>›</button>
    </div>
    <div class="gallery-status"><span class="gallery-current">1</span><span class="gallery-status-separator">/</span><span>${imgs.length}</span></div>
  </section>`;
}
function renderPdfShell(p){
  return `<div class="pdf-shell"><div class="pdf-toolbar"><span>PDF · ПРЕЗЕНТАЦИЯ</span><div><button id="pdf-out" aria-label="Уменьшить масштаб">−</button> <button id="pdf-in" aria-label="Увеличить масштаб">+</button> <button id="pdf-reset">По ширине</button> <a href="${safeText(p.pdf)}" target="_blank" rel="noreferrer"><button>Открыть PDF ↗</button></a></div></div><div class="pdf-pages" id="pdf-pages"><p class="pdf-fallback">Загружаем презентацию…</p></div></div>`;
}
async function loadPdf(url){
  const container=document.getElementById("pdf-pages"); if(!container)return;
  try{
    const pdfjs=await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs";
    pdfDoc=await pdfjs.getDocument(url).promise;
    container.innerHTML="";
    for(let n=1;n<=pdfDoc.numPages;n++){
      const canvas=document.createElement("canvas");canvas.dataset.page=n;canvas.setAttribute("aria-label",`Страница ${n}`);
      container.appendChild(canvas);
    }
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{if(entry.isIntersecting){renderPdfPage(+entry.target.dataset.page,entry.target);observer.unobserve(entry.target);}});
    },{root:container,rootMargin:"500px"});
    container.querySelectorAll("canvas").forEach(c=>observer.observe(c));
    document.getElementById("pdf-in").onclick=()=>changePdfScale(.15);
    document.getElementById("pdf-out").onclick=()=>changePdfScale(-.15);
    document.getElementById("pdf-reset").onclick=()=>{pdfScale=1;rerenderPdf();};
  }catch(e){
    container.innerHTML=`<div class="pdf-fallback">PDF.js не смог открыть файл. <a href="${safeText(url)}" target="_blank" rel="noreferrer">Открыть PDF отдельно ↗</a></div>`;
  }
}
async function renderPdfPage(n,canvas){
  try{
    const page=await pdfDoc.getPage(n),base=page.getViewport({scale:1});
    const width=Math.min(document.querySelector(".pdf-pages").clientWidth,1100);
    const scale=width/base.width*pdfScale,viewport=page.getViewport({scale});
    const ratio=window.devicePixelRatio||1;
    canvas.width=Math.floor(viewport.width*ratio);canvas.height=Math.floor(viewport.height*ratio);
    canvas.style.width=`${viewport.width}px`;canvas.style.maxWidth="100%";canvas.style.height="auto";
    await page.render({canvasContext:canvas.getContext("2d"),viewport,transform:ratio!==1?[ratio,0,0,ratio,0,0]:null}).promise;
  }catch(e){}
}
function changePdfScale(delta){pdfScale=Math.max(.5,Math.min(2.5,pdfScale+delta));rerenderPdf();}
function rerenderPdf(){if(!pdfDoc)return;document.querySelectorAll("#pdf-pages canvas").forEach(c=>renderPdfPage(+c.dataset.page,c));}
function closeProject(updateHash=true){
  modal.classList.remove("open");modal.setAttribute("aria-hidden","true");document.body.style.overflow="";
  if(updateHash && location.hash.startsWith("#/project/")) location.hash="#/";
  if(lastFocus && lastFocus.focus)lastFocus.focus();
}
function showLightbox(index){
  activeImageIndex=(index+activeImages.length)%activeImages.length;
  const src=activeImages[activeImageIndex];lightboxImage.src=src;lightboxImage.alt=`Изображение ${activeImageIndex+1}`;
  document.getElementById("lightbox-caption").textContent=`ИЗОБРАЖЕНИЕ ${activeImageIndex+1}`;
  document.getElementById("lightbox-counter").textContent=`${activeImageIndex+1} / ${activeImages.length}`;
  lightbox.classList.add("open");lightbox.setAttribute("aria-hidden","false");
}
function moveLightbox(delta){if(activeImages.length)showLightbox(activeImageIndex+delta);}
function closeLightbox(){lightbox.classList.remove("open");lightbox.setAttribute("aria-hidden","true");}
function route(){
  const hash=decodeURIComponent(location.hash||"#/");
  if(hash.startsWith("#/project/")){const id=hash.slice("#/project/".length);if(projects.some(p=>p.id===id)&&!modal.classList.contains("open"))openProjectFromRoute(id);}
  else if(modal.classList.contains("open"))closeProject(false);
  else if(hash==="#/about"||hash==="#/contacts"){showInfoPage(hash==="#/about"?"about":"contacts");}
  else {document.querySelector(".hero").hidden=false;document.querySelector(".works-section").hidden=false;document.querySelector(".about-strip").hidden=false;}
}
function openProjectFromRoute(id){
  const p=projects.find(x=>x.id===id);if(!p)return;
  // Same renderer as a card open, without changing the route again.
  openProject(id);
}
function showInfoPage(which){
  document.querySelector(".hero").hidden=true;document.querySelector(".works-section").hidden=true;document.querySelector(".about-strip").hidden=true;
  const old=document.getElementById("info-page");if(old)old.remove();
  const section=document.createElement("section");section.id="info-page";section.className=`page-copy ${which}-page`; if(which==="contacts") section.classList.add("contact-page");
  section.innerHTML=which==="about"?`<p class="eyebrow">ОБО МНЕ · ${safeText(siteConfig.experience||"")}</p><h1>${safeText(siteConfig.aboutTitle||"Обо мне")}</h1><p>${safeText(siteConfig.about||"")}</p><p>${safeText(siteConfig.aboutExtra||"")}</p><h2>Инструменты</h2><div class="tools-list">${(siteConfig.tools||[]).map(t=>`<div class="tool-item"><h3>${safeText(t.name)}</h3><p>${safeText(t.description)}</p></div>`).join("")}</div><a href="#/">← Вернуться к работам</a>`:`<p class="eyebrow">КОНТАКТЫ</p><h1>ДАВАЙТЕ<br>СОЗДАДИМ.</h1><p>${safeText(siteConfig.contactText||"По вопросам сотрудничества и новым проектам:")}</p><p><a href="mailto:${safeText(siteConfig.email||"")}">${safeText(siteConfig.email||"")} ↗</a></p><p><a href="tel:${safeText(siteConfig.phone||"")}">${safeText(siteConfig.phone||"")} ↗</a></p><a href="#/">← Вернуться к работам</a>`;
  app.prepend(section);
}
document.querySelector(".category-bar").addEventListener("click",e=>{const b=e.target.closest(".category-chip");if(b){activeCategory=b.dataset.category;render();}});
document.getElementById("search").addEventListener("input",render);
document.getElementById("sort").addEventListener("change",render);
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeProject()));
modalContent.addEventListener("click",e=>{
  const nav=e.target.closest("[data-gallery-step]");
  if(nav){
    const viewport=modalContent.querySelector(".gallery-viewport");
    if(viewport)viewport.scrollBy({left:viewport.clientWidth*Number(nav.dataset.galleryStep),behavior:"smooth"});
    return;
  }
  const b=e.target.closest("[data-image-index]");
  if(b)showLightbox(+b.dataset.imageIndex);
});
modalContent.addEventListener("scroll",e=>{
  const viewport=e.target.closest(".gallery-viewport");
  if(!viewport)return;
  const gallery=viewport.closest(".project-gallery");
  const current=gallery?.querySelector(".gallery-current");
  if(current)current.textContent=String(Math.round(viewport.scrollLeft/viewport.clientWidth)+1);
},true);
document.querySelector(".lightbox-close").addEventListener("click",closeLightbox);
document.querySelector(".lightbox-prev").addEventListener("click",()=>moveLightbox(-1));
document.querySelector(".lightbox-next").addEventListener("click",()=>moveLightbox(1));
lightbox.addEventListener("click",e=>{if(e.target===lightbox)closeLightbox();});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){closeLightbox();if(modal.classList.contains("open"))closeProject();}
  if(lightbox.classList.contains("open")&&e.key==="ArrowLeft")moveLightbox(-1);
  if(lightbox.classList.contains("open")&&e.key==="ArrowRight")moveLightbox(1);
});
let touchStartX=0;lightbox.addEventListener("touchstart",e=>touchStartX=e.changedTouches[0].screenX,{passive:true});
lightbox.addEventListener("touchend",e=>{const dx=e.changedTouches[0].screenX-touchStartX;if(Math.abs(dx)>45)moveLightbox(dx<0?1:-1);},{passive:true});
const menu=document.querySelector(".menu-toggle");
menu.addEventListener("click",()=>{const open=document.body.classList.toggle("menu-open");menu.setAttribute("aria-expanded",String(open));});
document.querySelectorAll(".main-nav a").forEach(a=>a.addEventListener("click",()=>document.body.classList.remove("menu-open")));
window.addEventListener("hashchange",route);
loadPortfolio();
