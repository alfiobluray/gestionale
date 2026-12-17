{
const KL='tf_gestionale_v2';
const COLS=['clienti','catalogo','eventi','staff','movimenti','preventivi','todo'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=iso(new Date());
const pd=s=>{const [y,m,d]=(s||'').split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const add=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const eur=v=>(Number(v)||0).toLocaleString('it-IT',{style:'currency',currency:'EUR'});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fd=s=>s?pd(s).toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric'}):'';
const $=id=>document.getElementById(id);

let D={clienti:[],catalogo:[],eventi:[],staff:[],movimenti:[],preventivi:[],todo:[],backup:[],imp:{nome:'Trinacria Fotografia',acconto:30,logo:''}};
try{const s=JSON.parse(localStorage.getItem(KL));if(s)D={...D,...s,backup:[],imp:{...D.imp,...(s.imp||{})}}}catch(x){}
const cache=()=>{try{const{backup,...R}=D;localStorage.setItem(KL,JSON.stringify(R))}catch(x){}};

/* ---------- archivio online (Supabase) ---------- */
let DB=null,ME=null,ST='locale';
const SB=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const STL={online:'Archivio online attivo',locale:'Solo su questo dispositivo',sync:'Sincronizzo…',err:'Errore di sincronizzazione'};
const setST=s=>{ST=s;for(const id of ['st','st2']){const el=$(id);if(el){el.textContent=STL[s];el.dataset.s=s}}};
async function run(fn){if(!DB){toast('Archivio online non attivo: la modifica resta solo su questo dispositivo');return}
  try{setST('sync');await fn();setST('online')}catch(e){console.error(e);setST('err');
    toast('Non sono riuscito a salvare online: ricarica la pagina e controlla')}}
const rec=(c,o)=>({user_id:ME,coll:c,id:String(o.id),data:o,updated_at:new Date().toISOString()});
const up=async rows=>{const {error}=await SB.from('records').upsert(rows,{onConflict:'user_id,coll,id'});if(error)throw error};
async function put(c,o){const i=D[c].findIndex(x=>x.id===o.id);if(i<0)D[c].push(o);else D[c][i]=o;cache();await run(()=>up([rec(c,o)]))}
async function del(c,id){D[c]=D[c].filter(x=>x.id!==id);cache();await run(async()=>{const {error}=await SB.from('records').delete().eq('coll',c).eq('id',String(id));if(error)throw error})}
async function saveImp(){cache();await run(()=>up([rec('impostazioni',{...D.imp,id:'main'})]))}
async function fetchAll(){let all=[],from=0;for(;;){const {data,error}=await SB.from('records').select('coll,id,data').neq('coll','backupdati').order('coll').order('id').range(from,from+999);if(error)throw error;all=all.concat(data);if(data.length<1000)break;from+=1000}return all}
async function load(){
  try{
    const {data:{session}}=await SB.auth.getSession();
    if(!session){DB=null;ME=null;setST('locale');return false}
    ME=session.user.id;DB=true;setST('sync');
    const rows=await fetchAll();
    if(rows.length){
      for(const c of COLS)D[c]=rows.filter(r=>r.coll===c).map(r=>r.data);
      D.backup=rows.filter(r=>r.coll==='backup').map(r=>r.data);
      const im=rows.find(r=>r.coll==='impostazioni'&&r.id==='main');if(im){const {id,...rest}=im.data;D.imp={...D.imp,...rest}}
      cache();
    }else{
      const loc=COLS.flatMap(c=>D[c].filter(x=>!String(x.id).startsWith('demo_')).map(x=>[c,x]));
      if(loc.length){for(let i=0;i<loc.length;i+=200)await up(loc.slice(i,i+200).map(([c,x])=>rec(c,x)));await up([rec('impostazioni',{...D.imp,id:'main'})]);toast('Dati spostati nell’archivio online')}
    }
    setST('online');render();return true
  }catch(e){console.error(e);DB=null;setST(navigator.onLine?'err':'locale');return false}
}
async function dlsave(name,data){const b=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000)}

const toast=t=>{const el=$('toast');if(!el)return;el.textContent=t;el.classList.add('on');setTimeout(()=>el.classList.remove('on'),2200)};
const nm=(c,id,f='nome')=>esc((D[c].find(x=>x.id===id)||{})[f]||'');
const pagato=eid=>D.movimenti.filter(m=>m.evento===eid&&m.tipo==='Entrata').reduce((a,m)=>a+ +m.importo,0);
const totQ=q=>calcQ(q).tot;

/* ---------- dati di esempio ---------- */
async function loadDemo(){
  const P=(c,o)=>put(c,{...o,id:'demo_'+o.id});
  const cl=[{id:'c1',nome:'Giulia Russo',tel:'333 111 2233',email:'giulia@esempio.it',tipo:'Privato',note:'Matrimonio'},{id:'c2',nome:'Pasticceria Esempio',tel:'095 000 000',email:'',tipo:'Azienda',note:''},{id:'c3',nome:'Marco Leonardi',tel:'347 555 8899',email:'',tipo:'Privato',note:''}];
  const ca=[{id:'p1',nome:'Matrimonio Foto+Video',cat:'Matrimonio',prezzo:3200,durata:'10 h',desc:'Due operatori, album e video highlights'},{id:'p2',nome:'Diciottesimo',cat:'Feste',prezzo:650,durata:'4 h',desc:'Serata + 100 scatti editati'},{id:'p3',nome:'Shooting prodotto',cat:'Aziende',prezzo:350,durata:'mezza giornata',desc:'20 foto still life'}];
  const st=[{id:'s1',nome:'Fotografo titolare',ruolo:'Fotografo',tariffa:0,tel:''},{id:'s2',nome:'Operatore video',ruolo:'Videomaker',tariffa:150,tel:''}];
  const ev=[{id:'e1',titolo:'Matrimonio Russo',cliente:'demo_c1',data:add(40),ora:'11:00',location:'Villa',pacchetto:'demo_p1',prezzo:3200,staff:'demo_s1',stato:'Confermato'},{id:'e2',titolo:'18 anni Sofia',cliente:'demo_c3',data:add(12),ora:'20:30',location:'Sala eventi',pacchetto:'demo_p2',prezzo:650,staff:'demo_s2',stato:'Confermato'},{id:'e3',titolo:'Shooting dolci Natale',cliente:'demo_c2',data:add(3),ora:'09:00',location:'Laboratorio',pacchetto:'demo_p3',prezzo:350,staff:'demo_s1',stato:'Da confermare'},{id:'e4',titolo:'Battesimo Leonardi',cliente:'demo_c3',data:add(-20),ora:'10:30',location:'Chiesa',pacchetto:'demo_p2',prezzo:500,staff:'demo_s1',stato:'Completato'}];
  const cats=['Attrezzatura','Stampa e album','Collaboratori','Software','Carburante','Pubblicità'];const mv=[];
  for(let i=11;i>=0;i--){const d=new Date();d.setDate(10);d.setMonth(d.getMonth()-i);const b=iso(d).slice(0,8);
    mv.push({id:'m'+i+'a',data:b+'05',tipo:'Entrata',importo:1200+((i*537)%1900),cat:'Servizi',desc:'Servizi del mese',evento:'',metodo:'Bonifico'});
    mv.push({id:'m'+i+'b',data:b+'08',tipo:'Uscita',importo:300,cat:'Affitto studio',desc:'Affitto',evento:'',metodo:'Bonifico'});
    mv.push({id:'m'+i+'c',data:b+'15',tipo:'Uscita',importo:120+((i*211)%600),cat:cats[i%6],desc:cats[i%6],evento:'',metodo:'Carta'})}
  mv.push({id:'mx1',data:add(-30),tipo:'Entrata',importo:1000,cat:'Acconto',desc:'Acconto matrimonio',evento:'demo_e1',metodo:'Bonifico'},{id:'mx2',data:add(-5),tipo:'Entrata',importo:200,cat:'Acconto',desc:'Acconto 18 anni',evento:'demo_e2',metodo:'Contanti'},{id:'mx3',data:add(-20),tipo:'Entrata',importo:300,cat:'Saldo',desc:'Battesimo',evento:'demo_e4',metodo:'Contanti'});
  const q=[{id:'q1',cliente:'demo_c2',data:add(-2),scadenza:add(28),stato:'Inviato',righe:[{d:'Shooting prodotto',q:2,p:350}],sconto:50,note:''}];
  const t=[{id:'t1',testo:'Consegnare galleria battesimo',data:add(2),fatto:false}];
  for(const [c,L] of [['clienti',cl],['catalogo',ca],['staff',st],['eventi',ev],['movimenti',mv],['preventivi',q],['todo',t]])for(const o of L)await P(c,o);
  render();toast('Dati di esempio caricati');
}
async function rmDemo(){for(const c of COLS)for(const o of D[c].filter(x=>String(x.id).startsWith('demo_')))await del(c,o.id);render();toast('Dati di esempio rimossi')}
const hasDemo=()=>COLS.some(c=>D[c].some(x=>String(x.id).startsWith('demo_')));
const isEmpty=()=>COLS.every(c=>!D[c].length);

/* ---------- moduli ---------- */
const opt=(c,f='nome')=>()=>[['','—'],...(c==='clienti'?[...D[c]].sort((a,b)=>String(a[f]).localeCompare(String(b[f]))):D[c]).map(x=>[x.id,x[f]])];
const S={
 clienti:{t:'Cliente',f:[['nome','Nome e cognome / ragione sociale','text',1],['tipo','Tipo','sel',0,['Privato','Azienda']],['tel','Telefono','tel'],['email','Email','email'],['piva','P.IVA / C.F.','text'],['indirizzo','Indirizzo','text'],['colore','Colore nel calendario','sel',0,()=>COLORI],['note','Note','area']]},
 catalogo:{t:'Pacchetto',f:[['nome','Nome pacchetto','text',1],['cat','Categoria','sel',0,['Pacchetti foto','Video','Extra e stampe','Matrimonio','Feste','Battesimo/Comunione','Aziende','Ritratti','Extra']],['prezzo','Prezzo (€)','num'],['durata','Durata','text'],['desc','Cosa include','area']]},
 staff:{t:'Collaboratore',f:[['nome','Nome','text',1],['ruolo','Ruolo','sel',0,['Admin','Fotografo','Videomaker','Assistente','Drone','Editor']],['tariffa','Compenso a evento (€)','num'],['tel','Telefono','tel'],['email','Email','email']]},
 eventi:{t:'Evento / servizio',f:[['titolo','Titolo','text',1],['cliente','Cliente','sel',0,opt('clienti')],['data','Data','date',1],['ora','Ora inizio','time'],['oraFine','Ora fine','time'],['location','Location','text'],['pacchetto','Pacchetto','sel',0,opt('catalogo')],['prezzo','Prezzo concordato (€)','num'],['staff','Staff','sel',0,opt('staff')],['stato','Stato','sel',0,['Da confermare','Confermato','Completato','Consegnato','Annullato']],['colore','Colore nel calendario','sel',0,()=>COLORIEV],['consegna','Data consegna lavoro','date'],['galleria','Link della galleria online','text'],['codGal','Codice di accesso alla galleria','text'],['scadGal','La galleria resta online fino al','date'],['servizi','Servizi previsti (uno per riga)','area'],['note','Note','area']]},
 movimenti:{t:'Movimento',f:[['tipo','Tipo','sel',0,['Entrata','Uscita']],['data','Data','date',1],['importo','Importo (€)','num',1],['cat','Categoria','sel',0,['Acconto','Saldo','Servizi','Fotografia','Pc -Sky','TRADING','Business','Stampa e album','Attrezzatura','Affitto studio','Collaboratori','Software','Carburante','Pubblicità','Tasse','Altro']],['metodo','Metodo','sel',0,['Bonifico','Contanti','Carta','PayPal','Satispay','Non indicato']],['evento','Collegato a evento','sel',0,opt('eventi','titolo')],['desc','Descrizione','area']]},
 todo:{t:'Attività',f:[['testo','Attività','text',1],['data','Scadenza','date']]},
 preventivi:{t:'Preventivo',f:[['cliente','Cliente','sel',1,opt('clienti')],['stato','Stato','sel',0,['Bozza','Inviato','Accettato','Rifiutato']],['data','Data','date'],['scadenza','Valido fino al','date'],['sconto','Sconto (€)','num'],['note','Note','area']]}
};
const riga=r=>`<div class="riga"><input placeholder="Descrizione" value="${esc(r.d)}" data-r="d"><input type="number" value="${esc(r.q)}" data-r="q" aria-label="Quantità"><input type="number" step="0.01" value="${esc(r.p)}" data-r="p" aria-label="Prezzo"><button type="button" class="btn" data-del aria-label="Rimuovi">×</button></div>`;
let cur=null;const dlg=$('dlg');
function infoBlock(c,it){
  if(c==='eventi'&&it.id){const pg=pagato(it.id),pr=+it.prezzo||0,pc=pr?Math.min(100,pg/pr*100):0;const L=D.movimenti.filter(m=>m.evento===it.id&&m.tipo==='Entrata');
    return `<div class="info w" id="incb">${incHTML(it.id)}</div>`}
  if(c==='clienti'&&it.id)return `<div class="info w" id="clib">${cliHTML(it.id)}</div>`;
  return '';
}
function edit(c,id,preset){if(c==='preventivi'){openPrev(id);return}
  const sc=S[c];const it=id?D[c].find(x=>x.id===id):{...(c==='eventi'&&D.staff.some(s=>s.id==='staff_admin')?{staff:'staff_admin'}:{}),...(preset||{})};cur={c,id};
  $('dt').textContent=(id?'Modifica ':'Nuovo ')+sc.t.toLowerCase();
  let h=infoBlock(c,it)+sc.f.map(([k,l,ty,req,o])=>{const v=esc(it[k]??(k==='data'||k==='scadenza'&&false?today:''));const r=req?' required':'';
    if(ty==='sel'){const ops=typeof o==='function'?o():o.map(x=>[x,x]);if(it[k]&&!ops.some(([a])=>String(a)===String(it[k])))ops.push([it[k],it[k]]);return `<label>${l}<select name="${k}"${r}>${ops.map(([a,b])=>`<option value="${esc(a)}"${String(it[k]??'')===String(a)?' selected':''}>${esc(b)}</option>`).join('')}</select></label>`}
    if(ty==='area')return `<label class="w">${l}<textarea name="${k}" rows="3">${v}</textarea></label>`;
    return `<label>${l}<input name="${k}" type="${ty==='num'?'number':ty}" step="0.01" value="${v}"${r}></label>`}).join('');
  if(c==='preventivi'){const rr=it.righe||[{d:'',q:1,p:0}];h+=`<div class="w"><b>Voci</b> <select id="addp" class="btn" style="margin-left:8px"><option value="">+ dal catalogo</option>${D.catalogo.map(p=>`<option value="${esc(p.id)}">${esc(p.nome)} · ${eur(p.prezzo)}</option>`).join('')}</select><div id="rr" style="margin-top:8px">${rr.map(riga).join('')}</div><button type="button" class="btn" id="addr">+ voce libera</button></div>`}
  $('dbody').innerHTML=h;$('ddel').style.visibility=id?'visible':'hidden';$('ddel').textContent='Elimina';delete $('ddel').dataset.ok;$('ddel').style.color='';
  const ex=$('dextra');ex.innerHTML='';
  if(c==='preventivi'&&id)ex.innerHTML='<button type="button" class="btn" id="toev">Crea evento</button>';
  if(c==='eventi'&&id)ex.innerHTML='';
  if(c==='eventi'){const sp=dlg.querySelector('[name=pacchetto]'),pr=dlg.querySelector('[name=prezzo]');sp.onchange=()=>{const p=D.catalogo.find(x=>x.id===sp.value);if(p&&!+pr.value)pr.value=p.prezzo}}
  if(c==='eventi'){qcInit();teamInit(id)}
  dlg.showModal();
}
dlg.addEventListener('click',async e=>{const t=e.target;
  if(t.id==='dx')dlg.close();
  if(t.id==='addr')$('rr').insertAdjacentHTML('beforeend',riga({d:'',q:1,p:0}));
  if(t.matches('[data-del]'))t.parentElement.remove();
  if(t.id==='ddel'){if(!t.dataset.ok){t.dataset.ok=1;t.textContent='Tocca per confermare';t.style.color='var(--ne)';return}const {c,id}=cur;dlg.close();
  if(c==='eventi'){const tit=(D.eventi.find(x=>x.id===id)||{}).titolo||'';const L=D.movimenti.filter(m=>m.evento===id);
    for(const m of L)await put('movimenti',{...m,evento:'',desc:(m.desc||tit)+(tit?' (evento eliminato)':'')});
    if(L.length)setTimeout(()=>toast(L.length+' movimenti restano in Cassa, ora scollegati'),1200)}await del(c,id);render();toast('Eliminato')}
  if(t.id==='toev'){const q=D.preventivi.find(x=>x.id===cur.id);dlg.close();edit('eventi',null,{titolo:'Servizio '+((D.clienti.find(c=>c.id===q.cliente)||{}).nome||''),cliente:q.cliente,prezzo:totQ(q),stato:'Confermato',data:today})}
  if(t.id==='pay'){const b=$('incb');if(b)b.scrollIntoView({behavior:'smooth',block:'center'})}
});
dlg.addEventListener('change',e=>{if(e.target.id==='addp'&&e.target.value){const p=D.catalogo.find(x=>x.id===e.target.value);$('rr').insertAdjacentHTML('beforeend',riga({d:p.nome,q:1,p:p.prezzo}));e.target.value=''}});
$('frm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),o={};
  S[cur.c].f.forEach(([k,,ty])=>{let v=f.get(k);if(ty==='num')v=+v||0;o[k]=v});
  if(cur.c==='preventivi')o.righe=[...dlg.querySelectorAll('.riga')].map(r=>({d:r.querySelector('[data-r=d]').value,q:+r.querySelector('[data-r=q]').value||0,p:+r.querySelector('[data-r=p]').value||0})).filter(r=>r.d);
  const old=cur.id?D[cur.c].find(x=>x.id===cur.id):{id:uid(),...(cur.c==='todo'?{fatto:false}:{})};
  if(cur.c==='movimenti'&&!cur.id&&o.tipo==='Entrata'&&o.evento&&D.eventi.some(x=>x.id===o.evento)){
    const eid=o.evento;dlg.close();edit('eventi',eid);
    setTimeout(()=>{const b=$('incb');if(b)b.scrollIntoView({block:'center'});
      const i=$('inc_imp');if(i&&o.importo)i.value=o.importo;
      const d2=$('inc_data');if(d2&&o.data)d2.value=o.data;
      const me=$('inc_met');if(me&&o.metodo)me.value=o.metodo},250);
    toast('Gli incassi di un lavoro si registrano qui dentro: ho riportato l\u2019importo');return}
  const c=cur.c;dlg.close();await put(c,{...old,...o});if(c==='clienti'&&PV&&location.hash==='#preventivo'&&!cur.id)PV.cliente=old.id;render();toast('Salvato')});

/* ---------- viste ---------- */
const M=$('main');
const IC={dashboard:'M4 13h6V4H4zM14 20h6V11h-6zM14 9h6V4h-6zM4 20h6v-5H4z',calendario:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',eventi:'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z',preventivi:'M6 3h9l4 4v14H6zM9 12h7M9 16h7',todo:'M5 12l4 4 10-10',clienti:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',catalogo:'M4 5h16v4H4zM4 11h16v4H4zM4 17h16v3H4z',staff:'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 100-6M21 20c0-2-1.5-4-4-4.6',cassa:'M3 6h18v12H3zM3 10h18M7 15h3',report:'M4 20V10M10 20V4M16 20v-7M22 20H2',impostazioni:'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6'};
const NAV=[['Panoramica',[['dashboard','Cruscotto'],['calendario','Calendario']]],['Lavori',[['eventi','Eventi'],['preventivi','Preventivi'],['todo','To-do']]],['Anagrafiche',[['clienti','Clienti'],['catalogo','Catalogo'],['staff','Staff']]],['Denaro e studio',[['cassa','Cassa'],['report','Report'],['impostazioni','Impostazioni']]]];
const logoOk=()=>/^(\/_blob\/|data:image\/)/.test(D.imp.logo||'');
function chrome(){
  const mark=logoOk()?`<img src="${esc(D.imp.logo)}" alt="Logo">`:`<div class="lg"><svg width="26" height="26" viewBox="0 0 32 32"><circle cx="16" cy="16" r="10" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="16" cy="16" r="3.4" fill="#fff"/></svg></div>`;
  const b=`${mark}<div><b>${esc(D.imp.nome||'Il tuo studio')}</b><small>Gestionale</small></div>`;
  $('brand2').innerHTML=b;
  $('nav').innerHTML=`<div class="brand">${b}</div>`+NAV.map(([h,L])=>`<h4>${h}</h4>`+L.map(([k,l])=>`<a href="#${k}"><svg viewBox="0 0 24 24"><path d="${IC[k]}"/></svg>${l}</a>`).join('')).join('')+'<div class="st" id="st"></div><div class="ver">versione '+VER+'</div>';
  setST(ST);
}
const head=(t,p,b)=>`<div class="top"><div><h1>${t}</h1><p>${p}</p></div>${b||''}</div>`;
const tag=s=>`<span class="tag ${{Confermato:'ok',Completato:'ok',Consegnato:'ok',Accettato:'ok','Da confermare':'wa',Inviato:'wa',Bozza:'',Annullato:'ac',Rifiutato:'ac'}[s]||''}">${esc(s)}</span>`;
let calM=new Date();calM.setDate(1);let filt={q:'',cat:'',mese:today.slice(0,7)};

function monthly(){const out=[];for(let i=11;i>=0;i--){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);const k=iso(d).slice(0,7);const ms=D.movimenti.filter(m=>m.data.startsWith(k));
  const e=ms.filter(m=>m.tipo==='Entrata').reduce((a,m)=>a+ +m.importo,0),u=ms.filter(m=>m.tipo==='Uscita').reduce((a,m)=>a+ +m.importo,0);
  out.push({lab:d.toLocaleDateString('it-IT',{month:'short'}),k,e,u,s:e-u})}return out}
const sumM=(k,t)=>D.movimenti.filter(m=>m.data.startsWith(k)&&m.tipo===t).reduce((a,m)=>a+ +m.importo,0);

