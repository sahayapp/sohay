// Sohay API — Cloudflare Workers + D1 + R2 (free tier). No Firebase/Supabase.
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const id=()=>crypto.randomUUID().replaceAll("-","").slice(0,20);
async function hash(pass,salt){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(salt+pass));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function sign(env,payload){const h=btoa(JSON.stringify({alg:"HS256"}));const p=btoa(JSON.stringify(payload));const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.JWT_SECRET||"change-me"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const s=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(h+"."+p));return h+"."+p+"."+btoa(String.fromCharCode(...new Uint8Array(s)))}
async function authUser(req,env){const a=req.headers.get("Authorization")||"";if(!a.startsWith("Bearer "))return null;
 try{const[h,p,s]=a.slice(7).split(".");const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.JWT_SECRET||"change-me"),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify("HMAC",k,Uint8Array.from(atob(s),c=>c.charCodeAt(0)),new TextEncoder().encode(h+"."+p));if(!ok)return null;
 const payload=JSON.parse(atob(p));if(payload.exp<Date.now())return null;
 return await env.DB.prepare("SELECT id,name,email,phone,blocked FROM users WHERE id=?").bind(payload.sub).first()}catch{return null}}
const isAdmin=(u,env)=>u&&u.email.toLowerCase()===(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase();

export default{async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});
const url=new URL(req.url),path=url.pathname,body=req.method==="GET"?{}:await req.json().catch(()=>({}));
const user=await authUser(req,env);
try{
 if(path==="/api/register"&&req.method==="POST"){const salt=id();const u={id:id(),name:body.name,email:String(body.email).toLowerCase(),phone:body.phone||""};
  await env.DB.prepare("INSERT INTO users(id,name,email,pass_hash,salt,phone) VALUES(?,?,?,?,?,?)").bind(u.id,u.name,u.email,await hash(body.pass,salt),salt,u.phone).run();
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:u})}
 if(path==="/api/login"&&req.method==="POST"){const u=await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first();
  if(!u||u.pass_hash!==await hash(body.pass,u.salt))return json({error:"ইমেইল বা পাসওয়ার্ড মেলেনি"},401);
  if(u.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:{id:u.id,name:u.name,email:u.email,phone:u.phone},admin:isAdmin(u,env)})}
 if(path==="/api/listings"&&req.method==="GET"){const{results}=await env.DB.prepare("SELECT * FROM listings ORDER BY featured DESC,created_at DESC LIMIT 200").all();return json(results)}
 if(path==="/api/listings"&&req.method==="POST"){if(!user)return json({error:"login"},401);const l={id:id(),...body,seller:user.id,phone:user.phone};
  await env.DB.prepare("INSERT INTO listings(id,type,cat,title,price,unit,loc,desc,seller,phone,emoji,image_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
  .bind(l.id,l.type,l.cat,l.title,l.price,l.unit||"",l.loc,l.desc,l.seller,l.phone,l.emoji||"",l.image_key||"").run();return json(l,201)}
 if(path.startsWith("/api/listings/")&&req.method==="DELETE"){if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT seller FROM listings WHERE id=?").bind(lid).first();
  if(!l||(l.seller!==user.id&&!isAdmin(user,env)))return json({error:"forbidden"},403);
  await env.DB.prepare("DELETE FROM listings WHERE id=?").bind(lid).run();return json({ok:true})}
 if(path==="/api/businesses"&&req.method==="GET"){const{results}=await env.DB.prepare("SELECT * FROM businesses").all();return json(results)}
 if(path==="/api/upload"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const key=id()+".jpg";await env.IMAGES.put(key,Uint8Array.from(atob(body.base64),c=>c.charCodeAt(0)),{httpMetadata:{contentType:"image/jpeg"}});return json({key})}
 if(path.startsWith("/img/")){const obj=await env.IMAGES.get(path.slice(5));if(!obj)return new Response("not found",{status:404});
  return new Response(obj.body,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public,max-age=31536000"}})}
 if(path==="/api/messages"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM messages WHERE buyer=? OR seller=? ORDER BY created_at DESC").bind(user.id,user.id).all();return json(results)}
 if(path==="/api/messages"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  let th=await env.DB.prepare("SELECT * FROM messages WHERE listing=? AND buyer=?").bind(body.listing,user.id).first();
  if(!th){th={id:id(),listing:body.listing,buyer:user.id,seller:body.seller,msgs:"[]"};
   await env.DB.prepare("INSERT INTO messages(id,listing,buyer,seller,msgs) VALUES(?,?,?,?,?)").bind(th.id,th.listing,th.buyer,th.seller,th.msgs).run()}
  const msgs=JSON.parse(th.msgs);msgs.push({from:user.id,text:body.text});
  await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run();return json({...th,msgs})}
 // Admin — only sahayapp.global@gmail.com
 if(path.startsWith("/api/admin/")){if(!isAdmin(user,env))return json({error:"admin only"},403);
  if(path==="/api/admin/stats"){const c=async q=>(await env.DB.prepare(q).first()).c;
   return json({listings:await c("SELECT COUNT(*) c FROM listings"),users:await c("SELECT COUNT(*) c FROM users"),reports:await c("SELECT COUNT(*) c FROM reports")})}
  if(path==="/api/admin/users"){const{results}=await env.DB.prepare("SELECT id,name,email,phone,blocked FROM users").all();return json(results)}
  if(path==="/api/admin/block"&&req.method==="POST"){await env.DB.prepare("UPDATE users SET blocked=1-blocked WHERE id=?").bind(body.userId).run();return json({ok:true})}
  if(path==="/api/admin/feature"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET featured=1-featured WHERE id=?").bind(body.listingId).run();return json({ok:true})}
  if(path==="/api/admin/demo"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET demo=1-demo WHERE id=?").bind(body.listingId).run();return json({ok:true})}}
 return json({error:"not found"},404);
}catch(e){return json({error:String(e.message||e)},500)}}};
