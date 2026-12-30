// Motor da busca: sem IA, só texto. Usado pela página.
const TIPOS={1:'Lei',2:'Lei Complementar',3:'Decreto Legislativo',4:'Resolução',5:'Portaria',6:'Lei Orgânica',7:'Emenda à Lei Orgânica',9:'Ato da Mesa'};
const ASSUNTOS={41:'Agricultura e Meio Ambiente',47:'Assistência Social',16:'Atos de Pessoal',43:'Bens Imóveis, Vias Urbanas, Praças',48:'Código de Posturas',49:'Concessão de Honrarias',23:'Concessão de Uso e Doações',45:'Conselhos Municipais',14:'Conselho Tutelar',46:'Consórcios Públicos',44:'Controle Interno',22:'Créditos Adicionais',12:'Conselhos e Fundos Municipais',37:'Diárias',31:'Educação',30:'Esporte, Lazer e Cultura',15:'Estrutura Administrativa, Cargos e Estatutos',39:'Geral',29:'Habitação',42:'Indústria e Comércio',25:'Previdência (IPAM)',26:'IPTU, ITBI, Taxas e Tributos',35:'Legislativo',21:'Diretrizes Orçamentárias (LDO)',36:'Lei Orgânica e Regimento Interno',50:'Licitações e Contratos',10:'Orçamento Anual (LOA)',24:'Plano Plurianual (PPA)',40:'Salários, Subsídios e Auxílios',33:'SAMAE (água e esgoto)',13:'Saúde',11:'Utilidade Pública',20:'Vias Públicas'};
// Palavras do dia a dia -> termos usados nas leis. Para ampliar a busca, acrescente linhas aqui.
const SINONIMOS={agua:['samae','saneamento','abastecimento'],esgoto:['samae','saneamento'],lixo:['residuos','coleta','limpeza publica'],cachorro:['animais','animal','caes'],cao:['animais','animal'],gato:['animais','animal'],bicho:['animais'],loja:['comercio','comercial','estabelecimento'],comercio:['comercial','estabelecimento','posturas'],empresa:['industria','comercio','microempresa'],alvara:['licenca','localizacao'],imposto:['tributario','tributos','iptu','iss'],iss:['servicos de qualquer natureza','issqn'],itbi:['transmissao de bens'],iptu:['planta generica','predial'],construcao:['obras','edificacoes'],construir:['obras','edificacoes'],reforma:['obras'],muro:['obras','posturas'],calcada:['passeio','posturas','obras'],barulho:['posturas','sossego','som'],terreno:['lote','lotes','imovel'],lote:['loteamento','parcelamento'],casa:['habitacao','moradia','habitacional'],onibus:['transporte'],escola:['educacao','ensino','escolar'],creche:['educacao','infantil'],professor:['magisterio','professores'],medico:['saude'],posto:['saude'],hospital:['saude'],remedio:['medicamentos','saude'],aposentadoria:['previdencia','ipam'],luz:['iluminacao publica'],rua:['via publica','denomina','logradouro'],nome:['denomina','denominacao'],salario:['vencimento','remuneracao','subsidio','recomposicao'],vereador:['subsidio','legislativo'],feirante:['feira','feiras','ambulante'],ambulante:['feiras','posturas'],idoso:['pessoa idosa','idosos'],crianca:['adolescente','tutelar'],deficiente:['deficiencia'],autismo:['autista','espectro'],desconto:['reducao','isencao','remissao'],isencao:['reducao','isenta'],multa:['penalidade','penalidades','sancoes'],divida:['refis','parcelamento','debitos'],esporte:['desporto','esportivo'],feriado:['ponto facultativo','data comemorativa'],agricultor:['rural','agricola','agricolas'],sitio:['rural'],zoneamento:['uso e ocupacao','perimetro']};
const VAZIAS=new Set('a o as os um uma de da do das dos em no na nos nas e ou que qual quais como onde quando quem para pra por com sem sobre se eu meu minha ser tem ter posso pode quero preciso saber existe fala trata lei leis norma normas municipio municipal angulo n numero ano'.split(' '));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)\.(?=\d{3})/g,'$1').replace(/[^a-z0-9]+/g,' ').trim();
const raiz=w=>/\d/.test(w)||w.length<4?w:w.replace(/(coes|cao)$/,'c').replace(/ais$/,'a').replace(/(or|er|al)es$/,'$1').replace(/s$/,'');
// Normas do IPAM: as do tema 25 no SAPL e as que citam o instituto ou a previdência na ementa
const RE_IPAM=/ (ipam|rpps|previdencia|previdenciari[oa]s?) /;
function preparar(N){for(const n of N){n.x=' '+norm(n.e)+' ';if(RE_IPAM.test(n.x)&&!n.s.includes(25))n.s.push(25);n.y=' '+norm(TIPOS[n.t]+' '+n.s.map(a=>ASSUNTOS[a]||'').join(' ')+' '+(n.k||''))+' '}return N}
// Textos compilados: T = [[id da norma, [[rótulo, texto], ...]], ...]
function juntarTextos(por,T){for(const [i,ds] of T){const n=por.get(i);if(n){n.D=ds;n.z=ds.map(d=>' '+norm(d[0]+' '+d[1])+' ').join('\n')}}}
const tem=(z,t)=>{const k=raiz(t);return /\d/.test(t)?z.includes(' '+t+' '):k.length<4?z.includes(' '+t+' ')||z.includes(' '+k+'s '):z.includes(' '+k)};
// Dispositivo que melhor responde à busca: [índice, quantas palavras tem]
function melhor(n,w,frase){
  let bi=-1,bp=0,bc=0;const ls=n.z.split('\n');
  for(let i=0;i<ls.length;i++){let c=0;for(const t of w)if(tem(ls[i],t))c++;if(!c)continue;const p=c*10+(w.length>1&&ls[i].includes(' '+frase+' ')?5:0)-Math.min(ls[i].length/4000,3);if(p>bp){bp=p;bi=i;bc=c}}
  return [bi,bc]
}
// Resumos em linguagem simples (resumos.json): também entram na busca
function juntarResumos(por,L){for(const o of L){const n=por.get(o.id);if(n){n.res=o;n.v=' '+norm(o.r+' '+o.p.map(x=>x[0]).join(' '))+' ';n.y+=norm(o.r+' '+o.p.map(x=>x[0]).join(' ')+' '+(o.k||''))+' '}}}
function termos(q){
  const m=q.match(/(\d[\d.]*)\s*\/\s*(\d{4})/);
  let num=null,ano=null,r=q;
  if(m){num=m[1].replace(/\./g,'');ano=+m[2];r=q.replace(m[0],' ')}
  const w=[...new Set(norm(r).split(' ').filter(t=>t&&!VAZIAS.has(t)&&(t.length>1||/\d/.test(t))))];
  return{num,ano,w,frase:norm(r)}
}
function notaTermo(n,t){
  let p=0;const k=raiz(t);
  if(/^\d+$/.test(t)){if(n.n===t)p=10;else if(+t===n.a)p=4;else if(n.x.includes(' '+t+' '))p=2;return p}
  if(n.x.includes(' '+t+' '))p=4;else if(k.length>3?n.x.includes(' '+k):n.x.includes(' '+k+' '))p=3;
  if(k.length>2&&n.y.includes(' '+k))p=Math.max(p,2)+(p?1:0);
  if((n.res||n.k)&&p&&n.y.includes(' '+k))p+=2;
  const sin=SINONIMOS[t]||SINONIMOS[k];
  if(sin){let c=0;for(const s of sin)if(n.x.includes(' '+s+' '))c++;if(c)p=p?p+.5:1.5+Math.min(c,2)*.3}
  return p
}
// "entre aspas" = palavra ou frase exata; "a" ou "b" = qualquer uma das duas. Vale só o que está escrito na ementa, no texto ou no resumo (o tema não conta)
const ASPAS=/["“”«»]([^"“”«»]+)["“”«»]/g;
function exatas(q){const e=[];let fim=-1;const s=q||'';const resto=s.replace(ASPAS,(m,a,i)=>{const x=norm(a),ou=fim>=0&&/^\s*ou\s*$/i.test(s.slice(fim,i));if(x){if(ou&&e.length)e[e.length-1].push(x);else e.push([x])}fim=i+m.length;return ' '});return{e,resto}}
function buscar(N,q,f={}){
  const ex=exatas(q);
  if(ex.e.length){
    const no=(t,g)=>g.some(x=>t.includes(' '+x+' ')),em=(n,g)=>no(n.x,g)||(n.v&&no(n.v,g))||g.includes(n.n),al=N.filter(n=>ex.e.every(g=>em(n,g)||(n.z&&no(n.z,g))));
    const r=buscar(al,ex.resto,f),fora=n=>ex.e.filter(x=>!em(n,x));
    if(!r.w.length&&!f.ord)r.itens.sort((a,b)=>fora(a).length-fora(b).length);
    for(const n of r.itens){const o=fora(n);if(o.length&&n.z){const l=n.z.split('\n'),i=l.findIndex(t=>o.every(g=>no(t,g)));r.trecho.set(n.id,i<0?l.findIndex(t=>no(t,o[0])):i)}}
    r.exatas=ex.e.flat();return r
  }
  const {num,ano,w,frase}=termos(q||'');
  const passa=n=>(!f.t||n.t===f.t)&&(!f.s||n.s.includes(f.s))&&(!f.de||n.a>=f.de)&&(!f.ate||n.a<=f.ate)&&(!f.vig||!n.R)&&(!f.res||n.res);
  let alvo=N.filter(passa),parcial=false;
  if(num)alvo=alvo.filter(n=>n.n===num&&n.a===ano);
  let r=alvo.map(n=>{const ps=w.map(t=>notaTermo(n,t));let corpo=false;
    if(n.z&&w.length)w.forEach((t,i)=>{if(tem(n.z,t)){if(!ps[i]){ps[i]=.8;corpo=true}else{ps[i]+=.3;if(!tem(n.x,t))corpo=true}}
      else if(!ps[i]&&f.amplo){const sn=SINONIMOS[t]||SINONIMOS[raiz(t)];if(sn&&sn.some(s=>n.z.includes(' '+s+' '))){ps[i]=.4;corpo=true}}});
    return{n,ps,corpo,ok:ps.filter(Boolean).length}});
  if(w.length&&!num){
    let c=r.filter(o=>o.ok===w.length);
    if(!c.length&&w.length>1){const mx=Math.max(0,...r.map(o=>o.ok));if(mx){c=r.filter(o=>o.ok===mx);parcial=true}}
    r=c}
  for(const o of r){const n=o.n;if(o.corpo&&n.z){o.m=melhor(n,w,frase);if(w.length>1)o.junto=o.m[1]/w.length}
    let p=o.ps.reduce((a,b)=>a+b,0);
    if(w.length>1&&n.x.includes(' '+frase+' '))p+=3;
    if(w.length&&n.t!==1&&frase.includes(norm(TIPOS[n.t])))p+=6;
    if(w.length){if(n.s.includes(22))p-=2.5;if(n.s.includes(37))p-=3;if(n.t===5)p-=1.5;if(n.R)p-=5;if(/^ (sumula )?(altera|acresce|da nova|acrescenta|revoga)/.test(n.x))p-=3;if(/ (novo codigo|institui|codigo de|estatuto|dispoe sobre o) /.test(n.x))p+=.6}
    if(o.junto)p+=o.junto===1?2:0;
    o.p=p+(n.a-1990)/30}
  const c=(a,b)=>a.n.d<b.n.d?1:a.n.d>b.n.d?-1:b.n.id-a.n.id;
  r.sort(f.ord==='novas'||(!w.length&&f.ord!=='antigas')?c:f.ord==='antigas'?(a,b)=>-c(a,b):(a,b)=>b.p-a.p||c(a,b));
  if(w.length&&!num&&!f.amplo&&(r.length<3||parcial)&&w.some(t=>SINONIMOS[t]||SINONIMOS[raiz(t)])){const a=buscar(N,q,{...f,amplo:true});if(a.itens.length>r.length&&!(a.parcial&&!parcial))return a}
  return{itens:r.map(o=>o.n),trecho:new Map(r.filter(o=>o.m&&o.m[0]>=0).map(o=>[o.n.id,o.m[0]])),parcial,w}
}
if(typeof module!=='undefined')module.exports={juntarTextos,juntarResumos,preparar,buscar,norm,raiz};
