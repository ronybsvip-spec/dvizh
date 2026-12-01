const http=require('http'),fs=require('fs'),c=require('crypto'),path=require('path');
const DD=process.env.DATA_DIR||__dirname;fs.mkdirSync(DD,{recursive:true});const F=path.join(DD,'data.json');let D={users:{},chats:{},msgs:{},tok:{}};
try{D=JSON.parse(fs.readFileSync(F))}catch{}
D.files=D.files||{};let ICE=null;try{ICE=JSON.parse(process.env.ICE||'null')}catch{}
const UP=path.join(DD,'uploads');
const save=()=>fs.writeFileSync(F,JSON.stringify(D));
const id=()=>c.randomBytes(6).toString('hex');
const hash=(p,s)=>c.scryptSync(p,s,32).toString('hex');
const EM=['👍','❤️','🔥','😂','😮','😢','🎉','👏','🤔','👎','😍','🙏','💯','😡','🤝','⭐'];
const clients=new Map(),ping=()=>clients.forEach((_,r)=>r.write('data: 1\n\n'));
const ok=(v,m)=>{if(!v)throw m};
const isR=u=>u.username==='rony';
const pub=u=>({id:u.id,username:u.username,name:u.name,bio:u.bio||'',avatar:u.avatar||'',verified:!!u.verified||isR(u),pk:u.pk,online:[...clients.values()].includes(u.id),seen:u.seen||0});
const mem=(ch,u)=>ch&&ch.members.includes(u.id);
const adm=(ch,u)=>ch.owner===u.id||ch.admins.includes(u.id);
const byName=n=>Object.values(D.users).find(x=>x.username==String(n||'').toLowerCase().replace('@',''));
const taken=(h,ex)=>Object.values(D.chats).some(x=>x.handle==h&&x.id!=ex)||Object.values(D.users).some(x=>x.username==h);
const mk=o=>{o.id=id();o.admins=o.admins||[];o.emojis=[...EM];o.pinned=null;D.chats[o.id]=o;D.msgs[o.id]=[];return o};
const chkHandle=(h,ex)=>{h=String(h||'').toLowerCase();ok(/^[a-z0-9_]{4,24}$/.test(h),'Ссылка: 4–24 символа (a-z, 0-9, _)');ok(!taken(h,ex),'Эта ссылка занята');return h};
const A={
directory(u){return Object.values(D.users).filter(x=>x.id!==u.id).map(x=>({id:x.id,username:x.username,name:x.name,bio:x.bio||'',avatar:x.avatar||'',verified:!!x.verified||isR(x),online:[...clients.values()].includes(x.id),seen:x.seen||0})).sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name,'ru'))},
state(u){const vis=Object.values(D.chats).filter(x=>mem(x,u)),us={[u.id]:pub(u)},msgs={};
 vis.forEach(x=>{msgs[x.id]=D.msgs[x.id];x.members.forEach(m=>D.users[m]&&(us[m]=pub(D.users[m])))});
 return{me:pub(u),users:us,chats:vis,msgs,ice:ICE}},
create(u,b){
 if(b.type=='dm'||b.type=='secret'){const o=byName(b.with);ok(o&&o.id!=u.id,'Пользователь не найден');
  let ch=Object.values(D.chats).find(x=>x.type==b.type&&x.members.length==2&&x.members.includes(u.id)&&x.members.includes(o.id));
  return{id:(ch||mk({type:b.type,members:[u.id,o.id]})).id}}
 ok(['group','channel'].includes(b.type)&&String(b.title||'').trim(),'Введите название');
 const handle=b.public?chkHandle(b.handle):null;
 return{id:mk({type:b.type,title:b.title.trim().slice(0,60),handle,public:!!b.public,members:[u.id],owner:u.id}).id}},
msg(u,b){const ch=D.chats[b.chat];ok(mem(ch,u),'Нет доступа');const t=String(b.text||'').slice(0,ch.type=='secret'?9000:4000);let f=null;
 if(b.f){ok(ch.type!='secret','Файлы в секретных чатах пока не поддерживаются');const m=/^data:([^;,]*)[^,]*;base64,(.+)$/.exec(b.f.data||'');ok(m&&m[2].length<7e6,'Файл слишком большой (до 5 МБ)');
  const fid=id(),name=String(b.f.name||'file').slice(0,80),type=m[1]||'application/octet-stream';fs.mkdirSync(UP,{recursive:true});fs.writeFileSync(path.join(UP,fid),Buffer.from(m[2],'base64'));D.files[fid]={type,name};f={id:fid,name,type}}
 ok(t||f,'Пусто');if(ch.type=='channel'&&!b.parent)ok(adm(ch,u),'В канал пишут только админы');
 D.msgs[ch.id].push({id:id(),from:u.id,t,ts:Date.now(),parent:b.parent||null,r:{},f});return{}},
