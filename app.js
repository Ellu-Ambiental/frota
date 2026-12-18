/* Frota – check list do veículo · Éllu Ambiental
   Front-end estático (GitHub Pages) + Supabase (Auth, Postgres, Storage, Edge Function Gemini). */
{
const CFG = window.FROTA_CONFIG || {};
const BUCKET = 'frota-fotos';
const DOMINIO = '@frota.elluambiental.com.br'; // e-mail interno de quem entra só com usuário
const paraEmail = x => { x = String(x||'').trim().toLowerCase(); return x.includes('@') ? x : x + DOMINIO; };
const paraLogin = e => String(e||'').endsWith(DOMINIO) ? e.slice(0, -DOMINIO.length) : e;
const MODELOS={strada:'Fiat Strada 2026',kwid:'Renault Kwid 2026',saveiro:'Volkswagen Saveiro 2027',outro:'Outro modelo'};
const CATS=[
 {n:'Avarias por vista',v:1,it:[['frente','Frente'],['traseira','Traseira'],['esquerdo','Lado esquerdo'],['direito','Lado direito'],['topo','Topo']]},
 {n:'Itens para verificação',it:[['pneus','Pneus (estado e calibragem)'],['freios','Freios (resposta e ruídos)'],['luzes','Luzes (faróis, setas, freio, ré)'],['limpadores','Limpadores de para-brisa'],['oleo','Nível do óleo do motor'],['arrefecimento','Nível do líquido de arrefecimento'],['fluido_freio','Nível do fluido de freio'],['fluido_partida','Nível do fluido de partida (se aplicável)'],['bateria','Estado da bateria'],['seguranca','Itens de segurança (triângulo, extintor, etc.)']]},
 {n:'Limpeza e organização',it:[['limpeza','Carro limpo e organizado']]}
];
const ALL=CATS.flatMap(c=>c.it);
const NAME=Object.fromEntries(ALL);
const ST={ok:'OK',at:'Atenção',nc:'NC',na:'N/A'};
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let sb=null,usuario=null;
let veiculos=[],vistorias=[];
let state={it:{},obs:{},ai:{},resumo:''};
let frames=[]; // {blob,url}
const modeloAtual=()=>veiculos.find(x=>x.id===$('veiculo').value)?.modeloKey||'';

/* ---------- mapeamento banco <-> app ---------- */
const deVeic=r=>({id:r.id,placa:r.placa,modeloKey:r.modelo_key,modelo:r.modelo,ano:r.ano||'',setor:r.setor||''});
const deVist=r=>({id:r.id,data:r.data,veiculo:r.veiculo_id,placa:r.placa,modelo:r.modelo,motorista:r.motorista,tipo:r.tipo,km:r.km||'',combustivel:r.combustivel||'',
  itens:r.itens||{},obs:r.obs||{},ia:r.ia||[],resumoIA:r.resumo_ia||'',obsGeral:r.obs_geral||'',fotos:r.fotos||[],ok:r.qtd_ok,at:r.qtd_at,nc:r.qtd_nc});

/* ---------- abas ---------- */
function show(v){
  document.querySelectorAll('nav [role=tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===v));
  ['nova','historico','veiculos','usuarios'].forEach(x=>$('v-'+x).hidden=x!==v);
  if(v==='usuarios')carregarUsuarios();
  if(location.hash.slice(1)!==v&&!(v==='nova'&&!location.hash))history.replaceState(null,'','#'+v);
}
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('[role=tab]');if(b)show(b.dataset.v)});
addEventListener('hashchange',()=>show(location.hash.slice(1)||'nova'));
if(['historico','veiculos'].includes(location.hash.slice(1)))show(location.hash.slice(1));

