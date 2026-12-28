// Sohay API — Cloudflare Workers + D1 only (free tier, no R2/card). Photos: compressed JPEG base64 in D1 images table.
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
async function sha(t){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
const isAdmin=(u,env)=>u&&u.email.toLowerCase()===(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase();

const DEMO_LISTINGS=[
["l1","product","মোবাইল","iPhone 13 128GB — ভালো অবস্থা",45000,"","ঢাকা","ব্যাটারি হেলথ ৮৯%, বক্স-চার্জারসহ।","demo1","01711000001","📱",1],
["l2","product","আসবাব","কাঠের সোফা সেট (৫ সিট)",28500,"","ঢাকা","সেগুন কাঠের মজবুত সোফা সেট।","demo2","01711000002","🛋️",0],
["l3","service","মেরামত","এসি সার্ভিসিং ও গ্যাস রিফিল",1500,"থেকে","ঢাকা","বাসায় এসে এসি সার্ভিস, ৩০ দিনের গ্যারান্টি।","demo1","01711000001","❄️",1],
["l6","job","অন্যান্য","সেলস অ্যাসিস্ট্যান্ট — শোরুম",18000,"/মাস","ঢাকা","এইচএসসি পাস, অভিজ্ঞতা থাকলে ভালো।","demo2","01711000002","🧑‍💼",1],
["l9","task","পরিবহন","বাসার আসবাব সরানো দরকার",8000,"বাজেট","ঢাকা","লেবারসহ আসবাব সরানো দরকার।","demo1","01711000001","🚚",0]];
const DEMO_BIZ=[
["b1","Sohay Electronics","ইলেকট্রনিক্স","ঢাকা","মোবাইল, টিভি, ফ্রিজ — কিস্তিতে পাওয়া যায়।","01711000011","sahayapp.global@gmail.com","মিরপুর ১০, ঢাকা","🔌","demo1"],
["b2","Fresh Mart","খাবার","চট্টগ্রাম","প্রতিদিনের বাজার, হোম ডেলিভারি।","01711000012","fresh@demo.bd","আগ্রাবাদ, চট্টগ্রাম","🥬","demo2"],
["b3","Shiksha Academy","শিক্ষা","ঢাকা","SSC-HSC কোচিং, অভিজ্ঞ শিক্ষক।","01711000013","shiksha@demo.bd","উত্তরা, ঢাকা","🎓","demo2"]];
async function seedDemo(env){
 const c=await env.DB.prepare("SELECT COUNT(*) c FROM listings").first();
 if(!c.c)for(const a of DEMO_LISTINGS)await env.DB.prepare("INSERT OR IGNORE INTO listings(id,type,cat,title,price,unit,loc,desc,seller,phone,emoji,demo,featured) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)").bind(...a).run();
 const b=await env.DB.prepare("SELECT COUNT(*) c FROM businesses").first();
 if(!b.c)for(const a of DEMO_BIZ)await env.DB.prepare("INSERT OR IGNORE INTO businesses(id,name,cat,loc,desc,phone,email,address,emoji,demo,owner) VALUES(?,?,?,?,?,?,?,?,?,1,?)").bind(...a).run();}
export default{async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});
const url=new URL(req.url),path=url.pathname,body=req.method==="GET"?{}:await req.json().catch(()=>({}));
const user=await authUser(req,env);
try{
 if(path==="/api/register"&&req.method==="POST"){
  if(!body.name||!body.email||String(body.pass||"").length<6)return json({error:"নাম, ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন"},400);
  if(await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first())return json({error:"এই ইমেইলে অ্যাকাউন্ট আছে, লগইন করুন"},409);
  const salt=id();const u={id:id(),name:body.name,email:String(body.email).toLowerCase(),phone:body.phone||""};
  await env.DB.prepare("INSERT INTO users(id,name,email,pass_hash,salt,phone) VALUES(?,?,?,?,?,?)").bind(u.id,u.name,u.email,await hash(body.pass,salt),salt,u.phone).run();
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:u,admin:isAdmin(u,env)})}
 if(path==="/api/login"&&req.method==="POST"){const u=await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first();
  if(!u||u.pass_hash!==await hash(body.pass,u.salt))return json({error:"ইমেইল বা পাসওয়ার্ড মেলেনি"},401);
  if(u.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:{id:u.id,name:u.name,email:u.email,phone:u.phone},admin:isAdmin(u,env)})}
 // Forgot password: no email sender on free plan -> admin-assisted secure token.
 if(path==="/api/forgot"&&req.method==="POST"){const email=String(body.email||"").toLowerCase();
  const u=email?await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first():null;
  if(u){const pend=await env.DB.prepare("SELECT COUNT(*) c FROM reset_requests WHERE user_id=? AND done=0").bind(u.id).first();
   if(pend.c<3)await env.DB.prepare("INSERT INTO reset_requests(id,user_id,email) VALUES(?,?,?)").bind(id(),u.id,email).run()}
  return json({ok:true,message:"অনুরোধ পৌঁছেছে। অ্যাডমিন যাচাই করে রিসেট লিংক দেবেন।"})}
 if(path==="/api/reset"&&req.method==="POST"){if(String(body.pass||"").length<6)return json({error:"কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন"},400);
  const th=await sha(String(body.token||""));
  const r=await env.DB.prepare("SELECT * FROM password_resets WHERE token_hash=? AND used=0 AND expires_at>?").bind(th,Date.now()).first();
  if(!r)return json({error:"লিংকটা মেয়াদোত্তীর্ণ বা ভুল। আবার অনুরোধ করুন।"},400);
  const salt=id();
  await env.DB.prepare("UPDATE users SET pass_hash=?,salt=? WHERE id=?").bind(await hash(body.pass,salt),salt,r.user_id).run();
  await env.DB.prepare("UPDATE password_resets SET used=1 WHERE id=?").bind(r.id).run();
  await env.DB.prepare("UPDATE reset_requests SET done=1 WHERE user_id=?").bind(r.user_id).run();
  return json({ok:true})}
 if(path==="/api/change-password"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const u=await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();
  if(!u||u.pass_hash!==await hash(body.oldPass||"",u.salt))return json({error:"পুরনো পাসওয়ার্ড মেলেনি"},401);
  if(String(body.newPass||"").length<6)return json({error:"কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন"},400);
  const salt=id();await env.DB.prepare("UPDATE users SET pass_hash=?,salt=? WHERE id=?").bind(await hash(body.newPass,salt),salt,user.id).run();
  return json({ok:true})}
 if(path==="/api/me"){if(!user)return json({error:"login"},401);return json({user,admin:isAdmin(user,env)})}
 if(path==="/api/listings"&&req.method==="GET"){await seedDemo(env);{const{results}=await env.DB.prepare("SELECT * FROM listings ORDER BY featured DESC,created_at DESC LIMIT 200").all();return json(results)}}
 if(path==="/api/listings"&&req.method==="POST"){if(!user)return json({error:"login"},401);const l={id:id(),...body,seller:user.id,phone:user.phone};
  await env.DB.prepare("INSERT INTO listings(id,type,cat,title,price,unit,loc,desc,seller,phone,emoji,image_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
  .bind(l.id,l.type,l.cat,l.title,l.price,l.unit||"",l.loc,l.desc,l.seller,l.phone,l.emoji||"",l.image_key||"").run();return json(l,201)}
 if(path.startsWith("/api/listings/")&&req.method==="DELETE"){if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT seller FROM listings WHERE id=?").bind(lid).first();
  if(!l||(l.seller!==user.id&&!isAdmin(user,env)))return json({error:"forbidden"},403);
  await env.DB.prepare("DELETE FROM listings WHERE id=?").bind(lid).run();return json({ok:true})}
 if(path==="/api/businesses"&&req.method==="GET"){await seedDemo(env);const{results}=await env.DB.prepare("SELECT * FROM businesses").all();return json(results)}
 if(path==="/api/upload"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const data=String(body.base64||"").replace(/^data:[^,]+,/,"");
  if(!data||data.length>900000)return json({error:"ছবি বড় হয়ে গেছে, ছোট ছবি দিন"},413);
  const key=id()+".jpg";
  await env.DB.prepare("INSERT INTO images(id,owner,mime,data,size) VALUES(?,?,?,?,?)")
   .bind(key,user.id,body.mime||"image/jpeg",data,Math.floor(data.length*3/4)).run();
  return json({key,url:"/img/"+key})}
 if(path.startsWith("/img/")){const img=await env.DB.prepare("SELECT mime,data FROM images WHERE id=?").bind(decodeURIComponent(path.slice(5))).first();
  if(!img)return new Response("not found",{status:404,headers:cors});
  const bytes=Uint8Array.from(atob(img.data),c=>c.charCodeAt(0));
  return new Response(bytes,{headers:{...cors,"Content-Type":img.mime||"image/jpeg","Cache-Control":"public,max-age=31536000,immutable"}})}
 if(path==="/api/saved"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT listing_id FROM saved WHERE user_id=?").bind(user.id).all();return json(results.map(r=>r.listing_id))}
 if(path==="/api/saved"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const ex=await env.DB.prepare("SELECT 1 x FROM saved WHERE user_id=? AND listing_id=?").bind(user.id,body.listingId).first();
  if(ex){await env.DB.prepare("DELETE FROM saved WHERE user_id=? AND listing_id=?").bind(user.id,body.listingId).run();return json({saved:false})}
  await env.DB.prepare("INSERT INTO saved(user_id,listing_id) VALUES(?,?)").bind(user.id,body.listingId).run();return json({saved:true})}
 if(path==="/api/report"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  await env.DB.prepare("INSERT INTO reports(id,listing,by_user) VALUES(?,?,?)").bind(id(),body.listingId,user.id).run();return json({ok:true})}
 if(path==="/api/notifs"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM notifs WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(user.id).all();return json(results)}
 if(path==="/api/messages"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM messages WHERE buyer=? OR seller=? ORDER BY created_at DESC").bind(user.id,user.id).all();return json(results)}
 if(path==="/api/messages"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  let th=body.threadId?await env.DB.prepare("SELECT * FROM messages WHERE id=? AND (buyer=? OR seller=?)").bind(body.threadId,user.id,user.id).first()
   :await env.DB.prepare("SELECT * FROM messages WHERE listing=? AND buyer=?").bind(body.listing,user.id).first();
  if(!th){let seller=body.seller;
   if(!seller){const l=await env.DB.prepare("SELECT seller FROM listings WHERE id=?").bind(body.listing).first();seller=l?l.seller:""}
   th={id:id(),listing:body.listing,buyer:user.id,seller,msgs:"[]"};
   await env.DB.prepare("INSERT INTO messages(id,listing,buyer,seller,msgs) VALUES(?,?,?,?,?)").bind(th.id,th.listing,th.buyer,th.seller,th.msgs).run()}
  const msgs=JSON.parse(th.msgs);msgs.push({from:user.id,text:body.text});
  await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run();return json({...th,msgs})}
 // Admin — only sahayapp.global@gmail.com
 if(path.startsWith("/api/admin/")){if(!isAdmin(user,env))return json({error:"admin only"},403);
  if(path==="/api/admin/stats"){const c=async q=>(await env.DB.prepare(q).first()).c;
   return json({listings:await c("SELECT COUNT(*) c FROM listings"),users:await c("SELECT COUNT(*) c FROM users"),businesses:await c("SELECT COUNT(*) c FROM businesses"),reports:await c("SELECT COUNT(*) c FROM reports")})}
  if(path==="/api/admin/users"){const{results}=await env.DB.prepare("SELECT id,name,email,phone,blocked FROM users").all();return json(results)}
  if(path==="/api/admin/reports"){const{results}=await env.DB.prepare("SELECT * FROM reports ORDER BY created_at DESC").all();return json(results)}
  if(path==="/api/admin/reset-requests"){const{results}=await env.DB.prepare("SELECT r.id,r.email,r.done,r.created_at,u.name,u.phone FROM reset_requests r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.done,r.created_at DESC LIMIT 50").all();return json(results)}
  if(path==="/api/admin/reset-token"&&req.method==="POST"){const u=await env.DB.prepare("SELECT id,email FROM users WHERE id=? OR email=?").bind(body.userId||"",String(body.email||"").toLowerCase()).first();
   if(!u)return json({error:"ইউজার পাওয়া যায়নি"},404);
   const token=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
   await env.DB.prepare("INSERT INTO password_resets(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),u.id,await sha(token),Date.now()+3600e3).run();
   return json({ok:true,email:u.email,token,resetPath:"#/reset?token="+token,expiresInMinutes:60})}
  if(path==="/api/admin/block"&&req.method==="POST"){await env.DB.prepare("UPDATE users SET blocked=1-blocked WHERE id=?").bind(body.userId).run();return json({ok:true})}
  if(path==="/api/admin/feature"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET featured=1-featured WHERE id=?").bind(body.listingId).run();return json({ok:true})}
  if(path==="/api/admin/demo"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET demo=1-demo WHERE id=?").bind(body.listingId).run();return json({ok:true})}}
 return json({error:"not found"},404);
}catch(e){return json({error:String(e.message||e)},500)}}};