medit(u,b){const ch=D.chats[b.chat];ok(mem(ch,u),'Нет доступа');const m=D.msgs[ch.id].find(x=>x.id==b.msg);ok(m&&m.from==u.id,'Можно менять только свои');
 const t=String(b.text||'').slice(0,ch.type=='secret'?9000:4000);ok(t,'Пусто');m.t=t;m.ed=1;return{}},
mdel(u,b){const ch=D.chats[b.chat];ok(mem(ch,u),'Нет доступа');const m=D.msgs[ch.id].find(x=>x.id==b.msg);ok(m&&(m.from==u.id||(adm(ch,u)&&ch.type!='dm'&&ch.type!='secret')),'Нет прав');
 D.msgs[ch.id]=D.msgs[ch.id].filter(x=>x.id!=m.id&&x.parent!=m.id);if(ch.pinned==m.id)ch.pinned=null;if(m.f){delete D.files[m.f.id];fs.unlink(path.join(UP,m.f.id),()=>{})}return{}},
sig(u,b){const o=D.users[b.to];ok(o&&Object.values(D.chats).some(x=>(x.type=='dm'||x.type=='secret')&&x.members.includes(u.id)&&x.members.includes(o.id)),'Нет доступа');
 ok(b.type!='offer'||[...clients.values()].includes(o.id),'Собеседник не в сети');
 const p='data: '+JSON.stringify({sig:{from:u.id,type:b.type,data:b.data,video:!!b.video}})+'\n\n';clients.forEach((id,r)=>id==o.id&&r.write(p));return{}},
react(u,b){const ch=D.chats[b.chat];ok(mem(ch,u),'Нет доступа');ok(ch.emojis.includes(b.emoji),'Это эмодзи здесь запрещено');
 const m=D.msgs[ch.id].find(x=>x.id==b.msg);ok(m,'Нет сообщения');const a=m.r[b.emoji]=m.r[b.emoji]||[],i=a.indexOf(u.id);
 i<0?a.push(u.id):a.splice(i,1);if(!a.length)delete m.r[b.emoji];return{}},
pin(u,b){const ch=D.chats[b.chat];ok(mem(ch,u)&&adm(ch,u)&&ch.type!='dm','Только админы');ch.pinned=ch.pinned==b.msg?null:b.msg;return{}},
edit(u,b){const ch=D.chats[b.chat];ok(mem(ch,u)&&adm(ch,u),'Только админы');
 if(b.title)ch.title=String(b.title).trim().slice(0,60);
 if('public'in b){ch.public=!!b.public;ch.handle=ch.public?chkHandle(b.handle||ch.handle,ch.id):null}
 if(Array.isArray(b.emojis))ch.emojis=b.emojis.filter(e=>EM.includes(e));return{}},
admin(u,b){const ch=D.chats[b.chat];ok(mem(ch,u)&&ch.owner==u.id,'Только владелец');ok(ch.members.includes(b.user),'Не участник');
 if(b.on){const lim=ch.type=='channel'?10:15;ok(ch.admins.length<lim||ch.admins.includes(b.user),`Максимум админов: ${lim}`);if(!ch.admins.includes(b.user))ch.admins.push(b.user)}
 else ch.admins=ch.admins.filter(x=>x!=b.user);return{}},
add(u,b){const ch=D.chats[b.chat];ok(mem(ch,u)&&adm(ch,u),'Только админы');const o=byName(b.username);ok(o,'Пользователь не найден');
 if(!ch.members.includes(o.id))ch.members.push(o.id);return{}},
join(u,b){const ch=D.chats[b.chat];ok(ch&&ch.public,'Чат закрыт');if(!ch.members.includes(u.id))ch.members.push(u.id);return{id:ch.id}},
leave(u,b){const ch=D.chats[b.chat];ok(mem(ch,u));ch.members=ch.members.filter(x=>x!=u.id);ch.admins=ch.admins.filter(x=>x!=u.id);
 if(!ch.members.length){delete D.chats[ch.id];delete D.msgs[ch.id]}else if(ch.owner==u.id)ch.owner=ch.admins[0]||ch.members[0];return{}},