/* ---------- checklist ---------- */
function renderChecklist(){
  const mk=modeloAtual(),temImg=MODELOS[mk]&&mk!=='outro';
  $('checklist').innerHTML=CATS.map(c=>`<div class="cat"><h2>${c.n}<small>${c.v?'marque avarias, riscos e amassados':c.it.length+' itens'}</small></h2>${c.it.map(([id,nm])=>`
   <div class="item${state.ai[id]?' ai-filled':''}${c.v&&temImg?' vista':''}" data-id="${id}">
     ${c.v&&temImg?`<img src="${mk}-${id}.jpg" alt="${nm}">`:''}
     <div class="nm">${nm}</div>
     <div class="seg" role="group" aria-label="${nm}">${Object.entries(ST).map(([s,l])=>`<button type="button" data-s="${s}" class="${state.it[id]===s?'on':''}" aria-pressed="${state.it[id]===s}">${l}</button>`).join('')}</div>
     ${(state.it[id]==='at'||state.it[id]==='nc'||state.obs[id])?`<input placeholder="Descreva o problema" data-obs="${id}" value="${esc(state.obs[id])}">`:''}
   </div>`).join('')}</div>`).join('');
  resumoCont();
}
$('checklist').addEventListener('click',e=>{
  const b=e.target.closest('.seg button');if(!b)return;
  const id=b.closest('.item').dataset.id;
  state.it[id]=state.it[id]===b.dataset.s?undefined:b.dataset.s;
  delete state.ai[id];
  renderChecklist();
  if(state.it[id]==='at'||state.it[id]==='nc')document.querySelector(`[data-obs="${id}"]`)?.focus();
});
$('checklist').addEventListener('input',e=>{const id=e.target.dataset.obs;if(id){state.obs[id]=e.target.value;rascunho()}});
function contar(it){const c={ok:0,at:0,nc:0,na:0};Object.values(it||{}).forEach(s=>{if(c[s]!=null)c[s]++});return c}
function resumoCont(){const c=contar(state.it);$('sOk').textContent=c.ok;$('sAt').textContent=c.at;$('sNc').textContent=c.nc;$('sPend').textContent=ALL.length-c.ok-c.at-c.nc-c.na;rascunho()}
$('veiculo').addEventListener('change',renderChecklist);

/* ---------- rascunho local (não perde o preenchimento se a página recarregar) ---------- */
const CAB=['veiculo','motorista','tipo','km','comb','obsGeral'];
function rascunho(){try{localStorage.setItem('frota.rascunho',JSON.stringify({state,cab:CAB.reduce((o,i)=>(o[i]=$(i).value,o),{})}))}catch(e){}}
CAB.forEach(i=>$(i).addEventListener('input',rascunho));
function restaurar(){
  try{
    const d=JSON.parse(localStorage.getItem('frota.rascunho')||'{}');
    if(d.state)state=d.state;
    if(d.cab)Object.entries(d.cab).forEach(([k,v])=>{if($(k)&&v)$(k).value=v});
    const m=localStorage.getItem('frota.motorista');if(m&&!$('motorista').value)$('motorista').value=m;
  }catch(e){}
  renderChecklist();
  if(state.resumo){$('resumo').hidden=false;$('resumo').textContent=state.resumo}
}

/* ---------- vídeo → quadros ---------- */
$('vid').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  const v=$('prev');v.src=URL.createObjectURL(f);v.hidden=false;
  $('btnAI').disabled=true;$('aiBox').hidden=false;setAI('Extraindo quadros do vídeo…',5);
  try{frames=await extrair(f,12);renderFrames();setAI(`${frames.length} quadros prontos. Toque em “Preencher checklist pelo vídeo”.`,0);$('btnAI').disabled=false}
  catch(err){setAI('Não consegui ler este vídeo ('+err.message+'). Tente gravar de novo ou usar MP4.',0)}
});
const dz=$('dropzone');
dz.addEventListener('dragover',e=>{e.preventDefault()});
dz.addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f&&f.type.startsWith('video')){const dt=new DataTransfer();dt.items.add(f);$('vid').files=dt.files;$('vid').dispatchEvent(new Event('change'))}});

function extrair(file,n){
  return new Promise((res,rej)=>{
    const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=URL.createObjectURL(file);
    const out=[];let i=0,dur=0;
    const cv=document.createElement('canvas'),cx=cv.getContext('2d');
    const t=setTimeout(()=>rej(new Error('tempo esgotado')),60000);
    v.onerror=()=>{clearTimeout(t);rej(new Error('formato não suportado'))};
    v.onloadedmetadata=()=>{dur=v.duration;if(!isFinite(dur)||dur<=0)dur=10;const w=v.videoWidth||1280,h=v.videoHeight||720,sc=Math.min(1,960/Math.max(w,h));cv.width=Math.round(w*sc);cv.height=Math.round(h*sc);seek()};
    function seek(){v.currentTime=Math.min(dur-0.05,(dur*(i+0.5))/n)}
    v.onseeked=()=>{
      cx.drawImage(v,0,0,cv.width,cv.height);
      cv.toBlob(b=>{out.push({blob:b,url:URL.createObjectURL(b)});i++;setAI(`Extraindo quadros… ${i}/${n}`,5+i/n*25);
        if(i<n)seek();else{clearTimeout(t);res(out)}},'image/jpeg',0.78);
    };
  });
}
function renderFrames(){$('frames').innerHTML=frames.map((f,i)=>`<img src="${f.url}" alt="Quadro ${i+1}">`).join('')}
function setAI(m,p){$('aiMsg').textContent=m;$('aiBar').style.width=(p||0)+'%'}
const b64=blob=>new Promise((r,j)=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(',')[1]);fr.onerror=j;fr.readAsDataURL(blob)});