const V={
dashboard(){
  if(isEmpty())return `<div class="card welcome"><h2>Benvenuto nel tuo gestionale</h2><p>Qui tieni calendario, clienti, preventivi e cassa dello studio. Parti caricando dei dati di esempio per vedere come funziona, oppure inserisci subito il tuo primo cliente.</p><button class="btn p" data-demo>Carica dati di esempio</button> <button class="btn" data-new="clienti">+ Primo cliente</button> <button class="btn" onclick="location.hash='impostazioni'">Imposta logo e dati</button></div>`;
  const mm=today.slice(0,7),en=sumM(mm,'Entrata'),us=sumM(mm,'Uscita'),yy=today.slice(0,4);
  const per=getPer(),dal=add(-365);
  const inPer=m=>{const d=String(m.data||'');return per==='tutto'?true:per==='mese'?d.startsWith(mm):per==='anno'?d.startsWith(yy):(d>=dal&&d<=today)};
  const somma=t=>r2(D.movimenti.filter(m=>m.tipo===t&&inPer(m)).reduce((a,m)=>a+(+m.importo||0),0));
  const lordo=somma('Entrata'),speseY=somma('Uscita'),nettoP=r2(lordo-speseY);
  const base=getBase();
  const evP=D.eventi.filter(e=>e.stato!=='Annullato'&&inPer(e));
  const lordoE=r2(evP.reduce((a,e)=>a+(+e.prezzo||0),0));
  const costiE=r2(evP.reduce((a,e)=>a+compEv(e.id),0));
  const incE=r2(evP.reduce((a,e)=>a+pagato(e.id),0));
  const senzaEv=r2(D.movimenti.filter(m=>m.tipo==='Entrata'&&inPer(m)&&!m.evento).reduce((a,m)=>a+(+m.importo||0),0));
  const saldo=D.movimenti.reduce((a,m)=>a+(m.tipo==='Entrata'?1:-1)*m.importo,0);
  const aperti=D.eventi.filter(e=>e.stato!=='Annullato').map(e=>({e,r:(+e.prezzo||0)-pagato(e.id)})).filter(x=>x.r>0).sort((a,b)=>a.e.data.localeCompare(b.e.data));
  const daInc=aperti.reduce((a,x)=>a+x.r,0);
  const prox=D.eventi.filter(e=>e.data>=today&&e.stato!=='Annullato').sort((a,b)=>a.data.localeCompare(b.data)).slice(0,6);
  const al=[];
  aperti.filter(x=>x.e.data<today).forEach(({e,r})=>al.push(['Saldo in ritardo',`${esc(e.titolo)}: mancano ${eur(r)}`,'eventi:'+e.id]));
  D.eventi.filter(e=>e.stato==='Completato').forEach(e=>al.push(['Da consegnare',esc(e.titolo),'eventi:'+e.id]));
  D.preventivi.filter(q=>q.stato==='Inviato'&&q.scadenza&&q.scadenza<=add(7)).forEach(q=>al.push(['Preventivo in scadenza',`${nm('clienti',q.cliente)} · ${eur(totQ(q))}`,'preventivi:'+q.id]));
  D.todo.filter(t=>!t.fatto&&t.data&&t.data<=today).forEach(t=>al.push(['Attività scaduta',esc(t.testo),'todo:'+t.id]));
  D.eventi.filter(e=>e.data>=today&&e.stato!=='Annullato').forEach(e=>(e.team||[]).forEach(m=>{const s=D.staff.find(x=>x.id===m.s)||{};if(m.stato==='Non disponibile')al.push(['Staff non disponibile',esc(s.nome)+' · '+esc(e.titolo)+' ('+fd(e.data)+')','eventi:'+e.id]);else if(m.stato==='Inviato'&&e.data<=add(3))al.push(['In attesa di risposta',esc(s.nome)+' · '+esc(e.titolo)+' ('+fd(e.data)+')','eventi:'+e.id])}));
  return head('Cruscotto','Situazione di oggi, '+fd(today)+'.',`<select id="dbase" class="btn" aria-label="Come contare">${BASI.map(([v,n])=>`<option value="${v}"${base===v?' selected':''}>${n}</option>`).join('')}</select> <select id="dperiodo" class="btn" aria-label="Periodo">${PERIODI.map(([v,n])=>`<option value="${v}"${per===v?' selected':''}>${n}</option>`).join('')}</select> <button class="btn" id="occhio" aria-label="${occhio()?'Mostra':'Nascondi'} gli importi" title="${occhio()?'Mostra':'Nascondi'} gli importi">${SVGEYE(!occhio())}</button> <button class="btn p" data-new="eventi">+ Nuovo evento</button>`)+
  (al.length?`<div class="alerts">${al.slice(0,6).map(([a,b,k])=>`<div class="al" data-ed="${k}"><b>${a}</b>${b}</div>`).join('')}</div>`:'')+
  `<div class="kpis"><div class="kpi hero"><span>Saldo cassa</span><b>${eur(saldo)}</b><small>quello che hai in mano: tutte le entrate meno tutte le uscite, dall’inizio</small></div>${base==='evento'
   ?`<div class="kpi"><span>Lavori ${PERL[per]}</span><b class="pos">${eur(lordoE)}</b><small>${evP.length} eventi in programma o gia fatti</small></div><div class="kpi"><span>Costi staff</span><b class="neg">${eur(costiE)}</b><small>compensi dei collaboratori di quei lavori</small></div><div class="kpi"><span>Netto ${PERL[per]}</span><b>${eur(r2(lordoE-costiE))}</b><small>valore dei lavori meno i compensi</small></div><div class="kpi"><span>Da incassare su quei lavori</span><b>${eur(r2(lordoE-incE))}</b><small>gia incassati <i class="eu">${eur(incE)}</i></small></div>`
   :`<div class="kpi"><span>Incassato ${PERL[per]}</span><b class="pos">${eur(lordo)}</b>${per==='mese'?dl(en,sumM(pmKey(),'Entrata')):''}${senzaEv?`<small>di cui <i class="eu">${eur(senzaEv)}</i> non collegati a nessun evento</small>`:'<small>soldi entrati nel periodo</small>'}</div><div class="kpi"><span>Spese ${PERL[per]}</span><b class="neg">${eur(speseY)}</b><small>compresi i compensi allo staff</small></div><div class="kpi"><span>Netto ${PERL[per]}</span><b>${eur(nettoP)}</b><small>incassato meno spese</small></div><div class="kpi"><span>Da incassare</span><b>${eur(daInc)}</b><small>su lavori gia fatti o confermati</small></div>`}${daPagareStaff()?`<div class="kpi"><span>Da pagare allo staff</span><b class="neg">${eur(daPagareStaff())}</b><small>compensi non ancora registrati come uscita</small></div>`:''}</div>
  <div class="g2"><div class="card"><div class="chh"><h3>Ultimi 12 mesi</h3><select id="dashv" class="btn">${DASHV.map(([v,n])=>`<option value="${v}"${getDashV()===v?' selected':''}>${n}</option>`).join('')}</select></div><div class="legend" id="chleg"></div><div class="fig"><svg id="ch"></svg></div><div class="msal">${monthly().map(d=>`<div><span>${d.lab}</span><b class="${d.s<0?'neg':d.s>0?'pos':''}">${eur(d.s)}</b></div>`).join('')}</div></div>
  <div class="card"><h3>Prossimi servizi</h3>${prox.length?`<table><tbody>${prox.map(e=>`<tr class="cl" data-ed="eventi:${e.id}"><td style="white-space:nowrap">${fd(e.data)}</td><td>${esc(e.titolo)}<br><span class="note">${esc(e.location)}</span></td><td>${tag(e.stato)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessun servizio in arrivo</div>'}</div></div>
  <div class="card"><h3>Incassi ${today.slice(0,4)} per categoria</h3>${catBars(today.slice(0,4))}</div>
  <div class="card"><h3>Saldi da incassare</h3>${aperti.length?`<table class="stack"><thead><tr><th>Evento</th><th>Data</th><th class="n">Totale</th><th class="n">Pagato</th><th class="n">Residuo</th></tr></thead><tbody>${aperti.map(({e,r})=>`<tr class="cl" data-ed="eventi:${e.id}"><td>${esc(e.titolo)}</td><td>${fd(e.data)}</td><td class="n">${eur(e.prezzo)}</td><td class="n">${eur(pagato(e.id))}</td><td class="n neg"><b>${eur(r)}</b></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Tutto incassato</div>'}</div>`+(hasDemo()?`<p class="note">Stai vedendo dati di esempio. <a href="#impostazioni">Rimuovili dalle Impostazioni</a>.</p>`:'')},
calendario(){
  const y=calM.getFullYear(),m=calM.getMonth();const st=new Date(y,m,1);st.setDate(1-((st.getDay()+6)%7));let cells='';
  for(let i=0;i<42;i++){const d=new Date(st);d.setDate(st.getDate()+i);const k=iso(d);const evs=D.eventi.filter(e=>e.data===k).sort((a,b)=>(a.ora||'').localeCompare(b.ora||''));
    cells+=`<div class="day${d.getMonth()!==m?' out':''}${k===today?' today':''}" data-day="${k}"><b>${d.getDate()}</b>${evs.slice(0,4).map(e=>`<span class="ev${e.stato==='Annullato'?' x':e.stato==='Da confermare'?' w':' c'}" style="--evc:${cliCol(e)}" data-ed="eventi:${e.id}"><em>${esc(e.ora||'')}</em>${esc(e.titolo)}</span>`).join('')}${evs.length>4?`<span class="pium">+${evs.length-4}</span>`:''}</div>`}
  return head(calM.toLocaleDateString('it-IT',{month:'long',year:'numeric'}).replace(/^./,c=>c.toUpperCase()),(()=>{const k=iso(calM).slice(0,7),L=D.eventi.filter(e=>e.data.startsWith(k));return L.length+' eventi · '+eur(L.reduce((a,e)=>a+(+e.prezzo||0),0))+' · tocca un giorno per aggiungerne uno'})(),`<div class="tools" style="margin:0"><button class="btn" data-cal="-1" aria-label="Mese precedente">‹</button><button class="btn" data-cal="0">Oggi</button><button class="btn" data-cal="1" aria-label="Mese successivo">›</button></div>`)+
  `<div class="cal">${['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map(x=>`<div class="h">${x}</div>`).join('')}${cells}</div>${mesAgenda(y,m)}<p class="note">Il colore lo scegli nella scheda dell’evento; se lo lasci su «Come il cliente» prende quello del cliente. Bordo tratteggiato: da confermare. Barrato: annullato.</p>`},
eventi(){const q=filt.q.toLowerCase();const L=D.eventi.filter(e=>(e.titolo+e.location).toLowerCase().includes(q)).filter(e=>filt.per==='next'?e.data>=today:filt.per==='past'?e.data<today:filt.per==='open'?(+e.prezzo||0)-pagato(e.id)>0:true).filter(e=>!filt.st||e.stato===filt.st).sort((a,b)=>b.data.localeCompare(a.data));
  return head('Eventi e servizi',L.length+' di '+D.eventi.length+' servizi · incassato '+eur(L.reduce((a,e)=>a+pagato(e.id),0)),`<button class="btn p" data-new="eventi">+ Nuovo evento</button>`)+`<div class="tools"><input id="q" placeholder="Cerca…" value="${esc(filt.q)}"><select id="fper" aria-label="Periodo"><option value="">Tutti i periodi</option><option value="next"${filt.per==='next'?' selected':''}>Prossimi</option><option value="past"${filt.per==='past'?' selected':''}>Passati</option><option value="open"${filt.per==='open'?' selected':''}>Con saldo aperto</option></select><select id="fst" aria-label="Stato"><option value="">Tutti gli stati</option>${['Da confermare','Confermato','Completato','Consegnato','Annullato'].map(s=>`<option${filt.st===s?' selected':''}>${s}</option>`).join('')}</select></div><div class="card">${L.length?`<table class="stack"><thead><tr><th>Data</th><th>Evento</th><th>Cliente</th><th>Stato</th><th class="n">Prezzo</th><th class="n">Residuo</th></tr></thead><tbody>${L.map(e=>`<tr class="cl" data-ed="eventi:${e.id}"><td>${fd(e.data)}</td><td>${esc(e.titolo)}<br><span class="note">${esc(e.location)}</span></td><td>${nm('clienti',e.cliente)}</td><td>${tag(e.stato)}</td><td class="n">${eur(e.prezzo)}</td><td class="n">${eur((+e.prezzo||0)-pagato(e.id))}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessun evento</div>'}</div>`},
preventivi(){const L=[...D.preventivi].sort((a,b)=>(b.data||'').localeCompare(a.data||''));
  return head('Preventivi','Componi con i pacchetti del catalogo; da uno accettato crei l’evento.',`<button class="btn p" data-new="preventivi">+ Nuovo preventivo</button>`)+`<div class="card">${L.length?`<table class="stack"><thead><tr><th>Data</th><th>Cliente</th><th>Voci</th><th>Stato</th><th class="n">Totale</th><th></th></tr></thead><tbody>${L.map(q=>`<tr class="cl" data-ed="preventivi:${q.id}"><td>${fd(q.data)}</td><td>${nm('clienti',q.cliente)}</td><td>${q.righe.map(r=>esc(r.d)).join(', ')}</td><td>${tag(q.stato)}</td><td class="n"><b>${eur(totQ(q))}</b></td><td class="n"><button type="button" class="btn qx" data-qdel="${esc(q.id)}">Elimina</button></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessun preventivo</div>'}</div>`+
  (L.length?`<div class="card"><h3>Invia il preventivo</h3><select id="qtx" class="btn">${L.map(q=>`<option value="${esc(q.id)}">${nm('clienti',q.cliente)} · ${eur(totQ(q))}</option>`).join('')}</select> <button class="btn" id="pdf">Scarica PDF</button> <button class="btn p" id="shq">Invia con PDF</button> <a class="btn" id="wa" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit">WhatsApp</a> <a class="btn" id="ml" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit">Email</a> <button class="btn" id="cpq">Copia testo</button><p class="note" id="snote"></p><pre id="qpre" style="white-space:pre-wrap;font:14px/1.55 Inter;margin-top:12px"></pre></div>`:'')},
todo(){const L=[...D.todo].sort((a,b)=>a.fatto-b.fatto||(a.data||'9').localeCompare(b.data||'9'));
  return head('To-do',D.todo.filter(t=>!t.fatto).length+' attività aperte.',`<button class="btn p" data-new="todo">+ Attività</button>`)+`<div class="card">${L.length?L.map(t=>`<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--ln)"><input type="checkbox" data-tg="${esc(t.id)}" ${t.fatto?'checked':''} style="width:22px;height:22px" aria-label="Fatto"><span data-ed="todo:${t.id}" style="flex:1;cursor:pointer;${t.fatto?'text-decoration:line-through;color:var(--mu)':''}">${esc(t.testo)}</span><span class="${t.data&&t.data<today&&!t.fatto?'neg':'note'}">${fd(t.data)}</span></div>`).join(''):'<div class="empty">Niente da fare</div>'}</div>`},
clienti(){const q=filt.q.toLowerCase();const L=D.clienti.filter(c=>(c.nome+c.tel+c.email).toLowerCase().includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome));
  return cliDorm()+rubCard()+head('Clienti',D.clienti.length+' in rubrica.',`<button class="btn p" data-new="clienti">+ Nuovo cliente</button>`)+`<div class="tools"><input id="q" placeholder="Cerca…" value="${esc(filt.q)}"></div><div class="card">${L.length?`<table class="stack"><thead><tr><th>Nome</th><th>Tipo</th><th>Telefono</th><th>Email</th><th class="n">Servizi</th><th class="n">Incassato</th></tr></thead><tbody>${L.map(c=>{const ev=D.eventi.filter(e=>e.cliente===c.id);return `<tr class="cl" data-ed="clienti:${c.id}"><td><b>${esc(c.nome)}</b></td><td>${esc(c.tipo)}</td><td>${esc(c.tel)}</td><td>${esc(c.email)}</td><td class="n">${ev.length}</td><td class="n">${eur(ev.reduce((a,e)=>a+pagato(e.id),0))}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">Nessun cliente</div>'}</div>`},
catalogo(){return head('Catalogo pacchetti','I prezzi si riusano in preventivi ed eventi.',`<button class="btn p" data-new="catalogo">+ Pacchetto</button>`)+`<div class="card">${D.catalogo.length?`<table class="stack"><thead><tr><th>Pacchetto</th><th>Categoria</th><th>Durata</th><th>Include</th><th class="n">Prezzo</th><th></th></tr></thead><tbody>${D.catalogo.map(p=>`<tr class="cl" data-ed="catalogo:${p.id}"><td><b>${esc(p.nome)}</b></td><td>${esc(p.cat)}</td><td>${esc(p.durata)}</td><td>${esc(p.desc)}</td><td class="n">${eur(p.prezzo)}</td><td class="n"><button type="button" class="btn" data-dup="${esc(p.id)}">Duplica</button></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Catalogo vuoto</div>'}</div>`},
staff(){return head('Staff','Collaboratori e compensi a evento.',`<button class="btn p" data-new="staff">+ Collaboratore</button>`)+`<div class="card">${D.staff.length?`<table class="stack"><thead><tr><th>Nome</th><th>Ruolo</th><th>Telefono</th><th class="n">Eventi</th><th class="n">Compenso</th></tr></thead><tbody>${D.staff.map(s=>`<tr class="cl" data-ed="staff:${s.id}"><td><b>${esc(s.nome)}</b></td><td>${esc(s.ruolo)}</td><td>${esc(s.tel)}</td><td class="n">${D.eventi.filter(e=>e.staff===s.id).length}</td><td class="n">${eur(s.tariffa)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessun collaboratore</div>'}</div>`},
cassa(){const L=D.movimenti.filter(m=>!filt.mese||m.data.startsWith(filt.mese)).filter(m=>(m.desc+m.cat).toLowerCase().includes(filt.q.toLowerCase())).filter(m=>!filt.cat||m.cat===filt.cat).sort((a,b)=>b.data.localeCompare(a.data));
  const en=L.filter(m=>m.tipo==='Entrata').reduce((a,m)=>a+ +m.importo,0),us=L.filter(m=>m.tipo==='Uscita').reduce((a,m)=>a+ +m.importo,0);
  const bc={};L.filter(m=>m.tipo==='Uscita').forEach(m=>bc[m.cat]=(bc[m.cat]||0)+ +m.importo);const mx=Math.max(1,...Object.values(bc));
  return sovraCard()+doppCard()+head('Flussi di cassa','Ogni entrata e uscita; collega gli incassi agli eventi per vedere i residui.',`<span class="tools" style="margin:0"><button class="btn" data-new="movimenti" data-tipo="Uscita">− Uscita</button><button class="btn p" data-new="movimenti" data-tipo="Entrata">+ Entrata</button></span>`)+
  `<div class="tools"><input type="month" id="mese" value="${esc(filt.mese)}" aria-label="Mese"><button class="btn" id="tutti">Tutti i mesi</button><input id="q" placeholder="Cerca…" value="${esc(filt.q)}"><button class="btn" id="csv">Scarica CSV</button><select id="fcat" aria-label="Categoria"><option value="">Tutte le categorie</option>${[...new Set(D.movimenti.map(m=>m.cat))].sort().map(c=>`<option value="${esc(c)}"${filt.cat===c?' selected':''}>${esc(c)}</option>`).join('')}</select></div>
  <div class="kpis"><div class="kpi"><span>Entrate</span><b class="pos">${eur(en)}</b></div><div class="kpi"><span>Uscite</span><b class="neg">${eur(us)}</b></div><div class="kpi hero"><span>Risultato</span><b>${eur(en-us)}</b></div></div>
  <div class="g2"><div class="card">${L.length?`<table class="stack"><thead><tr><th>Data</th><th>Descrizione</th><th>Categoria</th><th>Metodo</th><th class="n">Importo</th></tr></thead><tbody>${L.map(m=>`<tr class="cl" data-ed="movimenti:${m.id}"><td>${fd(m.data)}</td><td>${esc(String(m.desc||'').replace(/\s+/g,' ').slice(0,90))}${m.evento?`<br><span class="note">${nm('eventi',m.evento,'titolo')}</span>`:''}</td><td>${esc(m.cat)}</td><td>${esc(m.metodo)}</td><td class="n ${m.tipo==='Entrata'?'pos':'neg'}">${m.tipo==='Entrata'?'+':'−'}${eur(m.importo)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Nessun movimento nel periodo</div>'}</div>
  <div class="card"><h3>Dove vanno i soldi</h3>${Object.entries(bc).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:14px;gap:8px"><span>${esc(c)}</span><b>${eur(v)}</b></div><div class="bar" style="margin-top:4px"><i style="width:${v/mx*100}%;background:var(--ne)"></i></div></div>`).join('')||'<div class="empty">Nessuna uscita</div>'}</div></div>`},
report(){const y=filt.anno||today.slice(0,4);const yrs=[...new Set([today.slice(0,4),...D.movimenti.map(m=>m.data.slice(0,4)),...D.eventi.map(e=>e.data.slice(0,4))])].sort().reverse();
  const mesi=[];for(let i=0;i<12;i++){const k=y+'-'+pad(i+1),ms=D.movimenti.filter(m=>m.data.startsWith(k));mesi.push({lab:new Date(+y,i,1).toLocaleDateString('it-IT',{month:'long'}),e:ms.filter(m=>m.tipo==='Entrata').reduce((a,m)=>a+ +m.importo,0),u:ms.filter(m=>m.tipo==='Uscita').reduce((a,m)=>a+ +m.importo,0),n:D.eventi.filter(e=>e.data.startsWith(k)&&e.stato!=='Annullato').length})}
  const T=mesi.reduce((a,m)=>({e:a.e+m.e,u:a.u+m.u,n:a.n+m.n}),{e:0,u:0,n:0}),mx=Math.max(1,...mesi.map(m=>m.e)),best=[...mesi].sort((a,b)=>b.e-a.e)[0];
  return head('Report '+esc(y),'Il bilancio dell’anno, mese per mese.',`<select id="fanno" class="btn" aria-label="Anno">${yrs.map(a=>`<option${a===y?' selected':''}>${esc(a)}</option>`).join('')}</select>`)+
  `<div class="kpis"><div class="kpi hero"><span>Entrate ${esc(y)}</span><b>${eur(T.e)}</b></div><div class="kpi"><span>Uscite</span><b class="neg">${eur(T.u)}</b></div><div class="kpi"><span>Risultato</span><b>${eur(T.e-T.u)}</b></div><div class="kpi"><span>Eventi</span><b>${T.n}</b></div></div>
  <div class="card"><div class="seg">${VISTE.map(([k,l])=>`<button data-v='${k}' class='${vista()===k?'on':''}'>${l}</button>`).join('')}</div><div class="fig tall"><svg id="rch"></svg></div><div class="vleg" id="vleg"></div></div>
  <div class="g2"><div class="card"><h3>Mese per mese</h3><table class="stack"><thead><tr><th>Mese</th><th class="n">Eventi</th><th class="n">Entrate</th><th class="n">Uscite</th><th class="n">Risultato</th></tr></thead><tbody>${mesi.map(m=>`<tr><td style="text-transform:capitalize">${m.lab}<div class="bar" style="margin-top:6px"><i style="width:${m.e/mx*100}%"></i></div></td><td class="n">${m.n}</td><td class="n pos">${eur(m.e)}</td><td class="n neg">${eur(m.u)}</td><td class="n">${eur(m.e-m.u)}</td></tr>`).join('')}<tr><td><b>Totale</b></td><td class="n"><b>${T.n}</b></td><td class="n pos"><b>${eur(T.e)}</b></td><td class="n neg"><b>${eur(T.u)}</b></td><td class="n"><b>${eur(T.e-T.u)}</b></td></tr></tbody></table></div>
  <div class="card"><h3>Per categoria</h3>${catBars(y)}${best&&best.e?`<p class="note">Mese migliore: ${best.lab} con ${eur(best.e)}. Media mensile: ${eur(T.e/12)}.</p>`:''}</div></div>`},
impostazioni(){const i=D.imp;
  return head('Impostazioni','Logo, dati dello studio e archivio.')+
  `<div class="card"><h3>Logo</h3><div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><div class="logo-prev">${logoOk()?`<img src="${esc(i.logo)}" alt="Logo">`:'<span class="note">Nessun logo</span>'}</div><div><input type="file" id="logo" accept="image/*"><p class="note">PNG o SVG con sfondo trasparente rende meglio. Compare in alto a sinistra e nei testi dei preventivi.</p>${logoOk()?'<button class="btn" id="nologo">Rimuovi logo</button>':''}</div></div></div>
  <div class="card"><h3>Dati dello studio</h3><div class="form2"><label>Nome<input id="i_nome" value="${esc(i.nome)}"></label><label>Telefono<input id="i_tel" value="${esc(i.tel)}"></label><label>Email<input id="i_email" value="${esc(i.email)}"></label><label>P.IVA<input id="i_piva" value="${esc(i.piva)}"></label><label>IBAN per i bonifici<input id="i_iban" value="${esc(i.iban)}"></label><label>Acconto richiesto (%)<input id="i_acc" type="number" value="${esc(i.acconto)}"></label><label style="grid-column:1/-1">Condizioni nei preventivi<input id="i_cond" value="${esc(i.cond)}" placeholder="Es. La data viene riservata alla ricezione dell’acconto."></label></div><p><button class="btn p" id="simp">Salva</button></p></div>
  <div class="card"><h3>Archivio online</h3><p><button class="btn" id="vsync">Verifica</button> <button class="btn" id="ssync">Salva tutto nell’archivio</button></p><p class="note" id="synres"></p><p><span class="st" data-s="${ST}" style="padding:0">${STL[ST]}</span></p><p class="note">${ST==='online'?'I dati sono salvati sul tuo archivio privato e li ritrovi da telefono e computer entrando con la tua email.':'Finché l’archivio non è attivo i dati restano solo in questo browser. Accedi con la tua email per attivarlo.'}</p><p><button class="btn" id="logout">Esci dall’account</button></p></div>
  <div class="card"><h3>Importa storico (CSV)</h3><p class="note">Importa entrate e spese da un CSV con le colonne Date, Type, Category name, Amount e Note. Puoi ripetere l’importazione: le righe già presenti non si duplicano. I codici di accesso Sky nelle note vengono tolti.</p><button class="btn p" id="impb">Carica lo storico 2026 incluso</button> <button class="btn" id="mkev">Aggiungi al calendario i movimenti già importati</button> <label class="btn" style="display:inline-flex;align-items:center;cursor:pointer">Scegli un altro CSV<input type="file" id="impc" accept=".csv,text/csv" hidden></label><div id="impprev" style="margin-top:14px"></div></div>
  <div class="card"><h3>Copia di sicurezza</h3><button class="btn" id="bk">Scarica backup</button> <label class="btn" style="display:inline-flex;align-items:center;cursor:pointer">Importa backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
  <div class="card"><h3>Dati</h3>${hasDemo()?'<button class="btn" data-rmdemo>Rimuovi dati di esempio</button> ':''}${isEmpty()?'<button class="btn" data-demo>Carica dati di esempio</button> ':''}<button class="btn" id="wipe">Svuota tutto</button> <span id="wc"></span></div>`}
};

function chart(){const s=$('ch');if(!s)return;const v=getDashV(),data=monthly();
  const lg=$('chleg');if(lg)lg.innerHTML=(LEG[v]||[]).map(([c,n])=>`<span><i style="background:${c}"></i>${n}</span>`).join('');
  const kf=n=>{const a=Math.abs(n);return (n<0?'-':'')+(a>=1000?Math.round(a/1000)+'k':Math.round(a))};
  const draw=()=>{const W=s.clientWidth,H=s.clientHeight;if(!W)return;const sm=W<520,pl=sm?32:56,pr=8,pb=22,pt=12,iw=W-pl-pr,ih=H-pb-pt;
    let cum=0;const A=data.map(d=>({...d,c:(cum+=d.s),p:sumM(annoPrima(d.k),'Entrata')}));
    let vals=[];
    if(v==='barre'||v==='linee')vals=A.flatMap(d=>[d.e,d.u]);
    else if(v==='saldo')vals=A.map(d=>d.s);
    else if(v==='cum')vals=A.map(d=>d.c);
    else vals=A.flatMap(d=>[d.e,d.p]);
    let mx=Math.max(1,...vals),mn=Math.min(0,...vals);if(mx===mn)mx=mn+1;
    const y=n=>pt+ih-(n-mn)/(mx-mn)*ih,bw=iw/A.length,z=y(0);
    let g='<defs><linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#35c07f"/><stop offset="1" stop-color="#35c07f" stop-opacity=".5"/></linearGradient><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b6b"/><stop offset="1" stop-color="#ff6b6b" stop-opacity=".5"/></linearGradient><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".35"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>';
    for(let i=0;i<=4;i++){const n=mn+(mx-mn)*i/4;g+=`<line x1="${pl}" x2="${W-pr}" y1="${y(n)}" y2="${y(n)}" stroke="currentColor" opacity=".09"/><text x="${pl-5}" y="${y(n)+4}" text-anchor="end" font-size="10" fill="currentColor" opacity=".55">${kf(n)}</text>`}
    if(mn<0)g+=`<line x1="${pl}" x2="${W-pr}" y1="${z}" y2="${z}" stroke="currentColor" opacity=".35"/>`;
    const lbl=(d,i)=>{if(!sm||i%2===0)g+=`<text x="${pl+i*bw+bw/2}" y="${H-6}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">${d.lab}</text>`};
    const line=(key,col,wd)=>`<polyline points="${A.map((d,i)=>`${pl+i*bw+bw/2},${y(d[key])}`).join(' ')}" fill="none" stroke="${col}" stroke-width="${wd||2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if(v==='barre'){A.forEach((d,i)=>{const x=pl+i*bw,w=Math.max(3,bw*.3);
      g+=`<rect x="${x+bw*.16}" y="${y(d.e)}" width="${w}" height="${Math.max(1,z-y(d.e))}" rx="3" fill="url(#gk)"><title>${d.lab}: entrate ${eur(d.e)}</title></rect><rect x="${x+bw*.16+w+2}" y="${y(d.u)}" width="${w}" height="${Math.max(1,z-y(d.u))}" rx="3" fill="url(#gr)"><title>${d.lab}: uscite ${eur(d.u)}</title></rect>`;lbl(d,i)});
      g+=line('s','currentColor',2)}
    else if(v==='saldo'){A.forEach((d,i)=>{const x=pl+i*bw+bw*.22,w=Math.max(4,bw*.56),yy=Math.min(z,y(d.s)),h=Math.max(2,Math.abs(z-y(d.s)));
      g+=`<rect x="${x}" y="${yy}" width="${w}" height="${h}" rx="4" fill="${d.s<0?'url(#gr)':'url(#gk)'}"><title>${d.lab}: saldo ${eur(d.s)}</title></rect>`;
      if(!sm)g+=`<text x="${x+w/2}" y="${d.s<0?yy+h+11:yy-4}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".75">${kf(d.s)}</text>`;lbl(d,i)})}
    else if(v==='cum'){g+=`<path d="M${pl+bw/2},${z} ${A.map((d,i)=>`L${pl+i*bw+bw/2},${y(d.c)}`).join(' ')} L${pl+(A.length-1)*bw+bw/2},${z} Z" fill="url(#ga)"/>`+line('c','currentColor',2.4);
      A.forEach((d,i)=>{g+=`<circle cx="${pl+i*bw+bw/2}" cy="${y(d.c)}" r="3" fill="var(--ac)"><title>${d.lab}: ${eur(d.c)}</title></circle>`;lbl(d,i)})}
    else if(v==='linee'){g+=line('e','#35c07f',2.4)+line('u','#ff6b6b',2.4);
      A.forEach((d,i)=>{g+=`<circle cx="${pl+i*bw+bw/2}" cy="${y(d.e)}" r="2.6" fill="#35c07f"><title>${d.lab}: entrate ${eur(d.e)}</title></circle><circle cx="${pl+i*bw+bw/2}" cy="${y(d.u)}" r="2.6" fill="#ff6b6b"><title>${d.lab}: uscite ${eur(d.u)}</title></circle>`;lbl(d,i)})}
    else{A.forEach((d,i)=>{const x=pl+i*bw,w=Math.max(3,bw*.3);
      g+=`<rect x="${x+bw*.16}" y="${y(d.p)}" width="${w}" height="${Math.max(1,z-y(d.p))}" rx="3" fill="currentColor" opacity=".25"><title>${d.lab} anno prima: ${eur(d.p)}</title></rect><rect x="${x+bw*.16+w+2}" y="${y(d.e)}" width="${w}" height="${Math.max(1,z-y(d.e))}" rx="3" fill="var(--ac)"><title>${d.lab}: ${eur(d.e)}</title></rect>`;lbl(d,i)})}
    s.innerHTML=g};
  const ro=new ResizeObserver(draw);ro.observe(s);draw()}
function qtext(){const sel=$('qtx'),pre=$('qpre');if(!sel||!pre)return;const q=D.preventivi.find(x=>x.id===sel.value);if(!q){pre.textContent='';return}
  pre.textContent=qMsg(q)}

const phoneWA=t=>{let n=String(t||'').replace(/[^\d+]/g,'');if(n.startsWith('+'))n=n.slice(1);else if(n.startsWith('00'))n=n.slice(2);else if(n.length>=9&&n.length<=10&&n.startsWith('3'))n='39'+n;return n.replace(/\D/g,'')};
function links(){const sel=$('qtx');if(!sel)return;const q=D.preventivi.find(x=>x.id===sel.value);if(!q)return;const c=D.clienti.find(x=>x.id===q.cliente)||{};
  const txt=$('qpre').textContent;
  $('wa').href=waUrl(phoneWA(c.tel),txt);
  $('ml').href='mailto:'+(c.email||'')+'?subject='+encodeURIComponent('Preventivo '+(D.imp.nome||''))+'&body='+encodeURIComponent(txt);
  if(!$('snote'))return;
  $('snote').textContent=(puoCondividere()?'«Invia con PDF» apre la condivisione del telefono: scegli WhatsApp e il contatto, e il PDF parte come allegato. I pulsanti WhatsApp ed Email mandano solo il testo. ':'Su questo dispositivo il PDF non si può allegare da solo: scaricalo e allegalo a mano. ')+(c.tel?'':'Manca il telefono del cliente. ')+(c.email?'Email del cliente: '+c.email:'Manca l’email del cliente.')}
async function logoData(){if(!logoOk())return null;try{return await new Promise((res,rej)=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');const k=Math.min(1,400/Math.max(im.width,im.height));c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);res({d:c.toDataURL('image/png'),w:c.width,h:c.height})};im.onerror=rej;im.src=D.imp.logo})}catch(x){return null}}
async function makePDFold(q){
  const J=window.jspdf;if(!J){toast('Generatore PDF non caricato, riprova tra poco');return null}
  const doc=new J.jsPDF({unit:'mm',format:'a4'});const W=210,m=16,i=D.imp,c=D.clienti.find(x=>x.id===q.cliente)||{};
  const num=[...D.preventivi].sort((a,b)=>(a.data||'').localeCompare(b.data||'')).findIndex(x=>x.id===q.id)+1;
  const E=v=>'€ '+(Number(v)||0).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2});
  doc.setFillColor(29,78,216);doc.rect(0,0,W,38,'F');
  const lg=await logoData();let x0=m;
  if(lg){const h=22,w=Math.min(40,h*lg.w/lg.h);doc.setFillColor(255,255,255);doc.roundedRect(m,7,w+6,h+2,2,2,'F');doc.addImage(lg.d,'PNG',m+3,8,w,h);x0=m+w+12}
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text(i.nome||'Preventivo',x0,17);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text([i.tel,i.email,i.piva?'P.IVA '+i.piva:''].filter(Boolean).join('  ·  '),x0,24);
  doc.setFontSize(22);doc.setFont('helvetica','bold');doc.text('PREVENTIVO',W-m,18,{align:'right'});doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text('N. '+(q.data||today).slice(0,4)+'/'+String(num).padStart(3,'0')+'  ·  '+fd(q.data),W-m,25,{align:'right'});
  let y=52;doc.setTextColor(90,100,120);doc.setFontSize(9);doc.text('PREPARATO PER',m,y);doc.text('VALIDO FINO AL',W-m,y,{align:'right'});
  y+=6;doc.setTextColor(15,26,46);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(c.nome||'',m,y);doc.text(q.scadenza?fd(q.scadenza):'-',W-m,y,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90,100,120);y+=5;[c.tel,c.email,c.indirizzo].filter(Boolean).forEach(t=>{doc.text(t,m,y);y+=4.5});
  y=Math.max(y,78)+4;
  const head=()=>{doc.setFillColor(238,243,250);doc.rect(m,y,W-2*m,9,'F');doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(29,78,216);doc.text('SERVIZIO',m+3,y+6);doc.text('QTÀ',W-m-62,y+6,{align:'right'});doc.text('PREZZO',W-m-32,y+6,{align:'right'});doc.text('TOTALE',W-m-3,y+6,{align:'right'});y+=14;doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(15,26,46)};
  head();
  for(const r of q.righe){const L=doc.splitTextToSize(r.d,W-2*m-85);const h=L.length*5+4;if(y+h>262){doc.addPage();y=20;head()}
    doc.text(L,m+3,y);doc.text(String(r.q),W-m-62,y,{align:'right'});doc.text(E(r.p),W-m-32,y,{align:'right'});doc.text(E(r.q*r.p),W-m-3,y,{align:'right'});y+=h;doc.setDrawColor(220,229,241);doc.line(m,y-3,W-m,y-3)}
  if(y>235){doc.addPage();y=20}
  y+=4;const tot=totQ(q),acc=+i.acconto||30;
  const row=(a,b,bold)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(bold?13:10);doc.text(a,W-m-72,y);doc.text(b,W-m-3,y,{align:'right'});y+=bold?9:6};
  if(+q.sconto)row('Sconto','- '+E(q.sconto));
  doc.setTextColor(29,78,216);row('Totale',E(tot),true);doc.setTextColor(15,26,46);row('Acconto ('+acc+'%)',E(tot*acc/100));
  y+=6;doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(90,100,120);
  [q.note,i.iban?'Pagamento tramite bonifico - IBAN '+i.iban:'','La data viene riservata alla ricezione dell’acconto.'].filter(Boolean).forEach(t=>{const L=doc.splitTextToSize(t,W-2*m);if(y+L.length*4.5>280){doc.addPage();y=20}doc.text(L,m,y);y+=L.length*4.5+2});
  const n=doc.getNumberOfPages();for(let p=1;p<=n;p++){doc.setPage(p);doc.setFontSize(8);doc.setTextColor(140,150,170);doc.text((i.nome||'')+(i.email?' · '+i.email:''),m,289);doc.text(p+'/'+n,W-m,289,{align:'right'})}
  return doc}
const cleanNote=s=>String(s||'').replace(/\b(?:alfioto|altosca)\d{3}\b\s*((?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{6,8}\b)?/gi,'').split('\n').map(l=>l.trim()).filter(l=>l&&!/^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9]{6,8}$/.test(l)).join(' · ');
function parseCSV(t){const rows=[];let r=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){r.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;r.push(f);f='';if(r.length>1||r[0]!=='')rows.push(r);r=[]}else f+=c}if(f!==''||r.length){r.push(f);rows.push(r)}return rows}
let pend=[];
function prepImport(text){
  const rows=parseCSV(text);if(rows.length<2){toast('File vuoto');return}
  const h=rows[0].map(x=>x.trim().toLowerCase()),ix=k=>h.indexOf(k);const iD=ix('date'),iT=ix('type'),iC=ix('category name'),iA=ix('amount'),iN=ix('note');
  if(iD<0||iA<0){toast('Colonne non riconosciute: servono Date e Amount');return}
  pend=rows.slice(1).filter(r=>r[iD]).map(r=>{const dt=new Date(r[iD]);if(isNaN(dt))return null;const note=cleanNote(iN>=0?r[iN]:'');const key=r[iD]+'|'+r[iA]+'|'+(iC>=0?r[iC]:'')+'|'+note;let hs=5381;for(let i=0;i<key.length;i++)hs=((hs<<5)+hs+key.charCodeAt(i))>>>0;
    return {id:'imp_'+hs.toString(36),data:iso(dt),tipo:/exp|usc|spes/i.test(iT>=0?r[iT]:'')?'Uscita':'Entrata',importo:Math.abs(parseFloat(r[iA]))||0,cat:((iC>=0?r[iC]:'')||'Altro').trim(),desc:note,evento:'',metodo:'Non indicato'}}).filter(Boolean);
  const el=$('impprev');if(!el)return;if(!pend.length){el.textContent='Nessun movimento trovato.';return}
  const cats={};pend.forEach(m=>{const c=cats[m.cat]=cats[m.cat]||{n:0,s:0};c.n++;c.s+=(m.tipo==='Entrata'?1:-1)*m.importo});
  const ds=pend.map(m=>m.data).sort();
  el.innerHTML=`<p><b>${pend.length} movimenti</b> dal ${fd(ds[0])} al ${fd(ds[ds.length-1])}. Scegli cosa importare:</p>`+Object.entries(cats).map(([c,v])=>`<label style="display:flex;gap:10px;align-items:center;min-height:38px"><input type="checkbox" data-ic="${esc(c)}" checked style="width:20px;height:20px"> ${esc(c)} · ${v.n} movimenti · ${eur(v.s)}</label>`).join('')+(ds[0]<'2026-01-01'?`<label style="display:flex;gap:10px;align-items:center;min-height:38px"><input type="checkbox" id="i25" checked style="width:20px;height:20px"> Includi dicembre 2025</label>`:'')+`<label style="display:flex;gap:10px;align-items:center;min-height:38px"><input type="checkbox" id="ievt" checked style="width:20px;height:20px"> Aggiungi al calendario i movimenti Fotografia come eventi</label><p class="note" id="isum"></p><button class="btn p" id="idoit">Importa</button>`;
  updSum()}
const selImp=()=>{const sel=new Set([...document.querySelectorAll('[data-ic]:checked')].map(x=>x.dataset.ic));const no25=$('i25')&&!$('i25').checked;return pend.filter(m=>sel.has(m.cat)&&(!no25||m.data>='2026-01-01'))};
function updSum(){const el=$('isum');if(!el)return;const L=selImp(),n=L.filter(m=>!D.movimenti.some(x=>x.id===m.id));el.textContent=n.length+' da importare'+(L.length>n.length?' ('+(L.length-n.length)+' già presenti)':'')+' · totale '+eur(L.reduce((a,m)=>a+(m.tipo==='Entrata'?1:-1)*m.importo,0))}
async function doImport(){const all=selImp(),L=all.filter(m=>!D.movimenti.some(x=>x.id===m.id));const wantEv=$('ievt')&&$('ievt').checked;if(wantEv)L.forEach(m=>{if(m.cat==='Fotografia')m.evento=evFrom(m).id});if(!L.length&&!wantEv){toast('Niente da importare');return}const b=$('idoit');b.disabled=true;
  for(let i=0;i<L.length;i+=10){await Promise.all(L.slice(i,i+10).map(m=>put('movimenti',m)));b.textContent='Importo '+Math.min(i+10,L.length)+' di '+L.length+'…'}
  const nEv=wantEv?await mkEvents(all):0;pend=[];filt.mese='';filt.cat='';location.hash=nEv?'calendario':'cassa';render();toast(L.length+' movimenti importati'+(nEv?' · '+nEv+' eventi in calendario':''))}
const evFrom=m=>{const t=String(m.desc||'').split(' · ')[0].replace(/\s+/g,' ').trim();return {id:'ev_'+String(m.id).slice(4),titolo:(t.length>2?t:'Servizio fotografico').slice(0,70),cliente:'',data:m.data,ora:'',location:'',pacchetto:'',prezzo:m.importo,staff:'',stato:m.data<=today?'Consegnato':'Confermato',consegna:'',note:m.desc||''}};
async function mkEvents(list){const todo=list.filter(m=>m.cat==='Fotografia'&&String(m.id).startsWith('imp_'));let n=0;for(let i=0;i<todo.length;i+=10){await Promise.all(todo.slice(i,i+10).map(async m=>{const e=evFrom(m);if(!D.eventi.some(x=>x.id===e.id)){await put('eventi',e);n++}const c=D.movimenti.find(x=>x.id===m.id);if(c&&c.evento!==e.id)await put('movimenti',{...c,evento:e.id})}))}return n}
const catBars=y=>{const b={};D.movimenti.filter(m=>m.tipo==='Entrata'&&m.data.startsWith(y)).forEach(m=>b[m.cat]=(b[m.cat]||0)+ +m.importo);const mx=Math.max(1,...Object.values(b));return Object.entries(b).sort((a,c)=>c[1]-a[1]).map(([c,v])=>`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:14px;gap:8px"><span>${esc(c)}</span><b>${eur(v)}</b></div><div class="bar" style="margin-top:4px"><i style="width:${v/mx*100}%"></i></div></div>`).join('')||'<div class="empty">Nessun incasso</div>'};
const VISTE=[['bar','Barre'],['trend','Confronto anno'],['cum','Cumulato'],['cat','Categorie'],['heat','Calendario'],['dow','Giorni']];
const vista=()=>filt.vista||(()=>{try{return localStorage.getItem('tf_vista')}catch(x){return null}})()||'bar';
const pmKey=()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return iso(d).slice(0,7)};
const dl=(a,b)=>b?`<small class='dl ${a>=b?'up':'dn'}'>${a>=b?'▲':'▼'} ${Math.abs((a-b)/b*100).toFixed(0)}% vs mese scorso</small>`:'';
function rchart(){const s=$('rch');if(!s)return;const y=filt.anno||today.slice(0,4),v=vista(),py=String(+y-1),leg=$('vleg');
  const mo=(yy,t)=>Array.from({length:12},(_,i)=>D.movimenti.filter(m=>m.tipo===t&&m.data.startsWith(yy+'-'+pad(i+1))).reduce((a,m)=>a+ +m.importo,0));
  const E=mo(y,'Entrata'),U=mo(y,'Uscita'),P=mo(py,'Entrata'),ML=['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];
  const k=n=>n>=1000?(n/1000).toFixed(n>=10000?0:1).replace('.',',')+'k':String(Math.round(n));
  const sum=a=>a.reduce((x,z)=>x+z,0),dot=c=>`<span><i style='background:${c}'></i>`;
  const PAL=['#3b82f6','#35c07f','#f0a93b','#a78bfa','#22d3ee','#ff6b6b','#94a3b8'];
  const draw=()=>{const W=s.clientWidth,H=s.clientHeight;if(!W)return;const sm=W<520,pl=sm?34:50,pr=10,pt=14,pb=26,iw=W-pl-pr,ih=H-pt-pb;let g='';
    const axis=mx=>{let a='';for(let i=0;i<=4;i++){const yy=pt+ih-ih*i/4;a+=`<line x1='${pl}' x2='${W-pr}' y1='${yy}' y2='${yy}' style='stroke:currentColor;opacity:.1'/><text x='${pl-6}' y='${yy+4}' text-anchor='end' font-size='11' style='fill:currentColor;opacity:.6'>${k(mx*i/4)}</text>`}return a};
    const xl=(t,cx)=>`<text x='${cx}' y='${H-8}' text-anchor='middle' font-size='11' style='fill:currentColor;opacity:.7'>${t}</text>`;
    if(v==='bar'){const mx=Math.max(1,...E,...U)*1.08,bw=iw/12,w=Math.max(4,bw*.3),Y=x=>pt+ih-x/mx*ih;g+=axis(mx);
      E.forEach((e,i)=>{const x=pl+i*bw;g+=`<rect x='${x+bw*.15}' y='${Y(e)}' width='${w}' height='${pt+ih-Y(e)}' rx='3' style='fill:var(--ok)'><title>${ML[i]}: entrate ${eur(e)}</title></rect><rect x='${x+bw*.15+w+2}' y='${Y(U[i])}' width='${w}' height='${pt+ih-Y(U[i])}' rx='3' style='fill:var(--ne)'><title>${ML[i]}: uscite ${eur(U[i])}</title></rect>`+(sm&&i%2?'':xl(ML[i],x+bw/2))});
      g+=`<polyline points='${E.map((e,i)=>`${pl+i*bw+bw/2},${Y(Math.max(0,e-U[i]))}`).join(' ')}' fill='none' stroke-linejoin='round' style='stroke:currentColor;stroke-width:2'/>`;
      leg.innerHTML=dot('var(--ok)')+'Entrate</span>'+dot('var(--ne)')+'Uscite</span><span>La linea è il risultato mensile</span>'}
    else if(v==='trend'){const mx=Math.max(1,...E,...P)*1.08,bw=iw/12,X=i=>pl+i*bw+bw/2,Y=x=>pt+ih-x/mx*ih,pts=a=>a.map((x,i)=>`${X(i)},${Y(x)}`).join(' ');
      g+=axis(mx)+`<polygon points='${X(0)},${pt+ih} ${pts(E)} ${X(11)},${pt+ih}' style='fill:var(--ac);opacity:.16'/><polyline points='${pts(P)}' fill='none' stroke-dasharray='6 5' style='stroke:var(--mu);stroke-width:2'/><polyline points='${pts(E)}' fill='none' stroke-linejoin='round' style='stroke:var(--ac);stroke-width:3'/>`+E.map((e,i)=>`<circle cx='${X(i)}' cy='${Y(e)}' r='4' style='fill:var(--ac)'><title>${ML[i]} ${y}: ${eur(e)}</title></circle>`).join('')+ML.map((m,i)=>sm&&i%2?'':xl(m,X(i))).join('');
      leg.innerHTML=dot('var(--ac)')+y+': '+eur(sum(E))+'</span>'+dot('var(--mu)')+py+': '+eur(sum(P))+'</span>'}
    else if(v==='cum'){let a=0,b=0;const C=E.map(x=>a+=x),CU=U.map(x=>b+=x),mx=Math.max(1,a,b)*1.08,bw=iw/12,X=i=>pl+i*bw+bw/2,Y=x=>pt+ih-x/mx*ih,pts=z=>z.map((x,i)=>`${X(i)},${Y(x)}`).join(' ');
      g+=axis(mx)+`<polygon points='${X(0)},${pt+ih} ${pts(C)} ${X(11)},${pt+ih}' style='fill:var(--ok);opacity:.18'/><polyline points='${pts(C)}' fill='none' stroke-linejoin='round' style='stroke:var(--ok);stroke-width:3'/><polyline points='${pts(CU)}' fill='none' stroke-linejoin='round' style='stroke:var(--ne);stroke-width:2.5'/><text x='${X(11)}' y='${Y(a)-8}' text-anchor='end' font-size='12' font-weight='700' style='fill:var(--ok)'>${eur(a)}</text>`+ML.map((m,i)=>sm&&i%2?'':xl(m,X(i))).join('');
      leg.innerHTML=dot('var(--ok)')+'Entrate cumulate</span>'+dot('var(--ne)')+'Uscite cumulate</span><span>Risultato '+eur(a-b)+'</span>'}
    else if(v==='cat'){const b={};D.movimenti.filter(m=>m.tipo==='Entrata'&&m.data.startsWith(y)).forEach(m=>b[m.cat]=(b[m.cat]||0)+ +m.importo);const L=Object.entries(b).sort((p,q)=>q[1]-p[1]),T=sum(L.map(x=>x[1]));
      if(!T){g=`<text x='${W/2}' y='${H/2}' text-anchor='middle' style='fill:currentColor;opacity:.6'>Nessun incasso nel ${y}</text>`}
      else{const cx=W/2,cy=H/2,r1=Math.min(W,H)/2-14,r0=r1*.62;let a0=0;
        const arc=(a,z)=>{z=Math.min(z,a+Math.PI*2-.001);const p=(r,t)=>[cx+r*Math.sin(t),cy-r*Math.cos(t)],l=z-a>Math.PI?1:0,A=p(r1,a),B=p(r1,z),C=p(r0,z),F=p(r0,a);return `M${A[0]},${A[1]}A${r1},${r1} 0 ${l} 1 ${B[0]},${B[1]}L${C[0]},${C[1]}A${r0},${r0} 0 ${l} 0 ${F[0]},${F[1]}Z`};
        L.forEach(([c,x],i)=>{const a1=a0+x/T*Math.PI*2;g+=`<path d='${arc(a0,a1)}' style='fill:${PAL[i%PAL.length]}'><title>${esc(c)}: ${eur(x)}</title></path>`;a0=a1});
        g+=`<text x='${cx}' y='${cy-2}' text-anchor='middle' font-size='${sm?20:26}' font-weight='800' style='fill:currentColor'>${k(T)}</text><text x='${cx}' y='${cy+18}' text-anchor='middle' font-size='12' style='fill:currentColor;opacity:.6'>incassi ${y}</text>`}
      leg.innerHTML=L.map(([c,x],i)=>dot(PAL[i%PAL.length])+esc(c)+' · '+eur(x)+' ('+Math.round(x/(T||1)*100)+'%)</span>').join('')}
    else if(v==='heat'){const day={};D.movimenti.filter(m=>m.tipo==='Entrata'&&m.data.startsWith(y)).forEach(m=>day[m.data]=(day[m.data]||0)+ +m.importo);
      const mx=Math.max(1,...Object.values(day)),off=(new Date(+y,0,1).getDay()+6)%7,cs=Math.max(6,Math.min((W-pl-pr)/54,(H-pt-pb)/7)),gap=Math.max(1,cs*.14),ox=sm?6:pl-30,n=((+y%4===0&&+y%100!==0)||+y%400===0)?366:365;
      for(let i=0;i<n;i++){const dt=new Date(+y,0,1+i),key=iso(dt),wk=Math.floor((i+off)/7),wd=(dt.getDay()+6)%7,val=day[key]||0;g+=`<rect x='${ox+wk*cs}' y='${pt+wd*cs}' width='${cs-gap}' height='${cs-gap}' rx='${Math.min(3,cs/4)}' style='fill:${val?'var(--ac)':'var(--ln)'};fill-opacity:${val?(.22+.78*Math.sqrt(val/mx)).toFixed(2):'.7'}'><title>${fd(key)}: ${eur(val)}</title></rect>`}
      for(let m=0;m<12;m++){if(sm&&m%2)continue;const i=Math.round((new Date(+y,m,1)-new Date(+y,0,1))/864e5),wk=Math.floor((i+off)/7);g+=`<text x='${ox+wk*cs}' y='${pt+7*cs+16}' font-size='11' style='fill:currentColor;opacity:.7'>${ML[m]}</text>`}
      if(!sm)['L','M','M','G','V','S','D'].forEach((w,i)=>{g+=`<text x='${ox-10}' y='${pt+i*cs+cs*.7}' text-anchor='end' font-size='10' style='fill:currentColor;opacity:.6'>${w}</text>`});
      const bd=Object.entries(day).sort((p,q)=>q[1]-p[1])[0];
      leg.innerHTML='<span>Ogni quadrato è un giorno: più è intenso, più hai incassato.'+(bd?' Giorno migliore: '+fd(bd[0])+' · '+eur(bd[1])+'.':'')+'</span>'}
    else if(v==='dow'){const S=Array(7).fill(0),Nn=Array(7).fill(0),WD=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
      D.movimenti.filter(m=>m.tipo==='Entrata'&&m.data.startsWith(y)).forEach(m=>{const d=(pd(m.data).getDay()+6)%7;S[d]+=+m.importo;Nn[d]++});
      const mx=Math.max(1,...S)*1.12,bw=iw/7,w=Math.min(56,bw*.55),Y=x=>pt+ih-x/mx*ih,top=S.indexOf(Math.max(...S));g+=axis(mx);
      S.forEach((x,i)=>{const cx=pl+i*bw+bw/2;g+=`<rect x='${cx-w/2}' y='${Y(x)}' width='${w}' height='${pt+ih-Y(x)}' rx='6' style='fill:${i===top&&x?'var(--ac)':'var(--pn2)'};stroke:var(--ac);stroke-width:1.5'><title>${WD[i]}: ${eur(x)} in ${Nn[i]} incassi</title></rect><text x='${cx}' y='${Y(x)-6}' text-anchor='middle' font-size='11' style='fill:currentColor;opacity:.8'>${x?k(x):''}</text>`+xl(WD[i],cx)});
      leg.innerHTML='<span>'+(S[top]?'Il giorno più redditizio è '+WD[top]+': '+eur(S[top])+' in '+Nn[top]+' incassi.':'Nessun incasso nel '+y)+'</span>'}
    s.innerHTML=g};
  const rro=new ResizeObserver(draw);rro.observe(s);draw()}
async function syncAll(){if(!DB){toast('Archivio non attivo: accedi di nuovo');return}setST('sync');try{let n=0;for(const c of COLS)for(let i=0;i<D[c].length;i+=200){const part=D[c].slice(i,i+200);await up(part.map(o=>rec(c,o)));n+=part.length}await up([rec('impostazioni',{...D.imp,id:'main'})]);setST('online');toast(n+' elementi salvati nell’archivio online')}catch(e){console.error(e);setST('err');toast('Salvataggio non riuscito')}}
async function checkSync(){const el=$('synres');if(!el)return;if(!DB){el.textContent='Archivio online non attivo: accedi con la tua email.';return}try{const {count,error}=await SB.from('records').select('id',{count:'exact',head:true});if(error)throw error;el.textContent='Archivio online raggiungibile: '+count+' elementi salvati.'}catch(e){el.textContent='Non riesco a raggiungere l’archivio.'}}
const LISTINO=[
 {id:'lst_base',nome:'Servizio Base',cat:'Pacchetti foto',prezzo:299,desc:'Foto della location interna con consegna digitale rapida.',inc:[]},
 {id:'lst_completo',nome:'Servizio Completo',cat:'Pacchetti foto',prezzo:549,desc:'Servizio Base più un’uscita fotografica pre evento. Foto di tutto l’evento, dal locale fino al taglio torta. Consegna digitale.',inc:['lst_base']},
 {id:'lst_premium',nome:'Servizio Premium',cat:'Pacchetti foto',prezzo:939,desc:'Servizio Base più un’uscita extra: foto e video pre evento (esterna), foto e video dell’evento (locale fino al taglio torta) e video integrale, senza live. Consegna digitale.',inc:['lst_base','lst_completo','lst_video']},
 {id:'lst_video',nome:'Video integrale',cat:'Video',prezzo:389,desc:'Reportage video di tutto l’evento, solo nel locale.',inc:[]},
 {id:'lst_live',nome:'Video live',cat:'Video',prezzo:599,desc:'Video live trailer proiettato nel locale, con 2 operatori.',inc:[]},
 {id:'lst_specchio',nome:'Lo Specchio Magico (photo booth)',cat:'Extra e stampe',prezzo:449,desc:'La polaroid in versione maxi: foto stampate in tempo reale e inviate in digitale a fine evento. Doppia stampa: una copia resta al cliente in un guest book, la seconda va agli invitati.',inc:[]},
 {id:'lst_stampa',nome:'Stampa live',cat:'Extra e stampe',prezzo:249,desc:'Stampe foto live 10x15 Canon o Polaroid da consegnare a ogni invitato a fine evento, da 50 a 90 stampe al massimo.',inc:[]},
 {id:'lst_operatore',nome:'Operatore extra',cat:'Extra e stampe',prezzo:99,desc:'Serve se gli invitati sono più di 90.',inc:[]}];
const PRESETS=[['Base + Video integrale',['lst_base','lst_video']],['Base + Stampa live',['lst_base','lst_stampa']],['Completo + Video integrale',['lst_completo','lst_video']],['Completo + Specchio magico',['lst_completo','lst_specchio']],['Premium + Stampa live',['lst_premium','lst_stampa']]];
const EVT=['18 anni','Matrimonio','Laurea','Battesimo','Comunione','Compleanno','Evento aziendale','Altro'];
const NL=String.fromCharCode(10);
const calcQ=q=>{const sub=q.righe.reduce((a,r)=>a+(+r.q||0)*(+r.p||0),0),sc=Math.min(sub,q.scontoTipo==='pct'?sub*(+q.sconto||0)/100:(+q.sconto||0)),imp=sub-sc,iva=imp*(+q.iva||0)/100,tot=imp+iva,acc=tot*(+(q.acconto??D.imp.acconto)||0)/100;return {sub,sc,imp,iva,tot,acc,saldo:tot-acc}};
const listinoBanner=()=>D.catalogo.some(p=>String(p.id).startsWith('lst_'))?'':`<div class='card'><h3>Il tuo catalogo Trinacria 2027</h3><p class='note'>Ho letto il catalogo: 8 servizi in 3 categorie (pacchetti foto, video, extra e stampe), con prezzi e descrizioni. Caricalo nel listino per usarlo nei preventivi.</p><button class='btn p' id='lload'>Carica il listino 2027</button></div>`;
async function loadListino(){for(const p of LISTINO)if(!D.catalogo.some(x=>x.id===p.id))await put('catalogo',{...p,durata:''});let ch=false;const im=D.imp;if(!im.tel){im.tel='+39 340 783 6169';ch=true}if(!im.sedi){im.sedi='Belpasso · Taormina · Ginevra';ch=true}if(ch)await saveImp();render();toast('Listino 2027 caricato: 8 servizi')}
let PV=null;
function openPrev(id){const q=id?D.preventivi.find(x=>x.id===id):null;PV=q?JSON.parse(JSON.stringify(q)):{id:uid(),cliente:'',stato:'Bozza',data:today,scadenza:add(30),righe:[],sconto:0,scontoTipo:'eur',iva:0,acconto:+D.imp.acconto||30,note:'',tipoEv:'',dataEv:'',luogo:'',invitati:0,isNew:true};PV.scontoTipo=PV.scontoTipo||'eur';PV.iva=PV.iva||0;if(PV.acconto==null)PV.acconto=+D.imp.acconto||30;location.hash='preventivo';render()}
const pvItem=p=>{const r=PV.righe.find(x=>x.k===p.id);return `<div class='lcard${r?' sel':''}'><div class='lh'><b>${esc(p.nome)}</b><span class='lp'>${eur(p.prezzo)}</span></div><p>${esc(p.desc)}</p>${r?`<div class='qty'><button class='btn' data-pv='dec' data-k='${esc(p.id)}' aria-label='Meno'>−</button><b>${esc(r.q)}</b><button class='btn' data-pv='inc' data-k='${esc(p.id)}' aria-label='Più'>+</button></div>`:`<button class='btn' data-pv='add' data-k='${esc(p.id)}'>Aggiungi</button>`}</div>`};
function pvListino(){if(!D.catalogo.length)return `<div class='empty'>Il listino è vuoto. Caricalo dalla pagina Catalogo.</div>`;const g={};D.catalogo.forEach(p=>{(g[p.cat||'Altro']=g[p.cat||'Altro']||[]).push(p)});const have=new Set(D.catalogo.map(p=>p.id)),pre=PRESETS.filter(([,ks])=>ks.every(k=>have.has(k)));
  return (pre.length?`<p class='note' style='margin:0 0 8px'>Combinazioni rapide</p><div class='seg'>${pre.map(([l,ks])=>`<button data-pv='preset' data-ks='${ks.join(',')}'>${esc(l)}</button>`).join('')}</div>`:'')+Object.entries(g).map(([c,L])=>`<h4 class='gh'>${esc(c)}</h4><div class='lst'>${L.map(pvItem).join('')}</div>`).join('')}
function pvRows(){return PV.righe.length?PV.righe.map((r,i)=>`<div class='prow'><div class='pm'><input data-pr='d' data-i='${i}' value='${esc(r.d)}' placeholder='Descrizione' aria-label='Servizio'><button class='btn' data-pv='del' data-i='${i}' aria-label='Rimuovi'>×</button></div><div class='pn'><label>Qtà<input type='number' min='0' step='1' data-pr='q' data-i='${i}' value='${esc(r.q)}'></label><label>Prezzo €<input type='number' min='0' step='0.01' data-pr='p' data-i='${i}' value='${esc(r.p)}'></label><span class='pt' data-rt='${i}'>${eur((+r.q||0)*(+r.p||0))}</span></div></div>`).join(''):`<div class='empty'>Scegli i servizi dal listino</div>`}
function qMsg(q){const c=calcQ(q),cl=D.clienti.find(x=>x.id===q.cliente)||{},i=D.imp,first=cl.tipo==='Privato'?String(cl.nome||'').split(' ')[0]:cl.nome;
  const ev=[q.tipoEv,q.dataEv?'del '+fd(q.dataEv):'',q.luogo?'presso '+q.luogo:''].filter(Boolean).join(' ');
  return ICO(['Ciao '+B(first||'')+',','ti invio il preventivo di *'+B(i.nome||'Trinacria Fotografia')+'*'+(ev?' per il tuo evento ('+B(ev)+')':'')+':','',
    '\u{1F4CB} Servizi:',
    ...q.righe.filter(r=>r.d).map(r=>'\u2022 '+B(r.d)+(r.q>1?' x'+r.q:'')+': *'+eur(r.q*r.p)+'*'),
    ...(c.sc?['\u{1F381} Sconto: *- '+eur(c.sc)+'*']:[]),
    '','\u{1F4B6} Totale: *'+eur(c.tot)+'*',
    '\u{1F4B0} Acconto '+(+(q.acconto??i.acconto)||0)+'%: *'+eur(c.acc)+'* per confermare la data',
    ...(q.scadenza?['\u23F3 Valido fino al *'+fd(q.scadenza)+'*']:[]),
    ...(i.iban?['\u{1F3E6} IBAN: '+String(i.iban).replace(/\s+/g,'').replace(/(.{4})/g,'$1 ').trim()]:[]),
    '','\u{1F4CE} Trovi tutti i dettagli nel PDF allegato.','',i.nome||'',i.tel||''].join(NL))}
function pvMsg(){return qMsg(PV)}
function pvLinks(){const wa=$('wa'),ml=$('ml');if(!wa)return;const cl=D.clienti.find(x=>x.id===PV.cliente)||{},t=pvMsg();wa.href=waUrl(phoneWA(cl.tel),t);ml.href='mailto:'+(cl.email||'')+'?subject='+encodeURIComponent('Preventivo '+(D.imp.nome||''))+'&body='+encodeURIComponent(t);const n=$('pvnote');if(n)n.textContent=(puoCondividere()?'«Invia con PDF» apre la condivisione del telefono: scegli WhatsApp e il contatto, e il PDF parte come allegato. Con i pulsanti WhatsApp o Email parte solo il testo. ':'Su questo dispositivo il PDF non si può allegare da solo: scaricalo e allegalo a mano. ')+(cl.tel?'':'Manca il telefono del cliente. ')+(cl.email?'':'Manca l’email del cliente.')}
function pvTotals(){const el=$('pvt');if(!el)return;const c=calcQ(PV),warn=[];
  PV.righe.forEach(r=>{const it=D.catalogo.find(x=>x.id===r.k);if(it&&it.inc)it.inc.forEach(k=>{const o=PV.righe.find(x=>x.k===k);if(o)warn.push(esc(it.nome)+' include già '+esc(o.d)+': valuta di toglierlo.')})});
  const op=D.catalogo.find(p=>p.id==='lst_operatore');if(op&&(+PV.invitati||0)>90&&!PV.righe.some(r=>r.k==='lst_operatore'))warn.push(`Oltre 90 invitati serve un operatore extra. <button class='btn' data-pv='addop'>Aggiungi (${eur(op.prezzo)})</button>`);
  el.innerHTML=`<div class='tr'><span>Subtotale</span><b>${eur(c.sub)}</b></div>`+(c.sc?`<div class='tr'><span>Sconto</span><b class='neg'>− ${eur(c.sc)}</b></div>`:'')+(+PV.iva?`<div class='tr'><span>Imponibile</span><b>${eur(c.imp)}</b></div><div class='tr'><span>IVA ${+PV.iva}%</span><b>${eur(c.iva)}</b></div>`:'')+`<div class='tr big'><span>Totale</span><b>${eur(c.tot)}</b></div><div class='tr'><span>Acconto ${+(PV.acconto??D.imp.acconto)||0}%</span><b>${eur(c.acc)}</b></div><div class='tr'><span>Saldo</span><b>${eur(c.saldo)}</b></div>`+warn.map(w=>`<p class='warn'>${w}</p>`).join('');
  document.querySelectorAll('[data-rt]').forEach(s=>{const r=PV.righe[+s.dataset.rt];if(r)s.textContent=eur((+r.q||0)*(+r.p||0))});pvLinks()}
V.preventivo=function(){if(!PV)return V.preventivi();const q=PV;if(!PV.pag)PV.pag=PV.isNew?[...(D.imp.pagDef||[])]:[];
  const cl=`<option value=''>Scegli il cliente</option>`+D.clienti.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>`<option value='${esc(c.id)}'${q.cliente===c.id?' selected':''}>${esc(c.nome)}</option>`).join('');
  return head(q.isNew?'Nuovo preventivo':'Preventivo','Scegli i servizi dal listino, personalizza i prezzi e invia.',`<button class='btn' data-pv='back'>← Tutti i preventivi</button>`)+
  `<div class='pvg'><div><div class='card'><h3>Cliente ed evento</h3><div class='form2'><label>Cliente<span style='display:flex;gap:6px'><select data-pf='cliente' style='flex:1'>${cl}</select><button class='btn' data-new='clienti'>+ Nuovo</button></span></label><label>Tipo di evento<select data-pf='tipoEv'><option value=''>Non indicato</option>${EVT.map(t=>`<option${q.tipoEv===t?' selected':''}>${t}</option>`).join('')}</select></label><label>Data evento<input type='date' data-pf='dataEv' value='${esc(q.dataEv)}'></label><label>Location<input data-pf='luogo' value='${esc(q.luogo)}' placeholder='Es. Villa Ester'></label><label>Numero invitati<input type='number' min='0' data-pf='invitati' value='${esc(q.invitati||'')}'></label><label>Offerta valida fino al<input type='date' data-pf='scadenza' value='${esc(q.scadenza)}'></label></div></div>
  <div class='card'><h3>Servizi dal listino</h3><div id='pvl'>${pvListino()}</div></div>
  <div class='card'><h3>Catalogo da allegare al PDF</h3><p class='note'>Le pagine scelte vengono aggiunte in fondo al preventivo, in formato orizzontale.</p><div class='seg'><button data-pv='pgauto'>In base ai servizi scelti</button><button data-pv='pgall'>Tutte</button><button data-pv='pgnone'>Nessuna</button></div><div id='pvp'>${pvPages()}</div></div></div>
  <div class='pvs'><div class='card'><h3>Riepilogo</h3><div id='pvr'>${pvRows()}</div><button class='btn' data-pv='free'>+ Voce personalizzata</button>
  <div class='form2' style='margin-top:14px'><label>Sconto<span style='display:flex;gap:6px'><input type='number' min='0' step='0.01' data-pf='sconto' value='${esc(q.sconto||'')}' style='flex:1'><select data-pf='scontoTipo'><option value='eur'${q.scontoTipo==='eur'?' selected':''}>€</option><option value='pct'${q.scontoTipo==='pct'?' selected':''}>%</option></select></span></label><label>IVA<select data-pf='iva'><option value='0'${!+q.iva?' selected':''}>Non applicata</option><option value='22'${+q.iva===22?' selected':''}>22%</option></select></label><label>Acconto (%)<input type='number' min='0' max='100' data-pf='acconto' value='${esc(q.acconto)}'></label><label>Stato<select data-pf='stato'>${['Bozza','Inviato','Accettato','Rifiutato'].map(s=>`<option${q.stato===s?' selected':''}>${s}</option>`).join('')}</select></label></div>
  <label class='fl'>Note per il cliente<textarea data-pf='note' rows='3' placeholder='Richieste particolari, condizioni aggiuntive…'>${esc(q.note)}</textarea></label>
  <div id='pvt' style='margin-top:12px'></div>
  <div class='pva'><button class='btn p' data-pv='save'>Salva preventivo</button><button class='btn' data-pv='pdf'>Scarica PDF</button><button class='btn p' data-pv='share'>Invia con PDF</button><a class='btn' id='wa' target='_blank' rel='noopener'>WhatsApp</a><a class='btn' id='ml' target='_blank' rel='noopener'>Email</a><button class='btn' data-pv='copy'>Copia testo</button><button class='btn' data-pv='event'>Accetta e crea evento</button>${q.isNew?'':`<button class='btn qx' data-qdel='${esc(q.id)}'>Elimina preventivo</button>`}</div><p class='note' id='pvnote'></p></div></div></div>`};
const _vp=V.preventivi;V.preventivi=function(){return _vp().replace('</button></div>','</button></div>'+listinoBanner())};
V.catalogo=function(){const g={};D.catalogo.forEach(p=>{(g[p.cat||'Altro']=g[p.cat||'Altro']||[]).push(p)});
  return head('Catalogo e listino','I servizi e i prezzi che alimentano i preventivi. Tocca un servizio per modificarlo.',`<button class='btn p' data-new='catalogo'>+ Servizio</button>`)+listinoBanner()+(Object.keys(g).length?Object.entries(g).map(([c,L])=>`<div class='card'><h3>${esc(c)}</h3><div class='lst'>${L.map(p=>`<div class='lcard' data-ed='catalogo:${esc(p.id)}'><div class='lh'><b>${esc(p.nome)}</b><span class='lp'>${eur(p.prezzo)}</span></div><p>${esc(p.desc)}</p><button type='button' class='btn ldup' data-dup='${esc(p.id)}'>Duplica</button></div>`).join('')}</div></div>`).join(''):`<div class='card empty'>Il catalogo è vuoto</div>`)};
async function savePDF(q){toast('Preparo il PDF…');const doc=await makePDF(q);if(!doc)return;const nc=((D.clienti.find(x=>x.id===q.cliente)||{}).nome||'cliente').replace(/[^A-Za-z0-9 ._-]/g,'');try{await dlsave('Preventivo '+nc+' '+(q.data||today)+'.pdf',doc.output('blob'));toast('PDF salvato: ora invialo con WhatsApp o email')}catch(x){toast('Salvataggio del PDF non consentito qui')}}
async function pvSave(){if(!PV.cliente){toast('Scegli il cliente');return false}if(!PV.righe.length){toast('Aggiungi almeno un servizio');return false}
  const o={...PV};delete o.isNew;o.righe=o.righe.filter(r=>r.d);if(!o.num)o.num=1+Math.max(0,...D.preventivi.map(p=>+p.num||0));PV.num=o.num;PV.isNew=false;o.sconto=+o.sconto||0;o.iva=+o.iva||0;o.acconto=+o.acconto||0;o.invitati=+o.invitati||0;
  await put('preventivi',o);toast('Preventivo salvato');return true}
async function pvAct(t){const a=t.dataset.pv;if(!PV&&a!=='back')return;
  if(a==='share'){if(PV.isNew&&!await pvSave())return;await sharePrev(PV,pvMsg());return}
  const addRow=p=>PV.righe.push({k:p.id,d:p.nome,n:p.desc||'',q:1,p:+p.prezzo||0});
  const refresh=()=>{$('pvl').innerHTML=pvListino();$('pvr').innerHTML=pvRows();pvTotals()};
  if(a==='back'){PV=null;location.hash='preventivi';render();return}
  if(a==='add'){const p=D.catalogo.find(x=>x.id===t.dataset.k);if(p&&!PV.righe.some(r=>r.k===p.id))addRow(p);refresh()}
  if(a==='inc'||a==='dec'){const r=PV.righe.find(x=>x.k===t.dataset.k);if(r){r.q=Math.max(0,(+r.q||0)+(a==='inc'?1:-1));if(!r.q)PV.righe=PV.righe.filter(x=>x!==r)}refresh()}
  if(a==='preset'){(t.dataset.ks||'').split(',').forEach(k=>{const p=D.catalogo.find(x=>x.id===k);if(p&&!PV.righe.some(r=>r.k===k))addRow(p)});refresh()}
  if(a==='del'){PV.righe.splice(+t.dataset.i,1);refresh()}
  if(a==='free'){PV.righe.push({k:'',d:'',n:'',q:1,p:0});refresh()}
  if(a==='addop'){const p=D.catalogo.find(x=>x.id==='lst_operatore');if(p)addRow(p);refresh()}
  if(a==='pg'){const n=t.dataset.n,L=new Set((PV.pag||[]).map(pagKey));L.has(n)?L.delete(n):L.add(n);PV.pag=[...L];$('pvp').innerHTML=pvPages()}
  if(a==='pgauto'){PV.pag=pgAuto().map(pagKey);$('pvp').innerHTML=pvPages()}
  if(a==='pgall'){PV.pag=pagList().map(p=>p.f);$('pvp').innerHTML=pvPages()}
  if(a==='pgnone'){PV.pag=[];$('pvp').innerHTML=pvPages()}
  if(a==='save')await pvSave();
  if(a==='pdf'){if(!PV.righe.length){toast('Aggiungi almeno un servizio');return}await savePDF(PV)}
  if(a==='copy'){try{await navigator.clipboard.writeText(pvMsg());toast('Testo copiato')}catch(x){toast('Copia non consentita qui')}}
  if(a==='event'){if(!(await pvSave()))return;PV.stato='Accettato';await put('preventivi',{...D.preventivi.find(x=>x.id===PV.id),stato:'Accettato'});const st=document.querySelector('[data-pf=stato]');if(st)st.value='Accettato';const c=D.clienti.find(x=>x.id===PV.cliente)||{};edit('eventi',null,{titolo:(PV.tipoEv||'Servizio')+' '+(c.nome||''),cliente:PV.cliente,data:PV.dataEv||today,location:PV.luogo,servizi:PV.righe.map(r=>r.d+((+r.q||0)>1?' (x'+r.q+')':'')).join(NL),prezzo:Math.round(calcQ(PV).tot*100)/100,stato:'Confermato'})}}
document.addEventListener('click',e=>{const t=e.target.closest('[data-pv]');if(t)pvAct(t);if(e.target.id==='lload')loadListino()});
document.addEventListener('input',e=>{const t=e.target;if(!PV)return;
  if(t.dataset.pf){PV[t.dataset.pf]=t.type==='number'?(t.value===''?'':+t.value):t.value;pvTotals()}
  else if(t.dataset.pr){const r=PV.righe[+t.dataset.i];if(r){r[t.dataset.pr]=t.dataset.pr==='d'?t.value:(+t.value||0);pvTotals()}}});
async function makePDFv2(q){
  const J=window.jspdf;if(!J){toast('Generatore PDF non caricato, riprova tra poco');return null}
  const doc=new J.jsPDF({unit:'mm',format:'a4'}),W=210,m=16,i=D.imp,c=D.clienti.find(x=>x.id===q.cliente)||{},t=calcQ(q),num=q.num||(1+Math.max(0,...D.preventivi.map(p=>+p.num||0)));
  const E=v=>'€ '+(Number(v)||0).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2}),INK=[15,26,46],MU=[100,112,132],AC=[29,78,216],lg=await logoData();
  doc.setFillColor(...AC);doc.rect(0,0,W,40,'F');doc.setFillColor(59,130,246);doc.rect(0,40,W,2.2,'F');let x0=m;
  if(lg){const h=24,w=Math.min(46,h*lg.w/lg.h);doc.setFillColor(255,255,255);doc.roundedRect(m,8,w+6,h+2,2.5,2.5,'F');doc.addImage(lg.d,'PNG',m+3,9,w,h);x0=m+w+12}
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text(i.nome||'Preventivo',x0,19);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text([i.tel,i.email,i.piva?'P.IVA '+i.piva:''].filter(Boolean).join('  ·  '),x0,26);
  doc.setFont('helvetica','bold');doc.setFontSize(22);doc.text('PREVENTIVO',W-m,19,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text('N. '+(q.data||today).slice(0,4)+'/'+String(num).padStart(3,'0')+'  ·  '+fd(q.data),W-m,26,{align:'right'});if(q.scadenza)doc.text('Valido fino al '+fd(q.scadenza),W-m,32,{align:'right'});
  let y=54;const bw=(W-2*m-6)/2;
  const box=(x,title,lines)=>{doc.setFillColor(243,247,253);doc.roundedRect(x,y,bw,33,3,3,'F');doc.setTextColor(...MU);doc.setFont('helvetica','bold');doc.setFontSize(8);doc.text(title,x+5,y+7);doc.setTextColor(...INK);lines.slice(0,4).forEach((l,k)=>{doc.setFont('helvetica',k?'normal':'bold');doc.setFontSize(k?9:12);doc.text(String(l),x+5,y+14+k*5)})};
  const ev=[q.tipoEv,q.dataEv?fd(q.dataEv):'',q.luogo,q.invitati?q.invitati+' invitati':''].filter(Boolean);
  box(m,'PREPARATO PER',[c.nome||'-',c.tel,c.email].filter((l,k)=>k===0||l));box(m+bw+6,'EVENTO',ev.length?ev:['Da definire']);y+=43;
  const th=()=>{doc.setFillColor(...AC);doc.roundedRect(m,y,W-2*m,9,2,2,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(8.5);doc.text('SERVIZIO',m+4,y+6);doc.text('QTÀ',W-m-62,y+6,{align:'right'});doc.text('PREZZO',W-m-34,y+6,{align:'right'});doc.text('TOTALE',W-m-4,y+6,{align:'right'});y+=13};th();
  for(const r of q.righe){const nl=doc.splitTextToSize(String(r.d||''),W-2*m-90),dl=r.n?doc.splitTextToSize(String(r.n),W-2*m-90):[],h=nl.length*5+dl.length*4+5;
    if(y+h>262){doc.addPage();y=20;th()}
    doc.setTextColor(...INK);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text(nl,m+4,y);
    if(dl.length){doc.setTextColor(...MU);doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.text(dl,m+4,y+nl.length*5)}
    doc.setTextColor(...INK);doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text(String(r.q),W-m-62,y,{align:'right'});doc.text(E(r.p),W-m-34,y,{align:'right'});doc.setFont('helvetica','bold');doc.text(E(r.q*r.p),W-m-4,y,{align:'right'});
    y+=h;doc.setDrawColor(226,232,242);doc.line(m,y-3,W-m,y-3)}
  if(y>222){doc.addPage();y=20}
  y+=4;const tx=W-m-84,tw=84;
  const row=(a,b,neg)=>{doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...INK);doc.text(a,tx,y);if(neg)doc.setTextColor(200,50,50);doc.text(b,W-m,y,{align:'right'});y+=6.5};
  row('Subtotale',E(t.sub));if(t.sc)row('Sconto'+(q.scontoTipo==='pct'?' ('+(+q.sconto)+'%)':''),'- '+E(t.sc),true);if(+q.iva){row('Imponibile',E(t.imp));row('IVA '+(+q.iva)+'%',E(t.iva))}
  y+=1;doc.setFillColor(...AC);doc.roundedRect(tx-4,y-5.5,tw+4,12,2.5,2.5,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(13);doc.text('TOTALE',tx,y+2.5);doc.text(E(t.tot),W-m-3,y+2.5,{align:'right'});y+=15;
  const ap=+(q.acconto??i.acconto)||0;doc.setTextColor(...INK);doc.setFont('helvetica','normal');doc.setFontSize(10);doc.text('Acconto alla conferma ('+ap+'%)',tx,y);doc.setFont('helvetica','bold');doc.text(E(t.acc),W-m,y,{align:'right'});y+=6.5;
  doc.setFont('helvetica','normal');doc.text('Saldo',tx,y);doc.setFont('helvetica','bold');doc.text(E(t.saldo),W-m,y,{align:'right'});y+=12;
  const notes=[];if(q.note)notes.push(['Note',q.note]);notes.push(['Condizioni',i.cond||'La data viene riservata alla ricezione dell’acconto. Consegna digitale di foto e video.']);if(i.iban)notes.push(['Pagamento','Bonifico bancario - IBAN '+i.iban]);
  for(const [hd,tt] of notes){const L=doc.splitTextToSize(String(tt),W-2*m);if(y+L.length*4.4+10>280){doc.addPage();y=20}doc.setTextColor(...AC);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text(hd.toUpperCase(),m,y);y+=5;doc.setTextColor(...MU);doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(L,m,y);y+=L.length*4.4+5}
  const n=doc.getNumberOfPages();for(let p=1;p<=n;p++){doc.setPage(p);doc.setDrawColor(226,232,242);doc.line(m,284,W-m,284);doc.setFontSize(8);doc.setTextColor(140,150,170);doc.text((i.nome||'')+(i.sedi?' · '+i.sedi:''),m,289);doc.text((i.email||'')+(i.tel?' · '+i.tel:''),m,293);doc.text('Pagina '+p+' di '+n,W-m,289,{align:'right'})}
  return doc}
const PGN=[1,2,3,4,5,6,7,8],PGT=['Copertina','Servizio Base','Servizio Completo','Servizio Premium','Video','Specchio Magico','Stampa live','Contatti'];
const SVC_PG={lst_base:2,lst_completo:3,lst_premium:4,lst_video:5,lst_live:5,lst_specchio:6,lst_stampa:7,lst_operatore:7};
const pgAuto=()=>{const s=new Set();let base=false;
  PV.righe.forEach(r=>{const it=D.catalogo.find(x=>x.id===r.k);
    if(it&&it.pag)s.add(it.pag);
    else if(SVC_PG[r.k]){s.add(pagKey(SVC_PG[r.k]));base=true}});
  if(base||!s.size){s.add('cat-pag1.jpg');s.add('cat-pag8.jpg')}
  return [...s]};
const pvPages=()=>{const sel=new Set((PV.pag||[]).map(pagKey));
  return catsGet().map(c=>`${catsGet().length>1?`<p class='note' style='margin:10px 0 4px'><b>${esc(c.nome)}</b></p>`:''}<div class='thumbs'>${(c.pagine||[]).map((p,i)=>{const on=sel.has(p.f);
    return `<button class='th${on?' on':''}' data-pv='pg' data-n='${esc(p.f)}' aria-pressed='${on}'><img src='${esc(p.f)}' alt='' loading='lazy'><span>${i+1}. ${esc(p.t||'')}</span></button>`}).join('')}</div>`).join('')};
const catGallery=()=>`<div class='card'><h3>Catalogo visivo 2027</h3><p class='note'>Sfoglia le pagine del catalogo. Spunta quelle da allegare di default ai nuovi preventivi: nel preventivo puoi sempre cambiare la scelta.</p><div class='thumbs'>${PGN.map(n=>`<div class='th2'><button class='th' data-lb='${n}' aria-label='Apri la pagina ${n}'><img src='cat-pag${n}.jpg' alt='' loading='lazy'></button><label class='chk'><input type='checkbox' data-dp='${n}'${(D.imp.pagDef||[]).includes(n)?' checked':''}> ${n}. ${PGT[n-1]}</label></div>`).join('')}</div><p style='margin-bottom:0'><button class='btn' id='dlcat'>Scarica il catalogo in PDF</button></p></div>`;
const _vc=V.catalogo;V.catalogo=function(){return _vc().replace("<div class='card'",catsCard()+"<div class='card'")};
function lightbox(n){let o=document.getElementById('lbx');if(!o){o=document.createElement('div');o.id='lbx';o.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:80;display:grid;place-items:center;padding:16px 16px 80px';o.innerHTML="<img alt='' style='max-width:100%;max-height:80vh;border-radius:10px'><div style='position:absolute;bottom:22px;display:flex;gap:10px'><button class='btn' data-x='p' aria-label='Pagina precedente'>‹</button><button class='btn' data-x='c'>Chiudi</button><button class='btn' data-x='n' aria-label='Pagina successiva'>›</button></div>";document.body.appendChild(o);o.addEventListener('click',ev=>{const x=ev.target.dataset.x;if(x==='p')lightbox(((o._n+6)%8)+1);else if(x==='n')lightbox((o._n%8)+1);else if(x==='c'||ev.target===o)o.remove()})}o._n=n;o.querySelector('img').src='cat-pag'+n+'.jpg'}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-lb]');if(t)lightbox(+t.dataset.lb);
  if(e.target.id==='dlcat'){try{const r=await fetch('Trinacria-Catalogo-2027.pdf');if(!r.ok)throw 0;await dlsave('Trinacria Catalogo 2027.pdf',await r.blob());toast('Catalogo salvato')}catch(x){toast('Download del catalogo non riuscito')}}});
document.addEventListener('change',async e=>{const t=e.target;if(t.dataset&&t.dataset.dp){const n=t.dataset.dp,L=new Set((D.imp.pagDef||[]).map(pagKey));t.checked?L.add(n):L.delete(n);D.imp.pagDef=[...L];await saveImp()}});
const _pgc={};
async function pgImg(n){if(_pgc[n])return _pgc[n];const r=await fetch('cat-pag'+n+'.jpg');if(!r.ok)throw 0;const b=await r.blob();const d=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(b)});return _pgc[n]=d}
async function makePDF(q){
  const J=window.jspdf;if(!J){toast('Generatore PDF non caricato, riprova tra poco');return null}
  const doc=new J.jsPDF({unit:'mm',format:'a4'}),W=210,m=20,i=D.imp,c=D.clienti.find(x=>x.id===q.cliente)||{},t=calcQ(q),num=q.num||(1+Math.max(0,...D.preventivi.map(p=>+p.num||0)));
  const E=v=>'€ '+(Number(v)||0).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2});
  const INK=[22,26,36],MU=[124,131,145],HL=[228,231,236],AC=[29,78,216],lg=await logoData();
  const Z=v=>String(v??'').replace(/[‘’]/g,"'").replace(/−/g,'-');
  const f=(fam,st,sz,col)=>{doc.setFont(fam,st);doc.setFontSize(sz);doc.setTextColor(...col)};
  const line=(x1,x2,y,col,w)=>{doc.setDrawColor(...col);doc.setLineWidth(w);doc.line(x1,y,x2,y)};
  const cap=(s,x,y,col)=>{f('helvetica','bold',6.6,col||MU);doc.text(String(s).toUpperCase(),x,y,{charSpace:.9})};
  const sub=(arr,x,y)=>{f('helvetica','normal',8.6,MU);arr.filter(Boolean).slice(0,4).forEach((s,k)=>doc.text(String(s),x,y+k*4.6))};
  let y=26;
  if(lg){const h=13,w=Math.min(44,h*lg.w/lg.h);doc.addImage(lg.d,'PNG',m,y-8,w,h)}else{f('times','normal',25,INK);doc.text(i.nome||'Preventivo',m,y)}
  f('helvetica','normal',6.6,MU);doc.text((i.sedi||'Fotografia e video').toUpperCase(),m,y+(lg?10:7),{charSpace:.9});
  cap('Preventivo',W-m-doc.getTextWidth('PREVENTIVO')-6.6,y-5,AC);
  f('times','normal',17,INK);doc.text('N. '+(q.data||today).slice(0,4)+'/'+String(num).padStart(3,'0'),W-m,y+3,{align:'right'});
  f('helvetica','normal',8.6,MU);doc.text(fd(q.data),W-m,y+9,{align:'right'});
  line(m,W-m,44,INK,.35);
  const colY=57,x2=88,x3=150;
  cap('Per',m,colY);f('times','normal',13.5,INK);doc.text(Z(c.nome||'-'),m,colY+7);sub([c.tel,c.email,c.indirizzo],m,colY+13);
  cap('Evento',x2,colY);f('times','normal',13.5,INK);doc.text(String(q.tipoEv||'Da definire'),x2,colY+7);sub([q.dataEv?fd(q.dataEv):'',q.luogo,q.invitati?q.invitati+' invitati':''],x2,colY+13);
  cap('Validità',x3,colY);f('times','normal',13.5,INK);doc.text(q.scadenza?fd(q.scadenza):'30 giorni',x3,colY+7);sub(['Emesso il '+fd(q.data)],x3,colY+13);
  y=96;line(m,W-m,y-8,HL,.25);cap('Servizio',m,y);cap('Importo',W-m-doc.getTextWidth('IMPORTO')-6.6,y);y+=6;line(m,W-m,y,INK,.35);y+=11;
  for(const r of q.righe){const nl=doc.splitTextToSize(Z(r.d),W-2*m-50),dd=[];if((+r.q||0)>1)dd.push((+r.q)+' × '+E(r.p));if(r.n)doc.splitTextToSize(Z(r.n),W-2*m-50).forEach(s=>dd.push(s));
    const h=nl.length*5.6+dd.length*4.2+9;
    if(y+h>262){doc.addPage();y=30}
    f('times','normal',12.5,INK);doc.text(nl,m,y);
    f('helvetica','normal',8.3,MU);dd.forEach((s,k)=>doc.text(s,m,y+nl.length*5.6+k*4.2-.6));
    f('helvetica','normal',10.5,INK);doc.text(E((+r.q||0)*(+r.p||0)),W-m,y,{align:'right'});
    y+=h;line(m,W-m,y-6,HL,.25)}
  if(y>212){doc.addPage();y=30}
  y+=2;const tx=W-m-84;
  const row=(a,b,neg)=>{f('helvetica','normal',9,MU);doc.text(a,tx,y);f('helvetica','normal',9.5,neg?[190,60,60]:INK);doc.text(b,W-m,y,{align:'right'});y+=6.2};
  row('Subtotale',E(t.sub));if(t.sc)row('Sconto'+(q.scontoTipo==='pct'?' ('+(+q.sconto)+'%)':''),'- '+E(t.sc),true);if(+q.iva){row('Imponibile',E(t.imp));row('IVA '+(+q.iva)+'%',E(t.iva))}
  y+=2;line(tx,W-m,y,INK,.35);cap('Totale',tx,y+10.5,AC);f('times','normal',25,INK);doc.text(E(t.tot),W-m,y+11,{align:'right'});y+=17;line(tx,W-m,y,INK,.35);y+=9;
  const ap=+(q.acconto??i.acconto)||0;f('helvetica','normal',9,MU);doc.text('Acconto alla conferma ('+ap+'%)',tx,y);f('helvetica','bold',9.5,INK);doc.text(E(t.acc),W-m,y,{align:'right'});y+=6.2;
  f('helvetica','normal',9,MU);doc.text('Saldo',tx,y);f('helvetica','bold',9.5,INK);doc.text(E(t.saldo),W-m,y,{align:'right'});y+=14;
  const notes=[];if(q.note)notes.push(['Note',q.note]);notes.push(['Condizioni',i.cond||'La data viene riservata alla ricezione dell’acconto. Consegna digitale di foto e video.']);if(i.iban)notes.push(['Pagamento','Bonifico bancario · IBAN '+String(i.iban).replace(/\s+/g,'').replace(/(.{4})/g,'$1 ').trim()]);
  for(const [hd,tt] of notes){const L=doc.splitTextToSize(Z(tt),W-2*m);if(y+L.length*4.4+10>272){doc.addPage();y=30}cap(hd,m,y,AC);y+=5;f('helvetica','normal',8.6,MU);doc.text(L,m,y);y+=L.length*4.4+6}
  const n=doc.getNumberOfPages();for(let p=1;p<=n;p++){doc.setPage(p);line(m,W-m,281,HL,.25);f('helvetica','normal',7.2,MU);doc.text([i.nome,i.sedi,i.email,i.tel].filter(Boolean).join('   ·   '),W/2,287,{align:'center'});doc.text(p+' / '+n,W-m,287,{align:'right'})}
  let fail=0;for(const pg of [...new Set(q.pag||[])].sort((a,b)=>a-b)){try{const d=await pgImg(pg);doc.addPage([297,167.06],'l');doc.addImage(d,'JPEG',0,0,297,167.06)}catch(x){fail++}}
  if(fail)toast('Alcune pagine del catalogo non sono state allegate');
  return doc}
function qcInit(){const sel=dlg.querySelector('[name=cliente]');if(!sel)return;const lb=sel.closest('label');
  lb.insertAdjacentHTML('beforeend',"<button type='button' class='btn' id='qcb' style='justify-self:start'>+ Nuovo cliente</button>");
  lb.insertAdjacentHTML('afterend',"<div class='info w' id='qcp' hidden><b>Nuovo cliente</b><div class='form2' style='margin-top:10px'><label>Nome e cognome / ragione sociale<input id='qc_n' autocomplete='off'></label><label>Tipo<select id='qc_ty'><option>Privato</option><option>Azienda</option></select></label><label>Telefono<input id='qc_t' type='tel'></label><label>Email<input id='qc_e' type='email'></label></div><div style='display:flex;gap:8px;margin-top:10px;flex-wrap:wrap'><button type='button' class='btn p' id='qc_ok'>Aggiungi e seleziona</button><button type='button' class='btn' id='qc_x'>Annulla</button></div></div>")}
dlg.addEventListener('click',async e=>{const t=e.target;
  if(t.id==='qcb'){const p=$('qcp');p.hidden=!p.hidden;if(!p.hidden)$('qc_n').focus()}
  if(t.id==='qc_x')$('qcp').hidden=true;
  if(t.id==='qc_ok'){const nome=$('qc_n').value.trim();if(!nome){toast('Scrivi il nome del cliente');$('qc_n').focus();return}
    const o={id:uid(),nome,tipo:$('qc_ty').value,tel:$('qc_t').value.trim(),email:$('qc_e').value.trim(),piva:'',indirizzo:'',note:''};await put('clienti',o);
    const sel=dlg.querySelector('[name=cliente]');sel.insertAdjacentHTML('beforeend',`<option value='${esc(o.id)}'>${esc(o.nome)}</option>`);sel.value=o.id;$('qcp').hidden=true;['qc_n','qc_t','qc_e'].forEach(k=>$(k).value='');toast('Cliente aggiunto e selezionato')}});
dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id&&e.target.id.startsWith('qc_')){e.preventDefault();if(e.target.tagName!=='SELECT')$('qc_ok').click()}});
async function seedAdmin(){if(D.imp.adminSeeded||D.staff.some(s=>s.id==='staff_admin'))return;await put('staff',{id:'staff_admin',nome:'ALFIO TRINACRIA',ruolo:'Admin',tariffa:0,tel:'+39 340 783 6169',email:'Alfiobluray@gmail.com'});D.imp.adminSeeded=true;await saveImp();render()}
const THEMES=[['auto','Blu notte','Automatico: segue il chiaro o lo scuro del dispositivo','#080c14','#111827','#3b82f6'],['neon','Neon blu','Scuro con bagliori ciano','#04060f','#0a1024','#22d3ee'],['minimal','Minimal','Chiaro, bianco e nero essenziale','#f7f7f8','#ffffff','#111827'],['azzurro','Azzurro chiaro','Chiaro e pulito, con il blu','#eef3fa','#ffffff','#3b82f6'],['oro','Grafite e oro','Scuro elegante con dettagli oro','#0e0e10','#17171a','#d4af37'],['smeraldo','Smeraldo','Scuro con verde acceso','#06110d','#0d1b17','#34d399'],['tramonto','Tramonto','Viola e rosa','#120a14','#1c1122','#f472b6']];
const getTema=()=>{let st=null;try{st=JSON.parse(localStorage.getItem('tf_tema'))}catch(x){}return [D.imp.tema||(st&&st[0])||'auto',D.imp.accento!==undefined?D.imp.accento:((st&&st[1])||'')]};
const saveTema=()=>{try{localStorage.setItem('tf_tema',JSON.stringify([D.imp.tema||'auto',D.imp.accento||'']))}catch(x){}};
function applyTema(k,ac){const r=document.documentElement;if(k&&k!=='auto')r.dataset.tema=k;else delete r.dataset.tema;
  if(ac){r.style.setProperty('--ac',ac);r.style.setProperty('--ac2','color-mix(in srgb,'+ac+' 68%,#000)')}else{r.style.removeProperty('--ac');r.style.removeProperty('--ac2')}
  const m=document.querySelector('meta[name=theme-color]'),t=THEMES.find(x=>x[0]===(k||'auto'));if(m&&t)m.content=t[3]}
