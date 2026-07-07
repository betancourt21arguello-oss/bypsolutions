(function(){const s=document.createElement("link").relList;if(s&&s.supports&&s.supports("modulepreload"))return;for(const t of document.querySelectorAll('link[rel="modulepreload"]'))l(t);new MutationObserver(t=>{for(const o of t)if(o.type==="childList")for(const i of o.addedNodes)i.tagName==="LINK"&&i.rel==="modulepreload"&&l(i)}).observe(document,{childList:!0,subtree:!0});function a(t){const o={};return t.integrity&&(o.integrity=t.integrity),t.referrerPolicy&&(o.referrerPolicy=t.referrerPolicy),t.crossOrigin==="use-credentials"?o.credentials="include":t.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function l(t){if(t.ep)return;t.ep=!0;const o=a(t);fetch(t.href,o)}})();const E="https://gqairkxdsezjodrlvsue.supabase.co",H="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";let C="",m=null;try{m=createClient(E,H)}catch(e){console.warn("Supabase init error — usando datos demo.",e)}async function A(){const e=r("campanaInput").value.trim(),s=r("loginBtn"),a=r("loginAlert"),l=r("loginAlertMsg");if(!e){l.textContent="Por favor, escribe el nombre de la campaña.",a.style.display="flex";return}a.style.display="none",s.disabled=!0,s.innerHTML='<span class="spinner spinner-sm"></span> Conectando...';try{const{data:t,error:o}=await m.from("registros").select("id").eq("campana",e).limit(1);if(o)throw o;t&&t.length>0?(C=e,r("loginScreen").style.display="none",r("appShell").style.display="flex",x()):(l.textContent="Campaña no encontrada o sin registros.",a.style.display="flex")}catch(t){console.error(t),l.textContent="Error al conectar con el servidor.",a.style.display="flex"}finally{s.disabled=!1,s.innerHTML='<i class="fa-solid fa-arrow-right-to-bracket"></i> Ingresar'}}const f={source:"pending",tab:"resumen",allData:[],filtered:[],charts:{}},r=e=>document.getElementById(e),h=e=>String(e??"").replace(/[&<>"]/g,s=>({"&":"&","<":"<",">":">",'"':'"',"'":"&#39;"})[s]),g=e=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2}).format(+e||0),u=e=>(+e||0).toFixed(2),_=e=>{if(!e)return"--";const s=new Date(e);return isNaN(s)?e:`${String(s.getUTCDate()).padStart(2,"0")}/${String(s.getUTCMonth()+1).padStart(2,"0")}/${s.getUTCFullYear()}`},k=(e,s=56)=>{const a=String(e||"--");return a.length>s?a.slice(0,s)+"…":a},L=e=>String(e||"?").split(" ").filter(Boolean).map(s=>s[0]).slice(0,2).join("").toUpperCase(),M=(e,s)=>{if(!s||!e)return h(e||"");const a=new RegExp(`(${s.replace(/[.*+?^${}()|[\]\\]/g,"$&")})`,"gi");return h(e).replace(a,"<mark>$1</mark>")};function S(e){r("dashAlertMsg").textContent=e,r("dashAlert").classList.add("show")}function F(){r("dashAlert").classList.remove("show")}function w(e){r("refreshBtn").disabled=e,r("refreshBtn").innerHTML=e?'<span class="spinner spinner-sm"></span> Actualizando':'<i class="fa-solid fa-rotate"></i> Actualizar'}function D(e){const s=r("liveDot");s.style.background=e?"var(--green)":"var(--rose)",r("updatedAt").textContent=new Intl.DateTimeFormat("es-ES",{hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date)}function I(e,s){f.source=e,document.querySelectorAll(".src-btn").forEach(o=>o.classList.remove("active")),s.classList.add("active");const a={pending:"Sin facturar",paid:"Facturados",all:"Mixto"},l={pending:"badge-blue",paid:"badge-green",all:"badge-lilac"},t=r("resumenTag");t.className="badge "+l[e],t.textContent=a[e],y()}function O(e,s){f.tab=e,document.querySelectorAll(".tab-btn").forEach(a=>{a.classList.remove("active"),a.setAttribute("aria-selected","false")}),s.classList.add("active"),s.setAttribute("aria-selected","true"),document.querySelectorAll(".tab-panel").forEach(a=>a.classList.remove("active")),r("tab-"+e).classList.add("active"),e==="graficos"&&T(f.filtered)}async function P(e){if(!m)return{data:[],usingDemo:!0};try{const{data:s,error:a}=await m.from("registros").select("*").eq("campana",e).order("fecha_iso",{ascending:!1});if(a)throw a;const l=s||[],{data:t,error:o}=await m.from("tarifas_agentes").select("*").eq("campana",e);if(o)throw o;const i=t||[],n={};return i.forEach(d=>{n[d.agente_id]=d.tarifa_hora}),{data:l.map(d=>({...d,tarifa_hora:n[d.agente_id]||0})),usingDemo:!1}}catch(s){return console.error("Error al obtener datos:",s),{data:[],usingDemo:!1}}}async function x(){F(),w(!0),["resumenWrap","detalleWrap","diaDWrap","agentesWrap"].forEach(e=>r(e).innerHTML='<div class="loading-wrap"><div class="spinner"></div>Cargando…</div>');try{const{data:e,usingDemo:s}=await P(C);f.allData=e.map(a=>({...a,monto:(parseFloat(a.horas)||0)*(parseFloat(a.tarifa_hora)||0)})),j(f.allData),y(),D(!0),s&&S("Mostrando datos de demostración. Conecta tu clave de Supabase para ver datos reales.")}catch(e){console.error(e),S("Error de conexión: "+(e.message||"desconocido")),D(!1)}finally{w(!1)}}function j(e){const s=r("fAgente"),a=s.value,l=[...new Map(e.map(t=>[t.agente_id||t.agente_nombre,t.agente_nombre])).entries()].sort((t,o)=>String(t[1]).localeCompare(String(o[1])));s.innerHTML='<option value="">Todos los agentes</option>'+l.map(([t,o])=>`<option value="${h(t)}">${h(o)}</option>`).join(""),s.value=a}function z(){let e=[...f.allData];f.source==="pending"&&(e=e.filter(i=>!i.pagado)),f.source==="paid"&&(e=e.filter(i=>i.pagado));const s=r("fDesde").value,a=r("fHasta").value;s&&(e=e.filter(i=>(i.fecha_iso||i.fecha)>=s)),a&&(e=e.filter(i=>(i.fecha_iso||i.fecha)<=a));const l=r("fAgente").value;l&&(e=e.filter(i=>(i.agente_id||i.agente_nombre)===l));const t=r("fFactura").value.trim();t&&(e=e.filter(i=>String(i.factura_id||"").toLowerCase().includes(t.toLowerCase())));const o=r("fBuscar").value.trim();return o&&(e=e.filter(i=>String(i.descripcion||"").toLowerCase().includes(o.toLowerCase())||String(i.agente_nombre||"").toLowerCase().includes(o.toLowerCase()))),e}function y(){f.filtered=z(),r("filterCount").textContent=f.filtered.length+" registros",r("countBadge").textContent=f.filtered.length+" registros",B(f.filtered),U(f.filtered),N(f.filtered),q(f.filtered),J(f.filtered),f.tab==="graficos"&&T(f.filtered)}function R(){r("fDesde").value="",r("fHasta").value="",r("fAgente").value="",r("fFactura").value="",r("fBuscar").value="",y()}function B(e){const s=e.reduce((c,d)=>c+(+d.horas||0),0),a=e.reduce((c,d)=>c+(+d.monto||0),0),l=new Set(e.map(c=>c.agente_id||c.agente_nombre)),t=new Set(e.filter(c=>(+c.horas||0)>0).map(c=>c.agente_id||c.agente_nombre)),o=new Set(e.map(c=>c.factura_id).filter(Boolean)),i=e.filter(c=>c.pagado).length,n=e.filter(c=>!c.pagado).length;r("k-horas").textContent=u(s),r("k-regs").textContent=e.length,r("k-agentes").textContent=`${t.size}/${l.size}`,r("k-activos").textContent=t.size,r("k-facturas").textContent=o.size||i,r("k-facturas-sub").textContent=f.source==="all"?`${i} pagados, ${n} pend.`:f.source==="paid"?"registros pagados":"registros pendientes",r("k-total").textContent=g(a)}function U(e){const s=r("resumenWrap");if(!e.length){s.innerHTML=v("fa-users","Sin registros para los filtros aplicados.");return}const a={};e.forEach(n=>{const c=n.agente_id||n.agente_nombre||"?";a[c]||(a[c]={nombre:n.agente_nombre||"—",horas:0,monto:0,tarifa:+n.tarifa_hora||0,dias:new Set,pagados:0,pendientes:0}),a[c].horas+=+n.horas||0,a[c].monto+=+n.monto||0,(n.fecha_iso||n.fecha)&&a[c].dias.add(n.fecha_iso||n.fecha),n.pagado?a[c].pagados++:a[c].pendientes++});const l=Object.values(a).sort((n,c)=>c.monto-n.monto),t=l.reduce((n,c)=>n+c.horas,0),o=l.reduce((n,c)=>n+c.monto,0),i=l.map(n=>`
    <tr>
      <td><div class="agent-cell"><div class="ava">${h(L(n.nombre))}</div><span class="bold">${h(n.nombre)}</span></div></td>
      <td class="c">
        ${n.pagados>0?`<span class="badge badge-green">${n.pagados} pag.</span> `:""}
        ${n.pendientes>0?`<span class="badge badge-rose">${n.pendientes} pend.</span>`:""}
      </td>
      <td class="r num">${n.dias.size}</td>
      <td class="r num">${u(n.horas)}</td>
      <td class="r num">${u(n.horas/Math.max(n.dias.size,1))}</td>
      <td class="r num">${g(n.tarifa)}</td>
      <td class="r money">${g(n.monto)}</td>
    </tr>`).join("");s.innerHTML=`
    <table class="tbl">
      <thead><tr>
        <th>Agente</th><th class="c">Estado</th><th class="r">Días</th>
        <th class="r">Horas Totales</th><th class="r">Promedio/Día</th>
        <th class="r">Tarifa/Hora</th><th class="r">Costo Total</th>
      </tr></thead>
      <tbody>${i}
        <tr class="tr-total">
          <td colspan="3" class="bold">TOTAL GENERAL</td>
          <td class="r num bold">${u(t)}</td><td></td><td></td>
          <td class="r money">${g(o)}</td>
        </tr>
      </tbody>
    </table>`}function N(e){const s=r("detalleWrap"),a=r("fBuscar").value.trim();if(!e.length){s.innerHTML=v("fa-receipt","Sin registros que coincidan.");return}const l=e.map(t=>{const o=t.pagado?'<span class="badge badge-green">Pagado</span>':'<span class="badge badge-rose">Pendiente</span>',i=t.factura_id?`<span class="badge badge-lemon">${h(t.factura_id)}</span>`:'<span class="dim">—</span>';return`<tr>
      <td class="num dim">${h(_(t.fecha_iso||t.fecha))}</td>
      <td><div class="agent-cell"><div class="ava">${h(L(t.agente_nombre))}</div>${h(t.agente_nombre||"—")}</div></td>
      <td>${o}</td>
      <td class="r num">${u(t.horas)}</td>
      <td>${M(k(t.descripcion,60),a)}</td>
      <td class="r num">${g(t.tarifa_hora)}</td>
      <td class="r money">${g(t.monto)}</td>
      <td>${i}</td>
    </tr>`}).join("");s.innerHTML=`
    <table class="tbl">
      <thead><tr>
        <th>Fecha</th><th>Agente</th><th>Estado</th><th class="r">Horas</th>
        <th>Actividad</th><th class="r">Tarifa</th><th class="r">Costo</th><th>Tipo</th>
      </tr></thead>
      <tbody>${l}</tbody>
    </table>`}function q(e){const s=r("diaDWrap");if(!e.length){s.innerHTML=v("fa-calendar","Sin registros.");return}const a={};e.forEach(t=>{const o=t.fecha_iso||t.fecha||"?";a[o]||(a[o]={fecha:o,horas:0,monto:0,regs:0,agentes:new Set}),a[o].horas+=+t.horas||0,a[o].monto+=+t.monto||0,a[o].regs++,a[o].agentes.add(t.agente_nombre)});const l=Object.values(a).sort((t,o)=>o.fecha.localeCompare(t.fecha));s.innerHTML=`
    <table class="tbl">
      <thead><tr>
        <th>Fecha</th><th class="r">Registros</th><th class="r">Agentes</th>
        <th class="r">Horas</th><th class="r">Costo</th>
      </tr></thead>
      <tbody>
        ${l.map(t=>`<tr>
          <td class="num">${h(_(t.fecha))}</td>
          <td class="r num">${t.regs}</td>
          <td class="r num">${t.agentes.size}</td>
          <td class="r num">${u(t.horas)}</td>
          <td class="r money">${g(t.monto)}</td>
        </tr>`).join("")}
        <tr class="tr-total">
          <td class="bold">TOTAL</td>
          <td class="r bold">${l.reduce((t,o)=>t+o.regs,0)}</td>
          <td></td>
          <td class="r bold">${u(l.reduce((t,o)=>t+o.horas,0))}</td>
          <td class="r money">${g(l.reduce((t,o)=>t+o.monto,0))}</td>
        </tr>
      </tbody>
    </table>`}function J(e){const s=r("agentesWrap");if(!e.length){s.innerHTML=v("fa-user-slash","Sin agentes en los filtros.");return}const a={};e.forEach(t=>{const o=t.agente_id||t.agente_nombre||"?";a[o]||(a[o]={id:t.agente_id||"—",nombre:t.agente_nombre||"—",horas:0,monto:0,tarifa:+t.tarifa_hora||0,dias:new Set,pagados:0,pend:0}),a[o].horas+=+t.horas||0,a[o].monto+=+t.monto||0,(t.fecha_iso||t.fecha)&&a[o].dias.add(t.fecha_iso||t.fecha),t.pagado?a[o].pagados++:a[o].pend++});const l=Object.values(a).sort((t,o)=>o.horas-t.horas);s.innerHTML=`
    <table class="tbl">
      <thead><tr>
        <th>Agente</th><th>ID</th><th class="r">Días</th><th class="r">Horas</th>
        <th class="r">Tarifa</th><th class="r">Costo Total</th>
        <th class="c">Pagados</th><th class="c">Pendientes</th>
      </tr></thead>
      <tbody>
        ${l.map(t=>`<tr>
          <td><div class="agent-cell"><div class="ava">${h(L(t.nombre))}</div><span class="bold">${h(t.nombre)}</span></div></td>
          <td class="dim">${h(t.id)}</td>
          <td class="r num">${t.dias.size}</td>
          <td class="r num">${u(t.horas)}</td>
          <td class="r num">${g(t.tarifa)}</td>
          <td class="r money">${g(t.monto)}</td>
          <td class="c"><span class="badge badge-green">${t.pagados}</span></td>
          <td class="c"><span class="badge badge-rose">${t.pend}</span></td>
        </tr>`).join("")}
      </tbody>
    </table>`}const $=["#c4b5fd","#7dd3fc","#86efac","#fda4af","#fde68a","#a5f3fc","#d8b4fe","#fbcfe8"];function b(e){f.charts[e]&&(f.charts[e].destroy(),delete f.charts[e])}function T(e){const s={};e.forEach(d=>{const p=d.agente_nombre||"?";s[p]||(s[p]={horas:0,monto:0}),s[p].horas+=+d.horas||0,s[p].monto+=+d.monto||0});const a=Object.keys(s),l=a.map(d=>+s[d].horas.toFixed(2)),t=a.map(d=>+s[d].monto.toFixed(2)),o={};e.forEach(d=>{const p=_(d.fecha_iso||d.fecha);o[p]||(o[p]=0),o[p]+=+d.horas||0});const i=Object.keys(o).reverse(),n=i.map(d=>+o[d].toFixed(2)),c={responsive:!0,maintainAspectRatio:!1,plugins:{legend:{display:!1}},scales:{x:{grid:{color:"rgba(148,163,184,.15)"},ticks:{color:"#6b7a99",font:{size:11,family:"Inter"}}},y:{grid:{color:"rgba(148,163,184,.15)"},ticks:{color:"#6b7a99",font:{size:11,family:"Inter"}},beginAtZero:!0}}};b("chartHoras"),f.charts.chartHoras=new Chart(r("chartHoras"),{type:"bar",data:{labels:a,datasets:[{label:"Horas",data:l,backgroundColor:$.slice(0,a.length),borderRadius:10,borderSkipped:!1}]},options:{...c,plugins:{legend:{display:!1},tooltip:{callbacks:{label:d=>`${d.parsed.y.toFixed(2)} h`}}}}}),b("chartCosto"),f.charts.chartCosto=new Chart(r("chartCosto"),{type:"bar",data:{labels:a,datasets:[{label:"Costo",data:t,backgroundColor:$.slice(0,a.length).reverse(),borderRadius:10,borderSkipped:!1}]},options:{...c,plugins:{legend:{display:!1},tooltip:{callbacks:{label:d=>`$${d.parsed.y.toFixed(2)}`}}}}}),b("chartDia"),f.charts.chartDia=new Chart(r("chartDia"),{type:"line",data:{labels:i,datasets:[{label:"Horas/día",data:n,borderColor:"#7dd3fc",backgroundColor:"rgba(125,211,252,.15)",tension:.4,fill:!0,pointBackgroundColor:"#7dd3fc",pointRadius:5}]},options:{...c,plugins:{legend:{display:!1},tooltip:{callbacks:{label:d=>`${d.parsed.y.toFixed(2)} h`}}}}}),b("chartPie"),f.charts.chartPie=new Chart(r("chartPie"),{type:"doughnut",data:{labels:a,datasets:[{data:l,backgroundColor:$.slice(0,a.length),borderWidth:2,borderColor:"rgba(255,255,255,.9)"}]},options:{responsive:!0,maintainAspectRatio:!1,cutout:"62%",plugins:{legend:{display:!0,position:"right",labels:{color:"#6b7a99",font:{family:"Inter",size:12},padding:16,usePointStyle:!0}},tooltip:{callbacks:{label:d=>`${d.label}: ${d.parsed.toFixed(2)} h`}}}}})}function W(){const e=f.filtered;if(!e.length){alert("Sin datos para exportar.");return}const s=["Fecha","Agente","ID Agente","Descripcion","Horas","Tarifa/hora","Monto","Estado","Factura"],a=e.map(n=>[n.fecha_iso||n.fecha,n.agente_nombre||"",n.agente_id||"",`"${(n.descripcion||"").replace(/"/g,'""')}"`,n.horas,n.tarifa_hora,((+n.horas||0)*(+n.tarifa_hora||0)).toFixed(2),n.pagado?"Pagado":"Pendiente",n.factura_id||""].join(",")),l=[s.join(","),...a].join(`
`),t=new Blob([l],{type:"text/csv;charset=utf-8;"}),o=URL.createObjectURL(t),i=Object.assign(document.createElement("a"),{href:o,download:`byp_portal_${C}_${new Date().toISOString().slice(0,10)}.csv`});document.body.appendChild(i),i.click(),document.body.removeChild(i),URL.revokeObjectURL(o)}function v(e,s){return`<div class="empty"><i class="fa-solid ${e}"></i>${h(s)}</div>`}document.addEventListener("DOMContentLoaded",()=>{r("campanaInput")?.addEventListener("keypress",e=>{e.key==="Enter"&&A()}),["fDesde","fHasta","fAgente","fFactura","fBuscar"].forEach(e=>r(e)?.addEventListener("input",y)),window.handleLogin=A,window.setSource=I,window.setTab=O,window.loadDashboard=x,window.clearAllFilters=R,window.exportCSV=W});