/* lê a mensagem de erro devolvida pela Edge Function */
async function motivo(error){
  let m=error?.message||String(error);
  try{const c=error?.context;if(c){const t=await (c.clone?c.clone():c).text();try{const j=JSON.parse(t);m=j?.error||j?.message||t||m}catch(e){if(t)m=t}if(c.status)m+=` (HTTP ${c.status})`}}catch(e){}
  return m;
}
/* ---------- IA (Edge Function → Google Gemini) ---------- */
$('btnAI').addEventListener('click',async()=>{
  if(!sb||!frames.length)return;
  $('btnAI').disabled=true;
  const lista=ALL.map(([id,nm])=>`- ${id}: ${nm}`).join('\n');
  const mod=MODELOS[modeloAtual()];
  const prompt=`Você é um inspetor de frota da Éllu Ambiental. As ${frames.length} imagens são quadros sequenciais de um vídeo em que o motorista dá a volta em um veículo${mod&&modeloAtual()!=='outro'?' ('+mod+')':''} e pode filmar painel, interior, cofre do motor (reservatórios) e itens de segurança.
Avalie cada item do checklist abaixo SOMENTE com base no que é visível. Não invente: se o item não aparece com clareza, use "nv" (não verificado). Freios, por exemplo, normalmente não dá para avaliar por vídeo.
Os itens frente, traseira, esquerdo, direito e topo são AVARIAS de carroceria naquela vista (amassados, riscos, trincas, peças soltas, para-choque, vidros, retrovisores). Lado esquerdo = lado do motorista.
Status: "ok" = em boas condições; "at" = atenção (desgaste, sujeira, risco leve, nível baixo); "nc" = não conforme (quebrado, amassado relevante, faltando, pneu careca/murcho, luz de alerta acesa, vazamento); "nv" = não visível.
Itens:
${lista}
Também leia, se aparecer no painel: hodômetro (km, só números) e nível de combustível (Reserva, 1/4, 1/2, 3/4 ou Cheio).
Responda APENAS em JSON:
{"itens":{"<id>":{"s":"ok|at|nc|nv","obs":"curta, em português, o que viu (vazio se ok)"}},"km":"número ou vazio","combustivel":"valor ou vazio","placa":"placa lida ou vazio","resumo":"2-3 frases em português com os principais achados"}`;
  setAI('Enviando quadros para a IA…',35);
  let tick=40;const iv=setInterval(()=>{tick=Math.min(92,tick+2);$('aiBar').style.width=tick+'%'},1500);
  try{
    const images=await Promise.all(frames.map(f=>b64(f.blob)));
    setAI('Analisando o vídeo com IA… (pode levar até 1 minuto)',tick);
    const {data:r,error}=await sb.functions.invoke('analisar-video',{body:{prompt,images}});
    if(error)throw new Error(await motivo(error));
    if(r?.error)throw new Error(r.error);
    clearInterval(iv);
    let n=0;
    Object.entries(r?.itens||{}).forEach(([id,o])=>{
      if(!NAME[id]||!o||!['ok','at','nc'].includes(o.s))return;
      state.it[id]=o.s;state.ai[id]=1;n++;
      if(o.obs&&o.s!=='ok')state.obs[id]=String(o.obs).slice(0,300);
    });
    if(r?.km&&!$('km').value)$('km').value=String(r.km).replace(/\D/g,'');
    const cb=['Reserva','1/4','1/2','3/4','Cheio'];
    if(r?.combustivel&&cb.includes(r.combustivel)&&!$('comb').value)$('comb').value=r.combustivel;
    if(r?.placa&&!$('veiculo').value){const p=String(r.placa).toUpperCase().replace(/[^A-Z0-9]/g,'');const v=veiculos.find(x=>x.placa.replace(/[^A-Z0-9]/g,'')===p);if(v)$('veiculo').value=v.id}
    state.resumo=String(r?.resumo||'');
    $('resumo').hidden=!state.resumo;$('resumo').textContent=state.resumo;
    renderChecklist();
    setAI(`Pronto: ${n} de ${ALL.length} itens preenchidos pela IA (marcados com “· IA”). Confira e complete o restante.`,100);
  }catch(err){
    clearInterval(iv);
    const m=String(err?.message||err);
    setAI(/sobrecarregad|overloaded|503/i.test(m)?'A IA do Google está sobrecarregada agora. Tente de novo em alguns minutos ou preencha manualmente. ('+m+')':/429|quota|RESOURCE_EXHAUSTED/i.test(m)?'Limite gratuito da IA atingido. Tente de novo em alguns minutos ou preencha manualmente.':/GEMINI_API_KEY/.test(m)?'IA ainda não configurada (falta a chave do Gemini). Preencha manualmente.':'Falha na análise: '+m,0);
  }finally{$('btnAI').disabled=false}
});

