const fs = require('fs');
const path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'scripts', 'firebaseai', 'credentials.json'), 'utf8'));
const PASSWORD = process.env.MINUTE_PASS;
if (!PASSWORD) throw new Error('Falta MINUTE_PASS');
const IDENTITY = 'https://identitytoolkit.googleapis.com';
const API = 'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';
const EMAILS = [
  'asesor.comercial3@empowerlinkbpo.com','asesor.comercial4@empowerlinkbpo.com',
  'asesor.comercial5@empowerlinkbpo.com','asesor.comercial7@empowerlinkbpo.com',
  'asesor.comercial8@empowerlinkbpo.com','asesor.comercial9@empowerlinkbpo.net',
  'asesor.comercial10@empowerlinkbpo.com',
  'maite.lorena@empowerlinkbpo.net','diosmary.leorianny@empowerlinkbpo.net'
];
async function req(url, opts={}) { const r=await fetch(url,opts); const t=await r.text(); let d; try{d=JSON.parse(t)}catch{d=t}; return {status:r.status,data:d}; }
async function login(email) {
  const variants=[email]; if(email.endsWith('.com')) variants.push(email.replace(/\.com$/,'.net')); if(email.endsWith('.net')) variants.push(email.replace(/\.net$/,'.com'));
  const attempts=[];
  for(const e of variants){ const r=await req(`${IDENTITY}/v1/accounts:signInWithPassword?key=${cfg.apiKey}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:e,password:PASSWORD,returnSecureToken:true})}); if(r.data?.idToken)return {ok:true,email:e,token:r.data.idToken,uid:r.data.localId}; attempts.push({email:e,status:r.status,error:r.data?.error?.message||r.data}); }
  return {ok:false,attempts};
}
async function get(token,path){return req(API+path,{headers:{Authorization:`Bearer ${token}`}});}
(async()=>{
  const out={generatedAt:new Date().toISOString(), accounts:[]};
  for(const email of EMAILS){
    const l=await login(email); if(!l.ok){out.accounts.push({email,login:false,attempts:l.attempts});continue;}
    const me=await get(l.token,'/api/v1/users/me'); const a={email:l.email,uid:l.uid,login:true,organizations:[]};
    for(const o of (me.data?.organizations||[])){
      const org={name:o.name,key:o.resourceKey,role:o.role, incomplete:[]};
      const tasks=await get(l.token,`/api/v1/orgs/${o.resourceKey}/tasks`);
      const sessions=await get(l.token,`/api/v1/organizations/${o.resourceKey}/sessions`);
      org.tasksStatus=tasks.status; org.sessionsStatus=sessions.status;
      org.relevantTasks=(tasks.data?.tasks||[]).filter(t=>/masonry|construction|drywall|plaster|wall painting|cooking|kitchen|restaurant|skilled trades/i.test(JSON.stringify(t))).map(t=>({id:t.id,name:t.name,categories:t.categories||[],priority:t.priority,limitMs:t.limitMs}));
      const ss=sessions.data?.sessions||[]; org.legacy=ss.filter(s=>/construction skilled trades/i.test(s.taskName||'')).map(s=>({sessionId:s.sessionId,taskId:s.taskId,durationMs:s.totalDurationMs,recordedAt:s.recordedAt,uploadedAt:s.uploadedAt,status:s.status,uploadStatus:s.uploadStatus,fileCount:s.fileCount,lastModified:s.lastModified}));
      for(const u of (l.uid?[l.uid]:[])){ const inc=await get(l.token,`/api/v1/organizations/${o.resourceKey}/users/${u}/uploads/incomplete`); org.incomplete.push({userKey:u,status:inc.status,data:inc.data}); }
      a.organizations.push(org);
    }
    out.accounts.push(a);
  }
  fs.writeFileSync(process.env.OUT,JSON.stringify(out,null,2),'utf8'); console.log(process.env.OUT);
})().catch(e=>{console.error(e);process.exit(1)});