const temiCard=()=>{const k=getTema()[0];return `<div class="card"><h3>Aspetto</h3><p class='note'>Scegli il tema dell’interfaccia. Si salva sul tuo account, quindi lo ritrovi su ogni dispositivo.</p><div class='tms'>${THEMES.map(([id,n,d,bg,pn,ac])=>`<button class='tm${id===k?' on':''}' data-tm='${id}' aria-pressed='${id===k}'><span class='tp' style='background:${bg}'><i style='background:${pn}'></i><i style='background:${pn}'></i><b style='background:${ac}'></b></span><strong>${n}</strong><small>${d}</small></button>`).join('')}</div><div style='display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:14px'><label style='display:flex;gap:8px;align-items:center'>Colore principale <input type='color' id='accsel' value='${esc(D.imp.accento||'#3b82f6')}' style='width:48px;height:36px;padding:2px;border:1px solid var(--ln);border-radius:8px;background:var(--bg)'></label><button class='btn' id='accreset'>Colore del tema</button></div></div>`};
const _vi=V.impostazioni;V.impostazioni=function(){return _vi().replace('<div class="card"><h3>Logo</h3>',temiCard()+'<div class="card"><h3>Logo</h3>')};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-tm]');
  if(b){D.imp.tema=b.dataset.tm;applyTema(D.imp.tema,getTema()[1]);saveTema();if(typeof applySfondo==='function')applySfondo();document.querySelectorAll('.tm').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});await saveImp()}
  if(e.target.id==='accreset'){D.imp.accento='';applyTema(getTema()[0],'');saveTema();await saveImp();toast('Colore del tema ripristinato')}});