/* ---------- salvar vistoria ---------- */
$('btnLimpar').addEventListener('click',()=>{limpar();$('saveMsg').textContent=''});
function limpar(){
  state={it:{},obs:{},ai:{},resumo:''};frames=[];renderFrames();
  ['km','comb','obsGeral'].forEach(i=>$(i).value='');$('vid').value='';$('prev').hidden=true;$('prev').removeAttribute('src');
  $('resumo').hidden=true;$('aiBox').hidden=true;$('btnAI').disabled=true;renderChecklist();
}
$('btnSalvar').addEventListener('click',async()=>{
  const msg=$('saveMsg');
  const vid=$('veiculo').value,mot=$('motorista').value.trim();
  if(!vid){msg.textContent='Selecione o veículo.';$('veiculo').focus();return}
  if(!mot){msg.textContent='Informe o motorista/responsável.';$('motorista').focus();return}
  const c=contar(state.it),pend=ALL.length-c.ok-c.at-c.nc-c.na;
  if(pend){msg.textContent=`Faltam ${pend} itens no checklist.`;const f=ALL.find(([id])=>!state.it[id]);document.querySelector(`[data-id="${f[0]}"]`)?.scrollIntoView({block:'center'});return}
  const semObs=ALL.find(([id])=>(state.it[id]==='nc')&&!state.obs[id]);
  if(semObs){msg.textContent=`Descreva a não conformidade em “${NAME[semObs[0]]}”.`;document.querySelector(`[data-obs="${semObs[0]}"]`)?.focus();return}
  $('btnSalvar').disabled=true;msg.textContent='Salvando…';
  try{
    const id=crypto.randomUUID();
    const fotos=[];
    if(frames.length){
      const pick=[0,Math.floor(frames.length/3),Math.floor(frames.length*2/3),frames.length-1].filter((v,i,a)=>a.indexOf(v)===i);
      for(const [k,i] of pick.entries()){
        const path=`${id}/${k+1}.jpg`;
        const {error}=await sb.storage.from(BUCKET).upload(path,frames[i].blob,{contentType:'image/jpeg'});
        if(!error)fotos.push(path);
      }
    }
    const v=veiculos.find(x=>x.id===vid);
    const row={id,data:new Date().toISOString(),veiculo_id:vid,placa:v?.placa||'',modelo:v?.modelo||'',motorista:mot,tipo:$('tipo').value,
      km:$('km').value.replace(/\D/g,''),combustivel:$('comb').value,itens:{...state.it},
      obs:Object.fromEntries(Object.entries(state.obs).filter(([k,x])=>x&&state.it[k]!=='ok')),
      ia:Object.keys(state.ai),resumo_ia:state.resumo,obs_geral:$('obsGeral').value.trim(),fotos,qtd_ok:c.ok,qtd_at:c.at,qtd_nc:c.nc};
    const {error}=await sb.from('frota_vistorias').insert(row);
    if(error)throw error;
    try{localStorage.setItem('frota.motorista',mot);localStorage.removeItem('frota.rascunho')}catch(e){}
    limpar();
    msg.textContent=`Vistoria salva (${row.placa}) — ${c.nc?c.nc+' não conformidade(s) registrada(s).':'tudo certo.'}`;
    carregar();
  }catch(err){msg.textContent='Erro ao salvar: '+(err?.message||err)}
  finally{$('btnSalvar').disabled=false}
});

