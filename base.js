/* =====================================================================
   LANCHE CONEXÃO SABOR — base compartilhada (cardápio + painel)
   O cardápio agora mora no Firebase e é editado pelo painel.
   A planilha só é lida UMA vez, para importar o cardápio antigo.
   ===================================================================== */
const LOJA_ID = "conexaosabor";
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDEJS-Or6d5r_jW1msG9C1PUXRvMVGOKG8",
  authDomain: "meucardapiodigital-ce935.firebaseapp.com",
  projectId: "meucardapiodigital-ce935",
  storageBucket: "meucardapiodigital-ce935.firebasestorage.app",
  messagingSenderId: "659762312330",
  appId: "1:659762312330:web:d195feea3b68c573822973"
};
/* planilha antiga (somente para importar uma vez) */
const SHEET_ID = "1WRMh3rAQj7KKO_EVlaOwY7OVgSP1YMIXIqMamfIIKcI";
const ABAS = { cardapio: "Cardapio", promocoes: "Promocoes", taxas: "Taxas", config: "Config" };

const STATUS = {
  recebido:  { t: "Pedido enviado",     d: "Aguardando o lanche confirmar." },
  preparo:   { t: "Em preparo",         d: "Seu pedido já está sendo preparado." },
  pronto:    { t: "Pedido pronto",      d: "Seu pedido está pronto." },
  saiu:      { t: "Saiu para entrega",  d: "O entregador está a caminho." },
  entregue:  { t: "Entregue",           d: "Bom apetite!" },
  cancelado: { t: "Cancelado",          d: "Fale com a gente pelo WhatsApp." }
};
const ETAPAS = modo => modo === "entrega" ? ["recebido","preparo","pronto","saiu","entregue"] : ["recebido","preparo","pronto","entregue"];
const hojeISO = () => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Manaus"}).format(new Date());
const novoNumero = () => String(Math.floor(1000 + Math.random()*9000));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2,6);
const idDe = (cat, nome) => "i_" + (String(cat)+"_"+String(nome)).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").slice(0,60);

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const norm = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").trim().toLowerCase().replace(/\s+/g,"_");
const isYes = v => ["sim","s","yes","y","true","1","x","ok","verdadeiro"].includes(norm(v));
const toNum = v => { if(v==null||v==="") return NaN; if(typeof v==="number") return v; let s=String(v).replace(/[^\d,.\-]/g,""); if(s.includes(",")) s=s.replace(/\./g,"").replace(",","."); const n=parseFloat(s); return isNaN(n)?NaN:n; };
const brl = n => (+n||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl = u => /^https:\/\//i.test(String(u||"").trim()) ? String(u).trim() : "";
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch(e) { return null; } };
const lsSet = (k,v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
const soDigitos = s => String(s||"").replace(/\D/g,"");
const zapNum = n => { n = soDigitos(n); if(n.length===10||n.length===11) n = "55"+n; return /^55\d{10,11}$/.test(n) ? n : ""; };

/* emoji de reserva quando o item não tem foto */
const EMOJI = c => { const n = norm(c);
  if(n.includes("combo")) return "🍔";
  if(n.includes("promo")) return "🔥";
  if(n.includes("kik")||n.includes("hot")||n.includes("cachorro")) return "🌭";
  if(n.includes("sandu")||n.includes("hamb")||n.includes("burg")||n.startsWith("x")) return "🍔";
  if(n.includes("misto")) return "🥪";
  if(n.includes("pastel")) return "🥟";
  if(n.includes("batata")||n.includes("porc")) return "🍟";
  if(n.includes("bebida")||n.includes("refri")||n.includes("suco")) return "🥤";
  if(n.includes("doce")||n.includes("sobremesa")||n.includes("acai")) return "🍨";
  return "🍽️"; };

/* vídeo: YouTube vira "embed"; .mp4/.webm toca direto; o resto abre em nova aba */
function videoInfo(u){ u = safeUrl(u); if(!u) return null;
  const y = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i);
  if(y) return { tipo:"yt", src:`https://www.youtube-nocookie.com/embed/${y[1]}?autoplay=1&mute=1&loop=1&playlist=${y[1]}&playsinline=1&rel=0` , url:u };
  if(/\.(mp4|webm|mov)(\?|#|$)/i.test(u)) return { tipo:"mp4", src:u, url:u };
  return { tipo:"link", src:u, url:u }; }

/* ---------- cardápio padrão (usado só se nada mais estiver disponível) ---------- */
function cardapioPadrao(){
  const it = (cat,nome,preco,desc="",foto="") => ({ id:idDe(cat,nome), cat, nome, desc, preco:toNum(preco), promo:null, foto, video:"", disp:true, dest:false });
  const itens = [
    ["Promoções","3 X Salada","25,00","Promoção de X Salada"],["Promoções","3 X Salada + Refri 1 L","29,00","Promoção de X Salada com refrigerante"],
    ["Combos","Combo 1","20,00","3 Kikão + 1 Refrigerante 1 L","img/combo1.webp"],["Combos","Combo 2","24,00","4 Kikão + 1 Refrigerante 1 L","img/combo2.webp"],
    ["Combos","Combo 3","29,00","5 Kikão + 1 Refrigerante 1 L","img/combo3.webp"],["Combos","Combo 4","34,00","6 Kikão + 1 Refrigerante 1 L","img/combo4.webp"],
    ["Combos","Combo 5","46,00","3 X Salada + 1 Kikão + Batata com Calabresa + 1 Refrigerante 1 L","img/combo5.webp"],
    ["Combos","Combo 6","56,00","3 X Salada + 3 Kikão + Porção de Batata + 1 Refrigerante 1 L","img/combo6.webp"],
    ["Combos","Combo 7","65,00","2 X Salada + 2 Kikão + 2 Misto + 2 Pastéis + 1 Refrigerante 1 L","img/combo7.webp"],
    ["Kikão","Kikão simples","7,00"],["Kikão","Kikão c/ Queijo","8,00"],["Kikão","Kikão c/ Calabresa","11,00"],["Kikão","Kikão c/ Bacon","13,00"],
    ["Sanduíches","X Salada","9,00"],["Sanduíches","X Salada c/ Cebola","12,00"],["Sanduíches","X Salsicha","12,00"],
    ["Sanduíches","X Calabresa","15,00"],["Sanduíches","X Bacon","15,00"],["Sanduíches","X Tudo","20,00"],
    ["Mistos","Misto simples","6,00"],["Mistos","Misto c/ Ovo","7,00"],["Mistos","Misto c/ Calabresa","8,00"],["Mistos","Misto c/ Salsicha","8,00"],["Mistos","Misto duplo","8,00"],
    ["Pastel","Pastel Mistão","10,00"],["Pastel","Pastel Frango c/ Catupiry","10,00"],["Pastel","Pastel de Pizza","12,00"],["Pastel","Pastel Banana Mix","12,00"],
    ["Porção de Batata","Batata P (pequena)","10,00"],["Porção de Batata","Batata M (média)","15,00"],["Porção de Batata","Batata G (grande)","20,00"],["Porção de Batata","Batata c/ Calabresa","25,00"],
    ["Bebidas","Regente 1 L","6,00"],["Bebidas","Magistral 1 L","6,00"],["Bebidas","Baré Lata","5,00"],["Bebidas","Fanta Lata","6,00"],["Bebidas","Coca-Cola Lata","6,00"],["Bebidas","Fanta 1 L","11,00"],["Bebidas","Coca-Cola 1 L","12,00"]
  ].map(a=>it(...a));
  itens.filter(i=>i.cat==="Promoções").forEach(i=>i.dest=true);
  return { versao:2, loja:{ nome:"Lanche Conexão Sabor", slogan:"Qualidade, sabor e muito mais pra você!", whatsapp:"5592986010611", whatsapp2:"5592992304594",
      endereco:"Rua São Pedro, nº 44 – Jorge Teixeira IV", horario:"", aviso:"", taxa_minima:0, natal:true, tempo_preparo:25, tempo_entrega:20 },
    categorias:[...new Set(itens.map(i=>i.cat))], itens,
    bairros:[{nome:"Jorge Teixeira IV",taxa:5},{nome:"Jorge Teixeira III",taxa:5},{nome:"João Paulo II",taxa:5},{nome:"Val Paraíso",taxa:5}] };
}

/* ---------- importação da planilha antiga ---------- */
function parseCSV(text){
  const rows=[]; let row=[],f="",q=false;
  for(let i=0;i<text.length;i++){ const c=text[i];
    if(q){ if(c=='"'){ if(text[i+1]=='"'){f+='"';i++;} else q=false; } else f+=c; }
    else if(c=='"') q=true; else if(c==','){row.push(f);f="";}
    else if(c=='\n'||c=='\r'){ if(c=='\r'&&text[i+1]=='\n') i++; row.push(f); rows.push(row); row=[]; f=""; }
    else f+=c; }
  if(f!==""||row.length){row.push(f);rows.push(row);}
  if(!rows.length) return [];
  const head=rows[0].map(norm);
  return rows.slice(1).filter(r=>r.some(x=>String(x).trim()!=="")).map(r=>Object.fromEntries(head.map((h,i)=>[h,(r[i]??"").trim()])));
}
async function abaPlanilha(name){
  const url=`https://docs.google.com/spreadsheets/d/${encodeURIComponent(SHEET_ID)}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(name)}&t=${Date.now()}`;
  const r=await fetch(url,{cache:"no-store"}); if(!r.ok) throw new Error("HTTP "+r.status);
  const t=await r.text(); if(/^\s*</.test(t)) throw new Error("Planilha não compartilhada"); return parseCSV(t);
}
const pick=(o,...k)=>{ for(const x of k){ if(o[x]!=null&&o[x]!=="") return o[x]; } return ""; };
const FOTO_ANTIGA = f => { f=String(f||"").trim(); const m=f.match(/^combo(\d)$/i); return m?`img/combo${m[1]}.webp`:safeUrl(f); };
async function importarPlanilha(off={}){
  const [cfg,menu,promo,tax]=await Promise.all([abaPlanilha(ABAS.config).catch(()=>[]),abaPlanilha(ABAS.cardapio),
    abaPlanilha(ABAS.promocoes).catch(()=>[]),abaPlanilha(ABAS.taxas).catch(()=>[])]);
  const c={}; cfg.forEach(r=>{ const k=norm(pick(r,"campo","chave")); if(k) c[k]=pick(r,"valor"); });
  const pad=cardapioPadrao();
  const itens=[
    ...promo.filter(r=>pick(r,"titulo","nome")).map(r=>{ const n=pick(r,"titulo","nome");
      return { id:idDe("Promoções",n), cat:"Promoções", nome:n, desc:pick(r,"descricao"), preco:toNum(pick(r,"preco","valor")), promo:null, foto:"", video:"",
        disp:isYes(pick(r,"ativa","ativo")||"SIM")&&!off["promo:"+n], dest:true }; }),
    ...menu.filter(r=>pick(r,"item","nome","produto")).map(r=>{ const cat=pick(r,"categoria")||"Outros", n=pick(r,"item","nome","produto"), pp=toNum(pick(r,"preco_promo","preco_promocional"));
      return { id:idDe(cat,n), cat, nome:n, desc:pick(r,"descricao"), preco:toNum(pick(r,"preco","valor")), promo:isNaN(pp)?null:pp,
        foto:FOTO_ANTIGA(pick(r,"foto","foto_url","imagem")) || (/^Combo \d$/.test(n)?`img/combo${n.slice(-1)}.webp`:""), video:"",
        disp:isYes(pick(r,"disponivel")||"SIM")&&!off[cat+"|"+n], dest:false }; })
  ].map(i=>({...i, preco:isNaN(i.preco)?0:i.preco}));
  if(!itens.length) throw new Error("Planilha vazia");
  const bairros=tax.map(r=>({nome:pick(r,"bairro"),taxa:toNum(pick(r,"taxa","valor"))})).filter(b=>b.nome).map(b=>({...b,taxa:isNaN(b.taxa)?0:b.taxa}));
  const tm=toNum(c.taxa_minima);
  return { versao:2, loja:{ ...pad.loja, nome:c.nome||pad.loja.nome, slogan:c.slogan||pad.loja.slogan,
      whatsapp:c.whatsapp||pad.loja.whatsapp, whatsapp2:c.whatsapp2||c.whatsapp_2||pad.loja.whatsapp2, endereco:c.endereco||pad.loja.endereco,
      horario:c.horario||"", aviso:c.aviso||"", taxa_minima:isNaN(tm)?0:tm, natal:c.tema_natal?isYes(c.tema_natal):pad.loja.natal },
    categorias:[...new Set(itens.map(i=>i.cat))], itens, bairros:bairros.length?bairros:pad.bairros };
}

/* ---------- banco de dados ---------- */
const DEMO = /[?&]demo\b/.test(location.search);
const DB = (() => {
  if (!DEMO && window.firebase) {
    firebase.initializeApp(FIREBASE_CONFIG);
    const fs = firebase.firestore();
    const loja = fs.collection("lojas").doc(LOJA_ID), cfg = loja.collection("config"), ped = loja.collection("pedidos");
    const fotos = {};
    const temAuth = () => typeof firebase.auth === "function";
    return {
      modo: "online",
      ouvirCatalogo(cb, erro){ return cfg.doc("cardapio").onSnapshot(s => cb(s.exists ? s.data() : (s.metadata.fromCache ? undefined : null)), erro || (() => cb(undefined))); },
      salvarCatalogo(c){ return cfg.doc("cardapio").set({ ...c, atualizado: Date.now() }); },
      async lerOff(){ try { const s = await cfg.doc("disponibilidade").get(); return (s.exists && s.data().off) || {}; } catch(e){ return {}; } },
      foto(id){ if(!fotos[id]) fotos[id] = cfg.doc("foto_"+id).get().then(s => s.exists ? s.data().data : "").catch(() => ""); return fotos[id]; },
      salvarFoto(id, data){ fotos[id] = Promise.resolve(data); return cfg.doc("foto_"+id).set({ data, criado: Date.now() }); },
      apagarFoto(id){ delete fotos[id]; return cfg.doc("foto_"+id).delete().catch(() => {}); },
      ouvirAberto(cb){ return cfg.doc("disponibilidade").onSnapshot(s => cb(s.exists ? s.data().aberto : undefined), () => cb(undefined)); },
      salvarAberto(aberto){ return cfg.doc("disponibilidade").set({ aberto }, { merge: true }); },
      idPedido(){ return ped.doc().id; },
      criarPedido(id, p){ return ped.doc(id).set({ ...p, id }); },
      ouvirPedido(id, cb){ return ped.doc(id).onSnapshot(s => cb(s.exists ? s.data() : null), () => cb(undefined)); },
      status(id, st){ return ped.doc(id).update({ status: st, ["hist." + st]: Date.now() }); },
      ouvirPedidosHoje(cb, erro){ return ped.where("dia", "==", hojeISO()).onSnapshot(q => cb(q.docs.map(d => d.data())), erro || (() => {})); },
      async entrar(email, senha, manter){ const A = firebase.auth();
        await A.setPersistence(manter===false ? firebase.auth.Auth.Persistence.SESSION : firebase.auth.Auth.Persistence.LOCAL);
        const r = await A.signInWithEmailAndPassword(email, senha);
        try { if(window.PasswordCredential && manter!==false) navigator.credentials.store(new PasswordCredential({ id: email, password: senha })); } catch(e){}
        return r; },
      /* confere se a conta conectada é mesmo a desta loja (grava sem mudar nada) */
      async verificarDono(){ const ref = cfg.doc("disponibilidade"), s = await ref.get(), d = s.exists ? s.data() : {};
        await ref.set(typeof d.aberto === "boolean" ? { aberto: d.aberto } : { atualizado: d.atualizado || Date.now() }, { merge: true }); },
      email(){ const u = temAuth() && firebase.auth().currentUser; return u ? u.email : ""; },
      sair(){ return temAuth() ? firebase.auth().signOut() : Promise.resolve(); },
      logado(cb){ if(!temAuth()){ cb(false); return () => {}; } return firebase.auth().onAuthStateChanged(u => cb(!!u, u && u.email)); }
    };
  }
  if (!DEMO) { /* Firebase não carregou (sem internet): não finge que salvou */
    const falha = async () => { throw new Error("offline"); };
    return { modo:"offline", ouvirCatalogo(cb){ cb(undefined); return ()=>{}; }, salvarCatalogo:falha, lerOff:async()=>({}), foto:async()=>"", salvarFoto:falha, apagarFoto:falha,
      ouvirAberto(cb){ cb(undefined); return ()=>{}; }, salvarAberto:falha, idPedido:()=>"l"+novoId(), criarPedido:falha, ouvirPedido(id,cb){ cb(undefined); return ()=>{}; },
      status:falha, ouvirPedidosHoje(cb,e){ e && e(new Error("offline")); return ()=>{}; }, entrar:falha, verificarDono:falha, email:()=>"", sair:async()=>{}, logado(cb){ cb(false); return ()=>{}; } };
  }
  /* ---------- MODO DEMONSTRAÇÃO (?demo=1): tudo fica neste navegador ---------- */
  const K = "demo_" + LOJA_ID + "_", ls = localStorage;
  const ler = (k, d) => { try { const v = JSON.parse(ls.getItem(K + k)); return v ?? d; } catch(e) { return d; } };
  const subs = new Set(), avisa = () => subs.forEach(f => f());
  let bc = null; try { bc = new BroadcastChannel(K); bc.onmessage = avisa; } catch(e) {}
  addEventListener("storage", e => { if (String(e.key).startsWith(K)) avisa(); });
  const grava = (k, v) => { ls.setItem(K + k, JSON.stringify(v)); bc && bc.postMessage(1); avisa(); };
  const sub = f => { subs.add(f); f(); return () => subs.delete(f); };
  return {
    modo: "demo",
    ouvirCatalogo(cb){ return sub(() => cb(ler("cardapio", null))); },
    async salvarCatalogo(c){ grava("cardapio", { ...c, atualizado: Date.now() }); },
    async lerOff(){ return {}; },
    async foto(id){ return ler("foto_" + id, ""); },
    async salvarFoto(id, d){ grava("foto_" + id, d); },
    async apagarFoto(id){ ls.removeItem(K + "foto_" + id); },
    ouvirAberto(cb){ return sub(() => cb(ler("aberto", undefined))); },
    async salvarAberto(a){ grava("aberto", a); },
    idPedido(){ return "d" + novoId(); },
    async criarPedido(id, p){ grava("ped_" + id, { ...p, id }); },
    ouvirPedido(id, cb){ return sub(() => cb(ler("ped_" + id, null))); },
    ouvirPedidosHoje(cb){ return sub(() => cb(Object.keys(ls).filter(k => k.startsWith(K + "ped_")).map(k => ler(k.slice(K.length), null)).filter(p => p && p.dia === hojeISO()))); },
    async status(id, st){ const p = ler("ped_" + id, null); if(p) grava("ped_" + id, { ...p, status: st, hist: { ...p.hist, [st]: Date.now() } }); },
    async entrar(email, senha){ if (senha !== "1234") throw new Error("Senha incorreta"); grava("login", email || "demo"); },
    async sair(){ ls.removeItem(K + "login"); },
    async verificarDono(){}, email(){ return ler("login", ""); },
    logado(cb){ return sub(() => cb(!!ler("login", ""), ler("login", ""))); }
  };
})();
const ERRO = e => { const c = e && (e.code || e.message || ""); return /permission/i.test(c) ? `A conta conectada${DB.email() ? " (" + DB.email() + ")" : ""} não tem permissão nesta loja. Toque em Sair e entre com o e-mail do Lanche Conexão Sabor.` :
  /offline|unavailable|network/i.test(c) ? "Sem internet agora. Confira a conexão e tente de novo." : "Não foi possível salvar. Tente de novo."; };