document.addEventListener('input',e=>{if(e.target.id==='accsel'){D.imp.accento=e.target.value;applyTema(getTema()[0],e.target.value);saveTema()}});
document.addEventListener('change',async e=>{if(e.target.id==='accsel')await saveImp()});
const MANS=['Fotografo','Videomaker','Operatore video','Assistente','Photo booth','Stampa live','Drone','Altro'];
const TSC={'Da inviare':'','Inviato':'wa','Ha letto':'wa','Presente':'ok','Non disponibile':'ac'};
function tmMsgOld(ev,m){const s=D.staff.find(x=>x.id===m.s)||{},n=String(s.nome||'').split(' ')[0],cap=n.charAt(0)+n.slice(1).toLowerCase();
  return ['Ciao '+cap+',','ordine di lavoro: '+ev.titolo,'','Data: '+fd(ev.data)+(ev.ora?' alle '+ev.ora:''),...(ev.location?['Luogo: '+ev.location]:[]),'Mansione: '+m.task,...(m.note?['Note: '+m.note]:[]),'','Rispondi OK per confermare che hai letto e ci sei, oppure NO se non sei disponibile.','',D.imp.nome||''].join(NL)}
const tmLinkOld2=(ev,m)=>'https://wa.me/'+phoneWA((D.staff.find(x=>x.id===m.s)||{}).tel)+'?text='+encodeURIComponent(tmMsg(ev,m));
function teamHTML(eid){const ev=D.eventi.find(x=>x.id===eid),T=ev.team||[],avail=D.staff.filter(s=>!T.some(m=>m.s===s.id));
  return `<h4 class='gh' style='margin:6px 0 8px'>Staff e ordine di lavoro</h4>`+(T.length?T.map(m=>{const s=D.staff.find(x=>x.id===m.s)||{nome:'?'};return `<div class='trow'><div class='tr1'><b>${esc(s.nome)}</b><span class='tag ${TSC[m.stato]||''}'>${esc(m.stato)}</span><button type='button' class='btn' data-tx='${esc(m.s)}' aria-label='Rimuovi'>×</button></div><div class='tr2'><select data-tk='${esc(m.s)}' aria-label='Mansione'>${MANS.map(x=>`<option${m.task===x?' selected':''}>${x}</option>`).join('')}</select><textarea data-tn='${esc(m.s)}' rows='2' placeholder='Istruzioni per l’operatore: ritrovo, abito, attrezzatura…' aria-label='Istruzioni'>${esc(m.note)}</textarea></div><textarea data-tsv='${esc(m.s)}' rows='3' placeholder='Servizi o compiti per lui, uno per riga' aria-label='Servizi'>${esc(m.serv!==undefined?m.serv:(ev.servizi||''))}</textarea><details><summary class='note' style='cursor:pointer;min-height:32px'>Testo del messaggio WhatsApp</summary><textarea data-tmg='${esc(m.s)}' rows='10' style='width:100%;margin-top:6px'>${esc(m.msg||tmMsg(ev,m))}</textarea><button type='button' class='btn' data-tr='${esc(m.s)}' style='margin-top:6px'>Ripristina testo</button></details><div class='tr3'><a class='btn p' data-tw='${esc(m.s)}' href='${esc(tmLink(ev,m))}' target='_blank' rel='noopener'>Invia su WhatsApp</a><span class='seg'>${['Ha letto','Presente','Non disponibile'].map(x=>`<button type='button' data-tst='${esc(m.s)}|${x}' class='${m.stato===x?'on':''}'>${({'Presente':'Sì, ci sono','Non disponibile':'No, non ci sono'})[x]||x}</button>`).join('')}</span></div>${compRow(ev,m)}<div class='tr3'><button type='button' class='btn' data-tv='${esc(m.s)}'>Anteprima</button><button type='button' class='btn' data-tp='${esc(m.s)}'>PDF</button><button type='button' class='btn' data-ti='${esc(m.s)}'>Invito calendario</button></div>${(D.staff.find(x=>x.id===m.s)||{}).tel?'':`<p class='note' style='margin:0'>Manca il telefono: su WhatsApp sceglierai tu il contatto.</p>`}</div>`}).join(''):`<p class='note'>Nessuno assegnato.</p>`)+(avail.length?`<select data-ta aria-label='Aggiungi collaboratore' class='btn'><option value=''>+ Aggiungi collaboratore</option>${avail.map(s=>`<option value='${esc(s.id)}'>${esc(s.nome)} · ${esc(s.ruolo||'')}</option>`).join('')}</select>`:'')+(T.length?`<p class='note'>Il messaggio contiene il link all’ordine. Quando il collaboratore lo apre lo stato diventa «Ha letto», e quando risponde «Sì, ci sono» o «No, non ci sono» si aggiorna da solo (entro un minuto). I pulsanti qui sopra servono solo per correggere a mano.</p>`:'')}
function teamInit(id){const b=$('dbody');if(!id){b.insertAdjacentHTML('beforeend',"<p class='note w'>Salva l’evento per assegnare lo staff e inviare l’ordine di lavoro.</p>");return}b.insertAdjacentHTML('beforeend',"<div class='w' id='tmb'>"+teamHTML(id)+'</div>')}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-tx],[data-tst],[data-tw]');if(!t||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id);if(!ev)return;
  const again=()=>{const b=$('tmb');if(b)b.innerHTML=teamHTML(ev.id)};
  if(t.dataset.tx){ev.team=(ev.team||[]).filter(m=>m.s!==t.dataset.tx);await put('eventi',ev);again()}
  if(t.dataset.tst){const [sid,st]=t.dataset.tst.split('|'),m=(ev.team||[]).find(x=>x.s===sid);if(m){m.stato=m.stato===st?'Inviato':st;await put('eventi',ev);again()}}
  if(t.dataset.tw){const m=(ev.team||[]).find(x=>x.s===t.dataset.tw);if(m&&m.stato==='Da inviare'){m.stato='Inviato';setTimeout(async()=>{await put('eventi',ev);again()},400)}}});
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||t.dataset.tn===undefined||!cur||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===t.dataset.tn);if(!m)return;m.note=t.value;const a=document.querySelector("[data-tw='"+CSS.escape(m.s)+"']");if(a)a.href=tmLink(ev,m)});
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id);if(!ev)return;
  if(t.dataset.ta!==undefined&&t.value){const s=D.staff.find(x=>x.id===t.value);if(!s)return;const map={Admin:'Fotografo',Fotografo:'Fotografo',Videomaker:'Videomaker',Assistente:'Assistente',Drone:'Drone'};(ev.team=ev.team||[]).push({s:s.id,task:map[s.ruolo]||'Altro',note:'',serv:ev.servizi||'',stato:'Da inviare'});await put('eventi',ev);const b=$('tmb');if(b)b.innerHTML=teamHTML(ev.id);return}
  const sid=t.dataset.tk||t.dataset.tn;if(sid===undefined)return;const m=(ev.team||[]).find(x=>x.s===sid);if(!m)return;
  if(t.dataset.tk!==undefined){m.task=t.value;const a=document.querySelector("[data-tw='"+CSS.escape(m.s)+"']");if(a)a.href=tmLink(ev,m)}
  await put('eventi',ev)});
const nice=s=>String(s||'').split(' ').map(w=>w.charAt(0)+w.slice(1).toLowerCase()).join(' ');
function ordDate(ev){const s=pd(ev.data).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});return s.charAt(0).toUpperCase()+s.slice(1)}
const ordTime=ev=>ev.ora?(ev.ora+(ev.oraFine?' - '+ev.oraFine:'')):'';
const mapsUrl=l=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l);
function ordWhen(ev){const S=pd(ev.data),allDay=!ev.ora;let E;if(allDay){E=new Date(S);E.setDate(E.getDate()+1)}else{const [h,mi]=ev.ora.split(':').map(Number);S.setHours(h,mi,0,0);E=new Date(S);if(ev.oraFine){const [h2,m2]=ev.oraFine.split(':').map(Number);E.setHours(h2,m2,0,0);if(E<=S)E.setDate(E.getDate()+1)}else E.setHours(E.getHours()+2)}return {S,E,allDay}}
const cfmt=(d,all)=>iso(d).replace(/-/g,'')+(all?'':'T'+pad(d.getHours())+pad(d.getMinutes())+'00');
function gcalUrl(ev,m){const w=ordWhen(ev);return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(ev.titolo+(m?' · '+m.task:''))+'&dates='+cfmt(w.S,w.allDay)+'/'+cfmt(w.E,w.allDay)+'&ctz=Europe%2FRome&location='+encodeURIComponent(ev.location||'')+'&details='+encodeURIComponent(m?('Mansione: '+m.task+(m.note?NL+m.note:'')):'')}
function icsText(ev,m){const w=ordWhen(ev),BS=String.fromCharCode(92),CR=String.fromCharCode(13),T=s=>String(s??'').split(BS).join(BS+BS).split(',').join(BS+',').split(';').join(BS+';').split(NL).join(BS+'n');
  const now=new Date(),st=now.getUTCFullYear()+pad(now.getUTCMonth()+1)+pad(now.getUTCDate())+'T'+pad(now.getUTCHours())+pad(now.getUTCMinutes())+pad(now.getUTCSeconds())+'Z';
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Trinacria//Gestionale//IT','BEGIN:VEVENT','UID:'+ev.id+'-'+(m?m.s:'x')+'@trinacria','DTSTAMP:'+st,w.allDay?'DTSTART;VALUE=DATE:'+cfmt(w.S,1):'DTSTART:'+cfmt(w.S),w.allDay?'DTEND;VALUE=DATE:'+cfmt(w.E,1):'DTEND:'+cfmt(w.E),'SUMMARY:'+T(ev.titolo+(m?' - '+m.task:'')),...(ev.location?['LOCATION:'+T(ev.location)]:[]),...(m?['DESCRIPTION:'+T('Mansione: '+m.task+(m.note?NL+m.note:''))]:[]),'BEGIN:VALARM','TRIGGER:-PT2H','ACTION:DISPLAY','DESCRIPTION:Promemoria','END:VALARM','END:VEVENT','END:VCALENDAR'];return L.join(CR+NL)+CR+NL}
function ordData(ev,m){const others=(ev.team||[]).filter(x=>x.s!==m.s).map(x=>({task:x.task,nome:nice((D.staff.find(s=>s.id===x.s)||{}).nome||'?')}));let serv=String(m.serv!==undefined?m.serv:(ev.servizi||'')).split(NL).map(s=>s.trim()).filter(Boolean);if(!serv.length&&m.serv===undefined&&ev.pacchetto){const p=D.catalogo.find(x=>x.id===ev.pacchetto);if(p)serv=[p.nome]}return {others,serv,nome:nice((D.staff.find(s=>s.id===m.s)||{}).nome||'')}}
function tmMsgV2(ev,m){const s=D.staff.find(x=>x.id===m.s)||{},n=nice(String(s.nome||'').split(' ')[0]);
  return ['Ciao '+n+',','ordine di servizio: '+ev.titolo,'','Data: '+ordDate(ev),...(ordTime(ev)?['Orario: '+ordTime(ev)]:[]),...(ev.location?['Luogo: '+ev.location,'Mappa: '+mapsUrl(ev.location)]:[]),'Mansione: '+m.task,...(m.note?['Note: '+m.note]:[]),'','Ti allego il PDF con i dettagli e il pulsante per aggiungere la data al tuo calendario.','Rispondi OK per confermare che hai letto e ci sei, oppure NO se non sei disponibile.','',D.imp.nome||''].join(NL)}
async function saveFile(name,data){try{await dlsave(name,data);toast('File salvato');return true}catch(x){toast('Salvataggio non consentito qui');return false}}
const ordName=(ev,m,ext)=>('Ordine di servizio '+ev.titolo+' '+(ordData(ev,m).nome)+'.'+ext).replace(/[^A-Za-z0-9À-ÿ ._-]/g,'');
async function ordPDFsave(ev,m){const doc=await makeOrderPDF(ev,m);return doc?await saveFile(ordName(ev,m,'pdf'),doc.output('blob')):false}
async function ordICSsave(ev,m){return await saveFile(ordName(ev,m,'ics'),new Blob([icsText(ev,m)],{type:'text/calendar'}))}
async function makeOrderPDF(ev,m){
  const J=window.jspdf;if(!J){toast('Generatore PDF non caricato, riprova tra poco');return null}
  const doc=new J.jsPDF({unit:'mm',format:'a4'}),W=210,mg=20,i=D.imp,d=ordData(ev,m);
  const INK=[22,26,36],MU=[124,131,145],HL=[228,231,236],AC=[29,78,216];
  const Z=v=>String(v??'').split(String.fromCharCode(8217)).join("'");
  const f=(fam,st,sz,col)=>{doc.setFont(fam,st);doc.setFontSize(sz);doc.setTextColor(...col)};
  const line=(y,col,w)=>{doc.setDrawColor(...col);doc.setLineWidth(w);doc.line(mg,y,W-mg,y)};
  const cap=(s,x,y,col)=>{f('helvetica','bold',6.6,col||MU);doc.text(String(s).toUpperCase(),x,y,{charSpace:.9})};
  const room=(y,h)=>{if(y+h>270){doc.addPage();return 28}return y};
  let y=26;cap((i.nome||'')+'  ·  Ordine di servizio',mg,y,AC);
  f('times','normal',27,INK);const tl=doc.splitTextToSize(Z(ev.titolo),W-2*mg);doc.text(tl,mg,y+13);y+=13+tl.length*10.5;
  f('helvetica','normal',10,MU);doc.text('Per '+d.nome+', '+m.task,mg,y);y+=10;
  line(y,INK,.35);
  const rowv=(lab,val)=>{y=room(y,20);cap(lab,mg,y+7);f('times','normal',15,INK);doc.text(Z(val),mg,y+14.5);y+=20;line(y-3,HL,.25)};
  rowv('Data',ordDate(ev));if(ordTime(ev))rowv('Orario',ordTime(ev));
  if(ev.location){y=room(y,28);cap('Luogo',mg,y+7);f('times','normal',15,INK);doc.text(Z(ev.location),mg,y+14.5);f('helvetica','normal',9,AC);doc.textWithLink('Apri in Mappe',mg,y+21,{url:mapsUrl(ev.location)});y+=27;line(y-3,HL,.25)}
  y+=6;doc.setDrawColor(...AC);doc.setLineWidth(.4);doc.roundedRect(mg,y,W-2*mg,13,3,3,'S');f('helvetica','bold',10,AC);doc.text('Aggiungi al calendario',W/2,y+8.2,{align:'center'});doc.link(mg,y,W-2*mg,13,{url:gcalUrl(ev,m)});y+=20;
  const sect=(title,items,fn)=>{if(!items.length)return;y=room(y,24);cap(title,mg,y);y+=6;line(y,INK,.35);y+=8;items.forEach(it=>{y=room(y,13);fn(it);line(y+6.5,HL,.25);y+=13});y+=4};
  if(m.note){y=room(y,20);cap('Istruzioni per te',mg,y);y+=6;f('helvetica','normal',9.5,MU);const L=doc.splitTextToSize(Z(m.note),W-2*mg);doc.text(L,mg,y);y+=L.length*4.8+6}
  sect('Con te ci sono',d.others,o=>{f('helvetica','normal',8,MU);doc.text(Z(o.task),mg,y-1.5);f('times','normal',13,INK);doc.text(Z(o.nome),mg,y+4)});
  sect('Servizi previsti',d.serv,s=>{f('times','normal',13,INK);doc.text(Z(s),mg,y+2)});
  const n=doc.getNumberOfPages();for(let p=1;p<=n;p++){doc.setPage(p);line(281,HL,.25);f('helvetica','normal',7.2,MU);doc.text([i.nome,i.tel,i.email].filter(Boolean).join('   ·   '),W/2,287,{align:'center'})}
  return doc}
function ordView(ev,m){const d=ordData(ev,m),ac='#1d4ed8';let o=document.getElementById('ordv');if(o)o.remove();o=document.createElement('div');o.id='ordv';o.style.cssText='position:fixed;inset:0;z-index:90;overflow:auto;background:#f8fafc;color:#0f172a;font:16px/1.5 Inter,system-ui,sans-serif';
  const ic=p=>`<svg width='22' height='22' viewBox='0 0 24 24' fill='none' stroke='${ac}' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' style='flex:none;margin-top:3px'><path d='${p}'/></svg>`;
  const row=(p,t,x)=>`<div style='display:flex;gap:14px;padding:16px 18px;background:#fff'>${ic(p)}<div><b style='font-size:18px'>${esc(t)}</b>${x||''}</div></div>`;
  const sec=(t,h)=>`<h3 style='margin:26px 0 10px;font:700 17px Archivo,Inter,sans-serif'>${t}</h3><div style='display:grid;gap:1px;background:#e2e8f0;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden'>${h}</div>`;
  const cell=h=>`<div style='padding:12px 18px;background:#fff'>${h}</div>`;
  o.innerHTML=`<div style='max-width:560px;margin:0 auto;padding:28px 18px 120px'><p style='margin:0;color:#64748b'>${esc(D.imp.nome||'')} · Ordine di servizio</p><h1 style='margin:6px 0;font:800 30px/1.1 Archivo,Inter,sans-serif'>${esc(ev.titolo)}</h1><p style='margin:0 0 20px;color:#64748b'>Per ${esc(d.nome)}, ${esc(m.task)}</p>`+
  `<div style='display:grid;gap:1px;background:#e2e8f0;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden'>${row('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',ordDate(ev))}${ordTime(ev)?row('M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',ordTime(ev)):''}${ev.location?row('M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',ev.location,`<br><a href='${esc(mapsUrl(ev.location))}' target='_blank' rel='noopener' style='color:${ac}'>Apri in Mappe</a>`):''}</div>`+
  `<a href='${esc(gcalUrl(ev,m))}' target='_blank' rel='noopener' style='display:block;text-align:center;margin:14px 0 6px;padding:14px;border:1px solid #e2e8f0;border-radius:16px;background:#fff;color:#0f172a;font-weight:700;text-decoration:none'>Aggiungi al calendario</a><p style='margin:0;text-align:center'><button data-ox='ics' style='border:0;background:none;color:${ac};cursor:pointer;min-height:44px;font:inherit'>Oppure scarica l’invito (.ics)</button></p>`+
  (d.others.length?sec('Con te ci sono',d.others.map(x=>cell(`<span style='color:#64748b;font-size:14px'>${esc(x.task)}</span><br>${esc(x.nome)}`)).join('')):'')+
  (d.serv.length?sec('Servizi previsti',d.serv.map(x=>cell(esc(x))).join('')):'')+
  (m.note?sec('Istruzioni per te',cell(esc(m.note))):'')+
  `</div><div style='position:fixed;left:0;right:0;bottom:0;display:flex;gap:10px;justify-content:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #e2e8f0'><button data-ox='x' style='min-height:44px;padding:0 20px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#0f172a;cursor:pointer;font:inherit'>Chiudi</button><button data-ox='pdf' style='min-height:44px;padding:0 20px;border:0;border-radius:12px;background:${ac};color:#fff;cursor:pointer;font:inherit;font-weight:600'>Scarica il PDF</button></div>`;
  (dlg.open?dlg:document.body).appendChild(o);o.addEventListener('click',async e=>{const b=e.target,x=b.dataset&&b.dataset.ox;if(x==='x')o.remove();if(x==='pdf'||x==='ics'){const old=b.textContent,ok=x==='pdf'?await ordPDFsave(ev,m):await ordICSsave(ev,m);b.textContent=ok?'Salvato ✓':'Non riuscito';setTimeout(()=>{b.textContent=old},2200)}})}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-tv],[data-tp],[data-ti]');if(!t||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id);if(!ev)return;const sid=t.dataset.tv||t.dataset.tp||t.dataset.ti,m=(ev.team||[]).find(x=>x.s===sid);if(!m)return;
  if(t.dataset.tv)ordView(ev,m);if(t.dataset.tp)await ordPDFsave(ev,m);if(t.dataset.ti)await ordICSsave(ev,m)});
const tmLinkOld=(ev,m)=>'https://wa.me/'+phoneWA((D.staff.find(x=>x.id===m.s)||{}).tel)+'?text='+encodeURIComponent(m.msg||tmMsg(ev,m));
function gcalShort(ev,m){const w=ordWhen(ev);return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(ev.titolo+(m?' - '+m.task:''))+'&dates='+cfmt(w.S,w.allDay)+'/'+cfmt(w.E,w.allDay)+'&ctz=Europe%2FRome&location='+encodeURIComponent(ev.location||'')}
function tmMsgV3(ev,m){const s=D.staff.find(x=>x.id===m.s)||{},n=nice(String(s.nome||'').split(' ')[0]);
  return ['Ciao '+n+',','ordine di servizio: '+ev.titolo,'','Data: '+ordDate(ev),...(ordTime(ev)?['Orario: '+ordTime(ev)]:[]),...(ev.location?['Luogo: '+ev.location,'Mappa: '+mapsUrl(ev.location)]:[]),'Mansione: '+m.task,...(m.note?['','Istruzioni: '+m.note]:[]),'','📅 Aggiungi al calendario:',gcalShort(ev,m),'','Ci sei? Rispondi:','✅ Sì, ci sono','❌ No, non ci sono','','Ti allego il PDF con tutti i dettagli.','',D.imp.nome||''].join(NL)}
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!cur||cur.c!=='eventi'||!cur.id)return;const sid=t.dataset.tsv!==undefined?t.dataset.tsv:(t.dataset.tmg!==undefined?t.dataset.tmg:t.dataset.tn);if(sid===undefined)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===sid);if(!m)return;
  if(t.dataset.tsv!==undefined)m.serv=t.value;else if(t.dataset.tmg!==undefined)m.msg=t.value;
  if(t.dataset.tn!==undefined&&!m.msg){const ta=document.querySelector("[data-tmg='"+CSS.escape(sid)+"']");if(ta)ta.value=tmMsg(ev,m)}
  const a=document.querySelector("[data-tw='"+CSS.escape(sid)+"']");if(a)a.href=tmLink(ev,m)});
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id);if(!ev)return;
  if(t.dataset.tsv!==undefined||t.dataset.tmg!==undefined)await put('eventi',ev);
  if(t.dataset.tk!==undefined){const m=(ev.team||[]).find(x=>x.s===t.dataset.tk);if(m&&!m.msg){const ta=document.querySelector("[data-tmg='"+CSS.escape(m.s)+"']");if(ta)ta.value=tmMsg(ev,m)}}});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-tr]');if(!t||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===t.dataset.tr);if(!m)return;delete m.msg;await put('eventi',ev);const b=$('tmb');if(b)b.innerHTML=teamHTML(ev.id)});
function render(){const v=location.hash.slice(1)||'dashboard',view=V[v]?v:'dashboard';
  chrome();M.innerHTML=V[view]();document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+(view==='preventivo'?'preventivi':view)));
  if(view==='dashboard')chart();if(view==='preventivi'){qtext();links()}if(view==='report')rchart();if(view==='preventivo'&&PV)pvTotals()}
window.addEventListener('hashchange',()=>{filt.q='';render();scrollTo(0,0)});

async function save(name,text,type){try{await dlsave(name,new Blob([text],{type}));toast('File salvato')}catch(x){try{await navigator.clipboard.writeText(text);toast('Download non disponibile: contenuto copiato')}catch(y){toast('Non riesco a salvare il file qui')}}}
async function setLogo(file){
  try{const img=await new Promise((ok,ko)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=u});
    const k=Math.min(1,480/Math.max(img.width,img.height)),cv=document.createElement('canvas');cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
    D.imp.logo=cv.toDataURL('image/png');await saveImp();render();toast('Logo salvato')}catch(x){toast('Immagine non valida')}}