/* ---------- veículos ---------- */
$('fVeic').addEventListener('submit',async e=>{
  e.preventDefault();
  const placa=$('vPlaca').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(placa.length!==7){$('vPlaca').focus();return}
  const mk=$('vModelo').value;
  const {error}=await sb.from('frota_veiculos').upsert({id:'p'+placa,placa:placa.slice(0,3)+'-'+placa.slice(3),modelo_key:mk,modelo:MODELOS[mk],ano:$('vAno').value.trim(),setor:$('vSetor').value.trim()});
  if(error){$('veicVazio').textContent='Erro ao salvar veículo: '+error.message;return}
  e.target.reset();carregar();
});
$('tVeic').addEventListener('click',async e=>{
  const b=e.target.closest('[data-del]');if(!b)return;
  if(b.dataset.c!=='1'){b.dataset.c='1';b.textContent='Confirmar exclusão';return}
  const {error}=await sb.from('frota_veiculos').delete().eq('id',b.dataset.del);
  if(error){$('veicVazio').textContent='Não foi possível excluir: '+error.message;return}
  carregar();
});
function renderVeiculos(){
  const opts=veiculos.map(v=>`<option value="${esc(v.id)}">${esc(v.placa)} — ${esc(v.modelo)}</option>`).join('');
  const cur=$('veiculo').value,cf=$('fVei').value;
  $('veiculo').innerHTML='<option value="">Selecione…</option>'+opts;$('veiculo').value=cur;
  renderChecklist();
  $('fVei').innerHTML='<option value="">Todos</option>'+opts;$('fVei').value=cf;
  $('tVeic').tBodies[0].innerHTML=veiculos.map(v=>{const u=vistorias.find(x=>x.veiculo===v.id);return`<tr><td><b>${esc(v.placa)}</b></td><td>${esc(v.modelo)}</td><td>${esc(v.ano)}</td><td>${esc(v.setor)}</td><td>${u?fmt(u.data)+' '+pill(u):'—'}</td><td><button class="link" data-del="${esc(v.id)}">Excluir</button></td></tr>`}).join('');
  $('veicVazio').textContent=veiculos.length?'':'Nenhum veículo cadastrado ainda. Cadastre a frota aqui para começar as vistorias.';
}