search(u,b){const q=String(b.q||'').toLowerCase().replace('@','');if(q.length<2)return{users:[],chats:[]};
 return{users:Object.values(D.users).filter(x=>x.id!=u.id&&(x.username.includes(q)||x.name.toLowerCase().includes(q))).slice(0,8).map(pub),
 chats:Object.values(D.chats).filter(x=>x.public&&!x.members.includes(u.id)&&((x.handle||'').includes(q)||x.title.toLowerCase().includes(q))).slice(0,8).map(x=>({id:x.id,title:x.title,type:x.type,handle:x.handle,verified:x.verified,n:x.members.length}))}},
verify(u,b){ok(isR(u),'Только @rony выдаёт галочки');
 if(b.kind=='user'){const o=byName(b.username)||D.users[b.id];ok(o,'Пользователь не найден');o.verified=!!b.on}
 else{ok(D.chats[b.id],'Нет чата');D.chats[b.id].verified=!!b.on}return{}},
profile(u,b){if(b.name)u.name=String(b.name).trim().slice(0,40);u.bio=String(b.bio||'').slice(0,120);
 if(typeof b.avatar=='string'&&b.avatar.length<250000)u.avatar=b.avatar;return{}},
password(u,b){ok(hash(b.old||'',u.salt)==u.hash,'Старый пароль неверный');ok(String(b.new||'').length>=6,'Пароль: минимум 6 символов');
 u.salt=id();u.hash=hash(b.new,u.salt);return{}},
pk(u,b){u.pk=String(b.pk).slice(0,200);return{}}};
const login=(u)=>{const t=c.randomBytes(24).toString('hex');D.tok[t]=u.id;return{token:t,username:u.username}};
setInterval(()=>clients.forEach((_,r)=>r.write(': hb\n\n')),25000);
http.createServer((q,s)=>{
 const url=new URL(q.url,'http://x'),j=(o,st=200)=>{s.writeHead(st,{'content-type':'application/json'});s.end(JSON.stringify(o))};
 if(url.pathname.startsWith('/f/')){const fid=url.pathname.slice(3),m=D.files[fid];if(!m)return j({error:'нет'},404);const safe=/^(image\/(png|jpeg|gif|webp)|audio\/|video\/)/.test(m.type);
  s.writeHead(200,{'content-type':safe?m.type:'application/octet-stream','x-content-type-options':'nosniff','content-disposition':(safe?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(m.name)});return fs.createReadStream(path.join(UP,fid)).pipe(s)}
 if(!url.pathname.startsWith('/api/')){return fs.readFile(path.join(__dirname,'public/index.html'),(e,d)=>{s.writeHead(200,{'content-type':'text/html; charset=utf-8'});s.end(d)})}
 const n=url.pathname.slice(5);
 if(n=='events'){const u=D.users[D.tok[url.searchParams.get('t')]];if(!u)return j({error:'auth'},401);
  s.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});clients.set(s,u.id);ping();q.on('close',()=>{clients.delete(s);u.seen=Date.now();save();ping()});return}
 let body='';q.on('data',d=>{body+=d;if(body.length>8e6)q.destroy()});
 q.on('end',()=>{try{const b=JSON.parse(body||'{}');
  if(n=='register'){const un=String(b.username||'').toLowerCase().replace('@','');ok(/^[a-z0-9_]{3,20}$/.test(un),'Юзернейм: 3–20 символов (a-z, 0-9, _)');
   ok(!byName(un),'Юзернейм занят');ok(String(b.name||'').trim(),'Введите имя');ok(String(b.password||'').length>=6,'Пароль: минимум 6 символов');
   const salt=id(),u={id:id(),username:un,name:b.name.trim().slice(0,40),salt,hash:hash(b.password,salt),pk:b.pk};D.users[u.id]=u;save();return j(login(u))}
  if(n=='login'){const u=byName(b.username);ok(u&&hash(String(b.password||''),u.salt)==u.hash,'Неверный юзернейм или пароль');save();return j(login(u))}
  const u=D.users[D.tok[q.headers.authorization]];ok(u,'Войдите заново');ok(A[n],'Нет такого метода');
  const r=A[n](u,b);if(!['state','search','sig'].includes(n)){save();ping()}j(r)}
  catch(e){j({error:typeof e=='string'?e:'Ошибка'},typeof e=='string'?400:500)}})
}).listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('Движ запущен'));