document.addEventListener('click',async e=>{const t=e.target;
  const ed=t.closest('[data-ed]');if(ed){const [c,id]=ed.dataset.ed.split(':');if(c==='todo'||D[c].some(x=>x.id===id)){edit(c,id);return}}
  const nw=t.closest('[data-new]');if(nw){const c=nw.dataset.new;edit(c,null,{...(nw.dataset.tipo?{tipo:nw.dataset.tipo,data:today}:{}),...(c==='eventi'?{data:today,stato:'Da confermare'}:{}),...(c==='preventivi'?{data:today,stato:'Bozza'}:{}),...(c==='movimenti'&&!nw.dataset.tipo?{data:today}:{})});return}
  const dy=t.closest('[data-day]');if(dy){edit('eventi',null,{data:dy.dataset.day,stato:'Da confermare'});return}
  if(t.dataset.cal){const n=+t.dataset.cal;if(n)calM.setMonth(calM.getMonth()+n);else{calM=new Date();calM.setDate(1)}render()}
  if(t.dataset.tg){const it=D.todo.find(x=>x.id===t.dataset.tg);await put('todo',{...it,fatto:t.checked});render()}
  if(t.dataset.demo!==undefined&&t.matches('[data-demo]'))loadDemo();
  if(t.matches('[data-rmdemo]'))rmDemo();
  if(t.id==='tutti'){filt.mese='';render()}
  if(t.id==='pdf'){const q=D.preventivi.find(x=>x.id===$('qtx').value);if(!q)return;toast('Preparo il PDF…');const doc=await makePDF(q);if(!doc)return;const nc=((D.clienti.find(x=>x.id===q.cliente)||{}).nome||'cliente').replace(/[^\p{L}\p{N} ._-]/gu,'');try{await dlsave('Preventivo '+nc+' '+(q.data||today)+'.pdf',doc.output('blob'));toast('PDF salvato: ora invialo con WhatsApp o email')}catch(x){toast('Salvataggio del PDF non consentito qui')}}
  if(t.id==='cpq'){try{await navigator.clipboard.writeText($('qpre').textContent);toast('Testo copiato')}catch(x){toast('Copia non consentita qui')}}
  if(t.id==='csv'){const L=D.movimenti.filter(m=>!filt.mese||m.data.startsWith(filt.mese)).sort((a,b)=>a.data.localeCompare(b.data));const q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
    save('cassa.csv',['Data;Tipo;Importo;Categoria;Metodo;Descrizione;Evento',...L.map(m=>[m.data,m.tipo,String(m.importo).replace('.',','),m.cat,m.metodo,m.desc,(D.eventi.find(e=>e.id===m.evento)||{}).titolo||''].map(q).join(';'))].join('\n'),'text/csv')}
  if(t.id==='bk')save('backup-gestionale.json',JSON.stringify(D),'application/json');
  if(t.id==='simp'){D.imp={...D.imp,nome:$('i_nome').value,tel:$('i_tel').value,email:$('i_email').value,piva:$('i_piva').value,iban:$('i_iban').value,acconto:+$('i_acc').value||30,cond:$('i_cond').value};await saveImp();render();toast('Salvato')}
  if(t.id==='impb'){try{const r=await fetch('storico-2026.csv');if(!r.ok)throw 0;prepImport(await r.text())}catch(x){toast('File storico non trovato')}}
  if(t.id==='idoit')doImport();
  if(t.dataset.v){filt.vista=t.dataset.v;try{localStorage.setItem('tf_vista',t.dataset.v)}catch(x){}render()}
  if(t.id==='ssync')syncAll();
  if(t.id==='vsync')checkSync();if(t.id==='logout'){await SB.auth.signOut();try{localStorage.removeItem(KL)}catch(x){}location.reload()}
  if(t.id==='mkev'){t.disabled=true;const n=await mkEvents(D.movimenti);render();toast(n?n+' eventi aggiunti al calendario':'Il calendario è già aggiornato')}
  if(t.id==='nologo'){D.imp.logo='';await saveImp();render()}
  if(t.id==='wipe'){const w=$('wc');if(w.dataset.ok){for(const c of COLS)for(const o of [...D[c]])await del(c,o.id);render();toast('Gestionale svuotato')}else{w.dataset.ok=1;w.innerHTML='<b class="neg">Tocca di nuovo per cancellare tutto</b>'}}
});
document.addEventListener('input',e=>{if(e.target.id==='q'){filt.q=e.target.value;const p=e.target.selectionStart;render();const q=$('q');q.focus();q.setSelectionRange(p,p)}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='mese'){filt.mese=t.value;render()}if(t.id==='fcat'){filt.cat=t.value;render()}if(t.id==='fper'){filt.per=t.value;render()}if(t.id==='fst'){filt.st=t.value;render()}if(t.id==='fanno'){filt.anno=t.value;render()}if(t.dataset.ic!==undefined||t.id==='i25')updSum();if(t.id==='impc'&&t.files[0])prepImport(await t.files[0].text());if(t.id==='qtx'){qtext();links()}
  if(t.id==='logo'&&t.files[0])setLogo(t.files[0]);
  if(t.id==='imp'&&t.files[0]){try{const o=JSON.parse(await t.files[0].text());if(!o.eventi)throw 0;let n=0;for(const c of COLS){const L=(o[c]||[]).filter(x=>x&&x.id);for(const x of L){const i=D[c].findIndex(y=>y.id===x.id);if(i<0)D[c].push(x);else D[c][i]=x}n+=L.length;if(DB)for(let i=0;i<L.length;i+=200)await up(L.slice(i,i+200).map(x=>rec(c,x)))}if(o.imp){D.imp={...D.imp,...o.imp,logo:o.imp.logo||D.imp.logo};await saveImp()}cache();render();toast('Backup importato: '+n+' elementi')}catch(x){toast('File non valido')}}});
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
const fm=$('fabm');$('fab').addEventListener('click',e=>{e.stopPropagation();fm.hidden=!fm.hidden});document.addEventListener('click',()=>{fm.hidden=true});
{const g=getTema();applyTema(g[0],g[1])}



/* ---------- ordine con link pubblico ---------- */
const ORD_BASE=(typeof ORDER_URL!=='undefined'&&ORDER_URL)||(location.origin+location.pathname.replace(/[^/]*$/,'')+'ordine.html');
const rtok=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>'abcdefghjkmnpqrstuvwxyz23456789'[b%31]).join('');
const ordUrl=m=>ORD_BASE+'?t='+m.tok;
function orderPayload(ev,m){const d=ordData(ev,m);return {studio:D.imp.nome||'',tel:D.imp.tel||'',titolo:ev.titolo,nome:d.nome,task:m.task,data:ev.data,ora:ev.ora||'',oraFine:ev.oraFine||'',location:ev.location||'',serv:d.serv,note:m.note||'',others:d.others}}
async function pushOrder(ev,m,persist){if(!m.tok){m.tok=rtok();persist=true}if(!m.srv){m.srv='Inviato';persist=true}
  if(persist)await put('eventi',ev);
  if(!DB)return false;try{const {error}=await SB.rpc('crea_ordine',{t:m.tok,d:orderPayload(ev,m)});if(error)throw error;return true}catch(e){console.error(e);toast('Ordine non aggiornato online');return false}}
let _pt;const schedPush=(ev,m)=>{clearTimeout(_pt);_pt=setTimeout(()=>pushOrder(ev,m,false),800)};
const tmLink=(ev,m)=>waUrl(phoneWA((D.staff.find(x=>x.id===m.s)||{}).tel),m.msg||tmMsg(ev,m));
function tmMsg(ev,m){if(!m.tok)m.tok=rtok();const s=D.staff.find(x=>x.id===m.s)||{},n=nice(String(s.nome||'').split(' ')[0]);
  return ICO(['Ciao '+n+',','ordine di servizio: *'+B(ev.titolo)+'*','',
    '🗓️ Data: *'+B(ordDate(ev))+'*',
    ...(ordTime(ev)?['⏰ Orario: *'+B(ordTime(ev))+'*']:[]),
    ...(ev.location?['📍 Luogo: *'+B(ev.location)+'*']:[]),
    'Mansione: '+B(m.task),
    ...(m.note?['','📝 Istruzioni: '+B(m.note)]:[]),
    '','📋 Apri l’ordine completo, aggiungilo al calendario e conferma qui:',ordUrl(m),
    '',D.imp.nome||''].join(NL))}
document.addEventListener('click',e=>{const t=e.target.closest('[data-tw]');if(!t||!cur||cur.c!=='eventi'||!cur.id)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===t.dataset.tw);if(m)pushOrder(ev,m,true)},true);
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!cur||cur.c!=='eventi'||!cur.id)return;const sid=t.dataset.tn!==undefined?t.dataset.tn:t.dataset.tsv;if(sid===undefined)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===sid);if(m&&m.tok)schedPush(ev,m)});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!cur||cur.c!=='eventi'||!cur.id)return;if(t.dataset.tk===undefined&&t.dataset.tsv===undefined&&t.dataset.tn===undefined)return;const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===(t.dataset.tk||t.dataset.tsv||t.dataset.tn));if(m&&m.tok)setTimeout(()=>schedPush(ev,m),300)});
let _polling=false;
async function pollStati(){if(!DB||_polling)return;_polling=true;try{
  const gl=D.eventi.filter(e=>e.tokGal&&e.galSt!=='Letto');
  if(gl.length){try{const r=await SB.rpc('get_stati',{ts:gl.map(e=>e.tokGal)});
    if(r&&r.data)for(const x of r.data){const ev=gl.find(e=>e.tokGal===x.token);if(ev&&x.stato!=='Inviato'&&ev.galSt!==x.stato){ev.galSt=x.stato;await put('eventi',ev);toast('Galleria aperta: '+ev.titolo)}}}catch(x){console.error(x)}}
  const list=[];for(const ev of D.eventi)for(const m of (ev.team||[]))if(m.tok&&ev.data>=add(-2))list.push([ev,m]);if(!list.length)return;
  const {data,error}=await SB.rpc('get_stati',{ts:list.map(x=>x[1].tok)});if(error||!data)return;let ch=0;
  for(const r of data){const pr=list.find(x=>x[1].tok===r.token);if(!pr)continue;const [ev,m]=pr;if(r.stato===m.srv)continue;m.srv=r.stato;let ns=m.stato;
    if(r.stato==='Presente'||r.stato==='Non disponibile')ns=r.stato;else if(r.stato==='Letto'&&(m.stato==='Da inviare'||m.stato==='Inviato'))ns='Ha letto';
    if(ns!==m.stato){m.stato=ns}await put('eventi',ev);ch++;const nome=nice((D.staff.find(x=>x.id===m.s)||{}).nome||'');toast(nome+': '+({Presente:'Sì, ci sono',['Non disponibile']:'No, non ci sono',Letto:'ha letto l’ordine'})[r.stato])}
  if(ch&&!dlg.open)render()}catch(e){console.error(e)}finally{_polling=false}}

/* ---------- elimina preventivo ---------- */
async function delPrev(id,btn){
  if(!D.preventivi.some(x=>x.id===id))return;
  if(btn&&!btn.dataset.ok){btn.dataset.ok='1';const old=btn.textContent;btn.textContent='Tocca per confermare';btn.classList.add('ko');
    setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent=old;btn.classList.remove('ko')}},4000);return}
  await del('preventivi',id);
  if(PV&&PV.id===id){PV=null;if(location.hash.slice(1)==='preventivo'){location.hash='preventivi';toast('Preventivo eliminato');return}}
  toast('Preventivo eliminato');render();
}
document.addEventListener('click',e=>{const t=e.target.closest('[data-qdel]');if(!t)return;
  e.preventDefault();e.stopPropagation();delPrev(t.dataset.qdel,t)},true);

/* ---------- altri temi ---------- */
THEMES.push(
 ['nero','Nero assoluto','Nero pieno, ottimo sullo schermo del telefono','#000000','#0a0a0a','#60a5fa'],
 ['carbone','Carbone','Scuro monocromatico, senza colore','#121214','#1b1b20','#e2e8f0'],
 ['porpora','Porpora','Scuro con viola profondo','#0b0612','#150c22','#a78bfa'],
 ['rubino','Rubino','Scuro con rosso acceso','#110708','#1b0d10','#f43f5e'],
 ['ghiaccio','Ghiaccio','Chiaro e freddo, molto pulito','#f1f5f9','#ffffff','#0ea5e9'],
 ['sabbia','Sabbia','Chiaro e caldo, stile editoriale','#f6f1e9','#fffdf9','#b4793a']);

document.head.insertAdjacentHTML('beforeend','<style>'+`
:root[data-tema=nero]{color-scheme:dark;--bg:#000;--pn:#0a0a0a;--pn2:#141414;--ln:#272727;--ink:#fafafa;--mu:#a1a1a1;--ac:#60a5fa;--ac2:#2563eb;--hero:linear-gradient(135deg,#3b82f6,#1e3a8a)}
:root[data-tema=nero] body{background:var(--bg)}
:root[data-tema=nero] .card,:root[data-tema=nero] .kpi{box-shadow:none}
:root[data-tema=carbone]{color-scheme:dark;--bg:#121214;--pn:#1b1b20;--pn2:#232329;--ln:#33333b;--ink:#f0f0f4;--mu:#9e9eac;--ac:#e2e8f0;--ac2:#94a3b8;--hero:linear-gradient(135deg,#3f3f46,#18181b)}
:root[data-tema=carbone] .btn.p,:root[data-tema=carbone] .th.on::after{color:#101013}
:root[data-tema=carbone] .kpi.hero{color:#f0f0f4}
:root[data-tema=porpora]{color-scheme:dark;--bg:#0b0612;--pn:#150c22;--pn2:#1f1333;--ln:#33204f;--ink:#f0e9fb;--mu:#a596c2;--ac:#a78bfa;--ac2:#6d28d9;--hero:linear-gradient(135deg,#8b5cf6,#4c1d95)}
:root[data-tema=rubino]{color-scheme:dark;--bg:#110708;--pn:#1b0d10;--pn2:#261317;--ln:#3d1f24;--ink:#fdeced;--mu:#c0969b;--ac:#f43f5e;--ac2:#9f1239;--hero:linear-gradient(135deg,#e11d48,#7f1d1d)}
:root[data-tema=ghiaccio]{color-scheme:light;--bg:#f1f5f9;--pn:#fff;--pn2:#f8fafc;--ln:#e2e8f0;--ink:#0f172a;--mu:#64748b;--ac:#0ea5e9;--ac2:#0369a1;--hero:linear-gradient(135deg,#0ea5e9,#0369a1)}
:root[data-tema=ghiaccio] .card,:root[data-tema=ghiaccio] .kpi{box-shadow:0 10px 30px -24px rgba(15,23,42,.4)}
:root[data-tema=sabbia]{color-scheme:light;--bg:#f6f1e9;--pn:#fffdf9;--pn2:#f1e9dc;--ln:#e3d7c4;--ink:#2a2318;--mu:#7a6a52;--ac:#b4793a;--ac2:#8a5520;--hero:linear-gradient(135deg,#c08445,#7c4a1c)}
:root[data-tema=sabbia] .card,:root[data-tema=sabbia] .kpi{box-shadow:0 10px 30px -26px rgba(80,55,20,.45)}
.btn.qx{color:var(--ne);border-color:color-mix(in srgb,var(--ne) 40%,var(--ln))}
.btn.qx.ko{background:var(--ne);color:#fff;border-color:var(--ne)}
#bgx{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
#bgx video,#bgx .im{width:100%;height:100%;object-fit:cover}
:root.has-bg body{background-color:transparent}
:root.has-bg .card,:root.has-bg .kpi,:root.has-bg nav,:root.has-bg header{background-color:color-mix(in srgb,var(--pn) 82%,transparent);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}
:root.has-bg .card,:root.has-bg .kpi{border-color:color-mix(in srgb,var(--ink) 14%,var(--ln))}
.sfg{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:10px 0}
.sfg .tm{text-align:left}
`+'</style>');

/* ---------- sfondo dell'app ---------- */
function temaChiaro(){try{const d=document.createElement('div');d.style.cssText='background:var(--bg);display:none';document.body.appendChild(d);const c=getComputedStyle(d).backgroundColor;d.remove();const m=(c||'').match(/\d+/g);if(!m)return false;return (0.299*+m[0]+0.587*+m[1]+0.114*+m[2])>140}catch(x){return false}}
const SFT=[['no','Nessuno','Solo il colore del tema'],['logo','Il mio logo','Il logo in filigrana dietro le schede'],['img','Immagine','Una pagina del catalogo o un indirizzo tuo'],['video','Video','Un video breve, senza audio, in ripetizione']];
const sf=()=>Object.assign({tipo:'no',src:'',op:14},D.imp.sfondo||{});
function applySfondo(){
  const s=sf();let el=document.getElementById('bgx');
  if(!el){el=document.createElement('div');el.id='bgx';document.body.insertBefore(el,document.body.firstChild)}
  el.textContent='';
  document.documentElement.classList.toggle('has-bg',s.tipo!=='no');
  if(s.tipo==='no')return;
  const op=Math.max(0,Math.min(100,+s.op||0))/100;
  if(s.tipo==='video'){
    const v=document.createElement('video');
    v.loop=true;v.muted=true;v.defaultMuted=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('muted','');v.preload='auto';
    v.style.opacity=op;v.src=s.src||'sfondo.mp4';
    v.addEventListener('error',()=>{el.textContent='';toast('Video di sfondo non trovato')});
    el.appendChild(v);
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){const pr=v.play();if(pr&&pr.catch)pr.catch(()=>{})}
    return;
  }
  const url=s.tipo==='logo'?(D.imp.logo||''):(s.src||'');
  if(!url){document.documentElement.classList.remove('has-bg');return}
  const d=document.createElement('div');d.className='im';
  d.style.cssText='opacity:'+op+';background-image:url("'+String(url).replace(/"/g,'%22')+'");background-position:center 42%;background-repeat:no-repeat;background-size:'+(s.tipo==='logo'?'min(86%,620px) auto':'cover');
  if(s.tipo==='logo'&&temaChiaro())d.style.filter='invert(1)';
  el.appendChild(d);
}
const sfCard=()=>{const s=sf();return novCard()+gcCard()+bkCard()+updCard()+pdfCard()+icoCard()+`<div class="card"><h3>Sfondo dell’app</h3><p class='note'>Dietro le schede. Con uno sfondo attivo le schede diventano leggermente trasparenti.</p>
<div class='sfg'>${SFT.map(([id,n,d])=>`<button type='button' class='tm${s.tipo===id?' on':''}' data-sf='${id}' aria-pressed='${s.tipo===id}'><strong>${n}</strong><small>${d}</small></button>`).join('')}</div>
${s.tipo==='img'?`<label class='fl'>Pagina del catalogo<select id='sfpg'><option value=''>Indirizzo personalizzato</option>${PGN.map(n=>`<option value='cat-pag${n}.jpg'${s.src==='cat-pag'+n+'.jpg'?' selected':''}>${n}. ${PGT[n-1]}</option>`).join('')}</select></label>
<label class='fl'>Indirizzo dell’immagine<input id='sfsrc' value='${esc(s.src)}' placeholder='Es. sfondo.jpg oppure https://…'></label>`:''}
${s.tipo==='video'?`<label class='fl'>Indirizzo del video<input id='sfsrc' value='${esc(s.src)}' placeholder='sfondo.mp4'></label><p class='note'>Carica un .mp4 corto e leggero (meglio sotto i 10 MB) insieme agli altri file del sito, poi scrivi qui il suo nome. Parte senza audio e si ripete; sul telefono consuma più batteria.</p>`:''}
${s.tipo==='logo'&&!D.imp.logo?`<p class='note'>Carica prima il logo qui sotto.</p>`:''}
${s.tipo!=='no'?`<label class='fl'>Intensità: <b id='sfov'>${+s.op}%</b><input type='range' id='sfop' min='3' max='60' value='${+s.op}' style='width:100%'></label>`:''}
</div>`};
const _vi2=V.impostazioni;V.impostazioni=function(){return _vi2().replace('<div class="card"><h3>Logo</h3>',sfCard()+'<div class="card"><h3>Logo</h3>')};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-sf]');if(!b)return;
  D.imp.sfondo=Object.assign(sf(),{tipo:b.dataset.sf});
  if(b.dataset.sf==='img'&&!D.imp.sfondo.src)D.imp.sfondo.src='cat-pag1.jpg';
  if(b.dataset.sf==='video'&&!D.imp.sfondo.src)D.imp.sfondo.src='sfondo.mp4';
  applySfondo();render();await saveImp()});
document.addEventListener('input',e=>{const t=e.target;
  if(t.id==='sfop'){D.imp.sfondo=Object.assign(sf(),{op:+t.value});const v=$('sfov');if(v)v.textContent=t.value+'%';applySfondo()}
  if(t.id==='sfsrc'){D.imp.sfondo=Object.assign(sf(),{src:t.value.trim()})}});
document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='sfop'){applySfondo();await saveImp()}
  if(t.id==='sfsrc'){applySfondo();await saveImp()}
  if(t.id==='sfpg'&&t.value){D.imp.sfondo=Object.assign(sf(),{src:t.value});applySfondo();render();await saveImp()}});

/* ---------- acconti e saldi ---------- */
IC.acconti='M12 8c4.4 0 8-1.1 8-2.5S16.4 3 12 3 4 4.1 4 5.5 7.6 8 12 8zM4 5.5v13C4 19.9 7.6 21 12 21s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5';
(NAV.find(g=>g[0]==='Denaro e studio')||[0,[]])[1].unshift(['acconti','Acconti']);
document.head.insertAdjacentHTML('beforeend','<style>'+`
.accb{height:8px;border-radius:99px;background:var(--pn2);overflow:hidden;margin:10px 0 4px}
.accb i{display:block;height:100%;background:linear-gradient(90deg,var(--ac),var(--ac2))}
.accn{display:flex;flex-wrap:wrap;gap:14px 26px;margin:8px 0 2px}
.accn div{min-width:92px}.accn span{display:block;font-size:12px;color:var(--mu)}
.accn b{font-size:19px;font-family:Archivo,Inter,sans-serif}
.accr{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--ln);font-size:14px;flex-wrap:wrap}
.accr .dt{color:var(--mu);min-width:92px}.accr .im{font-weight:600;margin-left:auto}
.acca{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.acca a.btn,.accr a.btn{text-decoration:none;color:inherit;display:inline-flex;align-items:center}
.accr a.btn,.accr .btn{min-height:34px;padding:0 12px}
.late{color:var(--ne);font-weight:600}
`+'</style>');

const B=x=>String(x??'').replace(/\*/g,'∗');
const dmy=x=>x?pd(x).toLocaleDateString('it-IT'):'';
const accDi=eid=>D.movimenti.filter(m=>m.evento===eid&&m.tipo==='Entrata').sort((a,b)=>(a.data||'').localeCompare(b.data||''));
const r2=n=>Math.round((+n||0)*100)/100;
function accRighe(){return D.eventi.filter(e=>(+e.prezzo||0)>0).map(e=>{const tot=r2(e.prezzo),pg=r2(pagato(e.id));return {e,tot,pg,res:r2(tot-pg)}})}
function accSel(){const f=filt.acc||'aperti';let L=accRighe();
  if(f==='aperti')L=L.filter(o=>o.res>0.004&&o.e.stato!=='Annullato');
  else if(f==='saldati')L=L.filter(o=>o.res<=0.004);
  return L.sort((a,b)=>f==='saldati'?(b.e.data||'').localeCompare(a.e.data||''):(a.e.data||'').localeCompare(b.e.data||''))}
function accMsg(o){const c=D.clienti.find(x=>x.id===o.e.cliente)||{},n=nice(String(c.nome||'').split(' ')[0]),L=accDi(o.e.id);
  return ICO([n?'Ciao '+n+',':'Buongiorno,','ti scrivo per *'+B(o.e.titolo)+'*'+(o.e.data?' del *'+dmy(o.e.data)+'*':'')+'.','',
    '💶 Totale concordato: *'+eur(o.tot)+'*',
    ...(L.length?L.map(m=>'✅ '+(m.cat==='Saldo'?'Saldo':'Acconto')+' del '+dmy(m.data)+': *'+eur(m.importo)+'*'):['ℹ️ Nessun acconto ricevuto finora.']),
    '⏳ Resta da saldare: *'+eur(o.res)+'*','',
    ...(D.imp.iban?['🏦 Puoi usare questo IBAN:',String(D.imp.iban).replace(/\s+/g,'').replace(/(.{4})/g,'$1 ').trim(),'']:[]),
    'Grazie!',D.imp.nome||''].join(NL))}
function accRic(o,m){const c=D.clienti.find(x=>x.id===o.e.cliente)||{},n=nice(String(c.nome||'').split(' ')[0]);
  return ICO([n?'Ciao '+n+',':'Buongiorno,','✅ ho registrato '+(m.cat==='Saldo'?'il saldo':'l’acconto')+' di *'+eur(m.importo)+'* del '+dmy(m.data)+' per *'+B(o.e.titolo)+'*.',
    o.res>0.004?'⏳ Resta da saldare: *'+eur(o.res)+'*.':'🎉 Il servizio risulta saldato per intero.','','Grazie!',D.imp.nome||''].join(NL))}
const accWa=(o,txt)=>{const c=D.clienti.find(x=>x.id===o.e.cliente)||{},t=phoneWA(c.tel);
  return t?waUrl(t,txt):''};
V.acconti=function(){
  const f=filt.acc||'aperti',TL=accSel(),L=TL.slice(0,60),ap=accRighe().filter(o=>o.res>0.004&&o.e.stato!=='Annullato');
  const tres=r2(ap.reduce((a,o)=>a+o.res,0)),tpag=r2(ap.reduce((a,o)=>a+o.pg,0)),lat=ap.filter(o=>o.e.data&&o.e.data<today).length;
  const sel=`<select id="facc" class="btn">${[['aperti','Da incassare'],['saldati','Gia saldati'],['tutti','Tutti i lavori']].map(([v,n])=>`<option value="${v}"${f===v?' selected':''}>${n}</option>`).join('')}</select>`;
  return head('Acconti e saldi','Ogni lavoro con il totale, gli acconti ricevuti e quanto resta da incassare.',`<button class="btn" id="occhio" aria-label="${occhio()?'Mostra':'Nascondi'} gli importi" title="${occhio()?'Mostra':'Nascondi'} gli importi">${SVGEYE(!occhio())}</button> `+sel)+
  `<div class="kpis"><div class="kpi hero"><span>Da incassare</span><b>${eur(tres)}</b></div><div class="kpi"><span>Acconti gia ricevuti</span><b>${eur(tpag)}</b></div><div class="kpi"><span>Lavori in sospeso</span><b>${ap.length}</b></div><div class="kpi"><span>Data gia passata</span><b${lat?' class="late"':''}>${lat}</b></div></div>`+
  (L.length?L.map(o=>{
    const cl=D.clienti.find(x=>x.id===o.e.cliente)||{},L2=accDi(o.e.id),pc=o.tot?Math.min(100,Math.round(o.pg/o.tot*100)):0;
    const late=o.res>0.004&&o.e.data&&o.e.data<today;
    const wa=accWa(o,accMsg(o));
    return `<div class="card"><div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:200px"><h3>${esc(o.e.titolo)}</h3><p class="note" style="margin:4px 0 0">${cl.nome?esc(cl.nome)+' &middot; ':''}${o.e.data?`<span class="${late?'late':''}">${fd(o.e.data)}</span>`:'senza data'} ${tag(o.e.stato)}</p></div></div>
    <div class="accb"><i style="width:${pc}%"></i></div>
    <div class="accn"><div><span>Totale</span><b>${eur(o.tot)}</b></div><div><span>Incassato</span><b>${eur(o.pg)}</b></div><div><span>Residuo</span><b class="${o.res>0.004?'late':''}">${eur(o.res)}</b></div><div><span>Pagato</span><b>${pc}%</b></div>${compEv(o.e.id)?`<div><span>Compensi staff</span><b>- ${eur(compEv(o.e.id))}</b></div><div><span>Netto tuo</span><b>${eur(nettoEv(o.e.id))}</b></div>`:''}</div>
    ${o.res<-0.004?`<p class="incw">Incassato ${eur(o.pg)} contro un totale di ${eur(o.tot)}: ${eur(-o.res)} di troppo. Togli l’incasso sbagliato qui sotto oppure <button type="button" class="btn" data-inc="fix" data-e="${esc(o.e.id)}">porta il totale a ${eur(o.pg)}</button>.</p>`:''}
    ${L2.length?L2.map(m=>{const w=accWa(o,accRic(o,m));return `<div class="accr"><span class="dt">${dmy(m.data)}</span><span>${esc(m.cat||'Acconto')}${m.metodo&&m.metodo!=='Non indicato'?' &middot; '+esc(m.metodo):''}</span><span class="im">${eur(m.importo)}</span><button type="button" class="btn" data-ed="movimenti:${esc(m.id)}">Modifica</button><button type="button" class="btn" data-inc="del" data-m="${esc(m.id)}" data-e="${esc(o.e.id)}">Elimina</button>${w?`<a class="btn" href="${esc(w)}" target="_blank" rel="noopener">Ricevuta</a>`:''}</div>`}).join(''):'<div class="accr"><span class="dt">Nessun acconto registrato</span></div>'}
    <div class="acca"><button type="button" class="btn p" data-ac="add" data-e="${esc(o.e.id)}">+ Registra acconto</button>${o.res>0.004?(wa?`<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">Promemoria WhatsApp</a>`:'')+`<button type="button" class="btn" data-ac="copy" data-e="${esc(o.e.id)}">Copia testo</button>`:''}<button type="button" class="btn" data-ed="eventi:${esc(o.e.id)}">Apri evento</button></div>${o.res>0.004&&!wa?'<p class="note" style="margin:8px 0 0">Per il promemoria su WhatsApp aggiungi il telefono del cliente.</p>':''}</div>`}).join('')
   :`<div class="card"><div class="empty">${f==='aperti'?'Nessun lavoro in sospeso: tutto incassato.':'Nessun lavoro da mostrare.'}</div></div>`)+
  (TL.length>L.length?`<div class="card"><p class="note" style="margin:0">Mostrati i 60 piu recenti su ${TL.length}. Per i lavori aperti usa il filtro «Da incassare».</p></div>`:'')};
document.addEventListener('change',e=>{if(e.target.id==='facc'){filt.acc=e.target.value;render()}});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-ac]');if(!t)return;
  const o=accRighe().find(x=>x.e.id===t.dataset.e);if(!o)return;
  if(t.dataset.ac==='add'){const pr=o.pg>0.004;edit('movimenti',null,{tipo:'Entrata',data:today,evento:o.e.id,cat:pr?'Saldo':'Acconto',
    importo:r2(pr?o.res:Math.min(o.res,o.tot*((+D.imp.acconto||30)/100))),desc:o.e.titolo,metodo:'Bonifico'})}
  if(t.dataset.ac==='copy'){try{await navigator.clipboard.writeText(accMsg(o));toast('Testo copiato')}catch(x){toast('Copia non consentita qui')}}});

/* ---------- invio del preventivo con il PDF allegato ---------- */
function pvNome(q){const nc=((D.clienti.find(x=>x.id===q.cliente)||{}).nome||'cliente').replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'cliente';
  return 'Preventivo '+nc+' '+(q.data||today)+'.pdf'}
function puoCondividere(){try{return !!(navigator.share&&navigator.canShare&&navigator.canShare({files:[new File([new Blob(['x'],{type:'application/pdf'})],'p.pdf',{type:'application/pdf'})]}))}catch(x){return false}}
let PVC={k:null,f:null};
async function sharePrev(q,txt){
  if(!q)return;
  const k=JSON.stringify([q.id,q.cliente,q.data,q.scadenza,q.righe,q.sconto,q.scontoTipo,q.iva,q.acconto,q.note,q.pag]);
  if(!puoCondividere()){
    toast('Preparo il PDF…');const doc=await makePDF(q);if(!doc)return;
    try{await dlsave(pvNome(q),doc.output('blob'));toast('Su questo dispositivo il PDF non si allega da solo: l’ho scaricato, allegalo tu')}
    catch(x){toast('Salvataggio del PDF non consentito qui')}
    return}
  const vai=async f=>{try{await navigator.share({files:[f],title:pvNome(q).replace(/\.pdf$/,''),text:txt});return 1}
    catch(e){if(e&&e.name==='AbortError')return 1;if(e&&e.name==='NotAllowedError')return 0;console.error(e);toast('Condivisione non riuscita');return 1}};
  if(PVC.k===k&&PVC.f){if(await vai(PVC.f))return}
  toast('Preparo il PDF…');
  const doc=await makePDF(q);if(!doc)return;
  const f=new File([doc.output('blob')],pvNome(q),{type:'application/pdf'});PVC={k,f};
  if(!await vai(f))toast('PDF pronto: tocca di nuovo «Invia con PDF»');
}
document.addEventListener('click',async e=>{
  const t=e.target.closest('#shq');if(!t)return;
  const sel=$('qtx');const q=sel&&D.preventivi.find(x=>x.id===sel.value);
  if(!q){toast('Scegli prima un preventivo');return}
  const pre=$('qpre');await sharePrev(q,pre?pre.textContent:'')});

/* ---------- versione e novita ---------- */
const VER='3.1.1';
const NOVITA=[
 ['3.1.1','17 dicembre 2026',[
  'Google Calendar: il permesso resta salvato e non si riaprono piu finestre di accesso da sole.']],
 ['3.1.0','17 dicembre 2026',[
  'Collegamento con Google Calendar nei due sensi: quello che crei qui compare la, quello che sposti o scrivi la torna qui.',
  'Si sincronizza da sola a ogni apertura; puoi scegliere il calendario o farne creare uno dedicato.']],
 ['3.0.0','17 dicembre 2026',[
  'Copie di sicurezza automatiche ogni settimana, con ripristino e invio del file su Telegram.',
  'Rete di sicurezza sugli aggiornamenti: se un file nuovo non parte, torna da sola la versione che funzionava.',
  'Gli incassi di un lavoro si registrano solo dentro l’evento: da Cassa vieni portato li con l’importo gia scritto.',
  'Scheda cliente con tutti i suoi lavori, fatturato e residuo; elenco «da risentire» dopo nove mesi.',
  'Nuovo strumento che costruisce la rubrica dai titoli dei lavori che si ripetono.']],
 ['2.9.2','17 dicembre 2026',[
  'Il controllo dei doppioni trova anche le copie con date diverse, e mostra a quale evento appartengono.',
  'Nuovo elenco degli eventi incassati piu del loro prezzo: li dove il mese si gonfia.',
  'Se un salvataggio online non riesce te lo dico subito, cosi una cancellazione non torna indietro alla ricarica.']],
 ['2.9.1','17 dicembre 2026',[
  'Tolto il secondo pulsante «Registra incasso» nella scheda evento, che creava movimenti doppi.',
  'In Cassa c’e il controllo dei doppioni: trova i movimenti registrati due volte e ti fa togliere le copie.']],
 ['2.9.0','17 dicembre 2026',[
  'Cruscotto: puoi contare per incassi oppure per eventi, cosi vedi il valore dei lavori del periodo invece dei soldi entrati.',
  'Nel conteggio per incassi viene indicata la quota non collegata a nessun evento.']],
 ['2.8.1','16 dicembre 2026',[
  'Cruscotto con il periodo scelto da te: questo mese, quest’anno, ultimi 12 mesi o dall’inizio. Fatturato, spese e netto si riferiscono tutti allo stesso periodo.']],
 ['2.8.0','16 dicembre 2026',[
  'Compenso per ogni collaboratore dell’evento, con un tocco lo registri come uscita e scala dal saldo.',
  'Nella scheda dell’evento e negli acconti compaiono Compensi staff e Netto tuo.',
  'Nel cruscotto il fatturato mostra anche il netto dell’anno, e c’e il riquadro Da pagare allo staff.']],
 ['2.7.0','14 dicembre 2026',[
  'Ogni evento puo avere il suo colore nel calendario, scelto nella sua scheda; se non lo scegli prende quello del cliente.']],
 ['2.6.0','14 dicembre 2026',[
  'Dentro la scheda di ogni evento c’e Incassi e saldo: vedi totale, incassato e residuo, elimini un incasso sbagliato e ne registri uno nuovo senza passare dalla cassa.',
  'Quando gli incassi superano il totale il gestionale lo segnala e propone di allineare il totale.',
  'Gli acconti si eliminano anche dalla sezione Acconti.']],
 ['2.5.1','14 dicembre 2026',[
  'Quando un catalogo PDF non contiene testo da leggere il gestionale lo dice chiaramente, invece di mostrare un elenco vuoto.']],
 ['2.5.0','14 dicembre 2026',[
  'Quando carichi un catalogo PDF il gestionale ne legge i servizi con i prezzi e te li propone: controlli e li aggiungi al listino.',
  'Ogni servizio resta legato alla sua pagina del catalogo, che nei preventivi si allega da sola.',
  'Il pulsante «Ricava i servizi» rifa la lettura anche sui cataloghi gia caricati.']],
 ['2.4.0','14 dicembre 2026',[
  'Piu cataloghi: carichi un PDF dalla sezione Catalogo, diventa pagine da allegare ai preventivi e resta scaricabile.',
  'Nel preventivo le pagine da allegare sono divise per catalogo.',
  'Nel catalogo pacchetti ogni voce si duplica, per creare in fretta le varianti.']],
 ['2.3.0','14 dicembre 2026',[
  'Nuova scheda Aggiornamento nelle impostazioni: carichi i file dell’aggiornamento da qui e vanno su GitHub da soli, con controllo di validita e ritorno alla versione precedente.']],
 ['2.2.0','14 dicembre 2026',[
  'Cruscotto: saldo cassa netto e fatturato lordo dell’anno, con le spese sotto.',
  'Pulsante a forma di occhio per nascondere tutti gli importi, come nelle app della banca.']],
 ['2.1.2','14 dicembre 2026',[
  'La tua firma scritta a mano si carica nelle impostazioni e compare su ogni preventivo.']],
 ['2.1.1','14 dicembre 2026',[
  'Il logo sulla copertina del PDF viene ripulito dal fondo e ingrandito, senza piu il riquadro scuro.']],
 ['2.1.0','14 dicembre 2026',[
  'PDF del preventivo rifatto: copertina fotografica con il logo, tabella con quantita e prezzi, totali con acconto e rimanenza, spazio per le firme.',
  'Nelle impostazioni scegli la foto di copertina e l’intestatario che compare sul PDF.']],
 ['2.0.2','13 dicembre 2026',[
  'WhatsApp dal computer si apre nel browser invece che nell’app, cosi le icone non si rompono.',
  'Nuova scelta nelle impostazioni fra icone complete, semplici o nessuna.']],
 ['2.0.1','13 dicembre 2026',[
  'Consegna: i pulsanti sono diventati link veri, cosi si aprono anche da iPhone.',
  'Corrette le icone del messaggio della galleria, che uscivano come codice.']],
 ['2.0.0','13 dicembre 2026',[
  'Calendario: sul telefono si legge il titolo di ogni evento e ogni cliente ha il suo colore.',
  'Cruscotto: cinque modi di vedere il grafico dei mesi, con il saldo di ogni mese sotto.',
  'Nuova sezione Consegna: link della galleria per ogni evento, pagina di consegna e invio al cliente.',
  'Questa scheda, con il numero di versione e le novita di ogni aggiornamento.']],
 ['1.4.0','13 dicembre 2026',[
  'Preventivi: «Invia con PDF» allega davvero il PDF su WhatsApp dal telefono.',
  'Messaggi di ordini, preventivi e acconti con grassetto e icone.']],
 ['1.3.0','13 dicembre 2026',[
  'Nuova sezione Acconti: residuo per ogni evento, promemoria e ricevute su WhatsApp.']],
 ['1.2.0','13 dicembre 2026',[
  'Sei temi nuovi e sfondo dell’app con logo, immagine o video.',
  'I preventivi si eliminano dalla lista e dalla loro pagina.']],
 ['1.1.0','13 dicembre 2026',[
  'Gestionale su sito tuo, con archivio Supabase e accesso con email.',
  'Ordine di lavoro con link: lettura e risposta del collaboratore tracciate da sole.',
  'Notifica su Telegram quando un collaboratore risponde.']],
 ['1.0.0','10 dicembre 2026',[
  'Prima versione: calendario, eventi, clienti, preventivi in PDF, catalogo, staff, cassa e report.']]];