/* ---------- histórico ---------- */
const fmt=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('pt-BR')+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
const pill=v=>v.nc?`<span class="pill p-nc">${v.nc} NC</span>`:v.at?`<span class="pill p-at">${v.at} atenção</span>`:`<span class="pill p-ok">OK</span>`;
function filtradas(){
  const fv=$('fVei').value,fs=$('fSit').value,q=$('fBusca').value.toLowerCase().trim();
  return vistorias.filter(v=>(!fv||v.veiculo===fv)&&(!fs||(fs==='nc'?v.nc:fs==='at'?v.at&&!v.nc:!v.nc&&!v.at))&&(!q||JSON.stringify([v.motorista,v.placa,v.modelo,v.obsGeral,v.obs,v.resumoIA]).toLowerCase().includes(q)));
}
function renderHist(){
  const l=filtradas();
  const d30=Date.now()-30*864e5,rec=vistorias.filter(v=>new Date(v.data)>d30);
  const comNc=veiculos.filter(ve=>{const u=vistorias.find(x=>x.veiculo===ve.id);return u&&u.nc}).length;
  $('kpis').innerHTML=[[rec.length,'vistorias nos últimos 30 dias'],[rec.filter(v=>v.nc).length,'com não conformidade (30 dias)'],[comNc,'veículos com NC na última vistoria'],[veiculos.length,'veículos cadastrados']].map(([n,t],i)=>`<div><b style="${i===2&&n?'color:var(--bad)':''}">${n}</b><span>${t}</span></div>`).join('');
  $('tHist').tBodies[0].innerHTML=l.slice(0,300).map(v=>`<tr><td>${fmt(v.data)}</td><td><b>${esc(v.placa)}</b> ${esc(v.modelo)}</td><td>${esc(v.motorista)}</td><td>${esc(v.tipo)}</td><td>${esc(v.km)}</td><td>${pill(v)}</td><td><button class="link" data-ver="${esc(v.id)}">Ver</button></td></tr>`).join('');
  $('histVazio').textContent=l.length?'':(vistorias.length?'Nenhuma vistoria com esses filtros.':'Nenhuma vistoria registrada ainda.');
}
['fVei','fSit','fBusca'].forEach(i=>$(i).addEventListener('input',renderHist));
$('tHist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-ver]');if(!b)return;
  const v=vistorias.find(x=>x.id===b.dataset.ver);if(!v)return;
  const probs=ALL.filter(([id])=>v.itens?.[id]==='nc'||v.itens?.[id]==='at');
  $('dlgBody').innerHTML=`<h2>${esc(v.placa)} · ${esc(v.modelo)}</h2>
   <p class="note">${fmt(v.data)} · ${esc(v.tipo)} · ${esc(v.motorista)} · ${v.km?esc(v.km)+' km':'km não informado'} · combustível ${esc(v.combustivel||'—')}</p>
   <div class="frames" id="dFotos"></div>
   <p>${pill(v)} ${v.ok} conformes, ${v.at} atenção, ${v.nc} não conformes${v.ia?.length?` · ${v.ia.length} itens pré-preenchidos pela IA`:''}</p>
   ${probs.length?`<ul>${probs.map(([id,nm])=>`<li><b>${v.itens[id]==='nc'?'NC':'Atenção'}</b> — ${esc(nm)}${v.obs?.[id]?': '+esc(v.obs[id]):''}</li>`).join('')}</ul>`:'<p>Nenhum problema apontado.</p>'}
   ${v.resumoIA?`<div class="resumo"></div>`:''}
   ${v.obsGeral?`<p><b>Observações:</b> <span id="dObs"></span></p>`:''}
   <button class="btn" id="dlgClose">Fechar</button>`;
  if(v.resumoIA)$('dlgBody').querySelector('.resumo').textContent='Resumo da IA: '+v.resumoIA;
  if(v.obsGeral)$('dObs').textContent=v.obsGeral;
  $('dlgClose').onclick=()=>$('dlg').close();
  $('dlg').showModal();
  if(v.fotos?.length){
    const {data}=await sb.storage.from(BUCKET).createSignedUrls(v.fotos,3600);
    $('dFotos').innerHTML=(data||[]).filter(x=>x.signedUrl&&/^https:/.test(x.signedUrl)).map(x=>`<a href="${esc(x.signedUrl)}" target="_blank" rel="noopener"><img src="${esc(x.signedUrl)}" alt="Quadro do vídeo"></a>`).join('');
  }
});
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});

