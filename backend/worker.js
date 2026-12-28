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
 return await env.DB.prepare("SELECT id,name,email,phone,blocked,public_id,balance,verified FROM users WHERE id=?").bind(payload.sub).first()}catch{return null}}
async function sha(t){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
const pubId=()=>"SH-"+Math.floor(100000+Math.random()*900000);
let _mig=false;async function migrate(env){if(_mig)return;_mig=true;
 for(const q of["ALTER TABLE listings ADD COLUMN status TEXT DEFAULT 'approved'","ALTER TABLE listings ADD COLUMN ad_until INTEGER DEFAULT 0",
 "ALTER TABLE listings ADD COLUMN business_id TEXT","ALTER TABLE users ADD COLUMN public_id TEXT","ALTER TABLE users ADD COLUMN balance INTEGER DEFAULT 0",
 "ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 0","ALTER TABLE notifs ADD COLUMN is_read INTEGER DEFAULT 0",
 "ALTER TABLE businesses ADD COLUMN verified INTEGER DEFAULT 0","ALTER TABLE businesses ADD COLUMN status TEXT DEFAULT 'active'",
 "CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY,listing_id TEXT,user_id TEXT,hours INTEGER,price INTEGER,status TEXT DEFAULT 'pending',payment_status TEXT DEFAULT 'coming_soon',starts_at INTEGER,expires_at INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS wallet_tx(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,kind TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)"])
 try{await env.DB.prepare(q).run()}catch(e){}
 try{const{results}=await env.DB.prepare("SELECT id,email FROM users WHERE public_id IS NULL OR public_id=''").all();
  for(const u of results)await env.DB.prepare("UPDATE users SET public_id=?,verified=CASE WHEN email=? THEN 1 ELSE COALESCE(verified,0) END,balance=COALESCE(balance,0) WHERE id=?").bind(pubId(),(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase(),u.id).run()}catch(e){}}
async function ensureAdminThread(env,uid){try{const aid=await adminId(env);if(!aid||aid===uid)return;
 let th=await env.DB.prepare("SELECT * FROM messages WHERE listing='sohay-admin' AND buyer=?").bind(uid).first();
 if(!th){const msgs=JSON.stringify([{from:aid,text:"আসসালামু আলাইকুম! Sohay-তে স্বাগতম। যেকোনো সাহায্যে এখানে মেসেজ করুন। — Sohay টিম"}]);
  await env.DB.prepare("INSERT INTO messages(id,listing,buyer,seller,msgs) VALUES(?,?,?,?,?)").bind(id(),"sohay-admin",uid,aid,msgs).run()}}catch(e){}}
const adPrice=h=>({6:30,12:50,24:80,72:200,168:400,720:1200}[h]||Math.ceil(h/24)*80);
async function notify(env,uid,text){if(!uid)return;try{await env.DB.prepare("INSERT INTO notifs(id,user_id,text) VALUES(?,?,?)").bind(id(),uid,text).run();
 const aid=await adminId(env);if(aid&&aid!==uid){await ensureAdminThread(env,uid);
  const th=await env.DB.prepare("SELECT * FROM messages WHERE listing='sohay-admin' AND buyer=?").bind(uid).first();
  if(th){const msgs=JSON.parse(th.msgs||"[]");msgs.push({from:aid,text});await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run()}}}catch(e){}}
async function adminId(env){const a=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind((env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase()).first();return a?a.id:null}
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
try{await migrate(env);
 if(path==="/api/register"&&req.method==="POST"){
  if(!body.name||!body.email||String(body.pass||"").length<6)return json({error:"নাম, ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন"},400);
  if(!/^01[3-9]\d{8}$/.test(String(body.phone||"").replace(/[\s-]/g,"")))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);
  if(await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first())return json({error:"এই ইমেইলে অ্যাকাউন্ট আছে, লগইন করুন"},409);
  const salt=id();const u={id:id(),name:body.name,email:String(body.email).toLowerCase(),phone:String(body.phone).replace(/[\s-]/g,""),public_id:pubId(),balance:0,verified:0};
  u.verified=isAdmin(u,env)?1:0;
  await env.DB.prepare("INSERT INTO users(id,name,email,pass_hash,salt,phone,public_id,balance,verified) VALUES(?,?,?,?,?,?,?,?,?)").bind(u.id,u.name,u.email,await hash(body.pass,salt),salt,u.phone,u.public_id,0,u.verified).run();
  await ensureAdminThread(env,u.id);await notify(env,u.id,"Sohay-তে স্বাগতম! আপনার আইডি: "+u.public_id);
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:u,admin:isAdmin(u,env)})}
 if(path==="/api/login"&&req.method==="POST"){const u=await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first();
  if(!u||u.pass_hash!==await hash(body.pass,u.salt))return json({error:"ইমেইল বা পাসওয়ার্ড মেলেনি"},401);
  if(u.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  await ensureAdminThread(env,u.id);return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:{id:u.id,name:u.name,email:u.email,phone:u.phone,public_id:u.public_id,balance:u.balance||0,verified:u.verified||0},admin:isAdmin(u,env)})}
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
 if(path==="/api/me"){if(!user)return json({error:"login"},401);await ensureAdminThread(env,user.id);return json({user,admin:isAdmin(user,env)})}
 if(path==="/api/listings"&&req.method==="GET"){await seedDemo(env);
  if(url.searchParams.get("mine")){if(!user)return json({error:"login"},401);
   const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified FROM listings l LEFT JOIN users u ON u.id=l.seller WHERE l.seller=? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();return json(results)}
  if(url.searchParams.get("all")){if(!isAdmin(user,env))return json({error:"admin only"},403);
   const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified FROM listings l LEFT JOIN users u ON u.id=l.seller ORDER BY (l.status='pending') DESC,created_at DESC LIMIT 300").all();return json(results)}
  const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified FROM listings l LEFT JOIN users u ON u.id=l.seller WHERE COALESCE(l.status,'approved')='approved' ORDER BY (l.ad_until>?) DESC,l.featured DESC,l.created_at DESC LIMIT 200").bind(Date.now()).all();return json(results)}
 if(path==="/api/listings"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  const status="approved";let bizId=body.business_id||"";
  if(bizId){const b=await env.DB.prepare("SELECT id FROM businesses WHERE id=? AND owner=?").bind(bizId,user.id).first();if(!b)bizId=""}
  const l={id:id(),...body,seller:user.id,phone:user.phone,status,business_id:bizId};
  await env.DB.prepare("INSERT INTO listings(id,type,cat,title,price,unit,loc,desc,seller,phone,emoji,image_key,status,business_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
  .bind(l.id,l.type,l.cat,l.title,l.price,l.unit||"",l.loc,l.desc,l.seller,l.phone,l.emoji||"",l.image_key||"",status,bizId).run();
  return json(l,201)}
 if(path.startsWith("/api/listings/")&&req.method==="PUT"){await seedDemo(env);if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(lid).first();
  if(!l)return json({error:"not found"},404);
  if(l.seller!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const f=["type","cat","title","price","unit","loc","desc","emoji","image_key","phone"];
  const vals=f.map(k=>body[k]!==undefined?body[k]:l[k]);
  let status=l.status||"approved";if(!isAdmin(user,env)&&status==="rejected")status="pending";
  await env.DB.prepare("UPDATE listings SET type=?,cat=?,title=?,price=?,unit=?,loc=?,desc=?,emoji=?,image_key=?,phone=?,status=? WHERE id=?").bind(...vals,status,lid).run();
  return json(await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(lid).first())}
 if(path.startsWith("/api/listings/")&&req.method==="DELETE"){if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT seller,image_key FROM listings WHERE id=?").bind(lid).first();
  if(!l)return json({error:"not found"},404);
  if(l.seller!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  await env.DB.prepare("DELETE FROM listings WHERE id=?").bind(lid).run();
  await env.DB.prepare("DELETE FROM ads WHERE listing_id=?").bind(lid).run();
  await env.DB.prepare("DELETE FROM saved WHERE listing_id=?").bind(lid).run();
  await env.DB.prepare("DELETE FROM reports WHERE listing=?").bind(lid).run();
  if(l.image_key)await env.DB.prepare("DELETE FROM images WHERE id=?").bind(l.image_key).run();
  return json({ok:true})}
 // Ads / promote (payment coming soon)
 if(path==="/api/ads"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first();
  if(!l)return json({error:"not found"},404);
  if(l.seller!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const hours=[6,12,24,72,168,720].includes(+body.hours)?+body.hours:24;
  const admin=isAdmin(user,env),now=Date.now(),exp=now+hours*3600e3,price=adPrice(hours);
  let pay=admin?"admin_free":"insufficient_balance";
  if(!admin&&(user.balance||0)>=price){await env.DB.prepare("UPDATE users SET balance=balance-? WHERE id=?").bind(price,user.id).run();
   await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),user.id,-price,"ad",l.title).run();pay="paid_wallet"}
  const ad={id:id(),listing_id:l.id,user_id:user.id,hours,price,status:admin?"approved":"pending",payment_status:pay,starts_at:admin?now:null,expires_at:admin?exp:null};
  await env.DB.prepare("INSERT INTO ads(id,listing_id,user_id,hours,price,status,payment_status,starts_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)")
   .bind(ad.id,ad.listing_id,ad.user_id,ad.hours,ad.price,ad.status,ad.payment_status,ad.starts_at,ad.expires_at).run();
  if(admin)await env.DB.prepare("UPDATE listings SET ad_until=?,featured=1 WHERE id=?").bind(exp,l.id).run();
  else await notify(env,await adminId(env),"বিজ্ঞাপনের অনুরোধ: "+l.title+" ("+hours+" ঘণ্টা, ৳"+price+", "+(pay==="paid_wallet"?"ওয়ালেট থেকে কাটা হয়েছে":"ব্যালেন্স কম")+ ")");
  return json(ad,201)}
 if(path==="/api/ads/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT a.*,l.title FROM ads a LEFT JOIN listings l ON l.id=a.listing_id WHERE a.user_id=? ORDER BY a.created_at DESC").bind(user.id).all();return json(results)}
 if(path==="/api/businesses"&&req.method==="GET"){await seedDemo(env);const{results}=await env.DB.prepare("SELECT * FROM businesses WHERE COALESCE(status,'active')='active'").all();return json(results)}
 if(path==="/api/businesses/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM businesses WHERE owner=?").bind(user.id).all();return json(results)}
 if(path==="/api/businesses"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  if(!body.name||!body.cat)return json({error:"বিজনেসের নাম ও ক্যাটাগরি দিন"},400);
  const b={id:id(),name:body.name,cat:body.cat,loc:body.loc||"",desc:body.desc||"",phone:body.phone||user.phone,email:body.email||user.email,address:body.address||"",emoji:"",demo:0,owner:user.id,verified:0};
  await env.DB.prepare("INSERT INTO businesses(id,name,cat,loc,desc,phone,email,address,emoji,demo,owner,verified) VALUES(?,?,?,?,?,?,?,?,?,0,?,0)").bind(b.id,b.name,b.cat,b.loc,b.desc,b.phone,b.email,b.address,b.emoji,b.owner).run();
  await notify(env,await adminId(env),"নতুন বিজনেস অ্যাকাউন্ট: "+b.name);return json(b,201)}
 if(path.startsWith("/api/businesses/")&&req.method==="PUT"){if(!user)return json({error:"login"},401);const bid=path.split("/")[3];
  const b=await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bid).first();if(!b)return json({error:"not found"},404);
  if(b.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const f=["name","cat","loc","desc","phone","email","address"];
  await env.DB.prepare("UPDATE businesses SET name=?,cat=?,loc=?,desc=?,phone=?,email=?,address=? WHERE id=?").bind(...f.map(k=>body[k]!==undefined?body[k]:b[k]),bid).run();
  return json(await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bid).first())}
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
 if(path==="/api/notifs/read"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  await env.DB.prepare("UPDATE notifs SET is_read=1 WHERE user_id=?").bind(user.id).run();return json({ok:true})}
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
   return json({listings:await c("SELECT COUNT(*) c FROM listings"),users:await c("SELECT COUNT(*) c FROM users"),businesses:await c("SELECT COUNT(*) c FROM businesses"),reports:await c("SELECT COUNT(*) c FROM reports"),pending:await c("SELECT COUNT(*) c FROM listings WHERE status='pending'"),ads:await c("SELECT COUNT(*) c FROM ads WHERE status='pending'"),balance:await c("SELECT COALESCE(SUM(balance),0) c FROM users")})}
  if(path==="/api/admin/users"){const{results}=await env.DB.prepare("SELECT id,name,email,phone,blocked,public_id,balance,verified,created_at FROM users ORDER BY created_at DESC").all();return json(results)}
  if(path==="/api/admin/verify"&&req.method==="POST"){await env.DB.prepare("UPDATE users SET verified=? WHERE id=?").bind(body.verified?1:0,body.userId).run();
   await notify(env,body.userId,body.verified?"আপনার অ্যাকাউন্টে ব্লু টিক দেওয়া হয়েছে":"ব্লু টিক সরানো হয়েছে");return json({ok:true})}
  if(path==="/api/admin/recharge"&&req.method==="POST"){const amt=Math.floor(+body.amount||0);if(amt<=0)return json({error:"সঠিক পরিমাণ দিন"},400);
   const u=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(body.userId).first();if(!u)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE users SET balance=COALESCE(balance,0)+? WHERE id=?").bind(amt,u.id).run();
   await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),u.id,amt,"recharge","admin");
   await notify(env,u.id,"আপনার ওয়ালেটে ৳"+amt+" রিচার্জ হয়েছে");return json({ok:true})}
  if(path==="/api/admin/businesses"){const{results}=await env.DB.prepare("SELECT b.*,u.name owner_name,u.public_id owner_public_id FROM businesses b LEFT JOIN users u ON u.id=b.owner").all();return json(results)}
  if(path==="/api/admin/business-verify"&&req.method==="POST"){await env.DB.prepare("UPDATE businesses SET verified=? WHERE id=?").bind(body.verified?1:0,body.businessId).run();return json({ok:true})}
  if(path==="/api/admin/business-delete"&&req.method==="POST"){await env.DB.prepare("DELETE FROM businesses WHERE id=?").bind(body.businessId).run();return json({ok:true})}
  if(path==="/api/admin/settings"&&req.method==="GET"){const{results}=await env.DB.prepare("SELECT * FROM settings").all();return json(results)}
  if(path==="/api/admin/settings"&&req.method==="POST"){await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(body.key,String(body.value)).run();return json({ok:true})}
  if(path==="/api/admin/wallet"){const{results}=await env.DB.prepare("SELECT w.*,u.name,u.public_id FROM wallet_tx w LEFT JOIN users u ON u.id=w.user_id ORDER BY w.created_at DESC LIMIT 100").all();return json(results)}
  if(path==="/api/admin/reports"){const{results}=await env.DB.prepare("SELECT * FROM reports ORDER BY created_at DESC").all();return json(results)}
  if(path==="/api/admin/reset-requests"){const{results}=await env.DB.prepare("SELECT r.id,r.email,r.done,r.created_at,u.name,u.phone FROM reset_requests r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.done,r.created_at DESC LIMIT 50").all();return json(results)}
  if(path==="/api/admin/reset-token"&&req.method==="POST"){const u=await env.DB.prepare("SELECT id,email FROM users WHERE id=? OR email=?").bind(body.userId||"",String(body.email||"").toLowerCase()).first();
   if(!u)return json({error:"ইউজার পাওয়া যায়নি"},404);
   const token=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
   await env.DB.prepare("INSERT INTO password_resets(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),u.id,await sha(token),Date.now()+3600e3).run();
   return json({ok:true,email:u.email,token,resetPath:"#/reset?token="+token,expiresInMinutes:60})}
  if(path==="/api/admin/block"&&req.method==="POST"){await env.DB.prepare("UPDATE users SET blocked=? WHERE id=?").bind(body.blocked!==undefined?(body.blocked?1:0):1,body.userId).run();return json({ok:true})}
  if(path==="/api/admin/feature"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET featured=1-featured WHERE id=?").bind(body.listingId).run();return json({ok:true})}
  if(path==="/api/admin/demo"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET demo=1-demo WHERE id=?").bind(body.listingId).run();return json({ok:true})}
  if(path==="/api/admin/approve"&&req.method==="POST"){const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first();if(!l)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE listings SET status='approved' WHERE id=?").bind(l.id).run();
   await notify(env,l.seller,"আপনার পোস্ট অনুমোদন হয়েছে: "+l.title);return json({ok:true})}
  if(path==="/api/admin/reject"&&req.method==="POST"){const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first();if(!l)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE listings SET status='rejected' WHERE id=?").bind(l.id).run();
   await notify(env,l.seller,"আপনার পোস্ট অনুমোদন হয়নি: "+l.title);return json({ok:true})}
  if(path==="/api/admin/delete-user"&&req.method==="POST"){const u=await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(body.userId).first();
   if(!u)return json({error:"not found"},404);if(isAdmin(u,env))return json({error:"অ্যাডমিন মোছা যাবে না"},400);
   for(const q of["DELETE FROM listings WHERE seller=?","DELETE FROM messages WHERE buyer=? OR seller=?","DELETE FROM saved WHERE user_id=?","DELETE FROM notifs WHERE user_id=?","DELETE FROM reports WHERE by_user=?","DELETE FROM ads WHERE user_id=?","DELETE FROM password_resets WHERE user_id=?","DELETE FROM reset_requests WHERE user_id=?","DELETE FROM users WHERE id=?"])
    {const st=env.DB.prepare(q);await (q.includes("OR")?st.bind(u.id,u.id):st.bind(u.id)).run()}
   return json({ok:true})}
  if(path==="/api/admin/ads"){const{results}=await env.DB.prepare("SELECT a.*,l.title,u.name,u.email FROM ads a LEFT JOIN listings l ON l.id=a.listing_id LEFT JOIN users u ON u.id=a.user_id ORDER BY (a.status='pending') DESC,a.created_at DESC LIMIT 200").all();return json(results)}
  if(path==="/api/admin/ad-approve"&&req.method==="POST"){const a=await env.DB.prepare("SELECT * FROM ads WHERE id=?").bind(body.adId).first();if(!a)return json({error:"not found"},404);
   if(a.payment_status==="insufficient_balance"){const u=await env.DB.prepare("SELECT balance FROM users WHERE id=?").bind(a.user_id).first();
    if(!u||(u.balance||0)<a.price)return json({error:"ইউজারের ব্যালেন্স কম, আগে রিচার্জ করুন"},400);
    await env.DB.prepare("UPDATE users SET balance=balance-? WHERE id=?").bind(a.price,a.user_id).run();
    await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),a.user_id,-a.price,"ad","ad approve").run();
    await env.DB.prepare("UPDATE ads SET payment_status='paid_wallet' WHERE id=?").bind(a.id).run()}
   const now=Date.now(),exp=now+a.hours*3600e3;
   await env.DB.prepare("UPDATE ads SET status='approved',starts_at=?,expires_at=? WHERE id=?").bind(now,exp,a.id).run();
   await env.DB.prepare("UPDATE listings SET ad_until=?,featured=1,status='approved' WHERE id=?").bind(exp,a.listing_id).run();
   await notify(env,a.user_id,"আপনার বিজ্ঞাপন চালু হয়েছে");return json({ok:true,expires_at:exp})}
  if(path==="/api/admin/ad-delete"&&req.method==="POST"){const a=await env.DB.prepare("SELECT * FROM ads WHERE id=?").bind(body.adId).first();if(!a)return json({error:"not found"},404);
   await env.DB.prepare("DELETE FROM ads WHERE id=?").bind(a.id).run();
   await env.DB.prepare("UPDATE listings SET ad_until=0 WHERE id=? AND ad_until<=?").bind(a.listing_id,a.expires_at||0).run();
   return json({ok:true})}}
 return json({error:"not found"},404);
}catch(e){return json({error:String(e.message||e)},500)}}};