const novCard=()=>`<div class="card"><h3>Novita · versione ${VER}</h3>`+NOVITA.map(([v,d,L],i)=>i
  ?`<details class="nov"><summary>Versione ${v} · ${d}</summary><ul>${L.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`
  :`<p class="note" style="margin:0">Aggiornata il ${d}</p><ul>${L.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`).join('')+`</div>`;

/* ---------- colori dei clienti ---------- */
const COLORI=[['','Automatico'],['#2563eb','Blu'],['#0891b2','Turchese'],['#059669','Verde'],['#65a30d','Lime'],['#d97706','Ambra'],['#ea580c','Arancio'],['#dc2626','Rosso'],['#db2777','Fucsia'],['#c026d3','Magenta'],['#7c3aed','Viola'],['#4f46e5','Indaco'],['#64748b','Grigio']];
const PAL=COLORI.slice(1).map(x=>x[0]);
const COLORIEV=[['','Come il cliente'],...COLORI.slice(1)];
function cliCol(e){if(e&&e.colore)return e.colore;
  const c=D.clienti.find(x=>x.id===(e&&e.cliente));if(!c)return '#64748b';if(c.colore)return c.colore;
  let h=0;const id=String(c.id);for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return PAL[h%PAL.length]}

/* ---------- viste del grafico ---------- */
const DASHV=[['barre','Entrate e uscite'],['saldo','Saldo del mese'],['cum','Saldo cumulato'],['linee','Andamento a linee'],['conf','Confronto con l’anno prima']];
const LEG={barre:[['#35c07f','Entrate'],['#ff6b6b','Uscite'],['currentColor','Saldo']],saldo:[['#35c07f','Mesi in attivo'],['#ff6b6b','Mesi in passivo']],cum:[['var(--ac)','Saldo cumulato']],linee:[['#35c07f','Entrate'],['#ff6b6b','Uscite']],conf:[['var(--ac)','Entrate di quest’anno'],['currentColor','Stesso mese l’anno prima']]};
const BASI=[['cassa','Per incassi'],['evento','Per eventi']];
const getBase=()=>{try{return localStorage.getItem('tf_base')||'cassa'}catch(x){return 'cassa'}};
document.addEventListener('change',e=>{if(e.target.id==='dbase'){try{localStorage.setItem('tf_base',e.target.value)}catch(x){}render()}});
const PERIODI=[['mese','Questo mese'],['anno','Quest’anno'],['12m','Ultimi 12 mesi'],['tutto','Dall’inizio']];
const PERL={mese:'di questo mese',anno:'di quest’anno','12m':'degli ultimi 12 mesi',tutto:'dall’inizio'};
const getPer=()=>{try{return localStorage.getItem('tf_per')||'anno'}catch(x){return 'anno'}};
document.addEventListener('change',e=>{if(e.target.id==='dperiodo'){try{localStorage.setItem('tf_per',e.target.value)}catch(x){}render()}});
const getDashV=()=>{try{return localStorage.getItem('tf_dashv')||'barre'}catch(x){return 'barre'}};
const annoPrima=k=>{const [y,m]=k.split('-');return (+y-1)+'-'+m};
document.addEventListener('change',e=>{if(e.target.id==='dashv'){try{localStorage.setItem('tf_dashv',e.target.value)}catch(x){}render()}});

document.head.insertAdjacentHTML('beforeend','<style>'+`
.ver{font-size:11px;color:var(--mu);padding:0 18px 16px}
.nov summary{cursor:pointer;min-height:36px;display:flex;align-items:center;color:var(--mu);font-size:14px}
.nov ul,.card>ul{margin:6px 0 10px;padding-left:20px}.card>ul li,.nov li{margin:4px 0}
.chh{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.chh h3{margin:0}
.msal{display:grid;grid-template-columns:repeat(auto-fit,minmax(66px,1fr));gap:6px;margin-top:14px}
.msal div{text-align:center;background:var(--pn2);border-radius:10px;padding:7px 4px}
.msal span{display:block;font-size:11px;color:var(--mu);text-transform:capitalize}
.msal b{font-size:12px}
.cal .ev,.cal .ev.c,.cal .ev.x,.cal .ev.w{background:color-mix(in srgb,var(--evc,var(--ac)) 18%,transparent);border-left:3px solid var(--evc,var(--ac));color:var(--ink)}
.cal .ev em{font-style:normal;opacity:.7;margin-right:4px}
.cal .ev.x{opacity:.55;text-decoration:line-through}
.cal .ev.w{border-left-style:dotted}
.cal .pium{display:block;font-size:11px;color:var(--mu);margin-top:3px}
@media(max-width:600px){
 .cal{gap:4px}
 .cal .day{min-height:94px;padding:4px}
 .cal .day b{font-size:11px}
 .cal .ev{font-size:9.5px;line-height:1.35;padding:1px 3px;margin-top:2px;border-left-width:2px;border-radius:4px;height:auto}
 .cal .ev em{display:none}
 .cal .pium{font-size:9px;margin-top:2px}
 .msal{grid-template-columns:repeat(auto-fit,minmax(60px,1fr));gap:5px}
 .msal b{font-size:11px}
 .card.mag{display:block}
}
.mag{display:none}
.mag .magd{margin:14px 0 4px;font-size:12px;color:var(--mu);text-transform:capitalize}
.mag .magr{display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--ln);cursor:pointer}
.mag .magr i{width:10px;height:10px;border-radius:50%;flex:none}
.mag .magr b{display:block;font-size:14px;line-height:1.3}
.mag .magr span{display:block;font-size:12px;color:var(--mu)}
.mag .magr em{font-style:normal;font-size:11px;color:var(--ne);margin-left:auto}
.cpbox{position:fixed;inset:0;z-index:300;background:var(--bg);padding:18px;display:flex;flex-direction:column;gap:10px}
.cpbox textarea{flex:1;width:100%;font:14px/1.5 Inter,system-ui,sans-serif}
`+'</style>');

function mesAgenda(y,m){const k=iso(new Date(y,m,1)).slice(0,7);
  const L=D.eventi.filter(e=>(e.data||'').startsWith(k)).sort((a,b)=>(a.data+(a.ora||'')).localeCompare(b.data+(b.ora||'')));
  if(!L.length)return '';
  let last='';
  return `<div class="card mag"><h3>Tutti gli eventi del mese</h3>`+L.map(e=>{const d=e.data!==last?(last=e.data,`<p class="magd">${fd(e.data)}</p>`):'';
    return d+`<div class="magr" data-ed="eventi:${e.id}"><i style="background:${cliCol(e)}"></i><div><b>${esc(e.titolo)}</b><span>${[e.ora&&(e.ora+(e.oraFine?'-'+e.oraFine:'')),nm('clienti',e.cliente),e.location].filter(Boolean).map(esc).join(' \u00b7 ')}</span></div>${e.stato==='Annullato'?'<em>annullato</em>':''}</div>`}).join('')+`</div>`}

/* ---------- consegna digitale ---------- */
IC.consegna='M4 5h16v12H4zM4 9h16M9 13h6M12 19v2M8 21h8';
(NAV.find(g=>g[0]==='Lavori')||[0,[]])[1].push(['consegna','Consegna']);
const GAL_BASE=(typeof ORDER_URL!=='undefined'&&ORDER_URL)?ORDER_URL.replace(/ordine\.html.*$/,'consegna.html'):(location.origin+location.pathname.replace(/[^/]*$/,'')+'consegna.html');
const galUrl=e=>GAL_BASE+'?t='+e.tokGal;
const galPronta=e=>!!String(e.galleria||'').trim();
function galData(e){const c=D.clienti.find(x=>x.id===e.cliente)||{};
  return {tipo:'consegna',studio:D.imp.nome||'',tel:D.imp.tel||'',email:D.imp.email||'',titolo:e.titolo,nome:nice(String(c.nome||'').split(' ')[0]),
    data:e.data||'',link:String(e.galleria||'').trim(),cod:String(e.codGal||'').trim(),scad:e.scadGal||''}}
function galSig(e){const d=galData(e);return [d.titolo,d.nome,d.data,d.link,d.cod,d.scad,d.studio,d.tel,d.email].join('|')}
let _galBusy=false;
async function galSync(){if(_galBusy)return;_galBusy=true;
  try{for(const e of D.eventi){if(!galPronta(e)||!e.tokGal)continue;const sg=galSig(e);if(e.galSig===sg)continue;
    if(DB){const {error}=await SB.rpc('crea_ordine',{t:e.tokGal,d:galData(e)});if(error)throw error}
    e.galSig=sg;await put('eventi',e)}}
  catch(x){console.error(x)}finally{_galBusy=false}}
async function pushGal(e){if(!galPronta(e)){toast('Prima aggiungi il link della galleria nella scheda dell’evento');return false}
  if(!e.tokGal)e.tokGal=rtok();
  await put('eventi',e);
  if(!DB)return true;
  try{const {error}=await SB.rpc('crea_ordine',{t:e.tokGal,d:galData(e)});if(error)throw error;return true}
  catch(x){console.error(x);toast('Pagina di consegna non aggiornata online');return true}}
function galMsg(e){const c=D.clienti.find(x=>x.id===e.cliente)||{},n=nice(String(c.nome||'').split(' ')[0]);
  return ICO([n?'Ciao '+B(n)+',':'Buongiorno,','📸 le foto di *'+B(e.titolo)+'* sono pronte!','',
    '🖼️ Apri la tua galleria qui:',e.tokGal?galUrl(e):String(e.galleria||''),'',
    ...(e.codGal?['🔑 Codice di accesso: *'+B(e.codGal)+'*']:[]),
    ...(e.scadGal?['⏳ Resta online fino al *'+dmy(e.scadGal)+'*']:[]),
    '','Buona visione!',D.imp.nome||''].join(NL))}
function galSel(){const f=filt.cons||'da';
  let L=D.eventi.filter(e=>e.stato!=='Annullato'&&(e.data||'')<=add(1));
  if(f==='da')L=L.filter(e=>e.stato!=='Consegnato');
  else if(f==='fatte')L=L.filter(e=>e.stato==='Consegnato');
  return L.sort((a,b)=>(b.data||'').localeCompare(a.data||''))}
V.consegna=function(){
  const f=filt.cons||'da',TL=galSel(),L=TL.slice(0,60),conL=D.clienti;
  L.forEach(e=>{if(galPronta(e)&&!e.tokGal)e.tokGal=rtok()});
  setTimeout(galSync,60);
  const sel=`<select id="fcons" class="btn">${[['da','Da consegnare'],['fatte','Gia consegnate'],['tutte','Tutte']].map(([v,n])=>`<option value="${v}"${f===v?' selected':''}>${n}</option>`).join('')}</select>`;
  return head('Consegna digitale','Il link della galleria di ogni lavoro, con una pagina tua da mandare al cliente.',sel)+
  `<div class="card"><p class="note" style="margin:0">Carica le foto dove preferisci (Google Drive, Google Foto, WeTransfer, Pixieset…), copia il link di condivisione e incollalo nella scheda dell’evento, alla voce «Link della galleria online». Qui crei la pagina di consegna con il tuo nome e la mandi al cliente: quando la apre lo vedi.</p></div>`+
  (L.length?L.map(e=>{const cl=D.clienti.find(x=>x.id===e.cliente)||{},ok=galPronta(e),wa=phoneWA(cl.tel);
    return `<div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:200px"><h3>${esc(e.titolo)}</h3><p class="note" style="margin:4px 0 0">${cl.nome?esc(cl.nome)+' · ':''}${fd(e.data)} ${tag(e.stato)}${e.galSt==='Letto'||e.galSt==='Presente'?'<span class="tag ok">Aperta dal cliente</span>':''}</p></div></div>
    ${ok?`<div class="accr"><span class="dt">Galleria</span><a href="${esc(e.galleria)}" target="_blank" rel="noopener" style="word-break:break-all">${esc(e.galleria)}</a></div>
      ${e.codGal?`<div class="accr"><span class="dt">Codice</span><b>${esc(e.codGal)}</b></div>`:''}
      ${e.scadGal?`<div class="accr"><span class="dt">Online fino al</span><b class="${e.scadGal<today?'late':''}">${fd(e.scadGal)}</b></div>`:''}
      ${e.consegna?`<div class="accr"><span class="dt">Consegnata il</span><b>${fd(e.consegna)}</b></div>`:''}
      <div class="acca">${wa?`<a class="btn p" href="${esc(waUrl(wa,galMsg(e)))}" target="_blank" rel="noopener">Invia la galleria</a>`:''}<a class="btn" href="${esc(galUrl(e))}" target="_blank" rel="noopener">Vedi la pagina</a><button type="button" class="btn" data-gal="copy" data-e="${esc(e.id)}">Copia testo</button>${e.stato!=='Consegnato'?`<button type="button" class="btn" data-gal="done" data-e="${esc(e.id)}">Segna come consegnato</button>`:''}<button type="button" class="btn" data-ed="eventi:${esc(e.id)}">Apri evento</button></div>
      ${wa?'':'<p class="note" style="margin:8px 0 0">Manca il telefono del cliente: il testo lo copi e lo incolli dove vuoi.</p>'}`
     :`<p class="note" style="margin:10px 0 0">Nessun link della galleria.</p><div class="acca"><button type="button" class="btn p" data-ed="eventi:${esc(e.id)}">Aggiungi il link</button></div>`}
    </div>`}).join('')
   :`<div class="card"><div class="empty">${f==='da'?'Niente da consegnare.':'Nessun lavoro da mostrare.'}</div></div>`)+
  (TL.length>L.length?`<div class="card"><p class="note" style="margin:0">Mostrati i 60 piu recenti su ${TL.length}.</p></div>`:'')};
document.addEventListener('change',e=>{if(e.target.id==='fcons'){filt.cons=e.target.value;render()}});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-gal]');if(!t)return;
  const ev=D.eventi.find(x=>x.id===t.dataset.e);if(!ev)return;const a=t.dataset.gal;
  if(a==='done'){ev.stato='Consegnato';if(!ev.consegna)ev.consegna=today;await put('eventi',ev);toast('Segnato come consegnato');render();return}
  if(a==='copy'){if(!galPronta(ev)){toast('Prima aggiungi il link della galleria nella scheda dell\u2019evento');return}
    const txt=galMsg(ev);
    try{await navigator.clipboard.writeText(txt)}catch(x){copiaManuale(txt);return}
    toast('Testo copiato');galSync()}});
function copiaManuale(txt){const w=document.createElement('div');w.className='cpbox';
  w.innerHTML='<p class="note">Tieni premuto sul testo, scegli Seleziona tutto e poi Copia.</p><textarea rows="12" readonly></textarea><button type="button" class="btn p">Chiudi</button>';
  w.querySelector('textarea').value=txt;w.querySelector('button').onclick=()=>w.remove();
  (dlg.open?dlg:document.body).appendChild(w);w.querySelector('textarea').focus()}

/* ---------- link di WhatsApp e icone ---------- */
const suTelefono=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
const waUrl=(n,t)=>suTelefono()?'https://wa.me/'+n+'?text='+encodeURIComponent(t)
  :'https://web.whatsapp.com/send?'+(n?'phone='+n+'&':'')+'text='+encodeURIComponent(t);
const ICOS=[['\u{1F4F8}','✦'],['\u{1F5BC}️','►'],['\u{1F511}','✱'],['\u{1F5D3}️','⏰'],['\u{1F4CD}','⚑'],['\u{1F4DD}','✎'],['\u{1F4CB}','►'],['\u{1F4B6}','€'],['\u{1F4B0}','◆'],['\u{1F381}','★'],['\u{1F3E6}','▪'],['\u{1F4CE}','►'],['\u{1F389}','★'],['ℹ️','ℹ'],['⏰','⏰'],['⏳','⏳'],['✅','✅'],['❌','✖']];
const ICOV=[['full','Complete','Le icone a colori. Perfette dal telefono.'],['simple','Semplici','Simboli che si vedono bene anche da WhatsApp sul computer.'],['none','Nessuna','Solo testo, senza icone.']];
function ICO(t){const m=D.imp.icone||'full';if(m==='full')return t;
  let o=t;for(const [a,b] of ICOS)o=o.split(a).join(m==='none'?'':b);
  return m==='none'?o.split(NL).map(l=>l.replace(/^[ \t]+/,'')).join(NL):o}
const icoCard=()=>{const m=D.imp.icone||'full';return `<div class="card"><h3>Icone nei messaggi</h3><p class='note'>WhatsApp sul computer a volte non riesce a leggere le icone a colori e mostra un quadratino. Dal telefono funzionano sempre. Se ti capita dal computer, scegli «Semplici».</p><div class='sfg'>${ICOV.map(([id,n,d])=>`<button type='button' class='tm${m===id?' on':''}' data-ico='${id}' aria-pressed='${m===id}'><strong>${n}</strong><small>${d}</small></button>`).join('')}</div><pre class='icoex'>${esc(ICO('\u{1F4F8} le foto di *Matrimonio Russo* sono pronte!'+NL+'\u{1F5BC}️ Apri la tua galleria qui:'+NL+'\u{1F511} Codice: *RUSSO26*'+NL+'⏳ Fino al *31/03/2027*'))}</pre></div>`};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ico]');if(!b)return;
  D.imp.icone=b.dataset.ico;render();await saveImp()});
document.head.insertAdjacentHTML('beforeend','<style>.icoex{white-space:pre-wrap;font:13px/1.6 Inter,system-ui,sans-serif;background:var(--pn2);border-radius:12px;padding:12px;margin:12px 0 0}</style>');

/* ---------- PDF del preventivo: stile con copertina ---------- */
const PDFC={sand:[226,170,122],green:[30,150,82],ink:[26,26,26],grey:[112,112,112],line:[186,186,186],dark:[45,45,45]};
const Zz=t=>String(t??'').replace(/’/g,"'").replace(/‘/g,"'").replace(/[−–—]/g,'-').replace(/ /g,' ');
function imgLoad(u){return new Promise((ok,ko)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=()=>ko(new Error('img'));i.src=u})}
async function coverImg(url,wpx,hpx){
  const im=await imgLoad(url),cv=document.createElement('canvas');cv.width=wpx;cv.height=hpx;
  const x=cv.getContext('2d');x.fillStyle='#141820';x.fillRect(0,0,wpx,hpx);
  const k=Math.max(wpx/im.width,hpx/im.height),w=im.width*k,h=im.height*k;
  x.drawImage(im,(wpx-w)/2,(hpx-h)/2,w,h);
  const g=x.createLinearGradient(0,hpx*0.18,0,hpx);
  g.addColorStop(0,'rgba(8,10,14,0)');g.addColorStop(1,'rgba(8,10,14,0.52)');
  x.fillStyle=g;x.fillRect(0,0,wpx,hpx);
  return cv.toDataURL('image/jpeg',0.86)}
async function catPg(n){const im=await imgLoad(pagKey(n)),cv=document.createElement('canvas');
  cv.width=im.width;cv.height=im.height;cv.getContext('2d').drawImage(im,0,0);return cv.toDataURL('image/jpeg',0.84)}
function gradImg(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');
  const g=x.createLinearGradient(0,0,w*.6,h);g.addColorStop(0,'#1b2434');g.addColorStop(.55,'#121823');g.addColorStop(1,'#07090d');
  x.fillStyle=g;x.fillRect(0,0,w,h);return cv.toDataURL('image/jpeg',0.9)}
const coverSrc=()=>D.imp.cover===undefined?'copertina.jpg':String(D.imp.cover||'');
async function prepFirma(file){
  const u=URL.createObjectURL(file);
  try{
    const im=await imgLoad(u);
    const k=Math.min(1,900/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*k)),h=Math.max(1,Math.round(im.height*k));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const x=cv.getContext('2d');x.drawImage(im,0,0,w,h);
    const d=x.getImageData(0,0,w,h),p=d.data;
    let trasp=false;for(let o=3;o<p.length;o+=4)if(p[o]<240){trasp=true;break}
    for(let o=0;o<p.length;o+=4){
      const lum=0.299*p[o]+0.587*p[o+1]+0.114*p[o+2];
      const a=trasp?p[o+3]:Math.max(0,Math.min(255,Math.round((255-lum-38)*1.5)));
      p[o]=22;p[o+1]=22;p[o+2]=22;p[o+3]=a}
    let x0=w,y0=h,x1=-1,y1=-1;
    for(let iy=0;iy<h;iy++)for(let ix=0;ix<w;ix++){if(p[(iy*w+ix)*4+3]>22){if(ix<x0)x0=ix;if(ix>x1)x1=ix;if(iy<y0)y0=iy;if(iy>y1)y1=iy}}
    if(x1<x0||y1<y0)throw new Error('vuota');
    x.putImageData(d,0,0);
    const cw=x1-x0+1,ch=y1-y0+1,c2=document.createElement('canvas');c2.width=cw;c2.height=ch;
    c2.getContext('2d').drawImage(cv,x0,y0,cw,ch,0,0,cw,ch);
    return c2.toDataURL('image/png');
  }finally{URL.revokeObjectURL(u)}}
async function logoCover(){
  try{
    if(!D.imp.logo)return null;
    const im=await imgLoad(D.imp.logo);
    const w=Math.min(im.width||600,900),k=w/(im.width||600),h=Math.max(1,Math.round((im.height||600)*k));
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const x=cv.getContext('2d');x.drawImage(im,0,0,w,h);
    let d;try{d=x.getImageData(0,0,w,h)}catch(e){return {d:cv.toDataURL('image/png'),w,h}}
    const p=d.data,at=(ix,iy)=>{const o=(iy*w+ix)*4;return [p[o],p[o+1],p[o+2],p[o+3]]};
    const cs=[at(0,0),at(w-1,0),at(0,h-1),at(w-1,h-1)].filter(c=>c[3]>10);
    if(cs.length>=3){
      const av=[0,1,2].map(i=>cs.reduce((a,c)=>a+c[i],0)/cs.length);
      if(cs.every(c=>Math.abs(c[0]-av[0])<28&&Math.abs(c[1]-av[1])<28&&Math.abs(c[2]-av[2])<28)){
        for(let o=0;o<p.length;o+=4){const dd=Math.abs(p[o]-av[0])+Math.abs(p[o+1]-av[1])+Math.abs(p[o+2]-av[2]);
          if(dd<70)p[o+3]=0;else if(dd<130)p[o+3]=Math.round(p[o+3]*(dd-70)/60)}}}
    let x0=w,y0=h,x1=-1,y1=-1,sum=0,n=0;
    for(let iy=0;iy<h;iy++)for(let ix=0;ix<w;ix++){const o=(iy*w+ix)*4;
      if(p[o+3]>36){if(ix<x0)x0=ix;if(ix>x1)x1=ix;if(iy<y0)y0=iy;if(iy>y1)y1=iy;
        sum+=0.299*p[o]+0.587*p[o+1]+0.114*p[o+2];n++}}
    if(!n||x1<x0||y1<y0)return {d:cv.toDataURL('image/png'),w,h};
    if(sum/n<125)for(let o=0;o<p.length;o+=4)if(p[o+3]>0){p[o]=255;p[o+1]=255;p[o+2]=255}
    x.putImageData(d,0,0);
    const pad=Math.round(Math.min(w,h)*0.02),cx=Math.max(0,x0-pad),cy=Math.max(0,y0-pad),
      cw=Math.min(w-cx,x1-x0+1+pad*2),ch=Math.min(h-cy,y1-y0+1+pad*2);
    const c2=document.createElement('canvas');c2.width=cw;c2.height=ch;
    c2.getContext('2d').drawImage(cv,cx,cy,cw,ch,0,0,cw,ch);
    return {d:c2.toDataURL('image/png'),w:cw,h:ch};
  }catch(e){return null}}
async function makePDFv4(q){
  if(!window.jspdf){toast('Il generatore di PDF non si e caricato');return null}
  const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'}),W=210,M=16;
  const c=calcQ(q),cl=D.clienti.find(x=>x.id===q.cliente)||{},i=D.imp;
  const T=(t,x,y,o)=>doc.text(Zz(t),x,y,o);
  const col=a=>doc.setTextColor(a[0],a[1],a[2]);
  const str=a=>doc.setDrawColor(a[0],a[1],a[2]);
  const fil=a=>doc.setFillColor(a[0],a[1],a[2]);
  const HH=96,hpx=Math.round(1240*HH/W);
  let cvd=null;
  if(coverSrc()){try{cvd=await coverImg(coverSrc(),1240,hpx)}catch(x){cvd=null}}
  if(!cvd)cvd=gradImg(1240,hpx);
  doc.addImage(cvd,'JPEG',0,0,W,HH,undefined,'FAST');
  let lgOk=false;
  try{const lg=await logoCover();if(lg&&lg.d){let h=17,w=h*lg.w/lg.h;if(w>66){w=66;h=w*lg.h/lg.w}if(h<7){h=7;w=h*lg.w/lg.h}
    doc.addImage(lg.d,'PNG',M,13,w,h);lgOk=true}}catch(x){}
  if(!lgOk&&i.nome){col([255,255,255]);doc.setFont('helvetica','bold');doc.setFontSize(13);
    doc.text(Zz(String(i.nome).toUpperCase()),M,22,{charSpace:0.6})}
  col(PDFC.sand);doc.setFont('helvetica','bold');doc.setFontSize(40);T('Preventivo',M-2,62);
  const tit=[q.tipoEv,q.dataEv?(q.tipoEv?'del ':'')+fd(q.dataEv):'',q.luogo?(q.tipoEv||q.dataEv?'· ':'')+q.luogo:''].filter(Boolean).join(' ')||cl.nome||'Servizio fotografico';
  doc.setFontSize(21);doc.splitTextToSize(Zz(tit),W-2*M+8).slice(0,2).forEach((l,ix)=>T(l,M-2,76+ix*9));
  let y=HH+15,ry=HH+15;
  col(PDFC.ink);doc.setFont('helvetica','normal');doc.setFontSize(10);
  if(i.titolare&&String(i.titolare).trim().toLowerCase()!==String(i.nome||'').trim().toLowerCase()){T(String(i.titolare).toUpperCase(),M,y);y+=5.5}
  doc.setFont('helvetica','bold');doc.setFontSize(11);T(String(i.nome||'').toUpperCase(),M,y);y+=5;
  doc.setFont('helvetica','normal');doc.setFontSize(9);col(PDFC.grey);
  if(i.piva){T('P.IVA: '+i.piva,M,y);y+=4.5}
  if(i.tel){T(i.tel,M,y);y+=4.5}
  col(PDFC.ink);doc.setFontSize(10);
  T('Data: '+dmy(q.data),118,ry);ry+=6;
  T('Cliente: '+(cl.nome||'-'),118,ry);ry+=6;
  if(q.scadenza){col(PDFC.grey);doc.setFontSize(9);T('Valido fino al '+dmy(q.scadenza),118,ry);ry+=5}
  y=Math.max(y,ry)+8;
  const C1=112,C2=140,C3=168;
  let tTop=y;
  str(PDFC.line);doc.setLineWidth(.45);doc.line(M,y,W-M,y);
  y+=7;col(PDFC.ink);doc.setFont('helvetica','normal');doc.setFontSize(10);T('DESCRIZIONE',M+2,y);
  doc.setFontSize(8.6);
  T('Quantità',(C1+C2)/2,y,{align:'center'});
  T('PREZZO',(C2+C3)/2,y-1.6,{align:'center'});T('listino',(C2+C3)/2,y+2.4,{align:'center'});
  T('TOTALE',(C3+W-M)/2,y,{align:'center'});
  y+=6;doc.setLineWidth(.45);doc.line(M,y,W-M,y);
  const vsep=(a,b)=>{doc.setLineWidth(.2);str(PDFC.line);[C1,C2,C3].forEach(x=>doc.line(x,a,x,b))};
  for(const r of q.righe.filter(r=>r.d)){
    const libero=!(+r.p),nome=String(r.d||''),note=String(r.n||'');
    doc.setFont('helvetica','bold');doc.setFontSize(10);
    const nmL=doc.splitTextToSize(Zz(nome),C1-M-8);
    doc.setFont('helvetica','normal');doc.setFontSize(8.6);
    const bl=note.split(NL).map(s=>s.trim()).filter(Boolean).map(b=>doc.splitTextToSize(Zz(b),C1-M-14));
    let hR=8+nmL.length*5;bl.forEach(L=>hR+=L.length*4.3);hR+=3;
    if(y+hR>258){vsep(tTop,y);doc.addPage();y=22;tTop=y;str(PDFC.line);doc.setLineWidth(.45);doc.line(M,y,W-M,y)}
    let ty=y+7;
    col(PDFC.ink);doc.setFont('helvetica','bold');doc.setFontSize(10);
    nmL.forEach(l=>{T(l,M+2,ty);ty+=5});
    doc.setFont('helvetica','normal');doc.setFontSize(8.6);col(PDFC.grey);
    bl.forEach(L=>L.forEach((l,ix)=>{if(!ix)T('•',M+3,ty);T(l,M+8,ty);ty+=4.3}));
    if(!libero){const mid=y+hR/2+1.5;
      col(PDFC.ink);doc.setFont('helvetica','normal');doc.setFontSize(10);
      T(String(+r.q||1),(C1+C2)/2,mid,{align:'center'});
      T(eur(r.p),(C2+C3)/2,mid,{align:'center'});
      doc.setFont('helvetica','bold');T(eur((+r.q||0)*(+r.p||0)),(C3+W-M)/2,mid,{align:'center'})}
    y+=hR;str(PDFC.line);doc.setLineWidth(.2);doc.line(M,y,W-M,y)}
  vsep(tTop,y);
  y+=14;
  if(y>232)
    {doc.addPage();y=26}
  const y0=y;
  col(PDFC.ink);doc.setFont('helvetica','bold');doc.setFontSize(9);T('termini e condizioni:',M,y0);
  let yl=y0+5.5;doc.setFont('helvetica','normal');doc.setFontSize(8);col(PDFC.grey);
  const tc=[...String(i.cond||'').split(NL),...String(q.note||'').split(NL)].map(s=>s.trim()).filter(Boolean);
  (tc.length?tc:['Il preventivo si intende valido salvo disponibilita della data.']).slice(0,9).forEach(t=>{
    doc.splitTextToSize(Zz(t),94).forEach((l,ix)=>{if(!ix)T('•',M+1,yl);T(l,M+5,yl);yl+=4})});
  let yr=y0,LX=130,RX=W-M;
  col(PDFC.ink);doc.setFont('helvetica','normal');doc.setFontSize(10);
  T('Subtotale:',LX,yr);T(eur(c.sub),RX,yr,{align:'right'});yr+=6;
  if(c.sc){T('Sconto:',LX,yr);T('- '+eur(c.sc),RX,yr,{align:'right'});yr+=6}
  if(c.iva){T('Imponibile:',LX,yr);T(eur(c.imp),RX,yr,{align:'right'});yr+=6;
    T('IVA '+(+q.iva)+'%:',LX,yr);T(eur(c.iva),RX,yr,{align:'right'});yr+=6}
  yr+=3;doc.setFont('helvetica','bold');doc.setFontSize(12.5);
  T('TOTALE',LX,yr);col(PDFC.green);T(eur(c.tot),RX,yr,{align:'right'});
  yr+=3.5;doc.setLineWidth(.4);doc.setLineDashPattern([1.1,1.1],0);
  str(PDFC.dark);doc.line(LX,yr,LX+32,yr);str(PDFC.green);doc.line(RX-32,yr,RX,yr);
  doc.setLineDashPattern([],0);str(PDFC.line);
  yr+=7;col(PDFC.ink);doc.setFont('helvetica','bold');doc.setFontSize(10);
  T('Acconto '+(+(q.acconto??i.acconto)||0)+'%',LX,yr);doc.setFont('helvetica','normal');T(eur(c.acc),RX,yr,{align:'right'});yr+=6;
  doc.setFont('helvetica','bold');T('Rimanenza',LX,yr);doc.setFont('helvetica','normal');T(eur(c.saldo),RX,yr,{align:'right'});
  let ys=Math.min(Math.max(yl,yr)+20,276);
  str(PDFC.dark);doc.setLineWidth(.6);doc.line(M,ys,M+72,ys);
  col(PDFC.ink);doc.setFont('helvetica','normal');doc.setFontSize(9.5);
  T('data:',M,ys+7);T(dmy(q.data),M+13,ys+7);
  T('firma:',M+76,ys+7);T('firma:',138,ys+7);
  str(PDFC.line);doc.setLineWidth(.3);
  doc.line(M+88,ys+7.8,M+118,ys+7.8);doc.line(150,ys+7.8,W-M,ys+7.8);
  if(i.firma){try{const fi=await imgLoad(i.firma);let fh=21,fw=fh*fi.width/fi.height;
    if(fw>46){fw=46;fh=fw*fi.height/fi.width}
    doc.addImage(i.firma,'PNG',M+87,ys+9.5-fh,fw,fh)}catch(x){}}
  for(const n of [...new Set((q.pag||[]).map(pagKey))]){try{const d=await catPg(n);doc.addPage([297,210],'landscape');doc.addImage(d,'JPEG',0,21.5,297,167,undefined,'FAST')}catch(x){}}
  return doc}
makePDF=makePDFv4;
const pdfCard=()=>{const i=D.imp,cv=coverSrc(),mia=cv&&!PGN.some(n=>cv==='cat-pag'+n+'.jpg');
  return `<div class="card"><h3>Copertina del preventivo</h3><p class='note'>La fascia in cima al PDF, con sopra il logo e il titolo. Scegli una foto tua: caricala insieme agli altri file del sito, per esempio copertina.jpg, e scrivi qui il suo nome. Le pagine del catalogo hanno gia il logo stampato sopra, quindi si sovrappone. Senza foto resta uno sfondo scuro elegante.</p>
  <div class="form2"><label>Immagine<select id="i_cov"><option value=""${!cv?' selected':''}>Nessuna foto, sfondo scuro</option>${PGN.map(n=>`<option value="cat-pag${n}.jpg"${cv==='cat-pag'+n+'.jpg'?' selected':''}>Catalogo, pagina ${n}</option>`).join('')}<option value="__c"${mia&&cv?' selected':''}>Una foto mia</option></select></label>
  <label>Nome del file o indirizzo<input id="i_covsrc" value="${esc(cv)}" placeholder="copertina.jpg"></label>
  <label>Intestatario sul PDF<input id="i_tit" value="${esc(i.titolare||'')}" placeholder="Nome e cognome"></label></div>
  <p><button class="btn p" id="spdf">Salva</button></p>
  <h3 style="margin-top:20px">La tua firma</h3><p class='note'>Compare sopra la prima riga «firma:» in ogni preventivo. Carica una foto o una scansione della firma su foglio bianco: tolgo io il fondo.</p>
  <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><div class="firma-prev">${i.firma?`<img src="${esc(i.firma)}" alt="Firma">`:'<span class="note">Nessuna firma</span>'}</div>
  <div><input type="file" id="i_firma" accept="image/*">${i.firma?' <button class="btn" id="nofirma">Rimuovi firma</button>':''}</div></div></div>`};
document.head.insertAdjacentHTML('beforeend','<style>.firma-prev{min-width:150px;height:74px;border:1px dashed var(--ln);border-radius:12px;display:grid;place-items:center;padding:6px;background:#fff}.firma-prev img{max-width:220px;max-height:62px;object-fit:contain}</style>');
document.addEventListener('change',async e=>{if(e.target.id!=='i_firma'||!e.target.files[0])return;
  try{D.imp.firma=await prepFirma(e.target.files[0]);await saveImp();render();toast('Firma salvata')}
  catch(x){console.error(x);toast('Immagine della firma non valida')}});
document.addEventListener('click',async e=>{if(e.target.id!=='nofirma')return;
  delete D.imp.firma;await saveImp();render();toast('Firma rimossa')});
document.addEventListener('change',e=>{if(e.target.id==='i_cov'&&e.target.value!=='__c'){const t=$('i_covsrc');if(t)t.value=e.target.value}});
document.addEventListener('click',async e=>{if(e.target.id!=='spdf')return;
  const s=$('i_cov').value,src=($('i_covsrc').value||'').trim();
  D.imp.cover=(s==='__c'?src:s);D.imp.titolare=($('i_tit').value||'').trim();
  await saveImp();render();toast('Copertina salvata')});