/* ---------- CSV ---------- */
$('btnCsv').addEventListener('click',()=>{
  const l=filtradas();
  const head=['Data','Placa','Modelo','Motorista','Tipo','Km','Combustível','Conformes','Atenção','NC',...ALL.map(a=>a[1]),'Problemas','Observações'];
  const q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
  const rows=l.map(v=>[fmt(v.data),v.placa,v.modelo,v.motorista,v.tipo,v.km,v.combustivel,v.ok,v.at,v.nc,...ALL.map(([id])=>ST[v.itens?.[id]]||''),Object.entries(v.obs||{}).map(([k,x])=>NAME[k]+': '+x).join(' | '),v.obsGeral]);
  const csv='\ufeff'+[head,...rows].map(r=>r.map(q).join(';')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download='vistorias-frota-'+new Date().toLocaleDateString('pt-BR').replace(/\//g,'-')+'.csv';
  document.body.appendChild(a);a.click();a.remove();
});


/* ---------- usuários (só administradores; via Edge Function gerenciar-usuarios) ---------- */
let usuarios=[];
async function adm(body){
  const {data,error}=await sb.functions.invoke('gerenciar-usuarios',{body});
  if(error)throw new Error(await motivo(error));
  if(data?.error)throw new Error(data.error);
  return data;
}
async function carregarUsuarios(){
  if(!sb)return;
  $('userVazio').textContent='Carregando usuários…';
  try{usuarios=(await adm({acao:'listar'})).usuarios||[];renderUsuarios()}
  catch(err){$('userVazio').textContent='Não foi possível listar: '+err.message}
}
const iniciais=u=>{const n=(u.nome||paraLogin(u.email)||'?').replace(/[@.].*$/,'').trim().split(/\s+/);return((n[0]||'?')[0]+(n.length>1?n[n.length-1][0]:'')).toUpperCase()};
function renderUsuarios(){
  const q=$('uBusca').value.toLowerCase().trim(),f=$('uFiltro').value;
  usuarios.sort((a,b)=>(a.nome||paraLogin(a.email)).localeCompare(b.nome||paraLogin(b.email),'pt-BR'));
  const l=usuarios.filter(u=>(!q||(u.nome+' '+paraLogin(u.email)).toLowerCase().includes(q))&&(!f||(f==='off'?!u.ativo:u.perfil===f&&u.ativo)));
  const nAdm=usuarios.filter(u=>u.perfil==='admin'&&u.ativo).length,nMot=usuarios.filter(u=>u.perfil!=='admin'&&u.ativo).length,nOff=usuarios.filter(u=>!u.ativo).length;
  $('uCount').textContent=`${usuarios.length} usuários · ${nMot} motoristas · ${nAdm} administradores${nOff?` · ${nOff} desativados`:''}`;
  $('uList').innerHTML=l.map(u=>{const eu=u.id===usuario?.id;return`<div class="urow${u.perfil==='admin'?' adm':''}${u.ativo?'':' off'}" data-uid="${esc(u.id)}">
    <div class="av" aria-hidden="true">${esc(iniciais(u))}</div>
    <div class="ui"><b>${esc(u.nome||'Sem nome')}${eu?' (você)':''}</b><span>${esc(paraLogin(u.email))} · ${u.ultimo_acesso?'último acesso '+fmt(u.ultimo_acesso):'nunca entrou'}</span></div>
    <div class="ub"><span class="tag${u.perfil==='admin'?' admin':''}">${u.perfil==='admin'?'Administrador':'Motorista'}</span>${u.ativo?'<span class="pill p-ok">Ativo</span>':'<span class="pill p-nc">Desativado</span>'}</div>
    <div class="ua">
      <button class="sbtn" data-a="nome">Editar nome</button>
      <button class="sbtn" data-a="senha">Nova senha</button>
      ${eu?'':`<button class="sbtn" data-a="perfil">${u.perfil==='admin'?'Tornar motorista':'Tornar administrador'}</button>
      <button class="sbtn ${u.ativo?'danger':'ok'}" data-a="${u.ativo?'desativar':'ativar'}">${u.ativo?'Desativar':'Reativar'}</button>`}
    </div></div>`}).join('');
  $('userVazio').textContent=l.length?'':(usuarios.length?'Nenhum usuário com esse filtro.':'Nenhum usuário.');
}
['uBusca','uFiltro'].forEach(i=>$(i).addEventListener('input',renderUsuarios));
$('fUser').addEventListener('submit',async e=>{
  e.preventDefault();
  const m=$('uMsg');m.textContent='Criando…';
  try{
    const login=$('uEmail').value.trim().toLowerCase();
    if(!login.includes('@')&&!/^[a-z0-9._-]{3,40}$/.test(login)){m.textContent='Usuário: use de 3 a 40 letras minúsculas, números, ponto, hífen ou _ (sem espaços e sem acentos).';$('uEmail').focus();return}
    await adm({acao:'criar',nome:$('uNome').value.trim(),email:paraEmail(login),senha:$('uSenha').value,perfil:$('uPerfil').value});
    m.textContent=`Usuário ${login} criado. Envie para ele o link do app, o usuário e a senha inicial.`;
    e.target.reset();carregarUsuarios();
  }catch(err){m.textContent='Erro: '+(/already|registered|exists/i.test(err.message)?'esse usuário já existe.':err.message)}
});
$('uList').addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const u=usuarios.find(x=>x.id===b.closest('.urow').dataset.uid),a=b.dataset.a,quem=(u.nome||paraLogin(u.email));
  if(a==='nome')return abrirForm('Editar nome',quem,'Nome completo',u.nome,'text',v=>adm({acao:'nome',id:u.id,nome:v}),'Nome atualizado.');
  if(a==='senha')return abrirForm('Nova senha',quem+' · '+paraLogin(u.email),'Nova senha (mín. 6 caracteres)','','text',v=>{if(v.length<6)throw new Error('A senha precisa ter no mínimo 6 caracteres');return adm({acao:'senha',id:u.id,senha:v})},'Senha alterada. Informe a nova senha ao usuário.');
  const txt={perfil:u.perfil==='admin'?`Tornar ${quem} motorista? Ele deixa de ver a aba Usuários.`:`Tornar ${quem} administrador? Ele poderá cadastrar e desativar usuários.`,desativar:`Desativar ${quem}? Ele não conseguirá mais entrar. As vistorias dele continuam no histórico.`,ativar:`Reativar o acesso de ${quem}?`}[a];
  confirmar(txt,a==='desativar'?'Desativar':'Confirmar',()=>a==='perfil'?adm({acao:'perfil',id:u.id,perfil:u.perfil==='admin'?'motorista':'admin'}):adm({acao:a,id:u.id}));
});
function confirmar(texto,rotulo,acao){
  $('dlgBody').innerHTML=`<h2>Confirmar</h2><p id="cfTxt"></p><div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn red" id="cfOk"></button><button class="btn ghost" id="cfNo">Cancelar</button></div><p class="note" id="cfMsg"></p>`;
  $('cfTxt').textContent=texto;$('cfOk').textContent=rotulo;
  $('cfNo').onclick=()=>$('dlg').close();
  $('cfOk').onclick=async()=>{$('cfOk').disabled=true;$('cfMsg').textContent='Salvando…';try{await acao();$('dlg').close();carregarUsuarios()}catch(err){$('cfMsg').textContent='Erro: '+err.message;$('cfOk').disabled=false}};
  $('dlg').showModal();
}
function abrirForm(titulo,sub,rotulo,valor,tipo,salvar,okMsg){
  $('dlgBody').innerHTML=`<h2></h2><p class="note" id="afSub"></p><form id="fAf"><label for="afIn"></label><input id="afIn" autocomplete="off" required>
   <div style="display:flex;gap:8px;margin-top:14px"><button class="btn red">Salvar</button><button type="button" class="btn ghost" id="afNo">Cancelar</button></div></form><p class="note" id="afMsg"></p>`;
  $('dlgBody').querySelector('h2').textContent=titulo;$('afSub').textContent=sub;$('dlgBody').querySelector('label').textContent=rotulo;
  $('afIn').type=tipo;$('afIn').value=valor||'';
  $('afNo').onclick=()=>$('dlg').close();
  $('fAf').onsubmit=async ev=>{ev.preventDefault();$('afMsg').textContent='Salvando…';
    try{await salvar($('afIn').value.trim());$('afMsg').textContent=okMsg;carregarUsuarios();setTimeout(()=>$('dlg').open&&$('dlg').close(),1200)}
    catch(err){$('afMsg').textContent='Erro: '+err.message}};
  $('dlg').showModal();setTimeout(()=>$('afIn').focus(),50);
}