/* ---------- importi nascosti, come nelle app della banca ---------- */
const SVGEYE=o=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>${o?'':'<path d="M4 4 20 20"/>'}</svg>`;
const occhio=()=>{try{return localStorage.getItem('tf_occhio')==='1'}catch(x){return false}};
function applyOcchio(){document.documentElement.classList.toggle('nomoney',occhio())}
document.addEventListener('click',e=>{if(!e.target.closest('#occhio'))return;
  try{localStorage.setItem('tf_occhio',occhio()?'0':'1')}catch(x){}
  applyOcchio();render();toast(occhio()?'Importi nascosti':'Importi visibili')});
document.head.insertAdjacentHTML('beforeend','<style>'+`
.kpi small{display:block;margin-top:4px;font-size:11px;color:var(--mu);line-height:1.35}
.kpi.hero small{color:rgba(255,255,255,.72)}
:root.nomoney .kpi b,:root.nomoney .msal b,:root.nomoney .accn b{font-size:0!important}
:root.nomoney .kpi b::after{content:'••••';font-size:24px;letter-spacing:3px}
:root.nomoney .kpi.hero b::after{font-size:30px}
:root.nomoney .msal b::after{content:'•••';font-size:12px;letter-spacing:1px}
:root.nomoney .accn b::after{content:'•••';font-size:17px;letter-spacing:2px}
:root.nomoney .eu{font-size:0!important;font-style:normal}
:root.nomoney .eu::after{content:'•••';font-size:11px;letter-spacing:1px}
.kpi small .eu{font-style:normal}
:root.nomoney #ch text{opacity:0}
#occhio{padding:0 12px}
`+'</style>');

/* ---------- aggiornamento del gestionale da GitHub ---------- */
const ghRepo=()=>{if(D.imp.ghRepo)return String(D.imp.ghRepo);
  const h=location.hostname.match(/^([^.]+)\.github\.io$/),r=location.pathname.split('/').filter(Boolean)[0];
  return h&&r?h[1]+'/'+r:''};
const b64buf=buf=>{let s='';const a=new Uint8Array(buf),C=0x8000;
  for(let i=0;i<a.length;i+=C)s+=String.fromCharCode.apply(null,a.subarray(i,i+C));return btoa(s)};
const ghH=t=>({'Authorization':'Bearer '+t,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
const TESTO=/\.(js|html?|css|json|txt|md|svg)$/i;
async function ghGet(repo,tok,path){
  const r=await fetch(`https://api.github.com/repos/${repo}/contents/${encodeURIComponent(path)}?ref=main&t=${Date.now()}`,{headers:ghH(tok)});
  if(r.status===404)return null;
  if(!r.ok)throw new Error('GitHub ha risposto '+r.status+(r.status===401?': token non valido':r.status===403?': il token non ha il permesso di scrittura':''));
  return r.json()}
async function ghPut(repo,tok,path,content,sha,msg){
  const r=await fetch(`https://api.github.com/repos/${repo}/contents/${encodeURIComponent(path)}`,{method:'PUT',headers:{...ghH(tok),'Content-Type':'application/json'},
    body:JSON.stringify({message:msg,content,branch:'main',...(sha?{sha}:{})})});
  if(!r.ok){let d='';try{d=(await r.json()).message||''}catch(e){}
    throw new Error('GitHub ha rifiutato il file ('+r.status+')'+(d?': '+d:''))}
  return r.json()}
function validaFile(nome,testo,bytes){
  if(!bytes)return 'il file e vuoto';
  if(bytes>24*1024*1024)return 'il file supera i 24 MB';
  if(/\.js$/i.test(nome)){
    try{new Function(testo)}catch(e){return 'contiene un errore di sintassi ('+e.message+')'}
    if(/^app\.js$/i.test(nome)&&!/const VER=/.test(testo))return 'non sembra l’app.js del gestionale';
    if(/^config\.js$/i.test(nome)&&!/SUPA_URL/.test(testo))return 'non sembra il config.js del gestionale'}
  if(/\.html?$/i.test(nome)&&!/<html|<!doctype/i.test(testo))return 'non sembra una pagina HTML';
  return ''}
const ghLog=(h,cls)=>{const el=$('gh_log');if(el)el.innerHTML+=`<div class="${cls||''}">${h}</div>`};
async function ghCarica(){
  const repo=($('gh_repo').value||'').trim(),tok=($('gh_tok').value||'').trim(),files=[...($('gh_files').files||[])];
  const el=$('gh_log');if(el)el.innerHTML='';
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)){ghLog('Scrivi l’archivio nella forma <b>nome/archivio</b>.','ko');return}
  if(!tok){ghLog('Manca il token di GitHub.','ko');return}
  if(!files.length){ghLog('Scegli prima uno o piu file.','ko');return}
  if(repo!==D.imp.ghRepo||tok!==D.imp.ghTok){D.imp.ghRepo=repo;D.imp.ghTok=tok;await saveImp()}
  const b=$('gh_up');if(b){b.disabled=true;b.textContent='Carico…'}
  const prec={};let ok=0,ver='';
  try{
    for(const f of files){
      const nome=f.name;
      try{
        const buf=await f.arrayBuffer();
        const testo=TESTO.test(nome)?new TextDecoder().decode(buf):'';
        const err=validaFile(nome,testo,buf.byteLength);
        if(err){ghLog(`<b>${esc(nome)}</b>: non caricato, ${esc(err)}.`,'ko');continue}
        const cur=await ghGet(repo,tok,nome);
        const nuovo=b64buf(buf);
        if(cur&&cur.content&&cur.content.replace(/\s/g,'')===nuovo){ghLog(`<b>${esc(nome)}</b>: gia aggiornato, salto.`,'eq');continue}
        if(cur&&cur.sha)prec[nome]=cur.sha;
        await ghPut(repo,tok,nome,nuovo,cur&&cur.sha,'Aggiornamento '+nome+' dal gestionale');
        const m=testo.match(/const VER='([^']+)'/);if(m)ver=m[1];
        ghLog(`<b>${esc(nome)}</b>: caricato.`,'ok');ok++;
      }catch(e){ghLog(`<b>${esc(nome)}</b>: ${esc(e.message||'errore')}.`,'ko')}
    }
    if(ok){D.imp.ghPrev={repo,file:prec,quando:new Date().toISOString()};await saveImp();
      ghLog(`${ok} file caricati${ver?', versione '+esc(ver):''}. Tra un minuto ricarica la pagina per vedere le novita.`,'ok')}
  }finally{if(b){b.disabled=false;b.textContent='Carica su GitHub'}}}
async function ghIndietro(){
  const p=D.imp.ghPrev,tok=($('gh_tok').value||'').trim();
  const el=$('gh_log');if(el)el.innerHTML='';
  if(!p||!p.file||!Object.keys(p.file).length){ghLog('Non c’e nessuna versione precedente da ripristinare.','ko');return}
  if(!tok){ghLog('Manca il token di GitHub.','ko');return}
  const b=$('gh_back');if(b){b.disabled=true;b.textContent='Ripristino…'}
  try{
    for(const [nome,sha] of Object.entries(p.file)){
      try{
        const r=await fetch(`https://api.github.com/repos/${p.repo}/git/blobs/${sha}`,{headers:ghH(tok)});
        if(!r.ok)throw new Error('non trovo la copia precedente');
        const blob=await r.json(),cur=await ghGet(p.repo,tok,nome);
        await ghPut(p.repo,tok,nome,String(blob.content||'').replace(/\s/g,''),cur&&cur.sha,'Ripristino '+nome+' dal gestionale');
        ghLog(`<b>${esc(nome)}</b>: ripristinato.`,'ok');
      }catch(e){ghLog(`<b>${esc(nome)}</b>: ${esc(e.message||'errore')}.`,'ko')}}
    ghLog('Tra un minuto ricarica la pagina.','ok');
  }finally{if(b){b.disabled=false;b.textContent='Torna alla versione precedente'}}}
const reteNota=()=>{let v='';try{v=localStorage.getItem('tf_lastgood_v')||''}catch(x){}
  return `<p class='note'>${v?`Rete di sicurezza attiva: tengo da parte la versione ${esc(v)}, che e partita senza problemi. Se un file nuovo non dovesse avviarsi, al prossimo accesso torna da sola quella, con un avviso in basso.`
    :'Rete di sicurezza: appena questa versione sara rimasta aperta qualche secondo la metto da parte, e se un file nuovo non dovesse avviarsi torna da sola quella.'}</p>`};
const updCard=()=>{const p=D.imp.ghPrev;return `<div class="card"><h3>Aggiornamento del gestionale</h3>
<p class='note'>Scegli i file dell’aggiornamento e caricali qui: vanno su GitHub da soli, senza passare dal sito. Prima di caricarli controllo che siano validi, cosi non rischi di bloccare il gestionale.</p>
<div class="form2"><label>Archivio su GitHub<input id="gh_repo" value="${esc(ghRepo())}" placeholder="nome/archivio" autocomplete="off"></label>
<label>Token di GitHub<input id="gh_tok" type="password" value="${esc(D.imp.ghTok||'')}" placeholder="github_pat_..." autocomplete="off"></label></div>
<p><input type="file" id="gh_files" multiple accept=".js,.html,.htm,.css,.json,.png,.jpg,.jpeg,.webp,.svg,.mp4,.pdf"></p>
<p><button class="btn p" id="gh_up">Carica su GitHub</button> <button class="btn" id="gh_back">Torna alla versione precedente</button>${D.imp.ghTok?' <button class="btn" id="gh_del">Dimentica il token</button>':''}</p>
<div id="gh_log" class="ghlog"></div>
${reteNota()}
${p&&p.quando?`<p class='note'>Ultimo aggiornamento da qui: ${esc(fd(String(p.quando).slice(0,10)))}, ${esc(Object.keys(p.file||{}).join(', '))}.</p>`:''}
<details class='nov'><summary>Come si ottiene il token, una volta sola</summary><ol>
<li>Su GitHub apri Settings, poi in fondo Developer settings.</li>
<li>Personal access tokens, Fine-grained tokens, Generate new token.</li>
<li>In Repository access scegli Only select repositories e seleziona <b>${esc((ghRepo()||'owner/gestionale').split('/')[1]||'gestionale')}</b>.</li>
<li>In Repository permissions metti <b>Contents</b> su <b>Read and write</b>.</li>
<li>Scegli una scadenza, genera il token e incollalo qui sopra.</li>
</ol><p class='note'>Cosi il token vale solo per questo archivio e solo per i file: non tocca il resto del tuo account. Resta salvato nel tuo archivio online insieme alle altre impostazioni. Se ti serve toglierlo, usa «Dimentica il token»; su GitHub puoi revocarlo quando vuoi.</p></details></div>`};
document.addEventListener('click',async e=>{
  if(e.target.id==='gh_up'){e.preventDefault();await ghCarica();return}
  if(e.target.id==='gh_back'){e.preventDefault();await ghIndietro();return}
  if(e.target.id==='gh_del'){e.preventDefault();delete D.imp.ghTok;await saveImp();render();toast('Token rimosso')}});
document.head.insertAdjacentHTML('beforeend','<style>.ghlog{margin-top:10px;font-size:13px;line-height:1.7}.ghlog .ok{color:var(--ok)}.ghlog .ko{color:var(--ne)}.ghlog .eq{color:var(--mu)}.ghlog div{padding:2px 0}</style>');

document.addEventListener('click',async e=>{const t=e.target.closest('[data-dup]');if(!t)return;
  e.preventDefault();e.stopPropagation();
  const p=D.catalogo.find(x=>x.id===t.dataset.dup);if(!p)return;
  const n={...p,id:'cat_'+Math.random().toString(36).slice(2,9),nome:p.nome+' (copia)'};
  await put('catalogo',n);render();toast('Copia creata: aprila e modificala')},true);

/* ---------- piu cataloghi ---------- */
function catsGet(){
  const L=D.imp.cataloghi;
  if(!Array.isArray(L)||!L.length)return [{id:'c2027',nome:'Catalogo 2027',pdf:'Trinacria-Catalogo-2027.pdf',pagine:PGN.map(n=>({f:'cat-pag'+n+'.jpg',t:PGT[n-1]}))}];
  return L}
const pagKey=x=>typeof x==='number'?'cat-pag'+x+'.jpg':String(x||'');
const pagList=()=>catsGet().flatMap(c=>(c.pagine||[]).map((p,i)=>({f:p.f,t:p.t||('Pagina '+(i+1)),cat:c.nome,n:i+1})));
const pagTit=f=>{const p=pagList().find(x=>x.f===f);return p?p.t:f};
const slugCat=s=>String(s||'catalogo').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,28)||'catalogo';

let _pdfjs=null;
async function loadPdfJs(){
  if(_pdfjs)return _pdfjs;
  if(!window.pdfjsLib)await new Promise((ok,ko)=>{const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=ok;
    s.onerror=()=>ko(new Error('non riesco a scaricare il lettore di PDF'));document.head.appendChild(s)});
  const lib=window.pdfjsLib;if(!lib)throw new Error('lettore di PDF non disponibile');
  lib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return _pdfjs=lib}
async function pdfPagine(file,avanz){
  const lib=await loadPdfJs();
  const pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;
  const tot=Math.min(pdf.numPages,30),out=[];
  for(let i=1;i<=tot;i++){
    if(avanz)avanz(i,tot);
    const pg=await pdf.getPage(i),v1=pg.getViewport({scale:1}),sc=Math.min(2.4,1400/v1.width),v=pg.getViewport({scale:sc});
    const cv=document.createElement('canvas');cv.width=Math.round(v.width);cv.height=Math.round(v.height);
    await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;
    out.push(cv.toDataURL('image/jpeg',0.82).split(',')[1]);
    cv.width=cv.height=0}
  return {pagine:out,saltate:pdf.numPages-tot}}
let CATMSG=[];
const catLog=(h,cls)=>{CATMSG.push(`<div class="${cls||''}">${h}</div>`);const el=$('cat_log');if(el)el.innerHTML=CATMSG.join('')};
async function catCarica(){
  const nome=($('cat_nome').value||'').trim(),f=($('cat_pdf').files||[])[0];
  CATMSG=[];const el=$('cat_log');if(el)el.innerHTML='';
  const repo=D.imp.ghRepo||ghRepo(),tok=D.imp.ghTok||'';
  if(!nome){catLog('Dai un nome al catalogo.','ko');return}
  if(!f){catLog('Scegli il file PDF del catalogo.','ko');return}
  if(!tok||!/^[\w.-]+\/[\w.-]+$/.test(repo)){catLog('Prima imposta il token di GitHub, nelle impostazioni, scheda Aggiornamento del gestionale.','ko');return}
  if(catsGet().some(c=>c.nome.toLowerCase()===nome.toLowerCase())){catLog('Hai gia un catalogo con questo nome.','ko');return}
  const b=$('cat_up');if(b){b.disabled=true;b.textContent='Lavoro…'}
  try{
    catLog('Leggo il PDF…');
    const {pagine,saltate}=await pdfPagine(f,(i,t)=>{const l=$('cat_prog');if(l)l.textContent='Pagina '+i+' di '+t});
    if(!pagine.length)throw new Error('il PDF non ha pagine leggibili');
    if(saltate>0)catLog('Il PDF ha piu di 30 pagine: carico le prime 30.','eq');
    const sg=slugCat(nome),base='cat-'+sg,ora=Date.now().toString(36).slice(-4);
    const pre=catsGet().some(c=>(c.pagine||[]).some(p=>p.f.startsWith(base+'-p')))?base+'-'+ora:base;
    const voci=[];
    for(let i=0;i<pagine.length;i++){
      const nf=pre+'-p'+(i+1)+'.jpg';
      const cur=await ghGet(repo,tok,nf);
      await ghPut(repo,tok,nf,pagine[i],cur&&cur.sha,'Catalogo '+nome+', pagina '+(i+1));
      voci.push({f:nf,t:'Pagina '+(i+1)});
      catLog(`Pagina ${i+1} caricata.`,'ok');
      const l=$('cat_prog');if(l)l.textContent='Caricata '+(i+1)+' di '+pagine.length}
    const nfPdf=pre+'.pdf',curP=await ghGet(repo,tok,nfPdf);
    await ghPut(repo,tok,nfPdf,b64buf(await f.arrayBuffer()),curP&&curP.sha,'Catalogo '+nome+', PDF');
    catLog('PDF caricato.','ok');
    const nid='k'+ora;
    D.imp.cataloghi=[...catsGet(),{id:nid,nome,pdf:nfPdf,pagine:voci}];
    await saveImp();
    toast('Catalogo aggiunto');
    try{const L=await estraiServizi(f,voci);if(L.length)CANDS={cat:nome,catId:nid,cate:CATOPT.find(x=>nome.toLowerCase().includes(x.toLowerCase().split('/')[0]))||'Pacchetti foto',L}}catch(x){console.error(x)}
    render();
  }catch(e){console.error(e);catLog('Non ha funzionato: '+esc(e.message||'errore')+'.','ko')}
  finally{const bb=$('cat_up');if(bb){bb.disabled=false;bb.textContent='Aggiungi il catalogo'}}}
async function catRinomina(id){
  const L=catsGet(),c=L.find(x=>x.id===id);if(!c)return;
  const n=prompt('Nuovo nome del catalogo:',c.nome);if(n===null)return;
  const nn=n.trim();if(!nn)return;
  D.imp.cataloghi=L.map(x=>x.id===id?{...x,nome:nn}:x);await saveImp();render();toast('Catalogo rinominato')}
async function catTogli(id,btn){
  if(btn&&!btn.dataset.ok){btn.dataset.ok='1';const o=btn.textContent;btn.textContent='Tocca per confermare';btn.classList.add('ko');
    setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent=o;btn.classList.remove('ko')}},4000);return}
  const L=catsGet(),c=L.find(x=>x.id===id);if(!c)return;
  const vie=new Set((c.pagine||[]).map(p=>p.f));
  D.imp.pagDef=(D.imp.pagDef||[]).map(pagKey).filter(f=>!vie.has(f));
  D.imp.cataloghi=L.filter(x=>x.id!==id);
  await saveImp();render();toast('Catalogo tolto dall’elenco')}
const catsCard=()=>{const L=catsGet(),tok=!!D.imp.ghTok;
  return candCard()+`<div class="card"><h3>I tuoi cataloghi</h3><p class='note'>Ogni catalogo diventa una serie di pagine da allegare ai preventivi. Spunta quelle da mettere di default nei preventivi nuovi.</p>
  ${L.map(c=>`<div class="catbox"><div class="cathd"><b>${esc(c.nome)}</b><span class="note">${(c.pagine||[]).length} pagine</span>
    <span class="catact">${c.pdf?`<button type="button" class="btn" data-dlcat="${esc(c.pdf)}">Scarica il PDF</button>`:''}
    ${c.pdf?`<button type="button" class="btn" data-catsvc="${esc(c.id)}">Ricava i servizi</button>`:''}
    <button type="button" class="btn" data-catren="${esc(c.id)}">Rinomina</button>
    ${L.length>1?`<button type="button" class="btn" data-catdel="${esc(c.id)}">Togli</button>`:''}</span></div>
    <div class='thumbs'>${(c.pagine||[]).map((p,i)=>`<div class='th2'><button class='th' data-lb='${esc(p.f)}' aria-label='Apri ${esc(p.t||('pagina '+(i+1)))}'><img src='${esc(p.f)}' alt='' loading='lazy'></button><label class='chk'><input type='checkbox' data-dp='${esc(p.f)}'${(D.imp.pagDef||[]).map(pagKey).includes(p.f)?' checked':''}> ${i+1}. ${esc(p.t||'')}</label></div>`).join('')}</div></div>`).join('')}
  <h3 style="margin-top:22px">Aggiungi un catalogo</h3>
  ${tok?`<p class='note'>Scegli il PDF: lo trasformo in pagine e lo carico sul sito da solo. Fino a 30 pagine.</p>
  <div class="form2"><label>Nome<input id="cat_nome" placeholder="Es. Matrimoni 2027"></label><label>File PDF<input type="file" id="cat_pdf" accept="application/pdf"></label></div>
  <p><button class="btn p" id="cat_up">Aggiungi il catalogo</button> <span class="note" id="cat_prog"></span></p><div id="cat_log" class="ghlog">${CATMSG.join('')}</div>`
  :`<p class='note'>Per aggiungere cataloghi serve il token di GitHub: impostalo in Impostazioni, scheda «Aggiornamento del gestionale».</p>`}
  </div>`};
document.addEventListener('click',async e=>{
  const r=e.target.closest('[data-catren]'),d=e.target.closest('[data-catdel]'),p=e.target.closest('[data-dlcat]');
  if(r){e.preventDefault();catRinomina(r.dataset.catren);return}
  if(d){e.preventDefault();catTogli(d.dataset.catdel,d);return}
  if(p){e.preventDefault();try{const rr=await fetch(p.dataset.dlcat);if(!rr.ok)throw 0;await dlsave(p.dataset.dlcat.split('/').pop(),await rr.blob())}catch(x){toast('PDF non trovato sul sito')}return}
  if(e.target.id==='cat_up'){e.preventDefault();await catCarica()}});
document.head.insertAdjacentHTML('beforeend','<style>'+`
.catbox{border-top:1px solid var(--ln);padding-top:14px;margin-top:14px}
.catbox:first-of-type{border-top:0;padding-top:0}
.cathd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.cathd b{font-size:16px}
.catact{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.lcard{position:relative}
.lcard .ldup{position:absolute;right:10px;bottom:10px;min-height:30px;padding:0 10px;font-size:12px;opacity:0;transition:opacity .15s}
.lcard:hover .ldup,.lcard:focus-within .ldup{opacity:1}
@media(hover:none){.lcard .ldup{opacity:1;position:static;margin-top:8px}}
`+'</style>');

/* ---------- servizi ricavati dal PDF del catalogo ---------- */
let CANDS=null;
const CATOPT=['Pacchetti foto','Video','Extra e stampe','Matrimonio','Feste','Battesimo/Comunione','Aziende','Ritratti','Extra'];
const numIt=s=>{const t=String(s).replace(/[^\d.,]/g,'');if(!t)return 0;
  if(/,\d{1,2}$/.test(t))return +t.replace(/\./g,'').replace(',','.')||0;
  return +t.replace(/,/g,'')||0};
function righeDaPagina(items){
  const R=[];
  for(const it of items){
    const t=String(it.str||'').replace(/\s+/g,' ').trim();if(!t)continue;
    const y=Math.round((it.transform?it.transform[5]:0)/3);
    const h=it.transform?Math.abs(it.transform[3])||Math.abs(it.transform[0]):10;
    const r=R.find(x=>x.y===y);
    if(r){r.t+=(r.t.endsWith(' ')?'':' ')+t;r.h=Math.max(r.h,h)}
    else R.push({y,h,t})}
  return R.filter(r=>r.t.trim()).sort((a,b)=>b.y-a.y)}
function servizioDaPagina(righe,file,n){
  if(!righe.length)return null;
  const hMax=Math.max(...righe.map(r=>r.h));
  const i0=righe.findIndex(r=>r.h>=hMax*0.92&&/[a-zA-Z]{3}/.test(r.t));
  let tit=null;
  if(i0>=0){const parti=[righe[i0]];
    for(let j=i0+1;j<righe.length&&parti.length<3;j++){
      if(righe[j].h>=hMax*0.92&&/[a-zA-Z]{2}/.test(righe[j].t))parti.push(righe[j]);else break}
    tit={h:righe[i0].h,t:parti.map(x=>x.t).join(' '),parti:parti.map(x=>x.t)}}
  const pr=righe.filter(r=>/(€|EUR)\s*[\d.,]{2,}|[\d.,]{2,}\s*(€|EUR)/i.test(r.t))
                .map(r=>({v:numIt(r.t),h:r.h,t:r.t})).filter(x=>x.v>=10&&x.v<100000)
                .sort((a,b)=>b.h-a.h);
  if(!tit&&!pr.length)return null;
  const esclusi=new Set([...(tit?tit.parti:[]),...pr.map(x=>x.t)].filter(Boolean));
  const desc=righe.filter(r=>!esclusi.has(r.t)&&r.t.length>8&&!/^(trinacria|www\.|@|\+39)/i.test(r.t.trim()))
    .map(r=>r.t.trim()).slice(0,8).join('\n');
  return {on:!!(tit&&pr.length),nome:tit?nice(tit.t.trim()).slice(0,60):'Pagina '+n,
    prezzo:pr.length?pr[0].v:0,desc:desc.slice(0,600),pag:file,n}}
async function estraiServizi(src,voci,avanz){
  const lib=await loadPdfJs();
  const data=src instanceof Blob?await src.arrayBuffer():src;
  const pdf=await lib.getDocument({data}).promise;
  const tot=Math.min(pdf.numPages,30),out=[];let testo=0,prezzi=0;
  for(let i=1;i<=tot;i++){
    if(avanz)avanz(i,tot);
    const pg=await pdf.getPage(i),tc=await pg.getTextContent();
    testo+=tc.items.filter(x=>String(x.str||'').trim()).length;
    const s=servizioDaPagina(righeDaPagina(tc.items),(voci&&voci[i-1]&&voci[i-1].f)||'',i);
    if(s){if(s.prezzo)prezzi++;out.push(s)}}
  out.testo=testo;out.prezzi=prezzi;out.pagine=tot;
  return out}
async function candidatiDaCatalogo(id,btn){
  const c=catsGet().find(x=>x.id===id);if(!c||!c.pdf)return;
  const o=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='Leggo…'}
  CATMSG=[];
  try{
    const r=await fetch(c.pdf+'?t='+Date.now());if(!r.ok)throw new Error('non trovo il PDF sul sito');
    const L=await estraiServizi(await r.blob(),c.pagine||[],(i,t)=>{const el=$('cat_prog');if(el)el.textContent='Pagina '+i+' di '+t});
    if(L.length){CANDS={cat:c.nome,catId:id,cate:CATOPT.find(x=>c.nome.toLowerCase().includes(x.toLowerCase().split('/')[0]))||'Pacchetti foto',L};
      catLog(`Trovati ${L.length} servizi su ${L.pagine} pagine: controllali qui sopra.`,'ok')}
    else if(!L.testo)catLog('Questo PDF non contiene testo: \u00e8 fatto di sole immagini, come una foto di ogni pagina. Non c\u2019\u00e8 niente da leggere, quindi i servizi vanno inseriti a mano con «+ Servizio», oppure duplicando uno simile. Le pagine da allegare ai preventivi funzionano lo stesso.','ko');
    else catLog('Il testo c\u2019\u00e8 ma non ho riconosciuto nessun prezzo in euro. Aggiungi i servizi a mano con «+ Servizio».','ko');
    render();
    setTimeout(()=>{const el=$('cand_box')||$('cat_log');if(el)el.scrollIntoView({behavior:'smooth',block:'center'})},120);
  }catch(e){console.error(e);catLog('Non ha funzionato: '+esc(e.message||'errore')+'.','ko');render()}
  finally{if(btn){btn.disabled=false;btn.textContent=o}}}
async function aggiungiCandidati(){
  if(!CANDS)return;
  const box=$('cand_box');if(!box)return;
  const cate=$('cand_cat')?$('cand_cat').value:'Pacchetti foto';
  const righe=[...box.querySelectorAll('[data-cand]')];
  let n=0;
  for(const r of righe){
    if(!r.querySelector('[data-cok]').checked)continue;
    const nome=(r.querySelector('[data-cnome]').value||'').trim();
    if(!nome)continue;
    const prezzo=numIt(r.querySelector('[data-cpr]').value);
    const desc=(r.querySelector('[data-cdesc]').value||'').trim();
    await put('catalogo',{id:'cat_'+Math.random().toString(36).slice(2,9),nome,cat:cate,prezzo,durata:'',desc,pag:r.dataset.cpag||''});
    n++}
  CANDS=null;render();
  toast(n?n+' servizi aggiunti al listino':'Nessun servizio selezionato')}
const candCard=()=>{if(!CANDS)return '';
  return `<div class="card"><h3>Servizi trovati in «${esc(CANDS.cat)}»</h3>
  <p class='note'>Li ho ricavati leggendo il PDF: controlla nome, prezzo e descrizione, togli la spunta a quelli che non ti servono e aggiungili al listino. Ogni servizio resta legato alla sua pagina, cosi nei preventivi la pagina giusta si allega da sola.</p>
  <label class='fl' style='max-width:320px'>Categoria per tutti<select id="cand_cat">${CATOPT.map(c=>`<option${c===CANDS.cate?' selected':''}>${c}</option>`).join('')}</select></label>
  <div id="cand_box">${CANDS.L.map((s,i)=>`<div class="cand" data-cand="${i}" data-cpag="${esc(s.pag||'')}">
    <div class="candh"><label class="chk"><input type="checkbox" data-cok ${s.on?'checked':''}> Pagina ${s.n}</label>
      <input data-cnome value="${esc(s.nome)}" placeholder="Nome del servizio">
      <input data-cpr value="${s.prezzo?eur(s.prezzo).replace(/\s?€/,''):''}" placeholder="Prezzo" inputmode="decimal"></div>
    <textarea data-cdesc rows="3" placeholder="Cosa include">${esc(s.desc)}</textarea></div>`).join('')}</div>
  <p><button class="btn p" id="cand_add">Aggiungi al listino</button> <button class="btn" id="cand_no">Lascia perdere</button></p></div>`};
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-catsvc]');
  if(b){e.preventDefault();await candidatiDaCatalogo(b.dataset.catsvc,b);return}
  if(e.target.id==='cand_add'){e.preventDefault();await aggiungiCandidati();return}
  if(e.target.id==='cand_no'){e.preventDefault();CANDS=null;render()}});
document.head.insertAdjacentHTML('beforeend','<style>'+`
.cand{border:1px solid var(--ln);border-radius:14px;padding:12px;margin:10px 0}
.candh{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
.candh .chk{min-width:110px}
.candh input[data-cnome]{flex:1;min-width:180px}
.candh input[data-cpr]{width:110px;text-align:right}
.cand textarea{width:100%}
`+'</style>');

/* ---------- incassi dentro la scheda dell'evento ---------- */
const METODI=['Bonifico','Contanti','Carta','Satispay','PayPal','Assegno','Altro'];
function incHTML(eid){
  const ev=D.eventi.find(x=>x.id===eid);if(!ev)return '';
  const tot=r2(ev.prezzo),L=accDi(eid),pg=r2(L.reduce((a,m)=>a+(+m.importo||0),0)),res=r2(tot-pg);
  const cmp=compEv(eid),netto=r2(tot-cmp),usc=D.movimenti.filter(m=>m.evento===eid&&m.tipo==='Uscita');
  const avviso=res<-0.004?`<p class="incw">Hai registrato ${eur(pg)} ma il totale dell’evento è ${eur(tot)}: ci sono ${eur(-res)} di troppo. Togli un incasso sbagliato qui sotto, oppure <button type="button" class="btn" data-inc="fix" data-e="${esc(eid)}">porta il totale a ${eur(pg)}</button>.</p>`
    :(tot<=0?`<p class="note">Questo evento non ha un prezzo: scrivilo nel campo Prezzo qui sopra e salva, così il residuo viene calcolato.</p>`:'');
  const pc=tot>0?Math.max(0,Math.min(100,pg/tot*100)):0;
  return `<b>Incassi e saldo</b><div class="bar" style="margin:8px 0"><i style="width:${pc}%"></i></div>
  <div class="accn" style="margin-top:0"><div><span>Totale</span><b>${eur(tot)}</b></div><div><span>Incassato</span><b>${eur(pg)}</b></div><div><span>Residuo</span><b class="${res>0.004?'late':''}">${eur(res)}</b></div>${cmp?`<div><span>Compensi staff</span><b>- ${eur(cmp)}</b></div><div><span>Netto tuo</span><b>${eur(netto)}</b></div>`:''}</div>
  ${avviso}
  ${L.length?L.map(m=>`<div class="accr"><span class="dt">${dmy(m.data)}</span><span>${esc(m.cat||'Acconto')}${m.metodo&&m.metodo!=='Non indicato'?' · '+esc(m.metodo):''}</span><span class="im">${eur(m.importo)}</span><button type="button" class="btn" data-inc="del" data-m="${esc(m.id)}" data-e="${esc(eid)}">Elimina</button></div>`).join('')
    :'<p class="note" style="margin:8px 0 0">Nessun incasso registrato.</p>'}
  ${usc.map(m=>`<div class="accr"><span class="dt">${dmy(m.data)}</span><span>${esc(m.cat||'Uscita')}${m.desc?' \u00b7 '+esc(String(m.desc).split('\u00b7')[0].trim()):''}</span><span class="im neg">- ${eur(m.importo)}</span><button type="button" class="btn" data-inc="del" data-m="${esc(m.id)}" data-e="${esc(eid)}">Elimina</button></div>`).join('')}
  <div class="incadd"><input type="number" step="0.01" inputmode="decimal" id="inc_imp" placeholder="Importo" value="${res>0.004?res:''}">
  <input type="date" id="inc_data" value="${today}">
  <select id="inc_met">${METODI.map(m=>`<option${m==='Bonifico'?' selected':''}>${m}</option>`).join('')}</select>
  <button type="button" class="btn p" data-inc="add" data-e="${esc(eid)}">Registra incasso</button></div>
  ${res>0.004&&tot>0?`<p style="margin:8px 0 0"><button type="button" class="btn" data-inc="saldo" data-e="${esc(eid)}">Segna come saldato per intero (${eur(res)})</button></p>`:''}`}
const incRefresh=eid=>{const b=$('incb');if(b)b.innerHTML=incHTML(eid)};
async function incAzione(a,t){
  const eid=t.dataset.e,ev=D.eventi.find(x=>x.id===eid);if(!ev)return;
  if(a==='del'){
    if(!t.dataset.ok){t.dataset.ok='1';const o=t.textContent;t.textContent='Confermi?';t.classList.add('ko');
      setTimeout(()=>{if(t.isConnected&&t.dataset.ok){delete t.dataset.ok;t.textContent=o;t.classList.remove('ko')}},4000);return}
    await del('movimenti',t.dataset.m);incRefresh(eid);toast('Incasso eliminato');return}
  if(a==='fix'){
    const pg=r2(accDi(eid).reduce((x,m)=>x+(+m.importo||0),0));
    ev.prezzo=pg;await put('eventi',ev);
    const f=document.querySelector('#frm [name=prezzo]');if(f)f.value=pg;
    incRefresh(eid);toast('Totale aggiornato a '+eur(pg));return}
  if(a==='saldo'||a==='add'){
    const tot=r2(ev.prezzo),pgv=r2(accDi(eid).reduce((x,m)=>x+(+m.importo||0),0));
    let imp,data=today,met='Bonifico';
    if(a==='saldo')imp=r2(tot-pgv);
    else{imp=r2(($('inc_imp')||{}).value);data=($('inc_data')||{}).value||today;met=($('inc_met')||{}).value||'Bonifico'}
    if(!(imp>0)){toast('Scrivi un importo maggiore di zero');return}
    const primo=pgv<=0.004;
    await put('movimenti',{id:'mov_'+Math.random().toString(36).slice(2,9),data,tipo:'Entrata',
      importo:imp,cat:(primo&&imp<tot-0.004)?'Acconto':'Saldo',metodo:met,evento:eid,
      desc:ev.titolo||'Incasso',note:''});
    incRefresh(eid);toast('Incasso registrato')}}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-inc]');if(!t)return;
  e.preventDefault();e.stopPropagation();await incAzione(t.dataset.inc,t)},true);
document.head.insertAdjacentHTML('beforeend','<style>'+`
#incb .accr{border-top-color:color-mix(in srgb,var(--ink) 12%,transparent)}
#incb .accn b{font-size:17px}
.incadd{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.incadd input[type=number]{width:110px}
.incadd input[type=date]{width:150px}
.incadd select{width:130px}
.incw{background:color-mix(in srgb,var(--ne) 12%,transparent);border:1px solid color-mix(in srgb,var(--ne) 35%,transparent);border-radius:12px;padding:10px 12px;margin:10px 0 0;font-size:13px;line-height:1.5}
.incw .btn{min-height:32px;padding:0 10px;margin-top:6px}
`+'</style>');

/* ---------- compensi dei collaboratori ---------- */
const compOf=m=>{const s=D.staff.find(x=>x.id===m.s)||{};
  return r2(m&&m.comp!==undefined&&m.comp!==''?m.comp:(s.tariffa||0))};
const compEv=eid=>{const ev=D.eventi.find(x=>x.id===eid);
  return ev?r2((ev.team||[]).reduce((a,m)=>a+compOf(m),0)):0};
const uscEv=eid=>r2(D.movimenti.filter(m=>m.evento===eid&&m.tipo==='Uscita').reduce((a,m)=>a+(+m.importo||0),0));
const compPagato=(eid,sid)=>D.movimenti.find(m=>m.evento===eid&&m.tipo==='Uscita'&&m.sid===sid);
const nettoEv=eid=>{const ev=D.eventi.find(x=>x.id===eid);return r2((ev?+ev.prezzo||0:0)-compEv(eid))};
function daPagareStaff(){let t=0;
  for(const ev of D.eventi){if(ev.stato==='Annullato')continue;
    for(const m of (ev.team||[]))if(!compPagato(ev.id,m.s))t+=compOf(m)}
  return r2(t)}
async function compPaga(eid,sid){
  const ev=D.eventi.find(x=>x.id===eid);if(!ev)return;
  const m=(ev.team||[]).find(x=>x.s===sid);if(!m)return;
  const imp=compOf(m);if(!(imp>0)){toast('Scrivi prima il compenso');return}
  const s=D.staff.find(x=>x.id===sid)||{};
  await put('movimenti',{id:'mov_'+Math.random().toString(36).slice(2,9),data:today,tipo:'Uscita',
    importo:imp,cat:'Compenso staff',metodo:'Contanti',evento:eid,sid,
    desc:'Compenso '+(s.nome||'collaboratore')+' · '+(ev.titolo||''),note:''});
  const b=$('tmb');if(b)b.innerHTML=teamHTML(eid);
  incRefresh(eid);toast('Compenso registrato come uscita')}
async function compAnnulla(eid,sid,btn){
  const mv=compPagato(eid,sid);if(!mv)return;
  if(btn&&!btn.dataset.ok){btn.dataset.ok='1';const o=btn.textContent;btn.textContent='Confermi?';btn.classList.add('ko');
    setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent=o;btn.classList.remove('ko')}},4000);return}
  await del('movimenti',mv.id);
  const b=$('tmb');if(b)b.innerHTML=teamHTML(eid);
  incRefresh(eid);toast('Uscita eliminata')}