/* ---------- dados ---------- */
async function carregar(){
  $('status').textContent='Carregando dados…';
  const [rv,rs]=await Promise.all([
    sb.from('frota_veiculos').select('*').order('placa'),
    sb.from('frota_vistorias').select('*').order('data',{ascending:false}).limit(500)
  ]);
  if(rv.error||rs.error){$('status').textContent='Erro ao carregar: '+(rv.error||rs.error).message;return}
  veiculos=rv.data.map(deVeic);vistorias=rs.data.map(deVist);
  renderVeiculos();renderHist();
  $('status').textContent='';
}

/* ---------- login ---------- */
function entrou(u){
  usuario=u;
  $('login').hidden=!!u;$('app').hidden=!u;$('btnSair').hidden=!u;
  document.querySelector('nav').style.visibility=u?'visible':'hidden';
  const admin=u?.app_metadata?.role==='admin';
  $('tabUsuarios').hidden=!admin;
  if(!admin&&!$('v-usuarios').hidden)show('nova');
  if(admin&&location.hash==='#usuarios')show('usuarios');
  if(u){
    const nome=u.user_metadata?.nome||u.user_metadata?.full_name;
    if(nome&&!$('motorista').value)$('motorista').value=nome;
    carregar();
  }else $('status').textContent='';
}
$('fLogin').addEventListener('submit',async e=>{
  e.preventDefault();$('lMsg').textContent='Entrando…';
  const {error}=await sb.auth.signInWithPassword({email:paraEmail($('lEmail').value),password:$('lSenha').value});
  $('lMsg').textContent=error?'Usuário ou senha incorretos.':'';
});
$('btnSair').addEventListener('click',()=>sb.auth.signOut());

/* ---------- início ---------- */
restaurar();
if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY||!window.supabase){
  $('status').textContent='Configuração pendente: preencha SUPABASE_URL e SUPABASE_ANON_KEY no arquivo config.js.';
}else{
  sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY);
  let ultimo='?';
  sb.auth.onAuthStateChange((_ev,session)=>{const u=session?.user||null;if((u?.id||'')===ultimo)return;ultimo=u?.id||'';entrou(u)});
}
}