function compRow(ev,m){
  const pg=compPagato(ev.id,m.s);
  return `<div class='tr3 comp'><label class='note' for='tc_${esc(m.s)}'>Compenso</label>
  <input type='number' step='0.01' inputmode='decimal' id='tc_${esc(m.s)}' data-tc='${esc(m.s)}' value='${compOf(m)||''}' placeholder='0' ${pg?'disabled':''}>
  ${pg?`<span class='tag ok'>Pagato il ${fd(pg.data)}</span><button type='button' class='btn' data-tunpay='${esc(m.s)}'>Annulla</button>`
     :`<button type='button' class='btn' data-tpay='${esc(m.s)}'>Segna pagato</button>`}</div>`}
document.addEventListener('click',async e=>{
  const p=e.target.closest('[data-tpay]'),u=e.target.closest('[data-tunpay]');
  if(!p&&!u)return;if(!cur||cur.c!=='eventi'||!cur.id)return;
  e.preventDefault();e.stopPropagation();
  if(p)await compPaga(cur.id,p.dataset.tpay);else await compAnnulla(cur.id,u.dataset.tunpay,u)},true);
let _ct;
document.addEventListener('input',e=>{const t=e.target;
  if(!t.dataset||t.dataset.tc===undefined||!cur||cur.c!=='eventi'||!cur.id)return;
  const ev=D.eventi.find(x=>x.id===cur.id),m=ev&&(ev.team||[]).find(x=>x.s===t.dataset.tc);if(!m)return;
  m.comp=t.value===''?undefined:r2(t.value);
  incRefresh(cur.id);
  clearTimeout(_ct);_ct=setTimeout(()=>put('eventi',ev),700)});
document.head.insertAdjacentHTML('beforeend','<style>'+`
.tr3.comp{align-items:center;gap:8px}
.tr3.comp input{width:110px}
.tr3.comp label{min-width:72px}
`+'</style>');

/* ---------- doppioni in cassa ---------- */
let DOPP=null;
const dKey=m=>m.evento?[m.tipo,r2(m.importo),'ev:'+m.evento].join('|')
  :[m.tipo,r2(m.importo),String(m.data||''),String(m.desc||'').trim().toLowerCase()].join('|');
function trovaDoppioni(){
  const g={};
  for(const m of D.movimenti){const k=dKey(m);(g[k]=g[k]||[]).push(m)}
  return Object.values(g).filter(L=>L.length>1)
    .map(L=>L.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))))
    .sort((a,b)=>String(b[0].data||'').localeCompare(String(a[0].data||'')))}
async function togliDoppioni(tutti){
  const G=DOPP||[];let n=0;
  for(const L of G)for(const m of L.slice(1)){
    if(!tutti&&!(document.querySelector(`[data-dsel="${CSS.escape(m.id)}"]`)||{}).checked)continue;
    await del('movimenti',m.id);n++}
  DOPP=trovaDoppioni();render();
  toast(n?n+' movimenti doppi eliminati':'Nessun movimento selezionato')}
const sovraList=()=>D.eventi.filter(e=>e.stato!=='Annullato'&&(+e.prezzo||0)>0&&r2(pagato(e.id)-(+e.prezzo||0))>0.004)
  .map(e=>({e,extra:r2(pagato(e.id)-(+e.prezzo||0))}))
  .sort((a,b)=>b.extra-a.extra);
const sovraCard=()=>{const L=sovraList();if(!L.length)return '';
  const tot=r2(L.reduce((a,x)=>a+x.extra,0));
  return `<div class="card"><h3>Eventi incassati piu del dovuto</h3><p class='note'>Qui gli incassi registrati superano il prezzo dell’evento, per ${eur(tot)} in tutto. Di solito vuol dire che lo stesso pagamento e stato registrato due volte, anche in giorni diversi. Apri l’evento e togli l’incasso di troppo dal riquadro «Incassi e saldo».</p>
  ${L.map(({e,extra})=>`<div class="accr"><span class="dt">${dmy(e.data)}</span><span>${esc(e.titolo||'')}</span><span class="im">${eur(pagato(e.id))} su ${eur(e.prezzo)}</span><span class="tag ac">+ ${eur(extra)}</span><button class="btn" data-ed="eventi:${esc(e.id)}">Apri</button></div>`).join('')}</div>`};
const doppCard=()=>{
  if(DOPP===null)return `<div class="card"><h3>Controllo dei doppioni</h3><p class='note'>Cerca movimenti registrati due volte: stesso importo e stesso evento, anche in date diverse, oppure stesso importo, stessa data e stessa descrizione quando l’evento non c’e.</p><p><button class="btn" id="dopp_go">Cerca i doppioni</button></p></div>`;
  if(!DOPP.length)return `<div class="card"><h3>Controllo dei doppioni</h3><p class='note'>Nessun doppione trovato: ogni movimento compare una volta sola.</p><p><button class="btn" id="dopp_go">Controlla di nuovo</button></p></div>`;
  const extra=DOPP.reduce((a,L)=>a+L.length-1,0),tot=r2(DOPP.reduce((a,L)=>a+L.slice(1).reduce((x,m)=>x+(+m.importo||0),0),0));
  return `<div class="card"><h3>Doppioni trovati</h3><p class='note'>${DOPP.length} gruppi, ${extra} movimenti in piu per ${eur(tot)}. Del primo di ogni gruppo non si tocca niente: spunta le copie da togliere.</p>
  ${DOPP.map(L=>`<div class="dgrp">${L.map((m,i)=>`<div class="accr"><span class="dt">${dmy(m.data)}</span><span>${esc(m.cat||'')}${m.evento?' \u00b7 '+nm('eventi',m.evento,'titolo'):(m.desc?' \u00b7 '+esc(String(m.desc).slice(0,48)):'')}</span><span class="im ${m.tipo==='Uscita'?'neg':''}">${m.tipo==='Uscita'?'- ':''}${eur(m.importo)}</span>${i?`<label class='chk'><input type='checkbox' data-dsel='${esc(m.id)}' checked> copia</label>`:`<span class='tag ok'>tengo</span>`}</div>`).join('')}</div>`).join('')}
  <p style="margin-top:14px"><button class="btn p" id="dopp_del">Elimina le copie spuntate</button> <button class="btn" id="dopp_go">Ricontrolla</button></p></div>`};
document.addEventListener('click',async e=>{
  if(e.target.id==='dopp_go'){e.preventDefault();DOPP=trovaDoppioni();render();
    setTimeout(()=>{const el=document.querySelector('.dgrp');if(el)el.scrollIntoView({behavior:'smooth',block:'center'})},120);return}
  if(e.target.id==='dopp_del'){e.preventDefault();await togliDoppioni(false)}});
document.head.insertAdjacentHTML('beforeend','<style>.dgrp{border:1px solid var(--ln);border-radius:14px;padding:4px 12px;margin:10px 0}.dgrp .accr:first-child{border-top:0}</style>');

/* ---------- copie di sicurezza ---------- */
const BKMAX=8;
const bkList=()=>D.backup.slice().sort((a,b)=>String(b.quando||'').localeCompare(String(a.quando||'')));
const bkConta=d=>COLS.reduce((a,c)=>a+((d&&d[c]||[]).length),0);
function bkDati(){const o={versione:VER,quando:new Date().toISOString(),imp:D.imp};
  for(const c of COLS)o[c]=D[c];return o}
const bkNome=q=>'gestionale-'+String(q||'').slice(0,10)+'.json';
async function bkPayload(id){
  const b=D.backup.find(x=>x.id===id);if(!b)return null;
  if(b.dati)return b.dati;
  const {data,error}=await SB.from('records').select('data').eq('coll','backupdati').eq('id',id).maybeSingle();
  if(error||!data)throw new Error('copia non trovata');
  b.dati=data.data.dati;return b.dati}
async function bkCrea(auto){
  if(!DB)throw new Error('archivio online non attivo');
  const d=bkDati(),id='bk_'+Date.now().toString(36);
  await up([rec('backupdati',{id,dati:d})]);
  await put('backup',{id,quando:d.quando,versione:VER,auto:!!auto,n:bkConta(d)});
  for(const b of bkList().slice(BKMAX)){await del('backup',b.id);await del('backupdati',b.id)}
  if(D.imp.tgTok&&D.imp.tgChat)bkTelegram(d).catch(()=>{});
  return id}
async function bkTelegram(d){
  const f=new FormData();
  f.append('chat_id',D.imp.tgChat);
  f.append('caption','Copia di sicurezza del gestionale, '+dmy(String(d.quando).slice(0,10))+': '+bkConta(d)+' schede.');
  f.append('document',new Blob([JSON.stringify(d)],{type:'application/json'}),bkNome(d.quando));
  const r=await fetch('https://api.telegram.org/bot'+D.imp.tgTok+'/sendDocument',{method:'POST',body:f});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.ok===false)throw new Error(j.description||('errore '+r.status));
  return true}
async function bkRipristina(id,btn){
  const b=D.backup.find(x=>x.id===id);if(!b)return;
  if(btn&&!btn.dataset.ok){btn.dataset.ok='1';const o=btn.textContent;btn.textContent='Confermi? Sostituisce tutto';btn.classList.add('ko');
    setTimeout(()=>{if(btn.isConnected&&btn.dataset.ok){delete btn.dataset.ok;btn.textContent=o;btn.classList.remove('ko')}},5000);return}
  let d;try{d=await bkPayload(id)}catch(x){toast('Non riesco a leggere quella copia');return}
  toast('Ripristino in corso, non chiudere');
  await bkCrea(false);
  for(const c of COLS){
    const nuovi=d[c]||[],tengo=new Set(nuovi.map(x=>String(x.id)));
    for(const v of D[c].slice())if(!tengo.has(String(v.id)))await del(c,v.id);
    for(let i=0;i<nuovi.length;i+=40)await Promise.all(nuovi.slice(i,i+40).map(o=>put(c,o)))}
  if(d.imp){D.imp={...D.imp,...d.imp};await saveImp()}
  render();toast('Ripristinata la copia del '+dmy(String(b.quando).slice(0,10)))}
async function bkScarica(id){
  const d=id?await bkPayload(id):bkDati();
  dlsave(bkNome(d.quando),JSON.stringify(d,null,1))}
async function bkAuto(){
  if(!DB||D.imp.bkAuto===false)return;
  const u=bkList()[0];
  if(u&&(Date.now()-Date.parse(u.quando||0))<6.5*864e5)return;
  try{await bkCrea(true)}catch(x){console.error(x)}}
const bkCard=()=>{const L=bkList(),u=L[0];
  return `<div class="card"><h3>Copie di sicurezza</h3>
  <p class='note'>Una copia completa del gestionale, una volta a settimana, senza che tu faccia niente. Ne tengo ${BKMAX}: se un giorno cancelli qualcosa per sbaglio, torni indietro da qui.</p>
  <label class="chk"><input type="checkbox" id="bk_on" ${D.imp.bkAuto===false?'':'checked'}> Copia automatica ogni settimana</label>
  <div class="form2" style="margin-top:12px">
   <label>Token del bot Telegram<input id="bk_tok" type="password" value="${esc(D.imp.tgTok||'')}" placeholder="per ricevere il file in chat" autocomplete="off"></label>
   <label>Il tuo ID Telegram<input id="bk_chat" value="${esc(D.imp.tgChat||'')}" placeholder="es. 1234567890" autocomplete="off"></label></div>
  <p class='note'>Se li compili, ogni copia ti arriva anche come file su Telegram, cosi esiste anche fuori da qui. Restano nel tuo archivio online, non nel sito pubblico.</p>
  <p><button class="btn p" id="bk_now">Fai una copia adesso</button> <button class="btn" id="bk_dl">Scarica tutto adesso</button>${D.imp.tgTok&&D.imp.tgChat?' <button class="btn" id="bk_tg">Prova l\u2019invio su Telegram</button>':''}</p>
  <div id="bk_log" class="ghlog"></div>
  ${L.length?`<div class="dgrp">${L.map(b=>`<div class="accr"><span class="dt">${dmy(String(b.quando).slice(0,10))}</span><span>${b.n} schede${b.auto?' \u00b7 automatica':''}${b.versione?' \u00b7 v'+esc(b.versione):''}</span><button type="button" class="btn" data-bk="dl" data-i="${esc(b.id)}">Scarica</button><button type="button" class="btn" data-bk="rs" data-i="${esc(b.id)}">Ripristina</button></div>`).join('')}</div>`
   :'<p class="note">Nessuna copia ancora: falla adesso, poi va da sola.</p>'}</div>`};
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-bk]');
  if(t){e.preventDefault();
    if(t.dataset.bk==='dl'){try{await bkScarica(t.dataset.i)}catch(x){toast('Copia non leggibile')}}
    else await bkRipristina(t.dataset.i,t);return}
  if(e.target.id==='bk_now'){e.preventDefault();const b=e.target;b.disabled=true;b.textContent='Copio…';
    try{await bkCrea(false);render();toast('Copia fatta')}
    catch(x){b.disabled=false;b.textContent='Fai una copia adesso';toast('Copia non riuscita: '+x.message)}return}
  if(e.target.id==='bk_dl'){e.preventDefault();await bkScarica(null);return}
  if(e.target.id==='bk_tg'){e.preventDefault();const l=$('bk_log');if(l)l.innerHTML='<div>Invio…</div>';
    try{await bkTelegram(bkDati());if(l)l.innerHTML='<div class="ok">Inviato: controlla la chat del bot.</div>'}
    catch(x){if(l)l.innerHTML='<div class="ko">Non inviato ('+esc(x.message)+'). Controlla token e ID, e che tu abbia gia scritto al bot almeno una volta.</div>'}}});
document.addEventListener('change',async e=>{
  if(e.target.id==='bk_on'){D.imp.bkAuto=e.target.checked;await saveImp();toast(e.target.checked?'Copia automatica attiva':'Copia automatica spenta');return}
  if(e.target.id==='bk_tok'){D.imp.tgTok=e.target.value.trim();await saveImp();render();return}
  if(e.target.id==='bk_chat'){D.imp.tgChat=e.target.value.trim();await saveImp();render()}});

/* ---------- scheda cliente e rubrica dai lavori ---------- */
const cnorm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const evDiCli=id=>D.eventi.filter(e=>e.cliente===id).sort((a,b)=>String(b.data||'').localeCompare(String(a.data||'')));
const cliTot=id=>{const L=evDiCli(id).filter(e=>e.stato!=='Annullato');
  return {n:L.length,tot:r2(L.reduce((a,e)=>a+(+e.prezzo||0),0)),inc:r2(L.reduce((a,e)=>a+pagato(e.id),0)),
    ultimo:L.map(e=>e.data).filter(Boolean).sort().pop()||''}};
function cliHTML(id){
  const c=D.clienti.find(x=>x.id===id);if(!c)return '';
  const L=evDiCli(id),t=cliTot(id),res=r2(t.tot-t.inc);
  const orf=D.eventi.filter(e=>!e.cliente&&cnorm(e.titolo).includes(cnorm(c.nome))&&cnorm(c.nome).length>3);
  const w=c.tel?waUrl(c.tel,''):'';
  return `<b>Lavori di questo cliente</b>
  <div class="accn" style="margin-top:6px"><div><span>Lavori</span><b>${t.n}</b></div><div><span>Fatturato</span><b>${eur(t.tot)}</b></div><div><span>Incassato</span><b>${eur(t.inc)}</b></div>${res>0.004?`<div><span>Da incassare</span><b class="late">${eur(res)}</b></div>`:''}${t.ultimo?`<div><span>Ultimo</span><b>${dmy(t.ultimo)}</b></div>`:''}</div>
  ${L.length?`<div class="dgrp">${L.slice(0,14).map(e=>`<div class="accr"><span class="dt">${dmy(e.data)}</span><span>${esc(e.titolo||'')}</span><span class="im">${eur(e.prezzo)}</span><button type="button" class="btn" data-ced="${esc(e.id)}">Apri</button></div>`).join('')}</div>${L.length>14?`<p class="note">e altri ${L.length-14}.</p>`:''}`
    :'<p class="note" style="margin:8px 0 0">Nessun lavoro collegato a questo cliente.</p>'}
  ${orf.length?`<p class="incw">Ci sono ${orf.length} lavori il cui titolo contiene «${esc(c.nome)}» ma che non sono collegati a nessun cliente. <button type="button" class="btn" data-cli="lega" data-i="${esc(id)}">Collegali a questo cliente</button></p>`:''}
  ${w?`<p style="margin:10px 0 0"><a class="btn" href="${esc(w)}" target="_blank" rel="noopener">Scrivi su WhatsApp</a></p>`:''}`}
const cliRefresh=id=>{const b=$('clib');if(b)b.innerHTML=cliHTML(id)};
document.addEventListener('click',async e=>{
  const a=e.target.closest('[data-ced]');
  if(a){e.preventDefault();dlg.close();setTimeout(()=>edit('eventi',a.dataset.ced),80);return}
  const t=e.target.closest('[data-cli]');if(!t)return;
  e.preventDefault();
  if(t.dataset.cli==='lega'){const id=t.dataset.i,c=D.clienti.find(x=>x.id===id);if(!c)return;
    const orf=D.eventi.filter(x=>!x.cliente&&cnorm(x.titolo).includes(cnorm(c.nome)));
    for(const ev of orf)await put('eventi',{...ev,cliente:id});
    cliRefresh(id);toast(orf.length+' lavori collegati a '+c.nome)}});

/* rubrica dai titoli che si ripetono */
let RUB=null;
function rubTrova(){
  const g={};
  for(const e of D.eventi){const k=cnorm(e.titolo);if(k.length<3)continue;
    if(e.cliente)continue;(g[k]=g[k]||[]).push(e)}
  return Object.entries(g).filter(([,L])=>L.length>1)
    .map(([k,L])=>({k,nome:(L[0].titolo||'').trim(),n:L.length,
      tot:r2(L.reduce((a,e)=>a+(+e.prezzo||0),0)),
      ultimo:L.map(e=>e.data).filter(Boolean).sort().pop()||'',ids:L.map(e=>e.id)}))
    .sort((a,b)=>b.n-a.n||b.tot-a.tot)}
async function rubCrea(){
  const sel=[...document.querySelectorAll('[data-rub]')].filter(x=>x.checked);
  let n=0;
  for(const x of sel){
    const g=(RUB||[]).find(y=>y.k===x.dataset.rub);if(!g)continue;
    const inp=document.querySelector(`[data-rubn="${CSS.escape(g.k)}"]`),nome=((inp&&inp.value)||g.nome).trim();
    if(!nome)continue;
    let c=D.clienti.find(y=>cnorm(y.nome)===cnorm(nome));
    if(!c){c={id:uid(),nome,tipo:'Privato',tel:'',email:'',piva:'',indirizzo:'',note:''};await put('clienti',c)}
    for(const eid of g.ids){const ev=D.eventi.find(y=>y.id===eid);if(ev&&!ev.cliente)await put('eventi',{...ev,cliente:c.id})}
    n++}
  RUB=null;render();toast(n?n+' clienti creati e collegati':'Nessun nome selezionato')}
const rubCard=()=>{
  const senza=D.eventi.filter(e=>!e.cliente).length;
  if(RUB===null)return senza?`<div class="card"><h3>Costruisci la rubrica dai lavori</h3>
    <p class='note'>Hai ${senza} lavori senza cliente collegato. Cerco i nomi che si ripetono nei titoli e ti propongo di farne dei clienti, collegando tutti i loro lavori in un colpo solo.</p>
    <p><button class="btn p" id="rub_go">Cerca i nomi ricorrenti</button></p></div>`:'';
  if(!RUB.length)return `<div class="card"><h3>Costruisci la rubrica dai lavori</h3><p class='note'>Non ho trovato titoli che si ripetono. I clienti puoi aggiungerli a mano, oppure collegarli dal singolo evento.</p><p><button class="btn" id="rub_go">Cerca di nuovo</button></p></div>`;
  return `<div class="card"><h3>Nomi che si ripetono nei lavori</h3>
  <p class='note'>${RUB.length} nomi. Controlla e correggi come vuoi che si chiami il cliente: creo la scheda e collego i suoi lavori.</p>
  ${RUB.slice(0,40).map(g=>`<div class="cand"><div class="candh">
    <label class="chk"><input type="checkbox" data-rub="${esc(g.k)}" ${g.n>2?'checked':''}> ${g.n} lavori</label>
    <input data-rubn="${esc(g.k)}" value="${esc(g.nome)}">
    <span class="note">${eur(g.tot)}${g.ultimo?' \u00b7 ultimo '+dmy(g.ultimo):''}</span></div></div>`).join('')}
  <p><button class="btn p" id="rub_add">Crea i clienti selezionati</button> <button class="btn" id="rub_no">Lascia perdere</button></p></div>`};
const cliDorm=()=>{
  const lim=add(-270),L=D.clienti.map(c=>({c,t:cliTot(c.id)})).filter(x=>x.t.n>0&&x.t.ultimo&&x.t.ultimo<lim)
    .sort((a,b)=>b.t.tot-a.t.tot);
  if(!L.length)return '';
  return `<div class="card"><h3>Da risentire</h3><p class='note'>Clienti con cui hai lavorato ma non da piu di nove mesi, dal piu importante.</p>
  <div class="dgrp">${L.slice(0,12).map(({c,t})=>`<div class="accr"><span class="dt">${dmy(t.ultimo)}</span><span>${esc(c.nome)}</span><span class="im">${t.n} lavori \u00b7 ${eur(t.tot)}</span>${c.tel?`<a class="btn" href="${esc(waUrl(c.tel,''))}" target="_blank" rel="noopener">WhatsApp</a>`:''}<button type="button" class="btn" data-ed="clienti:${esc(c.id)}">Apri</button></div>`).join('')}</div></div>`};
document.addEventListener('click',async e=>{
  if(e.target.id==='rub_go'){e.preventDefault();RUB=rubTrova();render();return}
  if(e.target.id==='rub_no'){e.preventDefault();RUB=null;render();return}
  if(e.target.id==='rub_add'){e.preventDefault();await rubCrea()}});

/* ---------- Google Calendar, nei due sensi ---------- */
const GSC='https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly';
const GAPI='https://www.googleapis.com/calendar/v3';
const TZ='Europe/Rome';
let GTOK=null,GSCAD=0,GCLI=null,GLOG=[],GBUSY=false;
try{const v=JSON.parse(localStorage.getItem('tf_gtok')||'null');if(v&&v.s>Date.now()+60000){GTOK=v.t;GSCAD=v.s}}catch(x){}
const gSalva=()=>{try{GTOK?localStorage.setItem('tf_gtok',JSON.stringify({t:GTOK,s:GSCAD})):localStorage.removeItem('tf_gtok')}catch(x){}};
const gScollega=()=>{GTOK=null;GSCAD=0;gSalva()};
const gOn=()=>!!(D.imp.gcId&&D.imp.gcCal);
const gAttivo=()=>!!GTOK&&Date.now()<GSCAD-30000;
const glog=(t,cls)=>{GLOG.unshift({t,cls,q:new Date().toLocaleTimeString('it-IT')});GLOG=GLOG.slice(0,8);
  const el=$('gc_log');if(el)el.innerHTML=GLOG.map(x=>`<div class="${x.cls||''}">${x.q} \u00b7 ${esc(x.t)}</div>`).join('')};
function gLib(){return new Promise((ok,no)=>{
  if(window.google&&google.accounts&&google.accounts.oauth2)return ok();
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';
  s.onload=()=>ok();s.onerror=()=>no(new Error('non riesco a caricare Google'));document.head.appendChild(s)})}
async function gToken(silenzioso){
  if(gAttivo())return GTOK;
  if(silenzioso)throw new Error('da ricollegare');
  if(!D.imp.gcId)throw new Error('manca l\u2019ID client');
  await gLib();
  if(!GCLI)GCLI=google.accounts.oauth2.initTokenClient({client_id:D.imp.gcId,scope:GSC,callback:()=>{}});
  return new Promise((ok,no)=>{
    GCLI.callback=r=>{
      if(r&&r.access_token){GTOK=r.access_token;GSCAD=Date.now()+(+r.expires_in||3600)*1000;gSalva();ok(GTOK)}
      else no(new Error((r&&r.error_description)||'accesso non riuscito'))};
    GCLI.error_callback=e=>no(new Error((e&&e.type==='popup_closed')?'finestra chiusa':'accesso non riuscito'));
    try{GCLI.requestAccessToken({prompt:''})}catch(e){no(e)}})}
async function gApi(url,opt){
  const t=gAttivo()?GTOK:null;
  if(!t)throw new Error('il permesso di Google e scaduto: premi «Collega Google»');
  const r=await fetch(url.startsWith('http')?url:GAPI+url,{...opt,
    headers:{Authorization:'Bearer '+t,'Content-Type':'application/json',...((opt||{}).headers||{})}});
  if(r.status===204)return {};
  const j=await r.json().catch(()=>({}));
  if(r.status===401){gScollega();render();throw new Error('il permesso di Google e scaduto: premi «Collega Google»')}
  if(!r.ok)throw new Error((j.error&&j.error.message)||('errore '+r.status));
  return j}

/* da evento del gestionale a evento di Google */
const GCOL={'#2f6fed':'9','#1a9e6a':'10','#e0a200':'5','#d94f4f':'11','#8b5cf6':'3','#e06ba0':'4','#0ea5b7':'7','#6b7280':'8'};
function gQuando(e){
  if(!e.ora)return {start:{date:e.data},end:{date:iso(new Date(pd(e.data).getTime()+864e5))}};
  const f=e.oraFine&&e.oraFine>e.ora?e.oraFine:(String(+e.ora.slice(0,2)+2).padStart(2,'0')+e.ora.slice(2));
  return {start:{dateTime:e.data+'T'+e.ora+':00',timeZone:TZ},end:{dateTime:e.data+'T'+f+':00',timeZone:TZ}}}
function gCorpo(e){
  const cl=nm('clienti',e.cliente),q=gQuando(e);
  const d=[cl?'Cliente: '+cl:'',e.prezzo?'Concordato: '+eur(e.prezzo):'',e.servizi||'',e.note||'',
    '\u2014 dal gestionale Trinacria Fotografia'].filter(Boolean).join('\n');
  const o={summary:e.titolo||'Servizio',location:e.location||'',description:d,start:q.start,end:q.end,
    extendedProperties:{private:{tf:e.id}}};
  const c=GCOL[e.colore];if(c)o.colorId=c;
  return o}
const gHash=e=>[e.titolo,e.data,e.ora,e.oraFine,e.location,e.prezzo,e.cliente,e.colore,e.note,e.stato].join('|');

/* da evento di Google a evento del gestionale */
function gLeggi(g){
  const s=g.start||{},en=g.end||{};
  const o={titolo:g.summary||'(senza titolo)',location:g.location||''};
  if(s.date){o.data=s.date;o.ora='';o.oraFine=''}
  else if(s.dateTime){const d=new Date(s.dateTime);o.data=iso(d);
    o.ora=pad(d.getHours())+':'+pad(d.getMinutes());
    if(en.dateTime){const f=new Date(en.dateTime);o.oraFine=pad(f.getHours())+':'+pad(f.getMinutes())}}
  return o}

async function gSync(manuale){
  if(GBUSY)return;if(!gOn())return;
  if(!manuale&&!gAttivo())return;
  GBUSY=true;
  try{
    if(!gAttivo())await gToken(false);
    const cal=encodeURIComponent(D.imp.gcCal);
    let su=0,giu=0,nuovi=0;
    /* 1. dal gestionale a Google */
    if(D.imp.gcPush!==false){
      const dal=add(-120),al=add(400);
      for(const e of D.eventi.filter(x=>x.data>=dal&&x.data<=al)){
        try{
          if(e.stato==='Annullato'){
            if(e.gcal){await gApi(`/calendars/${cal}/events/${encodeURIComponent(e.gcal)}`,{method:'DELETE'}).catch(()=>{});
              await put('eventi',{...e,gcal:'',gcalH:''});su++}
            continue}
          const h=gHash(e);
          if(e.gcal&&e.gcalH===h)continue;
          if(e.gcal){await gApi(`/calendars/${cal}/events/${encodeURIComponent(e.gcal)}`,{method:'PATCH',body:JSON.stringify(gCorpo(e))})}
          else{const g=await gApi(`/calendars/${cal}/events`,{method:'POST',body:JSON.stringify(gCorpo(e))});e.gcal=g.id}
          await put('eventi',{...e,gcalH:h});su++
        }catch(x){if(/404|not found/i.test(x.message)){await put('eventi',{...e,gcal:'',gcalH:''})}else glog('«'+(e.titolo||'')+'» non caricato: '+x.message,'ko')}}}
    /* 2. da Google al gestionale */
    let url=`/calendars/${cal}/events?maxResults=250&showDeleted=true&singleEvents=true`;
    url+=D.imp.gcTok?'&syncToken='+encodeURIComponent(D.imp.gcTok):'&timeMin='+encodeURIComponent(new Date(Date.now()-120*864e5).toISOString());
    let tok='',pagina=url,giri=0;
    while(pagina&&giri++<8){
      let j;
      try{j=await gApi(pagina)}
      catch(x){if(/410|sync token|Sync token/i.test(x.message)){D.imp.gcTok='';await saveImp();glog('Riparto dall\u2019inizio con Google','');break}throw x}
      for(const g of (j.items||[])){
        const tf=((g.extendedProperties||{}).private||{}).tf;
        const loc=D.eventi.find(e=>e.gcal===g.id)||(tf?D.eventi.find(e=>e.id===tf):null);
        if(g.status==='cancelled'){
          if(loc&&loc.stato!=='Annullato'){await put('eventi',{...loc,stato:'Annullato',gcal:'',gcalH:''});giu++}
          continue}
        const dati=gLeggi(g);
        if(loc){
          const cambia=['titolo','data','ora','oraFine','location'].some(k=>String(loc[k]||'')!==String(dati[k]||''));
          if(cambia){const n={...loc,...dati};await put('eventi',{...n,gcal:g.id,gcalH:gHash(n)});giu++}
          else if(!loc.gcal)await put('eventi',{...loc,gcal:g.id})}
        else if(D.imp.gcPull){
          const n={id:uid(),...dati,cliente:'',prezzo:0,stato:'Da confermare',note:'Creato su Google Calendar',gcal:g.id};
          await put('eventi',{...n,gcalH:gHash(n)});nuovi++}}
      tok=j.nextSyncToken||tok;
      pagina=j.nextPageToken?url+'&pageToken='+encodeURIComponent(j.nextPageToken):''}
    if(tok){D.imp.gcTok=tok}
    D.imp.gcQuando=new Date().toISOString();await saveImp();
    glog(`Fatto: ${su} mandati su Google, ${giu} aggiornati qui${nuovi?', '+nuovi+' nuovi':''}`,'ok');
    render()
  }catch(x){glog('Non riuscito: '+x.message,'ko');if(manuale)toast('Google: '+x.message)}
  finally{GBUSY=false}}

async function gCalendari(){
  const j=await gApi('/users/me/calendarList?maxResults=50&minAccessRole=writer');
  return (j.items||[]).map(c=>[c.id,c.summary+(c.primary?' (principale)':'')])}
async function gNuovoCal(){
  const j=await gApi('/calendars',{method:'POST',body:JSON.stringify({summary:'Trinacria Fotografia',timeZone:TZ})});
  D.imp.gcCal=j.id;D.imp.gcTok='';await saveImp();return j.id}
const gcCard=()=>{
  const q=D.imp.gcQuando;
  return `<div class="card"><h3>Google Calendar</h3>
  <p class='note'>Gli eventi del gestionale finiscono sul tuo Google Calendar, e le modifiche fatte su Google tornano qui. La sincronizzazione parte da sola quando apri il gestionale.</p>
  <div class="form2"><label>ID client OAuth<input id="gc_id" value="${esc(D.imp.gcId||'')}" placeholder="....apps.googleusercontent.com" autocomplete="off"></label>
  <label>Calendario${D.imp.gcCal?' in uso':''}<select id="gc_cal"><option value="${esc(D.imp.gcCal||'')}">${esc(D.imp.gcNome||D.imp.gcCal||'da scegliere')}</option></select></label></div>
  <p><button class="btn${gOn()?'':' p'}" id="gc_conn">${gAttivo()?'Ricollega Google':'Collega Google'}</button>
   <button class="btn" id="gc_list">Scegli il calendario</button>
   <button class="btn" id="gc_new">Crea un calendario dedicato</button>
   ${gOn()?'<button class="btn p" id="gc_now">Sincronizza adesso</button>':''}</p>
  <label class="chk"><input type="checkbox" id="gc_push" ${D.imp.gcPush===false?'':'checked'}> Manda su Google gli eventi del gestionale</label>
  <label class="chk"><input type="checkbox" id="gc_pull" ${D.imp.gcPull?'checked':''}> Porta nel gestionale gli eventi creati su Google</label>
  <p class='note'>${gAttivo()?'Collegato: il permesso vale fino alle '+new Date(GSCAD).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+', poi basta un tocco su «Collega Google».':'Non collegato: premi «Collega Google». Finche non lo fai non si apre nessuna finestra da sola.'}</p>
  <div id="gc_log" class="ghlog">${GLOG.map(x=>`<div class="${x.cls||''}">${x.q} \u00b7 ${esc(x.t)}</div>`).join('')}</div>
  ${q?`<p class='note'>Ultima sincronizzazione: ${dmy(String(q).slice(0,10))} alle ${new Date(q).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}.</p>`:''}
  <details class='nov'><summary>Come si ottiene l\u2019ID client, una volta sola</summary><ol>
  <li>Vai su console.cloud.google.com e crea un progetto, chiamalo come vuoi.</li>
  <li>Cerca <b>Google Calendar API</b> e premi Abilita.</li>
  <li>Nel menu APIs e servizi apri <b>Schermata consenso OAuth</b>: tipo <b>Esterno</b>, metti un nome e la tua email.</li>
  <li>In <b>Dati di accesso</b> aggiungi gli ambiti <b>calendar.events</b> e <b>calendar.readonly</b>.</li>
  <li>Metti la pubblicazione <b>In produzione</b>, non in Test: in Test l\u2019autorizzazione scade ogni sette giorni.</li>
  <li>In <b>Credenziali</b> crea un <b>ID client OAuth</b> di tipo <b>Applicazione web</b>. In Origini JavaScript autorizzate scrivi <b>${esc(location.origin)}</b>.</li>
  <li>Copia l\u2019ID client e incollalo qui sopra.</li>
  </ol><p class='note'>La prima volta Google mostra un avviso di app non verificata: e la tua, premi Avanzate e poi continua. L\u2019ID client non e una password e puo stare in chiaro.</p></details></div>`};
document.addEventListener('click',async e=>{
  const id=e.target.id;
  if(!['gc_conn','gc_list','gc_new','gc_now'].includes(id))return;
  e.preventDefault();
  try{
    if(id==='gc_conn'){await gToken(false);glog('Collegato a Google','ok');render();
      if(gOn())await gSync(true);return}
    if(id==='gc_list'){const L=await gCalendari();const s=$('gc_cal');if(!s)return;
      s.innerHTML=L.map(([v,n])=>`<option value="${esc(v)}"${v===D.imp.gcCal?' selected':''}>${esc(n)}</option>`).join('');
      s.size=Math.min(8,L.length);glog('Scegli il calendario dall\u2019elenco','');return}
    if(id==='gc_new'){await gNuovoCal();glog('Calendario «Trinacria Fotografia» creato','ok');render();return}
    if(id==='gc_now'){glog('Sincronizzo…','');await gSync(true)}
  }catch(x){glog('Non riuscito: '+x.message,'ko')}});
document.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='gc_id'){D.imp.gcId=t.value.trim();GCLI=null;GTOK=null;await saveImp();render();return}
  if(t.id==='gc_cal'){D.imp.gcCal=t.value;D.imp.gcNome=t.options[t.selectedIndex].text;D.imp.gcTok='';await saveImp();render();return}
  if(t.id==='gc_push'){D.imp.gcPush=t.checked;await saveImp();return}
  if(t.id==='gc_pull'){D.imp.gcPull=t.checked;await saveImp()}});

/* ---------- accesso ---------- */
async function boot(){
  const au=$('auth'),fm=$('authf'),er=$('autherr');
  const go=async()=>{au.hidden=true;const ok=await load();const g=getTema();applyTema(g[0],g[1]);applySfondo();applyOcchio();if(ok){await seedAdmin();pollStati();setInterval(pollStati,45000);setTimeout(bkAuto,9000);setTimeout(()=>gSync(false),4000)}
    try{if(localStorage.getItem('tf_ver')!==VER){localStorage.setItem('tf_ver',VER);setTimeout(()=>toast('Aggiornato alla versione '+VER+': le novita sono nelle impostazioni'),900)}}catch(x){}};
  const {data:{session}}=await SB.auth.getSession();
  if(session){await go();return}
  au.hidden=false;
  fm.addEventListener('submit',async e=>{e.preventDefault();er.textContent='';const em=$('aem').value.trim(),pw=$('apw').value;
    const {error}=await SB.auth.signInWithPassword({email:em,password:pw});
    if(error){er.textContent='Email o password non corrette';return}
    $('apw').value='';await go()})
}

render();boot();
/* ---------- rete di sicurezza: questa versione e partita ---------- */
try{localStorage.setItem('tf_boot','ok');sessionStorage.removeItem('tf_rip')}catch(x){}
if(!window.__recuperato)setTimeout(async()=>{
  try{const u=[...document.scripts].map(x=>x.src).find(x=>x.indexOf('app.js')>=0);if(!u)return;
    const t=await (await fetch(u,{cache:'force-cache'})).text();
    if(t.indexOf('const VER=')>=0&&t.length>50000){
      localStorage.setItem('tf_lastgood',t);localStorage.setItem('tf_lastgood_v',VER)}
  }catch(x){}},6000);

}
