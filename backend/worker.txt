// Sohay API — Cloudflare Workers + D1 only (free tier, no R2/card). Photos: compressed JPEG base64 in D1 images table.
// Google login config: OAuth 2.0 Web client ID (authorized origin: https://sahayapp.github.io). Env var GOOGLE_CLIENT_ID overrides.
const GOOGLE_CLIENT_ID="7835384921-e5vor1lhh3f5e72sj565jrj6k9ssuppc.apps.googleusercontent.com";
const googleClientId=env=>{const v=String(env.GOOGLE_CLIENT_ID||GOOGLE_CLIENT_ID||"").trim();return v&&!v.startsWith("__")?v:""};
const hardPassOk=v=>{v=String(v||"");return v.length>=10&&/[A-Z]/.test(v)&&/[a-z]/.test(v)&&/[0-9]/.test(v)&&/[^A-Za-z0-9]/.test(v)};
const HARD_PASS_ERROR="শক্ত পাসওয়ার্ড দিন: কমপক্ষে ১০ অক্ষর, বড় হাতের ও ছোট হাতের অক্ষর, সংখ্যা এবং চিহ্ন (যেমন @ # !) থাকতে হবে।";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const id=()=>crypto.randomUUID().replaceAll("-","").slice(0,20);
async function hash(pass,salt){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(salt+pass));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
async function sign(env,payload){const h=btoa(JSON.stringify({alg:"HS256"}));const p=btoa(JSON.stringify(payload));const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.JWT_SECRET||"change-me"),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const s=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(h+"."+p));return h+"."+p+"."+btoa(String.fromCharCode(...new Uint8Array(s)))}
async function authUser(req,env){const a=req.headers.get("Authorization")||"";if(!a.startsWith("Bearer "))return null;
 try{const[h,p,s]=a.slice(7).split(".");const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.JWT_SECRET||"change-me"),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify("HMAC",k,Uint8Array.from(atob(s),c=>c.charCodeAt(0)),new TextEncoder().encode(h+"."+p));if(!ok)return null;
 const payload=JSON.parse(atob(p));if(payload.exp<Date.now())return null;
 return await env.DB.prepare("SELECT id,name,email,phone,address,district,thana,area,email_verified,profile_complete,blocked,public_id,balance,verified,avatar_key FROM users WHERE id=?").bind(payload.sub).first()}catch{return null}}
async function sha(t){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
const pubId=()=>"SH-"+Math.floor(100000+Math.random()*900000);
// Schema version flag lives in settings: after the first full run, every cold
// isolate does ONE settings lookup instead of ~87 migration queries.
const SCHEMA_V="20261231f";
let _mig=false;async function migrate(env){if(_mig)return;
 try{const v=await env.DB.prepare("SELECT value FROM settings WHERE key='schema_v'").first();
  if(v&&v.value===SCHEMA_V){_mig=true;return}}catch(e){}
 _mig=true;
 for(const q of["ALTER TABLE listings ADD COLUMN status TEXT DEFAULT 'approved'","ALTER TABLE listings ADD COLUMN ad_until INTEGER DEFAULT 0",
 "ALTER TABLE listings ADD COLUMN business_id TEXT","ALTER TABLE users ADD COLUMN public_id TEXT","ALTER TABLE users ADD COLUMN balance INTEGER DEFAULT 0",
 "ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 0","ALTER TABLE users ADD COLUMN address TEXT","ALTER TABLE notifs ADD COLUMN is_read INTEGER DEFAULT 0",
 "ALTER TABLE businesses ADD COLUMN verified INTEGER DEFAULT 0","ALTER TABLE businesses ADD COLUMN status TEXT DEFAULT 'active'",
 "CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY,listing_id TEXT,user_id TEXT,hours INTEGER,price INTEGER,status TEXT DEFAULT 'pending',payment_status TEXT DEFAULT 'coming_soon',starts_at INTEGER,expires_at INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS wallet_tx(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,kind TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)",
 "ALTER TABLE businesses ADD COLUMN whatsapp TEXT","ALTER TABLE businesses ADD COLUMN hours TEXT","ALTER TABLE businesses ADD COLUMN cover_key TEXT","ALTER TABLE businesses ADD COLUMN logo_key TEXT","ALTER TABLE businesses ADD COLUMN cats TEXT","ALTER TABLE listings ADD COLUMN views INTEGER DEFAULT 0","ALTER TABLE listings ADD COLUMN image_keys TEXT","ALTER TABLE listings ADD COLUMN stock_status TEXT DEFAULT 'available'","ALTER TABLE listings ADD COLUMN stock_qty INTEGER","ALTER TABLE listings ADD COLUMN size TEXT","ALTER TABLE listings ADD COLUMN delivery_available INTEGER","ALTER TABLE listings ADD COLUMN delivery_method TEXT","ALTER TABLE listings ADD COLUMN delivery_charge INTEGER","ALTER TABLE listings ADD COLUMN delivery_note TEXT",
 "CREATE TABLE IF NOT EXISTS biz_follows(user_id TEXT,business_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,business_id))",
 "CREATE TABLE IF NOT EXISTS biz_reviews(id TEXT PRIMARY KEY,business_id TEXT,user_id TEXT,rating INTEGER,comment TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(business_id,user_id))",
 "CREATE TABLE IF NOT EXISTS biz_offers(id TEXT PRIMARY KEY,business_id TEXT,title TEXT,code TEXT,discount TEXT,expires_at INTEGER,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS biz_orders(id TEXT PRIMARY KEY,business_id TEXT,listing_id TEXT,buyer TEXT,qty INTEGER,note TEXT,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS blood_donors(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,blood TEXT,district TEXT,area TEXT,phone TEXT,last_donate TEXT,available INTEGER DEFAULT 1,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS exam_results(id TEXT PRIMARY KEY,title TEXT,board TEXT,year TEXT,link TEXT,info TEXT,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "ALTER TABLE users ADD COLUMN district TEXT","ALTER TABLE users ADD COLUMN thana TEXT","ALTER TABLE users ADD COLUMN area TEXT","ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 0","ALTER TABLE users ADD COLUMN profile_complete INTEGER DEFAULT 1",
 "CREATE TABLE IF NOT EXISTS email_codes(id TEXT PRIMARY KEY,email TEXT,code_hash TEXT,code_plain TEXT,purpose TEXT,payload TEXT,expires_at INTEGER,attempts INTEGER DEFAULT 0,used INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS free_courses(id TEXT PRIMARY KEY,title TEXT,provider TEXT,category TEXT,link TEXT,desc TEXT,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS analytics_visits(session_id TEXT PRIMARY KEY,visitor_id TEXT,user_id TEXT,day TEXT,created_at INTEGER)",
 "CREATE TABLE IF NOT EXISTS analytics_presence(visitor_id TEXT PRIMARY KEY,session_id TEXT,user_id TEXT,first_seen INTEGER,last_seen INTEGER,day TEXT)",
 "CREATE INDEX IF NOT EXISTS idx_analytics_visits_day ON analytics_visits(day)",
 "CREATE INDEX IF NOT EXISTS idx_analytics_visits_visitor ON analytics_visits(visitor_id)",
 "CREATE INDEX IF NOT EXISTS idx_analytics_presence_seen ON analytics_presence(last_seen)",
 "CREATE TABLE IF NOT EXISTS push_subs(endpoint TEXT PRIMARY KEY,user_id TEXT,p256dh TEXT,auth TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS recharge_requests(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,method TEXT,txn_id TEXT,note TEXT,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP,decided_at TEXT)",
 "CREATE INDEX IF NOT EXISTS idx_recharge_status ON recharge_requests(status,created_at)",
 "CREATE INDEX IF NOT EXISTS idx_recharge_user ON recharge_requests(user_id,created_at)",
 "CREATE TABLE IF NOT EXISTS reminder_log(slot TEXT PRIMARY KEY,sent_at INTEGER,subs INTEGER DEFAULT 0)",
 "ALTER TABLE businesses ADD COLUMN public_id TEXT","ALTER TABLE businesses ADD COLUMN follower_bonus INTEGER DEFAULT 0","ALTER TABLE businesses ADD COLUMN hide_followers INTEGER DEFAULT 0",
 "CREATE UNIQUE INDEX IF NOT EXISTS idx_businesses_public_id ON businesses(public_id)",
 "CREATE TABLE IF NOT EXISTS biz_follower_log(id TEXT PRIMARY KEY,business_id TEXT,admin_id TEXT,delta INTEGER,bonus_after INTEGER,total_after INTEGER,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS idx_biz_follower_log_biz ON biz_follower_log(business_id,created_at)",
 "ALTER TABLE users ADD COLUMN auth_provider TEXT","ALTER TABLE users ADD COLUMN provider_id TEXT",
 "CREATE TABLE IF NOT EXISTS password_resets(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at INTEGER,used INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS reset_requests(id TEXT PRIMARY KEY,user_id TEXT,email TEXT,phone TEXT,note TEXT,done INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "ALTER TABLE reset_requests ADD COLUMN phone TEXT","ALTER TABLE reset_requests ADD COLUMN note TEXT","ALTER TABLE users ADD COLUMN avatar_key TEXT","CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)",
 "CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT PRIMARY KEY,count INTEGER DEFAULT 0,window_start INTEGER DEFAULT 0)",
 "ALTER TABLE reports ADD COLUMN reason TEXT","ALTER TABLE reports ADD COLUMN reported_user TEXT",
 "CREATE TABLE IF NOT EXISTS chat_blocks(blocker TEXT,blocked TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(blocker,blocked))",
 "DELETE FROM reports WHERE rowid NOT IN (SELECT MIN(rowid) FROM reports GROUP BY listing,by_user)",
 "CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_dedup ON reports(listing,by_user)",
 "CREATE INDEX IF NOT EXISTS idx_listings_status_created ON listings(status,created_at)",
 "CREATE INDEX IF NOT EXISTS idx_listings_price ON listings(price)",
 "CREATE INDEX IF NOT EXISTS idx_listings_type_cat ON listings(type,cat)",
 "CREATE INDEX IF NOT EXISTS idx_listings_loc ON listings(loc)",
 "CREATE INDEX IF NOT EXISTS idx_blood_status ON blood_donors(status,blood,district)",
 "ALTER TABLE listings ADD COLUMN thumb_keys TEXT","ALTER TABLE listings ADD COLUMN first_promo INTEGER DEFAULT 0",
 "CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,admin_id TEXT,admin_email TEXT,action TEXT,target TEXT,detail TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC)"])
 try{await env.DB.prepare(q).run()}catch(e){}
 try{const seeded=await env.DB.prepare("SELECT value FROM settings WHERE key='blood_seed_munshiganj_v1'").first();
  if(!seeded){const BLOOD_SEED=[["seed-blood-munshiganj-01", "মোঃ নাঈম হোসেন", "O+", "গজারিয়া উপজেলা", "01405723306"], ["seed-blood-munshiganj-02", "শিমা আক্তার", "O+", "গজারিয়া উপজেলা", "01862583260"], ["seed-blood-munshiganj-03", "মোঃ শান্ত", "O+", "গজারিয়া উপজেলা", "01753339607"], ["seed-blood-munshiganj-04", "আরিয়ান ইসলাম", "B+", "মুন্সিগঞ্জ সদর", "01608111530"], ["seed-blood-munshiganj-05", "জাহিদুল হাছান জনি", "A+", "মুন্সিগঞ্জ সদর", "01954416545"], ["seed-blood-munshiganj-06", "সিফাত", "O+", "মুন্সিগঞ্জ সদর", "01806012928"], ["seed-blood-munshiganj-07", "মোহাম্মদ শামীম হোসেন", "A+", "মুন্সিগঞ্জ সদর", "01400259289"], ["seed-blood-munshiganj-08", "রিজু হাসান", "B+", "মুন্সিগঞ্জ সদর", "01339893904"], ["seed-blood-munshiganj-09", "প্রসন মান্না", "B+", "মুন্সিগঞ্জ সদর", "01738240889"], ["seed-blood-munshiganj-10", "মোঃ নূর হাসান", "O+", "মুন্সিগঞ্জ সদর", "01725276669"], ["seed-blood-munshiganj-11", "বেলায়েত হোসেন", "A+", "মুন্সিগঞ্জ সদর", "01819363964"], ["seed-blood-munshiganj-12", "কাউসার মাহমুদ", "AB+", "মুন্সিগঞ্জ সদর", "01988837253"], ["seed-blood-munshiganj-13", "মোহাম্মদ শামীম হোসেন", "A+", "মুন্সিগঞ্জ সদর", "01615036133"], ["seed-blood-munshiganj-14", "মোঃ মাউজুদুল ইসলাম", "A+", "সিরাজদিখান", "01740874450"], ["seed-blood-munshiganj-15", "মহাম্মদ আলী", "B+", "সিরাজদিখান", "01999474701"], ["seed-blood-munshiganj-16", "মোঃ শহিদুল ইসলাম", "B+", "সিরাজদিখান", "01724911946"], ["seed-blood-munshiganj-17", "জাকির", "A-", "সিরাজদিখান", "01876403405"], ["seed-blood-munshiganj-18", "মোঃ ফরহাদ আলী", "AB+", "সিরাজদিখান", "01756305799"], ["seed-blood-munshiganj-19", "রানা", "B-", "সিরাজদিখান", "01862926767"], ["seed-blood-munshiganj-20", "মোঃ ইব্রাহিম শেখ", "AB+", "টংগিবাড়ি", "01641831282"], ["seed-blood-munshiganj-21", "সুমন গরামি", "A+", "টংগিবাড়ি", "01955126880"], ["seed-blood-munshiganj-22", "ইয়াসিন আহমাদ", "O+", "টংগিবাড়ি", "01626923420"], ["seed-blood-munshiganj-23", "শাওয়ান", "A+", "টংগিবাড়ি", "01902510316"], ["seed-blood-munshiganj-24", "মোঃ রায়েন ভূঁইয়া", "O+", "লৌহজং", "01610286609"], ["seed-blood-munshiganj-25", "শামীম হোসেন", "A+", "লৌহজং", "01317511155"], ["seed-blood-munshiganj-26", "মোঃ আবু বকর মীর", "AB+", "লৌহজং", "01631367400"], ["seed-blood-munshiganj-27", "মোঃ নুরুজ্জামান গাজী", "O+", "লৌহজং", "01787785608"], ["seed-blood-munshiganj-28", "ফাহিম", "B-", "লৌহজং", "01956245862"], ["seed-blood-munshiganj-29", "রতন চন্দ্র মৃধা", "B+", "লৌহজং", "01742364605"], ["seed-blood-org-01", "বিক্রমপুর রক্তদান সংস্থা", "সংস্থা", "মুন্সিগঞ্জ", "01734-993033"], ["seed-blood-org-02", "টংগিবাড়ী ব্লাড ফাউন্ডেশন", "সংস্থা", "টংগিবাড়ী", "01957-562851"], ["seed-blood-org-03", "বাংলাদেশ রেড ক্রিসেন্ট সোসাইটি — মুন্সিগঞ্জ ইউনিট", "সংস্থা", "মুন্সিগঞ্জ", "02-7612796"], ["seed-blood-org-04", "রক্তদাতাদের সন্ধানে বিক্রমপুর (RSB), শ্রীনগর", "সংস্থা", "শ্রীনগর", "+39 351 272 7554"]];
   for(const r of BLOOD_SEED)await env.DB.prepare("INSERT OR IGNORE INTO blood_donors(id,user_id,name,blood,district,area,phone,last_donate,available,status) VALUES(?,NULL,?,?,?, ?,?,'',1,'approved')").bind(r[0],r[1],r[2],"মুন্সিগঞ্জ",r[3],r[4]).run();
   await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('blood_seed_munshiganj_v1','33')").run()}}catch(e){}
 try{const{results}=await env.DB.prepare("SELECT id,email FROM users WHERE public_id IS NULL OR public_id=''").all();
  for(const u of results)await env.DB.prepare("UPDATE users SET public_id=?,verified=CASE WHEN email=? THEN 1 ELSE COALESCE(verified,0) END,balance=COALESCE(balance,0) WHERE id=?").bind(pubId(),(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase(),u.id).run()}catch(e){}
 try{const idf=await env.DB.prepare("SELECT value FROM settings WHERE key='identity_fix_v1'").first();
  if(!idf){const adm=(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase();
   // Regular users/businesses start with NO blue tick; only a later admin grant shows one.
   await env.DB.prepare("UPDATE users SET verified=CASE WHEN lower(email)=? THEN 1 ELSE 0 END").bind(adm).run();
   await env.DB.prepare("UPDATE businesses SET verified=0").run();
   await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('identity_fix_v1','1')").run()}}catch(e){}
 try{const cmf=await env.DB.prepare("SELECT value FROM settings WHERE key='chat_msg_ids_v1'").first();
  if(!cmf){const{results}=await env.DB.prepare("SELECT id,msgs FROM messages").all();
   for(const r of results||[]){const ms=parseMsgs(r.msgs);let ch=false;
    for(const m of ms)if(m&&!m.id){m.id=id();ch=true}
    if(ch)await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(ms),r.id).run()}
   await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('chat_msg_ids_v1','1')").run()}}catch(e){}
 try{await ensureBizPublicIds(env)}catch(e){}
 // One-time cleanup (2026-12-31, FAHIM approved): remove leftover TEST posts.
 try{for(const q of["DELETE FROM ads WHERE listing_id IN (SELECT id FROM listings WHERE title LIKE 'TEST%delete me%')",
  "DELETE FROM saved WHERE listing_id IN (SELECT id FROM listings WHERE title LIKE 'TEST%delete me%')",
  "DELETE FROM reports WHERE listing IN (SELECT id FROM listings WHERE title LIKE 'TEST%delete me%')",
  "DELETE FROM listings WHERE title LIKE 'TEST%delete me%'"])
  try{await env.DB.prepare(q).run()}catch(e){}}catch(e){}
 // One-time purge (2026-12-31, FAHIM): demo listings/businesses gone for good.
 try{const DL="('l1','l2','l3','l6','l9')",DB="('b1','b2','b3')";
  for(const q of["DELETE FROM ads WHERE listing_id IN "+DL,"DELETE FROM saved WHERE listing_id IN "+DL,
   "DELETE FROM reports WHERE listing IN "+DL,"DELETE FROM messages WHERE listing IN "+DL,
   "DELETE FROM biz_orders WHERE business_id IN "+DB+" OR listing_id IN "+DL,
   "DELETE FROM biz_follows WHERE business_id IN "+DB,"DELETE FROM biz_reviews WHERE business_id IN "+DB,
   "DELETE FROM biz_offers WHERE business_id IN "+DB,"DELETE FROM biz_follower_log WHERE business_id IN "+DB,
   "UPDATE listings SET business_id=NULL WHERE business_id IN "+DB,
   "DELETE FROM listings WHERE id IN "+DL+" AND seller IN ('demo1','demo2')",
   "DELETE FROM businesses WHERE id IN "+DB+" AND demo=1"])
   try{await env.DB.prepare(q).run()}catch(e){}}catch(e){}
 try{await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('schema_v',?)").bind(SCHEMA_V).run()}catch(e){}}
// Fixed-window rate limit in D1. Fail-open: a limiter error never breaks the app.
async function rateOk(env,bucket,limit,windowMs){try{const now=Date.now(),cut=now-windowMs;
 const r=await env.DB.prepare("INSERT INTO rate_limits(bucket,count,window_start) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN window_start<? THEN 1 ELSE count+1 END,window_start=CASE WHEN window_start<? THEN ? ELSE window_start END RETURNING count").bind(bucket,now,cut,cut,now).first();
 if(Math.random()<0.01)env.DB.prepare("DELETE FROM rate_limits WHERE window_start<?").bind(now-864e5).run().catch(()=>{});
 return !r||r.count<=limit}catch(e){return true}}
async function auditTable(env){await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,admin_id TEXT,admin_email TEXT,action TEXT,target TEXT,detail TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)").run()}
async function audit(env,user,action,target="",detail=""){try{await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,admin_id TEXT,admin_email TEXT,action TEXT,target TEXT,detail TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("INSERT INTO audit_log(id,admin_id,admin_email,action,target,detail) VALUES(?,?,?,?,?,?)").bind(id(),user&&user.id||"",user&&user.email||"",String(action).slice(0,120),String(target||"").slice(0,300),String(detail||"").slice(0,1000)).run();
 if(Math.random()<0.02)await env.DB.prepare("DELETE FROM audit_log WHERE id NOT IN (SELECT id FROM audit_log ORDER BY created_at DESC LIMIT 2000)").run()}catch(e){}}
const cleanKeys=v=>{let a=[];try{a=Array.isArray(v)?v:JSON.parse(v||"[]")}catch(e){}return JSON.stringify((Array.isArray(a)?a:[]).slice(0,6).map(x=>String(x||"").slice(0,120)))};
const clientIp=req=>req.headers.get("CF-Connecting-IP")||"unknown";
const tooMany=()=>json({error:"অনেকবার চেষ্টা হয়েছে — একটু পরে আবার চেষ্টা করুন।",code:"RATE_LIMITED"},429);
// Blood donor numbers are never sent in the public list — masked here, full
// number only from the rate-limited reveal endpoint (one donor per tap).
const maskPhone=p=>{const s=String(p||"").trim(),d=s.replace(/\D/g,"");if(d.length<5)return s?"•••":"";
 const tail=d.slice(-3);return (s.startsWith("+")?"+":"")+d.slice(0,Math.min(3,d.length-3))+"••••"+tail};
async function deleteUserCascade(env,uid){
 const qs=["DELETE FROM ads WHERE user_id=?","DELETE FROM ads WHERE listing_id IN (SELECT id FROM listings WHERE seller=?)",
 "DELETE FROM saved WHERE user_id=?","DELETE FROM saved WHERE listing_id IN (SELECT id FROM listings WHERE seller=?)",
 "DELETE FROM reports WHERE by_user=? OR reported_user=?","DELETE FROM reports WHERE listing IN (SELECT id FROM listings WHERE seller=?)",
 "DELETE FROM listings WHERE seller=?","DELETE FROM messages WHERE buyer=? OR seller=?",
 "DELETE FROM notifs WHERE user_id=?","DELETE FROM blood_donors WHERE user_id=?",
 "DELETE FROM biz_follows WHERE user_id=?","DELETE FROM biz_reviews WHERE user_id=?",
 "DELETE FROM biz_orders WHERE buyer=?","DELETE FROM businesses WHERE owner=?",
 "DELETE FROM wallet_tx WHERE user_id=?","DELETE FROM recharge_requests WHERE user_id=?",
 "DELETE FROM password_resets WHERE user_id=?","DELETE FROM reset_requests WHERE user_id=?",
 "DELETE FROM push_subs WHERE user_id=?","DELETE FROM chat_blocks WHERE blocker=? OR blocked=?",
 "DELETE FROM users WHERE id=?"];
 for(const q of qs){try{const st=env.DB.prepare(q);const n=(q.match(/\?/g)||[]).length;
  await st.bind(...Array(n).fill(uid)).run()}catch(e){}}}
function listingError(b){const title=String(b.title||"").trim(),desc=String(b.desc||""),loc=String(b.loc||"").trim(),unit=String(b.unit||"").trim();
 if(title.length<3||title.length>120)return "শিরোনাম ৩ থেকে ১২০ অক্ষরের মধ্যে দিন";
 const price=Number(b.price);if(!Number.isFinite(price)||price<0||price>10000000)return "সঠিক দাম দিন (০ থেকে ১ কোটি টাকার মধ্যে)";
 if(desc.length>3000)return "বিবরণ সর্বোচ্চ ৩০০০ অক্ষর হতে পারবে";
 if(loc.length>120)return "এলাকার নাম বেশি লম্বা হয়ে গেছে";
 if(unit.length>30)return "একক বেশি লম্বা হয়ে গেছে";return ""}
async function isBlockedPair(env,a,b){if(!a||!b||a===b)return false;
 try{return !!(await env.DB.prepare("SELECT 1 x FROM chat_blocks WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)").bind(a,b,b,a).first())}catch(e){return false}}
async function deductWallet(env,userId,amount,note){const r=await env.DB.prepare("UPDATE users SET balance=COALESCE(balance,0)-? WHERE id=? AND COALESCE(balance,0)>=? RETURNING balance").bind(amount,userId,amount).first();
 if(!r)return null;
 await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),userId,-amount,"ad",String(note||"").slice(0,200)).run();return r.balance}
async function seedInfo(env){try{const c=await env.DB.prepare("SELECT COUNT(*) c FROM exam_results").first();
 if(!c.c)for(const a of [["SSC / HSC / JSC Result","All Education Boards","","https://eboardresults.com","রোল ও রেজিস্ট্রেশন নম্বর দিয়ে বোর্ড পরীক্ষার রেজাল্ট দেখুন।"],
 ["Education Board Results (Official)","Ministry of Education","","https://educationboardresults.gov.bd","সরকারি ওয়েবসাইটে বোর্ড পরীক্ষার রেজাল্ট।"],
 ["National University Result","National University","","http://www.nubd.info","অনার্স, ডিগ্রি, মাস্টার্স রেজাল্ট।"],
 ["NU Admission & Notices","National University","","https://www.nu.ac.bd","ভর্তি ও নোটিশের তথ্য।"]])
  await env.DB.prepare("INSERT INTO exam_results(id,title,board,year,link,info) VALUES(?,?,?,?,?,?)").bind(id(),...a).run()}catch(e){}}
// Identity model: ONE thread per user pair total — official support, post, business and
// personal messages all merge into that single conversation. The user side sees it pinned
// once as "Sohay Admin"; the admin side sees the user once. Post mentions are context chips.
// Test/example accounts are hidden from inbox and admin lists.
const SUPPORT_LISTING="sohay-admin";
const isTestEmail=e=>/@example\.(com|org|net)$/i.test(String(e||"").trim());
const isTestName=n=>/^TEST\b.*delete me/i.test(String(n||"").trim());
const isTestUser=u=>!!u&&(isTestEmail(u.email)||isTestName(u.name));
const parseMsgs=v=>{try{const m=typeof v==="string"?JSON.parse(v||"[]"):v;return Array.isArray(m)?m:[]}catch(e){return[]}};
const pairKey=(a,b)=>[String(a),String(b)].sort().join("|");
const threadSort=(a,b)=>String(a.created_at||"").localeCompare(String(b.created_at||""))||String(a.id).localeCompare(String(b.id));
function mergeThreadRows(rows,viewerId,adminId=null){
 const groups=new Map();
 for(const r of rows||[]){const k=pairKey(r.buyer,r.seller);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 const out=[];
 for(const rs of groups.values()){
  rs.sort(threadSort);const base={...rs[0]};
  const contexts=[],seenCtx=new Set();
  const addCtx=c=>{if(!c||!c.listing||c.listing==="sohay-admin"||seenCtx.has(c.listing))return;seenCtx.add(c.listing);contexts.push(c)};
  let msgs=[],unread=0;
  rs.forEach((r,ri)=>{unread+=(+r.unread||+r.unread_count||0);
   addCtx({listing:r.listing,listing_title:r.listing_title||"",business_name:r.business_name||"",business_public_id:r.business_public_id||""});
   parseMsgs(r.msgs).forEach((m,mi)=>{if(m&&m.from==="__context")addCtx({listing:m.listing,listing_title:m.listing_title||m.text||"",business_name:m.business_name||"",business_public_id:m.business_public_id||""});
    if(m&&m.unread&&m.from!==viewerId)unread++;
    msgs.push({...m,_thread:r.id,_ord:(Date.parse(r.created_at)||0)+ri*100000+mi})})});
  msgs.sort((a,b)=>((+a.at||a._ord)-(+b.at||b._ord))||a._ord-b._ord);
  const last=[...msgs].reverse().find(m=>m.from!=="__context");
  // Prefer latest business identity for header when canonical row has none
  const bizRow=[...rs].reverse().find(r=>r.business_name);
  if(bizRow&&!base.business_name)for(const f of["business_name","business_public_id","business_logo_key","business_verified","listing_business_id"])base[f]=bizRow[f];
  const support=rs.some(r=>r.listing===SUPPORT_LISTING)||(adminId&&(base.buyer===adminId||base.seller===adminId));
  out.push({...base,msgs,contexts,thread_ids:rs.map(r=>r.id),merged_count:rs.length,unread,
   is_admin_thread:support?1:0,is_support:support?1:0,pinned:support&&viewerId!==adminId?1:0,
   listing_title:(contexts[contexts.length-1]||{}).listing_title||base.listing_title||"",
   last_at:last?(+last.at||last._ord):(Date.parse(base.created_at)||0)})}
 return out.sort((a,b)=>((b.pinned||0)-(a.pinned||0))||b.last_at-a.last_at)}
async function pairThreads(env,a,b){const{results}=await env.DB.prepare("SELECT * FROM messages WHERE (buyer=? AND seller=?) OR (buyer=? AND seller=?) ORDER BY created_at ASC,id ASC").bind(a,b,b,a).all();
 return results||[]}
async function canonicalThread(env,a,b,listing){
 const rs=await pairThreads(env,a,b);if(rs.length)return{th:rs[0],rows:rs};
 const th={id:id(),listing:listing||"",buyer:a,seller:b,msgs:"[]"};
 await env.DB.prepare("INSERT INTO messages(id,listing,buyer,seller,msgs) VALUES(?,?,?,?,?)").bind(th.id,th.listing,a,b,"[]").run();return{th,rows:[th]}}
async function addListingContext(env,th,rows,listing,title,bizName,bizPid){
 if(!listing||listing==="sohay-admin")return;
 const represented=rows.some(r=>r.listing===listing)||rows.some(r=>parseMsgs(r.msgs).some(m=>m&&m.from==="__context"&&m.listing===listing));
 if(represented)return;
 const msgs=parseMsgs(th.msgs);msgs.push({id:id(),from:"__context",listing,listing_title:title||"",business_name:bizName||"",business_public_id:bizPid||"",text:title||"",at:Date.now()});
 th.msgs=JSON.stringify(msgs);await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(th.msgs,th.id).run()}
async function ensureAdminThread(env,uid){try{const aid=await adminId(env);if(!aid||aid===uid)return;
 const rs=await pairThreads(env,uid,aid);
 if(!rs.length){const msgs=JSON.stringify([{id:id(),from:aid,text:"আসসালামু আলাইকুম! Sohay-তে স্বাগতম। যেকোনো সাহায্যে এখানে মেসেজ করুন। — Sohay টিম",at:Date.now()}]);
  await env.DB.prepare("INSERT INTO messages(id,listing,buyer,seller,msgs) VALUES(?,?,?,?,?)").bind(id(),SUPPORT_LISTING,uid,aid,msgs).run()}}catch(e){}}
const adPrice=h=>({6:30,12:50,24:80,72:200,168:400,720:1200}[h]||Math.ceil(h/24)*80);
async function notify(env,uid,text){if(!uid)return;try{await env.DB.prepare("INSERT INTO notifs(id,user_id,text) VALUES(?,?,?)").bind(id(),uid,text).run();
 const aid=await adminId(env);if(aid&&aid!==uid){await ensureAdminThread(env,uid);
  const{th}=await canonicalThread(env,uid,aid,SUPPORT_LISTING);
  const msgs=parseMsgs(th.msgs);msgs.push({id:id(),from:aid,text,at:Date.now()});await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run()}}catch(e){}}

// ---- Web Push (VAPID keys auto-generated once, private key stays in D1 settings, never in repo) ----
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
const unb64u=t=>Uint8Array.from(atob(t.replaceAll("-","+").replaceAll("_","/")+"=".repeat((4-t.length%4)%4)),c=>c.charCodeAt(0));
const catBytes=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o};
async function hkdf(salt,ikm,info,len){const k=await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]);
 return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},k,len*8))}
async function ensureVapid(env){
 const rows=(await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('vapid_public','vapid_private')").all()).results;
 const m=Object.fromEntries(rows.map(r=>[r.key,r.value]));
 if(m.vapid_public&&m.vapid_private)return{publicKey:m.vapid_public,privateJwk:JSON.parse(m.vapid_private)};
 const kp=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const raw=new Uint8Array(await crypto.subtle.exportKey("raw",kp.publicKey));
 const jwk=await crypto.subtle.exportKey("jwk",kp.privateKey);
 const pub=b64u(raw);
 await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('vapid_public',?)").bind(pub).run();
 await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('vapid_private',?)").bind(JSON.stringify(jwk)).run();
 return{publicKey:pub,privateJwk:jwk}}
async function vapidJwt(env,endpoint){
 const v=await ensureVapid(env);const aud=new URL(endpoint).origin;
 const enc=o=>b64u(new TextEncoder().encode(JSON.stringify(o)));
 const data=enc({typ:"JWT",alg:"ES256"})+"."+enc({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:"mailto:sahayapp.global@gmail.com"});
 const key=await crypto.subtle.importKey("jwk",v.privateJwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(data));
 return{jwt:data+"."+b64u(sig),publicKey:v.publicKey}}
async function encryptPush(sub,payload){
 const uaPublic=unb64u(sub.p256dh),auth=unb64u(sub.auth);
 const kp=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
 const asPublic=new Uint8Array(await crypto.subtle.exportKey("raw",kp.publicKey));
 const uaKey=await crypto.subtle.importKey("raw",uaPublic,{name:"ECDH",namedCurve:"P-256"},false,[]);
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:uaKey},kp.privateKey,256));
 const te=new TextEncoder();
 const ikm=await hkdf(auth,secret,catBytes(te.encode("WebPush: info\0"),uaPublic,asPublic),32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(salt,ikm,te.encode("Content-Encoding: aes128gcm\0"),16);
 const nonce=await hkdf(salt,ikm,te.encode("Content-Encoding: nonce\0"),12);
 const plain=catBytes(te.encode(payload),new Uint8Array([2]));
 const key=await crypto.subtle.importKey("raw",cek,{name:"AES-GCM"},false,["encrypt"]);
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,tagLength:128},key,plain));
 const rs=new Uint8Array(4);new DataView(rs.buffer).setUint32(0,4096);
 return catBytes(salt,rs,new Uint8Array([asPublic.length]),asPublic,cipher)}
async function sendPush(env,sub,payload){
 try{const{ jwt,publicKey }=await vapidJwt(env,sub.endpoint);
  const body=await encryptPush(sub,JSON.stringify(payload));
  const r=await fetch(sub.endpoint,{method:"POST",headers:{Authorization:"vapid t="+jwt+", k="+publicKey,"Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream",TTL:"86400",Urgency:"normal"},body});
  if(r.status===404||r.status===410)await env.DB.prepare("DELETE FROM push_subs WHERE endpoint=?").bind(sub.endpoint).run();
  return r.ok||r.status===201}catch(e){return false}}
async function pushToUsers(env,userIds,payload){
 if(!userIds.length)return{sent:0,failed:0};
 const marks=userIds.map(()=>"?").join(",");
 const subs=(await env.DB.prepare("SELECT * FROM push_subs WHERE user_id IN ("+marks+")").bind(...userIds).all()).results;
 let sent=0;for(const sub of subs){if(await sendPush(env,sub,payload))sent++}
 return{sent,failed:subs.length-sent,subs:subs.length}}
// ---- Daily reminder push: 10:00 & 19:00 Asia/Dhaka (=04:00 & 13:00 UTC cron), push-subscribed users only ----
const REMINDER={10:{title:"Sohay সহায়",body:"কিছু কিনতে বা বেচতে চান? সহায়ে পোস্ট করুন, নিজের এলাকার মানুষের কাছেই পৌঁছে যাবে।",url:"./#/post"},19:{title:"Sohay সহায়",body:"ঘরে পুরনো জিনিস পড়ে আছে? ব্যবহার না হলে সহায়ে পোস্ট করে বেচে দিন।",url:"./#/post"}};
async function sendDailyReminder(env,scheduledTime){
 await migrate(env);
 const en=await env.DB.prepare("SELECT value FROM settings WHERE key='reminder_enabled'").first();
 if(en&&en.value==="0")return{skipped:"disabled"};
 const dhaka=new Date((scheduledTime||Date.now())+6*3600e3); // Asia/Dhaka = UTC+6, no DST
 const hour=dhaka.getUTCHours();
 if(hour!==10&&hour!==19)return{skipped:"off-slot",hour};
 const slot=dhaka.toISOString().slice(0,10)+"-"+hour;
 // atomic claim: same slot/day can never send twice, even if cron retries
 const claim=await env.DB.prepare("INSERT OR IGNORE INTO reminder_log(slot,sent_at) VALUES(?,?)").bind(slot,Date.now()).run();
 if(!claim||!claim.meta||claim.meta.changes!==1)return{skipped:"duplicate",slot};
 const subs=(await env.DB.prepare("SELECT DISTINCT p.user_id FROM push_subs p JOIN users u ON u.id=p.user_id WHERE COALESCE(u.blocked,0)=0").all()).results;
 const push=await pushToUsers(env,subs.map(r=>r.user_id),REMINDER[hour]);
 await env.DB.prepare("UPDATE reminder_log SET subs=? WHERE slot=?").bind(push.subs||0,slot).run();
 return{slot,...push}}
async function adminId(env){const a=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind((env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase()).first();return a?a.id:null}
const isAdmin=(u,env)=>u&&u.email.toLowerCase()===(env.ADMIN_EMAIL||"sahayapp.global@gmail.com").toLowerCase();
// Business public ID: unique 6-digit number only (e.g. 483920), separate from internal id.
const bizPubId=()=>String(Math.floor(100000+Math.random()*900000));
async function ensureBizPublicIds(env){
 const taken=new Set((await env.DB.prepare("SELECT public_id FROM businesses WHERE public_id IS NOT NULL AND public_id<>''").all()).results.map(r=>String(r.public_id)));
 const missing=(await env.DB.prepare("SELECT id FROM businesses WHERE public_id IS NULL OR public_id=''").all()).results;
 for(const b of missing){let pid=bizPubId(),guard=0;while(taken.has(pid)&&guard++<200)pid=bizPubId();
  try{await env.DB.prepare("UPDATE businesses SET public_id=? WHERE id=? AND (public_id IS NULL OR public_id='')").bind(pid,b.id).run();taken.add(pid)}catch(e){}}}
async function newBizPublicId(env){for(let i=0;i<200;i++){const pid=bizPubId();
  if(!(await env.DB.prepare("SELECT id FROM businesses WHERE public_id=?").bind(pid).first()))return pid}return bizPubId()}
// Resolve a business by internal id OR 6-digit public ID.
async function findBiz(env,key){key=String(key||"").trim();if(!key)return null;
 return await env.DB.prepare("SELECT * FROM businesses WHERE id=? OR public_id=?").bind(key,key).first()}
const BIZ_FOLLOW_SQL="(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id)";
// total followers = real follows + admin adjustment (follower_bonus), never below 0
const bizFollowersTotal=b=>Math.max(0,(+b.real_followers||0)+(+b.follower_bonus||0));
// Shape a business row for a viewer: hide count/breakdown from public when owner hid followers.
function bizOut(b,user,env){if(!b)return b;const out={...b};
 out.real_followers=+b.real_followers||0;out.follower_bonus=+b.follower_bonus||0;
 out.followers=bizFollowersTotal(b);out.followers_hidden=b.hide_followers?1:0;out.hide_followers=b.hide_followers?1:0;
 const privileged=user&&(user.id===b.owner||isAdmin(user,env));
 if(out.followers_hidden&&!privileged){out.followers=null;delete out.real_followers;delete out.follower_bonus}
 else if(!privileged){delete out.real_followers;delete out.follower_bonus}
 return out}
async function bizWithFollowers(env,b){if(!b)return null;
 const r=await env.DB.prepare("SELECT COUNT(*) c FROM biz_follows WHERE business_id=?").bind(b.id).first();
 return{...b,real_followers:r?r.c:0}}
const POST_SUBCATS={product:["মোবাইল","ইলেকট্রনিক্স","ফ্যাশন","আসবাব","যানবাহন","বাসা ও জীবন","বাসা ভাড়া","সৌন্দর্য","খাবার","অন্যান্য"],service:["মেরামত","টিউশন","শিক্ষা","স্বাস্থ্য","সৌন্দর্য","পরিষ্কার","পরিবহন","ডিজাইন","ডেলিভারি","অন্যান্য"],job:["বিক্রয়","ডেলিভারি","শিক্ষা","স্বাস্থ্য","খাবার","পরিবহন","ডিজাইন","অফিস","অন্যান্য"],task:["মেরামত","পরিবহন","পরিষ্কার","ডেলিভারি","ডিজাইন","শিক্ষা","অন্যান্য"],business:["খাবার","ফ্যাশন","মোবাইল","ইলেকট্রনিক্স","সৌন্দর্য","স্বাস্থ্য","শিক্ষা","মেরামত","বাসা ও জীবন","অন্যান্য"]};
const validPostCat=(type,cat)=>!!(POST_SUBCATS[type]&&POST_SUBCATS[type].includes(cat));


const DISTRICTS64=["বাগেরহাট","বান্দরবান","বরগুনা","বরিশাল","ভোলা","বগুড়া","ব্রাহ্মণবাড়িয়া","চাঁদপুর","চাঁপাইনবাবগঞ্জ","চট্টগ্রাম","চুয়াডাঙ্গা","কক্সবাজার","কুমিল্লা","ঢাকা","দিনাজপুর","ফরিদপুর","ফেনী","গাইবান্ধা","গাজীপুর","গোপালগঞ্জ","হবিগঞ্জ","জামালপুর","যশোর","ঝালকাঠি","ঝিনাইদহ","জয়পুরহাট","খাগড়াছড়ি","খুলনা","কিশোরগঞ্জ","কুড়িগ্রাম","কুষ্টিয়া","লক্ষ্মীপুর","লালমনিরহাট","মাদারীপুর","মাগুরা","মানিকগঞ্জ","মেহেরপুর","মৌলভীবাজার","মুন্সীগঞ্জ","ময়মনসিংহ","নওগাঁ","নারায়ণগঞ্জ","নরসিংদী","নাটোর","নেত্রকোণা","নীলফামারী","নোয়াখালী","পাবনা","পঞ্চগড়","পটুয়াখালী","পিরোজপুর","রাজবাড়ী","রাজশাহী","রাঙ্গামাটি","রংপুর","সাতক্ষীরা","শরীয়তপুর","শেরপুর","সিরাজগঞ্জ","সুনামগঞ্জ","সিলেট","টাঙ্গাইল","ঠাকুরগাঁও","নড়াইল"];
const normStock=(b,old={})=>{let qty=b.stock_qty===undefined?old.stock_qty:b.stock_qty;
 qty=(qty===""||qty===null||qty===undefined)?null:Math.max(0,Math.min(999999,Math.floor(+qty)||0));
 let st=["available","sold","stock_out"].includes(b.stock_status)?b.stock_status:(old.stock_status||"available");
 if(qty===0&&st==="available")st="stock_out";
 if(st==="available"&&qty!==null&&qty<1)qty=1;
 return{stock_status:st,stock_qty:qty,size:String(b.size===undefined?(old.size||""):b.size||"").trim().slice(0,60)}};

const DELIVERY_METHODS=["seller","courier","pickup"];
const deliveryError=b=>{
 if(b.delivery_available!==undefined&&b.delivery_available!==null&&b.delivery_available!==""&&![0,1,true,false,"0","1","yes","no"].includes(b.delivery_available))return "ডেলিভারি আছে কিনা ঠিকমতো বাছুন";
 if(b.delivery_method!==undefined&&b.delivery_method!==null&&b.delivery_method!==""&&!DELIVERY_METHODS.includes(b.delivery_method))return "ডেলিভারির ধরন ঠিকমতো বাছুন";
 if(b.delivery_charge!==undefined&&b.delivery_charge!==null&&b.delivery_charge!==""){const c=+b.delivery_charge;if(!Number.isFinite(c)||c<0||c>1000000)return "ডেলিভারি চার্জ ঠিকমতো লিখুন (ফ্রি হলে ০)"}
 if(b.delivery_note!==undefined&&String(b.delivery_note||"").length>200)return "ডেলিভারির এলাকা/সময় ছোট করে লিখুন";
 return ""};
const normDelivery=(b,old={})=>{
 let av=b.delivery_available===undefined?old.delivery_available:b.delivery_available;
 av=(av===null||av===undefined||av==="")?null:([1,true,"1","yes"].includes(av)?1:0);
 let method=b.delivery_method===undefined?(old.delivery_method||""):String(b.delivery_method||"");
 if(!DELIVERY_METHODS.includes(method))method="";
 let charge=b.delivery_charge===undefined?old.delivery_charge:b.delivery_charge;
 charge=(charge===null||charge===undefined||charge==="")?null:Math.max(0,Math.min(1000000,Math.floor(+charge)||0));
 const note=String(b.delivery_note===undefined?(old.delivery_note||""):b.delivery_note||"").trim().slice(0,200);
 if(av===0){method="pickup";charge=null}
 else if(av===1){if(method!=="seller"&&method!=="courier")method="seller"}
 else{method="";charge=null}
 return{delivery_available:av,delivery_method:method,delivery_charge:charge,delivery_note:av===null?"":note}};
const publicUser=(u,env)=>({id:u.id,name:u.name,email:u.email,phone:u.phone||"",address:u.address||"",district:u.district||"",thana:u.thana||"",area:u.area||"",email_verified:u.email_verified||0,profile_complete:profileDone(u)?1:0,public_id:u.public_id,balance:u.balance||0,verified:u.verified||0,avatar_key:u.avatar_key||"",auth_provider:u.auth_provider||"email"});
async function issueAuth(env,u,extra={}){await ensureAdminThread(env,u.id);
 return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user:publicUser(u,env),admin:isAdmin(u,env),...extra})}
// Social login: find by verified email first, else by provider id; create instantly otherwise.
// New social users have profile_complete=0, so address is completed before posting/ordering (existing flow).
async function socialLogin(env,{provider,providerId,email,name}){
 email=String(email||"").trim().toLowerCase();name=String(name||"").trim().slice(0,80)||"Sohay User";
 let u=email?await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first():null;
 if(!u&&providerId)u=await env.DB.prepare("SELECT * FROM users WHERE auth_provider=? AND provider_id=?").bind(provider,String(providerId)).first();
 if(u){
  if(u.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  const newName=(!u.name||u.name==="Sohay User")&&name!=="Sohay User"?name:u.name;
  await env.DB.prepare("UPDATE users SET name=?,auth_provider=?,provider_id=?,email_verified=1 WHERE id=?").bind(newName,provider,String(providerId||u.provider_id||""),u.id).run();
  u={...u,name:newName,auth_provider:provider,provider_id:String(providerId||u.provider_id||""),email_verified:1};
  return issueAuth(env,u,{isNew:false})}
 const finalEmail=email||(provider+"_"+String(providerId)+"@sohay.local");
 const salt=id();
 u={id:id(),name,email:finalEmail,phone:"",address:"",district:"",thana:"",area:"",email_verified:email?1:0,profile_complete:0,public_id:pubId(),balance:0,verified:0,auth_provider:provider,provider_id:String(providerId||"")};
 u.verified=isAdmin(u,env)?1:0;if(u.verified)u.profile_complete=1;
 await env.DB.prepare("INSERT INTO users(id,name,email,pass_hash,salt,phone,address,district,thana,area,email_verified,profile_complete,public_id,balance,verified,auth_provider,provider_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
  .bind(u.id,u.name,u.email,await hash(crypto.randomUUID()+crypto.randomUUID(),salt),salt,"","","","","",u.email_verified,u.profile_complete,u.public_id,0,u.verified,provider,u.provider_id).run();
 await notify(env,u.id,"Sohay-তে স্বাগতম! আপনার আইডি: "+u.public_id);
 return issueAuth(env,u,{isNew:true})}
const profileDone=u=>u.email==="sahayapp.global@gmail.com"||(!!(u.phone&&/^01[3-9]\d{8}$/.test(u.phone))&&(u.profile_complete===1||!!(u.district&&u.thana&&u.area)));

// Analytics: random visitor/session IDs only (no IP/user-agent stored). Day = Asia/Dhaka (UTC+6).
const dhakaDay=(now=Date.now())=>new Date(now+6*3600e3).toISOString().slice(0,10);
const cleanAnId=v=>{v=String(v||"").trim();return /^[A-Za-z0-9_-]{8,64}$/.test(v)?v:""};
async function recordAnalytics(env,body,user){
 const visitorId=cleanAnId(body.visitorId||body.visitor_id),sessionId=cleanAnId(body.sessionId||body.session_id);
 if(!visitorId||!sessionId)return null;
 const now=Date.now(),day=dhakaDay(now),uid=user?user.id:null;
 // One visit per browser session (refresh/new tab session counts again; heartbeat repeats do not).
 await env.DB.prepare("INSERT OR IGNORE INTO analytics_visits(session_id,visitor_id,user_id,day,created_at) VALUES(?,?,?,?,?)").bind(sessionId,visitorId,uid,day,now).run();
 await env.DB.prepare("INSERT INTO analytics_presence(visitor_id,session_id,user_id,first_seen,last_seen,day) VALUES(?,?,?,?,?,?) ON CONFLICT(visitor_id) DO UPDATE SET session_id=excluded.session_id,user_id=COALESCE(excluded.user_id,analytics_presence.user_id),last_seen=excluded.last_seen,day=excluded.day").bind(visitorId,sessionId,uid,now,now,day).run();
 try{await env.DB.prepare("DELETE FROM analytics_presence WHERE last_seen<?").bind(now-864e5).run()}catch(e){}
 return{ok:true,day,onlineWindowSeconds:90}}
async function analyticsStats(env){
 const now=Date.now(),day=dhakaDay(now),c=async(q,...a)=>(await env.DB.prepare(q).bind(...a).first()).c;
 return{totalVisits:await c("SELECT COUNT(*) c FROM analytics_visits"),
  todayVisits:await c("SELECT COUNT(*) c FROM analytics_visits WHERE day=?",day),
  onlineNow:await c("SELECT COUNT(*) c FROM analytics_presence WHERE last_seen>=?",now-90e3),
  uniqueVisitors:await c("SELECT COUNT(DISTINCT visitor_id) c FROM analytics_visits"),
  todayUniqueVisitors:await c("SELECT COUNT(DISTINCT visitor_id) c FROM analytics_visits WHERE day=?",day),
  day,onlineWindowSeconds:90,updatedAt:now}}
// Demo seed data removed permanently (2026-12-31, FAHIM): no reseeding.
async function seedDemo(env){return}
export default{async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});
const url=new URL(req.url),path=url.pathname,body=req.method==="GET"?{}:await req.json().catch(()=>({}));
const user=await authUser(req,env);
try{await migrate(env);
 if((path==="/api/analytics/visit"||path==="/api/analytics/heartbeat")&&req.method==="POST"){
  const r=await recordAnalytics(env,body,user);if(!r)return json({error:"visitorId/sessionId required"},400);return json(r)}
 // Instant registration: email + password (+ mobile; name/address in full mode). No email code.
 if((path==="/api/register"||path==="/api/register/start")&&req.method==="POST"){
  if(!await rateOk(env,"reg:ip:"+clientIp(req),20,3600e3))return tooMany();
  const mode=body.mode==="quick"?"quick":"full";
  const name=String(body.name||"").trim(),district=String(body.district||"").trim(),thana=String(body.thana||"").trim(),area=String(body.area||"").trim();
  const email=String(body.email||"").trim().toLowerCase(),phone=String(body.phone||"").replace(/[\s-]/g,""),pass=String(body.pass||"");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"সঠিক ইমেইল দিন"},400);
  if(phone&&!/^01[3-9]\d{8}$/.test(phone))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);
  if(!hardPassOk(pass))return json({error:HARD_PASS_ERROR,code:"WEAK_PASSWORD"},400);
  if(mode==="full"){
   if(name.length<2)return json({error:"পুরো নাম দিন"},400);
   if(!DISTRICTS64.includes(district))return json({error:"জেলা বেছে নিন"},400);
   if(thana.length<2)return json({error:"থানা / উপজেলা দিন"},400);
   if(area.length<2)return json({error:"এলাকা দিন"},400)}
  if(await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first())return json({error:"এই ইমেইলে অ্যাকাউন্ট আছে, লগইন করুন"},409);
  if(phone&&await env.DB.prepare("SELECT id FROM users WHERE phone=?").bind(phone).first())return json({error:"এই মোবাইল নম্বরে অ্যাকাউন্ট আছে, লগইন করুন"},409);
  const salt=id();
  const u={id:id(),name:name||"Sohay User",email,phone,address:[area,thana,district].filter(Boolean).join(", "),district,thana,area,email_verified:0,profile_complete:(mode==="full"&&phone)?1:0,public_id:pubId(),balance:0,verified:0,auth_provider:"email",provider_id:""};
  u.verified=isAdmin(u,env)?1:0;if(u.verified)u.profile_complete=1;
  await env.DB.prepare("INSERT INTO users(id,name,email,pass_hash,salt,phone,address,district,thana,area,email_verified,profile_complete,public_id,balance,verified,auth_provider,provider_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .bind(u.id,u.name,u.email,await hash(pass,salt),salt,u.phone,u.address,u.district,u.thana,u.area,0,u.profile_complete,u.public_id,0,u.verified,"email","").run();
  await notify(env,u.id,"Sohay-তে স্বাগতম! আপনার আইডি: "+u.public_id);
  return issueAuth(env,u,{isNew:true})}
 if(path.startsWith("/api/register/")&&req.method==="POST")return json({error:"কোড লাগবে না — ইমেইল ও পাসওয়ার্ড দিলেই অ্যাকাউন্ট তৈরি হয়",code:"NO_CODE_NEEDED"},410);
 // Google login: verify the ID token with Google (signature/expiry), then check audience/issuer/email.
 if(path==="/api/auth/google"&&req.method==="POST"){
  if(!await rateOk(env,"login:ip:"+clientIp(req),60,900e3))return tooMany();
  const clientId=googleClientId(env);
  if(!clientId)return json({error:"Google লগইন এখনো চালু হয়নি",code:"GOOGLE_NOT_CONFIGURED"},503);
  const credential=String(body.credential||body.id_token||body.idToken||"");
  if(!credential)return json({error:"Google টোকেন পাওয়া যায়নি"},400);
  let info=null;
  try{const r=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential));if(r.ok)info=await r.json()}catch(e){}
  if(!info||info.aud!==clientId||!["accounts.google.com","https://accounts.google.com"].includes(info.iss)||+info.exp*1000<Date.now()||!info.sub||!info.email||!(info.email_verified===true||info.email_verified==="true"))
   return json({error:"Google লগইন যাচাই হয়নি, আবার চেষ্টা করুন"},401);
  return socialLogin(env,{provider:"google",providerId:info.sub,email:info.email,name:info.name})}
 if(path==="/api/login"&&req.method==="POST"){
  if(!await rateOk(env,"login:ip:"+clientIp(req),60,900e3)||!await rateOk(env,"login:email:"+String(body.email||"").trim().toLowerCase(),10,900e3))return tooMany();
  const u=await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(String(body.email).toLowerCase()).first();
  if(!u||u.pass_hash!==await hash(body.pass,u.salt))return json({error:"ইমেইল বা পাসওয়ার্ড মেলেনি"},401);
  if(u.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  await ensureAdminThread(env,u.id);
  const user={id:u.id,name:u.name,email:u.email,phone:u.phone,address:u.address||"",district:u.district||"",thana:u.thana||"",area:u.area||"",email_verified:u.email_verified||0,profile_complete:profileDone(u)?1:0,public_id:u.public_id,balance:u.balance||0,verified:u.verified||0,avatar_key:u.avatar_key||""};
  return json({token:await sign(env,{sub:u.id,exp:Date.now()+30*864e5}),user,admin:isAdmin(u,env)})}
 if(path==="/api/profile/complete"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const name=String(body.name||user.name||"").trim(),district=String(body.district||"").trim(),thana=String(body.thana||"").trim(),area=String(body.area||"").trim();
  if(name.length<2)return json({error:"পুরো নাম দিন"},400);
  if(!DISTRICTS64.includes(district))return json({error:"জেলা বেছে নিন"},400);
  if(thana.length<2||area.length<2)return json({error:"থানা ও এলাকা দিন"},400);
  const phone=String(body.phone||user.phone||"").replace(/[\s-]/g,"");
  if(phone&&!/^01[3-9]\d{8}$/.test(phone))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);
  if(!phone)return json({error:"মোবাইল নম্বর দিন"},400);
  const address=[area,thana,district].join(", ");
  await env.DB.prepare("UPDATE users SET name=?,phone=?,district=?,thana=?,area=?,address=?,profile_complete=1 WHERE id=?").bind(name,phone,district,thana,area,address,user.id).run();
  const u=await env.DB.prepare("SELECT id,name,email,phone,address,district,thana,area,email_verified,profile_complete,blocked,public_id,balance,verified,avatar_key FROM users WHERE id=?").bind(user.id).first();
  return json({ok:true,user:u})}
 // Forgot password: no email sender, so no codes. Creates an admin/support reset request;
 // admin verifies identity (phone/support chat) and issues a one-time reset link from the panel.
 if(path==="/api/forgot"&&req.method==="POST"){
  if(!await rateOk(env,"forgot:ip:"+clientIp(req),30,3600e3)||!await rateOk(env,"forgot:email:"+String(body.email||"").trim().toLowerCase(),5,3600e3))return tooMany();
  const email=String(body.email||"").trim().toLowerCase(),phone=String(body.phone||"").replace(/[\s-]/g,""),note=String(body.note||"").trim().slice(0,300);
  const u=email?await env.DB.prepare("SELECT id,name,public_id FROM users WHERE email=?").bind(email).first():null;
  if(u){
   const pending=await env.DB.prepare("SELECT id FROM reset_requests WHERE user_id=? AND done=0").bind(u.id).first();
   if(!pending){
    await env.DB.prepare("INSERT INTO reset_requests(id,user_id,email,phone,note) VALUES(?,?,?,?,?)").bind(id(),u.id,email,phone,note).run();
    await notify(env,await adminId(env),"🔑 পাসওয়ার্ড রিসেট অনুরোধ: "+u.name+" ("+(u.public_id||"")+"), "+email+(phone?", "+phone:""))}}
  // Same response whether or not the account exists (no account enumeration).
  return json({ok:true,message:"অনুরোধ পাঠানো হয়েছে। ইমেইলে কোড পাঠানোর ব্যবস্থা এখনো নেই — অ্যাডমিন যাচাই করে সাপোর্টে রিসেট লিংক দেবেন। Google দিয়ে অ্যাকাউন্ট খুলে থাকলে ওই বাটনেই লগইন করুন।"})}
 if(path==="/api/forgot/verify"&&req.method==="POST")return json({error:"কোডের ব্যবস্থা নেই — অ্যাডমিন/সাপোর্টে রিসেট অনুরোধ পাঠান",code:"NO_CODE_NEEDED"},410);
 if(path==="/api/reset"&&req.method==="POST"){if(!hardPassOk(body.pass))return json({error:HARD_PASS_ERROR,code:"WEAK_PASSWORD"},400);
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
  if(!hardPassOk(body.newPass))return json({error:HARD_PASS_ERROR,code:"WEAK_PASSWORD"},400);
  const salt=id();await env.DB.prepare("UPDATE users SET pass_hash=?,salt=? WHERE id=?").bind(await hash(body.newPass,salt),salt,user.id).run();
  return json({ok:true})}
 if(path==="/ad"&&req.method==="GET"){
  // Cross-origin ad frame: served from workers.dev so ad scripts get their
  // own storage/cookies (Adsterra will not fill in an opaque srcdoc sandbox)
  // while staying unable to read the github.io site's login token.
  const slot=String(url.searchParams.get("slot")||"home");
  const token=String(url.searchParams.get("token")||"").replace(/[^A-Za-z0-9]/g,"").slice(0,64);
  const dims={home:[300,250],listing:[300,250],explore:[320,50],results:[320,50],blood:[320,50]}[slot];
  if(!dims||!token)return new Response("",{status:404});
  let code="",enabled=true,adsterra=true;
  try{const rows=(await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('adsterra_enabled',?,?)").bind("ad_slot_"+slot+"_code","ad_slot_"+slot+"_enabled").all()).results;
   const m=Object.fromEntries(rows.map(r=>[r.key,r.value]));
   code=m["ad_slot_"+slot+"_code"]||"";enabled=m["ad_slot_"+slot+"_enabled"]!=="0";adsterra=m.adsterra_enabled!=="0"}catch(e){}
  if(!enabled)return new Response("",{status:204});
  if(!code&&(slot==="home"||slot==="listing")){
   if(!adsterra)return new Response("",{status:204});
   const k="d9dca3d718fc376bafd9638c73e2bc32";
   code="<scr"+"ipt>atOptions={'key':'"+k+"','format':'iframe','height':250,'width':300,'params':{}};</scr"+"ipt>"
    +"<scr"+"ipt data-cfasync=\"false\" src=\"https://bauval.org/22/"+k+"\"></scr"+"ipt>"}
  if(!code)return new Response("",{status:204});
  const inner=/^https?:\/\/\S+$/i.test(code.trim())
   ?'<a href="'+code.trim().replace(/"/g,"&quot;")+'" target="_blank" rel="noopener sponsored" style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;font:700 15px system-ui;text-decoration:none;border-radius:10px">Sohay | সহায় ›</a>'
   :code;
  const watch="<scr"+"ipt>(function(){var last='',born=Date.now();"
   +"function vis(el){try{var r=el.getBoundingClientRect();return r.width>=40&&r.height>=24}catch(e){return false}}"
   +"function filled(){var els=document.querySelectorAll('iframe,img,a,ins,canvas,video,object,embed');"
   +"for(var i=0;i<els.length;i++){var el=els[i],tag=el.tagName;if(!vis(el))continue;"
   +"if(tag==='IMG'){if(el.complete&&el.naturalWidth>0)return true;continue}"
   +"if(tag==='IFRAME'){var src=el.getAttribute('src')||'';if(src&&src!=='about:blank')return true;continue}"
   +"if(tag==='A'){if((el.textContent||'').trim()||el.querySelector('img'))return true;continue}"
   +"return true}"
   +"var t=(document.body?document.body.innerText:'')||'';return t.trim().length>=3}"
   +"function check(){var s=filled()?'filled':'empty';if(s!==last){last=s;"
   +"try{parent.postMessage({sohayAd:'"+token+"',state:s},'*')}catch(e){}}"
   +"if(Date.now()-born>120000)clearInterval(iv)}"
   +"var iv=setInterval(check,400);"
   +"if(window.MutationObserver)new MutationObserver(check).observe(document.documentElement,{childList:true,subtree:true,attributes:true});"
   +"document.addEventListener('load',check,true);check()})();</scr"+"ipt>";
  const html='<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;width:'+dims[0]+'px;height:'+dims[1]+'px}</style>'+watch+'</head><body>'+inner+'</body></html>';
  return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
   "Content-Security-Policy":"frame-ancestors https://sahayapp.github.io"}})}
 if(path==="/api/market"&&req.method==="GET"){try{const r=await env.DB.prepare("SELECT value FROM settings WHERE key='market_prices'").first();
  let items=[];try{items=JSON.parse(r&&r.value||"[]")}catch(e){}
  return json({items:Array.isArray(items)?items.slice(0,30):[]})}catch(e){return json({items:[]})}}
 if(path==="/api/settings/ads"&&req.method==="GET"){try{const rows=(await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('adsterra_enabled','reminder_enabled') OR key LIKE 'ad_slot_%'").all()).results;
  const m=Object.fromEntries(rows.map(r=>[r.key,r.value]));const slots={};
  for(const sid of["home","explore","listing","results","blood"])slots[sid]={enabled:m["ad_slot_"+sid+"_enabled"]!=="0",code:m["ad_slot_"+sid+"_code"]||""};
  return json({adsterra:m.adsterra_enabled!=="0",reminder:m.reminder_enabled!=="0",slots})}catch(e){return json({adsterra:true,reminder:true,slots:{}})}}
 if(path==="/api/profile/update"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const name=body.name!==undefined?String(body.name).trim():user.name;
  if(name.length<2)return json({error:"পুরো নাম দিন"},400);
  const avatarKey=body.avatar_key!==undefined?String(body.avatar_key||""):user.avatar_key||"";
  if(avatarKey&&!/^[A-Za-z0-9._-]+$/.test(avatarKey))return json({error:"ছবি ঠিক নেই"},400);
  await env.DB.prepare("UPDATE users SET name=?,avatar_key=? WHERE id=?").bind(name,avatarKey,user.id).run();
  const u=await env.DB.prepare("SELECT id,name,email,phone,address,district,thana,area,email_verified,profile_complete,blocked,public_id,balance,verified,avatar_key FROM users WHERE id=?").bind(user.id).first();
  return json({ok:true,user:publicUser(u,env)})}
 if(path.startsWith("/api/users/")&&req.method==="GET"){const key=decodeURIComponent(path.split("/")[3]||"");
  const u=await env.DB.prepare("SELECT id,name,public_id,verified,avatar_key,district,thana,area,created_at FROM users WHERE public_id=? OR id=?").bind(key,key).first();
  if(!u)return json({error:"not found"},404);
  const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified,u.public_id seller_public_id,u.avatar_key seller_avatar_key,b.name business_name,b.verified business_verified,b.public_id business_public_id,b.logo_key business_logo_key FROM listings l LEFT JOIN users u ON u.id=l.seller LEFT JOIN businesses b ON b.id=l.business_id WHERE l.seller=? AND COALESCE(l.status,'approved')='approved' ORDER BY l.created_at DESC LIMIT 100").bind(u.id).all();
  return json({user:u,listings:results})}
 if(path==="/api/me/delete"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  if(isAdmin(user,env))return json({error:"অ্যাডমিন অ্যাকাউন্ট এখান থেকে মোছা যাবে না"},400);
  if(!await rateOk(env,"delacct:user:"+user.id,5,3600e3))return tooMany();
  if(String(body.confirm||"").trim().toUpperCase()!=="DELETE")return json({error:"নিশ্চিত করতে DELETE লিখুন"},400);
  const u=await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(user.id).first();if(!u)return json({error:"not found"},404);
  if(u.auth_provider!=="google"&&u.pass_hash!==await hash(body.pass||"",u.salt))return json({error:"পাসওয়ার্ড মেলেনি"},401);
  await deleteUserCascade(env,user.id);return json({ok:true,deleted:true})}
 if(path==="/sitemap.xml"&&req.method==="GET"){await seedDemo(env);
  const base="https://sahayapp.github.io/sohay/";
  const routes=["","#/explore","#/blood","#/results","#/courses","#/businesses","#/privacy","#/terms"];
  let urls=routes.map(r=>"<url><loc>"+base+r+"</loc><changefreq>daily</changefreq></url>").join("");
  try{const{results}=await env.DB.prepare("SELECT id,created_at FROM listings WHERE COALESCE(status,'approved')='approved' ORDER BY created_at DESC LIMIT 1000").all();
   urls+=results.map(l=>"<url><loc>"+base+"#/listing/"+l.id+"</loc>"+(l.created_at?"<lastmod>"+String(l.created_at).slice(0,10)+"</lastmod>":"")+"</url>").join("")}catch(e){}
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls+"</urlset>",
   {headers:{...cors,"Content-Type":"application/xml; charset=utf-8","Cache-Control":"public, max-age=3600"}})}
 if(path==="/api/me"){if(!user)return json({error:"login"},401);await ensureAdminThread(env,user.id);return json({user,admin:isAdmin(user,env)})}
 if(path==="/api/listings"&&req.method==="GET"){await seedDemo(env);
  if(url.searchParams.get("mine")){if(!user)return json({error:"login"},401);
   const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified,u.public_id seller_public_id,u.avatar_key seller_avatar_key,b.name business_name,b.verified business_verified,b.public_id business_public_id,b.logo_key business_logo_key FROM listings l LEFT JOIN users u ON u.id=l.seller LEFT JOIN businesses b ON b.id=l.business_id WHERE l.seller=? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();return json(results)}
  if(url.searchParams.get("all")){if(!isAdmin(user,env))return json({error:"admin only"},403);
   const{results}=await env.DB.prepare("SELECT l.*,u.name seller_name,u.verified seller_verified,u.public_id seller_public_id,u.avatar_key seller_avatar_key,b.name business_name,b.verified business_verified,b.public_id business_public_id,b.logo_key business_logo_key FROM listings l LEFT JOIN users u ON u.id=l.seller LEFT JOIN businesses b ON b.id=l.business_id ORDER BY (l.status='pending') DESC,created_at DESC LIMIT 300").all();return json(results)}
  // Search/filter over ALL approved posts (server-side) with pagination.
  // Any of q/type/cat/loc/min/max/sort/page/limit -> {items,total,page,...};
  // plain GET keeps the old array shape (home feed, max 200).
  const sp=url.searchParams,searching=["q","type","cat","loc","min","max","sort","page","limit"].some(k=>sp.has(k));
  const where=["COALESCE(l.status,'approved')='approved'"],binds=[];
  const q=String(sp.get("q")||"").trim().slice(0,100);
  if(q){where.push("(l.title LIKE ? OR l.desc LIKE ? OR l.cat LIKE ? OR l.loc LIKE ?)");const like="%"+q.replace(/[%_]/g,"")+"%";binds.push(like,like,like,like)}
  const type=String(sp.get("type")||"");if(["product","service","job","task","business"].includes(type)){where.push("l.type=?");binds.push(type)}
  const cat=String(sp.get("cat")||"").trim().slice(0,60);if(cat){where.push("l.cat=?");binds.push(cat)}
  const loc=String(sp.get("loc")||"").trim().slice(0,80);if(loc){where.push("l.loc LIKE ?");binds.push("%"+loc.replace(/[%_]/g,"")+"%")}
  const minP=+sp.get("min"),maxP=+sp.get("max");
  if(Number.isFinite(minP)&&minP>0){where.push("l.price>=?");binds.push(minP)}
  if(Number.isFinite(maxP)&&maxP>0){where.push("l.price<=?");binds.push(maxP)}
  const sort=String(sp.get("sort")||"new");
  const order=sort==="low"?"l.price ASC,l.created_at DESC":sort==="high"?"l.price DESC,l.created_at DESC":
   sort==="old"?"l.created_at ASC":"(COALESCE(l.stock_status,'available')<>'available') ASC,(l.ad_until>?) DESC,l.featured DESC,l.created_at DESC";
  const sel="SELECT l.*,u.name seller_name,u.verified seller_verified,u.public_id seller_public_id,u.avatar_key seller_avatar_key,b.name business_name,b.verified business_verified,b.public_id business_public_id,b.logo_key business_logo_key FROM listings l LEFT JOIN users u ON u.id=l.seller LEFT JOIN businesses b ON b.id=l.business_id WHERE "+where.join(" AND ");
  if(!searching){const{results}=await env.DB.prepare(sel+" ORDER BY "+order+" LIMIT 200").bind(...binds,Date.now()).all();return json(results)}
  const limit=Math.min(50,Math.max(1,Math.floor(+sp.get("limit")||24))),page=Math.max(1,Math.floor(+sp.get("page")||1));
  const totalRow=await env.DB.prepare("SELECT COUNT(*) c FROM listings l WHERE "+where.join(" AND ")).bind(...binds).first();
  const total=(totalRow&&totalRow.c)||0,pages=Math.max(1,Math.ceil(total/limit)),pg=Math.min(page,pages);
  const ob=sort==="new"?[...binds,Date.now()]:binds;
  const{results}=await env.DB.prepare(sel+" ORDER BY "+order+" LIMIT ? OFFSET ?").bind(...ob,limit,(pg-1)*limit).all();
  return json({items:results,total,page:pg,limit,pages,has_more:pg<pages})}
 if(path==="/api/listings"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  if(!isAdmin(user,env)&&!await rateOk(env,"post:user:"+user.id,20,3600e3))return tooMany();if(!profileDone(user))return json({error:"পোস্ট করতে আগে নাম ও ঠিকানা (জেলা, থানা, এলাকা) সম্পূর্ণ করুন",code:"PROFILE_INCOMPLETE"},403);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  if(!validPostCat(body.type,body.cat))return json({error:"ক্যাটাগরি ও সাব-ক্যাটাগরি বাছুন"},400);
  const status="approved";let bizId=body.business_id||"";
  if(bizId){const b=await env.DB.prepare("SELECT id FROM businesses WHERE id=? AND owner=?").bind(bizId,user.id).first();if(!b)bizId=""}
  if(body.type==="business"&&!bizId)return json({error:"বিজনেস পোস্টের জন্য আপনার বিজনেস বাছুন"},400);
  const lErr=listingError(body);if(lErr)return json({error:lErr},400);
  body.title=String(body.title).trim();body.price=Math.round(Number(body.price));body.desc=String(body.desc||"");body.loc=String(body.loc||"").trim();body.unit=String(body.unit||"").trim();
  const dErr=deliveryError(body);if(dErr)return json({error:dErr},400);
  const stk=normStock(body),dlv=normDelivery(body);
  const contactPhone=String(body.phone||"").replace(/[\s-]/g,"");if(contactPhone&&!/^01[3-9]\d{8}$/.test(contactPhone))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);
  const l={id:id(),...body,...stk,...dlv,seller:user.id,phone:contactPhone||user.phone,status,business_id:bizId};
  l.image_keys=cleanKeys(l.image_keys);l.thumb_keys=cleanKeys(l.thumb_keys);
  // First post free promotion: a new (non-admin) user's very first post is
  // auto-featured for 7 days (ad_until drives top placement + badge).
  let firstPromo=0,adUntil=0;
  if(!isAdmin(user,env)){try{const c=await env.DB.prepare("SELECT COUNT(*) c FROM listings WHERE seller=?").bind(user.id).first();
   if(c&&c.c===0){firstPromo=1;adUntil=Date.now()+7*864e5}}catch(e){}}
  l.first_promo=firstPromo;l.ad_until=adUntil;l.featured=firstPromo;
  await env.DB.prepare("INSERT INTO listings(id,type,cat,title,price,unit,loc,desc,seller,phone,emoji,image_key,image_keys,thumb_keys,status,business_id,stock_status,stock_qty,size,delivery_available,delivery_method,delivery_charge,delivery_note,featured,ad_until,first_promo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
  .bind(l.id,l.type,l.cat,l.title,l.price,l.unit||"",l.loc,l.desc,l.seller,l.phone,l.emoji||"",l.image_key||"",l.image_keys,l.thumb_keys,status,bizId,stk.stock_status,stk.stock_qty,stk.size,dlv.delivery_available,dlv.delivery_method,dlv.delivery_charge,dlv.delivery_note,firstPromo,adUntil,firstPromo).run();
  return json(l,201)}
 if(path.startsWith("/api/listings/")&&req.method==="PUT"){await seedDemo(env);if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(lid).first();
  if(!l)return json({error:"not found"},404);
  if(l.seller!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const newType=body.type!==undefined?body.type:l.type,newCat=body.cat!==undefined?body.cat:l.cat;
  if(!validPostCat(newType,newCat)&&!(newType===l.type&&newCat===l.cat))return json({error:"ক্যাটাগরি ও সাব-ক্যাটাগরি বাছুন"},400);
  if(body.phone!==undefined){body.phone=String(body.phone||"").replace(/[\s-]/g,"");if(body.phone&&!/^01[3-9]\d{8}$/.test(body.phone))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);if(!body.phone)body.phone=l.phone}
  const merged={...l,...body};const lErr=listingError(merged);if(lErr)return json({error:lErr},400);
  if(body.title!==undefined)body.title=String(body.title).trim();if(body.price!==undefined)body.price=Math.round(Number(body.price));
  if(body.loc!==undefined)body.loc=String(body.loc||"").trim();if(body.unit!==undefined)body.unit=String(body.unit||"").trim();
  if(body.image_keys!==undefined)body.image_keys=cleanKeys(body.image_keys);if(body.thumb_keys!==undefined)body.thumb_keys=cleanKeys(body.thumb_keys);
  const f=["type","cat","title","price","unit","loc","desc","emoji","image_key","image_keys","thumb_keys","phone"];
  const vals=f.map(k=>body[k]!==undefined?body[k]:l[k]);
  const dErr=deliveryError(body);if(dErr)return json({error:dErr},400);
  const stk=normStock(body,l),dlv=normDelivery(body,l);
  let status=l.status||"approved";if(!isAdmin(user,env)&&status==="rejected")status="pending";
  await env.DB.prepare("UPDATE listings SET type=?,cat=?,title=?,price=?,unit=?,loc=?,desc=?,emoji=?,image_key=?,image_keys=?,thumb_keys=?,phone=?,status=?,stock_status=?,stock_qty=?,size=?,delivery_available=?,delivery_method=?,delivery_charge=?,delivery_note=? WHERE id=?").bind(...vals,status,stk.stock_status,stk.stock_qty,stk.size,dlv.delivery_available,dlv.delivery_method,dlv.delivery_charge,dlv.delivery_note,lid).run();
  return json(await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(lid).first())}
 if(path.startsWith("/api/listings/")&&path.endsWith("/stock")&&req.method==="POST"){if(!user)return json({error:"login"},401);const lid=path.split("/")[3];
  const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(lid).first();
  if(!l)return json({error:"not found"},404);
  if(l.seller!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const stk=normStock(body,l);
  await env.DB.prepare("UPDATE listings SET stock_status=?,stock_qty=?,size=? WHERE id=?").bind(stk.stock_status,stk.stock_qty,stk.size,lid).run();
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
  if(!admin){const nb=await deductWallet(env,user.id,price,l.title);if(nb!==null)pay="paid_wallet"}
  const ad={id:id(),listing_id:l.id,user_id:user.id,hours,price,status:admin?"approved":"pending",payment_status:pay,starts_at:admin?now:null,expires_at:admin?exp:null};
  await env.DB.prepare("INSERT INTO ads(id,listing_id,user_id,hours,price,status,payment_status,starts_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?)")
   .bind(ad.id,ad.listing_id,ad.user_id,ad.hours,ad.price,ad.status,ad.payment_status,ad.starts_at,ad.expires_at).run();
  if(admin)await env.DB.prepare("UPDATE listings SET ad_until=?,featured=1 WHERE id=?").bind(exp,l.id).run();
  else await notify(env,await adminId(env),"বিজ্ঞাপনের অনুরোধ: "+l.title+" ("+hours+" ঘণ্টা, ৳"+price+", "+(pay==="paid_wallet"?"ওয়ালেট থেকে কাটা হয়েছে":"ব্যালেন্স কম")+ ")");
  return json(ad,201)}
 if(path==="/api/ads/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT a.*,l.title FROM ads a LEFT JOIN listings l ON l.id=a.listing_id WHERE a.user_id=? ORDER BY a.created_at DESC").bind(user.id).all();return json(results)}
 // Wallet recharge request: user pays admin (bKash/Nagad/...) then requests; admin approves -> balance added
 if(path==="/api/wallet/recharge-request"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  const amt=Math.floor(+body.amount||0);
  if(!Number.isFinite(+body.amount)||amt<10||amt>100000)return json({error:"পরিমাণ ৳১০ থেকে ৳১,০০,০০০ এর মধ্যে দিন"},400);
  const method=String(body.method||"").toLowerCase();
  if(!["bkash","nagad","rocket","other"].includes(method))return json({error:"পেমেন্ট মাধ্যম বাছুন (bKash/Nagad/অন্যান্য)"},400);
  const txn=String(body.txn_id||body.txnId||"").trim().slice(0,40);
  const note=String(body.note||"").trim().slice(0,300);
  if(txn){const dup=await env.DB.prepare("SELECT id FROM recharge_requests WHERE user_id=? AND txn_id=? AND status IN ('pending','approved')").bind(user.id,txn).first();
   if(dup)return json({error:"এই ট্রানজেকশন নম্বর দিয়ে আগেই অনুরোধ করা হয়েছে"},409)}
  const pend=await env.DB.prepare("SELECT COUNT(*) c FROM recharge_requests WHERE user_id=? AND status='pending'").bind(user.id).first();
  if(pend&&pend.c>=5)return json({error:"আগের অনুরোধগুলো অনুমোদনের অপেক্ষায় আছে, একটু অপেক্ষা করুন"},429);
  const r={id:id(),user_id:user.id,amount:amt,method,txn_id:txn,note,status:"pending"};
  await env.DB.prepare("INSERT INTO recharge_requests(id,user_id,amount,method,txn_id,note,status) VALUES(?,?,?,?,?,?,?)").bind(r.id,r.user_id,r.amount,r.method,r.txn_id,r.note,r.status).run();
  await notify(env,await adminId(env),"💰 রিচার্জ অনুরোধ: "+user.name+" ("+(user.public_id||"")+"), ৳"+amt+", "+method+(txn?", TrxID: "+txn:""));
  return json(r,201)}
 if(path==="/api/wallet/recharge-requests"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT id,amount,method,txn_id,note,status,created_at,decided_at FROM recharge_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(user.id).all();return json(results)}
 if(path==="/api/businesses"&&req.method==="GET"){await seedDemo(env);const{results}=await env.DB.prepare("SELECT b.*,(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id) real_followers,(SELECT COALESCE(AVG(rating),0) FROM biz_reviews r WHERE r.business_id=b.id) rating,(SELECT COUNT(*) FROM biz_reviews r WHERE r.business_id=b.id) review_count,(SELECT COUNT(*) FROM listings l WHERE l.business_id=b.id AND COALESCE(l.status,'approved')='approved') post_count FROM businesses b WHERE COALESCE(b.status,'active')='active'").all();return json(results.map(b=>bizOut(b,user,env)))}
 if(path.startsWith("/api/businesses/")&&path!=="/api/businesses/mine"&&req.method==="GET"){await seedDemo(env);const key=decodeURIComponent(path.split("/")[3]||"");
  const brow=await findBiz(env,key);if(!brow)return json({error:"not found"},404);const bid=brow.id;
  const b=await env.DB.prepare("SELECT b.*,(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id) real_followers,(SELECT COALESCE(AVG(rating),0) FROM biz_reviews r WHERE r.business_id=b.id) rating,(SELECT COUNT(*) FROM biz_reviews r WHERE r.business_id=b.id) review_count FROM businesses b WHERE b.id=?").bind(bid).first();
  if(!b)return json({error:"not found"},404);
  const catalog=(await env.DB.prepare("SELECT * FROM listings WHERE business_id=? AND COALESCE(status,'approved')='approved' ORDER BY (COALESCE(stock_status,'available')<>'available') ASC,created_at DESC").bind(bid).all()).results;
  const offers=(await env.DB.prepare("SELECT * FROM biz_offers WHERE business_id=? AND active=1 AND (expires_at IS NULL OR expires_at>?) ORDER BY created_at DESC").bind(bid,Date.now()).all()).results;
  const reviews=(await env.DB.prepare("SELECT r.*,u.name FROM biz_reviews r LEFT JOIN users u ON u.id=r.user_id WHERE r.business_id=? ORDER BY r.created_at DESC LIMIT 50").bind(bid).all()).results;
  const following=user?!!(await env.DB.prepare("SELECT 1 x FROM biz_follows WHERE user_id=? AND business_id=?").bind(user.id,bid).first()):false;
  const bout=bizOut(b,user,env);
  const stats={posts:catalog.length,views:catalog.reduce((a,l)=>a+(l.views||0),0),followers:bout.followers,followers_hidden:bout.followers_hidden,rating:b.rating,reviews:b.review_count,
   orders:(await env.DB.prepare("SELECT COUNT(*) c FROM biz_orders WHERE business_id=?").bind(bid).first()).c,
   ads:(await env.DB.prepare("SELECT COUNT(*) c FROM ads a JOIN listings l ON l.id=a.listing_id WHERE l.business_id=? AND a.status='approved' AND a.expires_at>?").bind(bid,Date.now()).first()).c};
  return json({business:bout,catalog,offers,reviews,following,stats})}
 if(path==="/api/business-follow"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
  if(b.owner===user.id)return json({error:"নিজের বিজনেস ফলো করা যাবে না"},400);
  const ex=await env.DB.prepare("SELECT 1 x FROM biz_follows WHERE user_id=? AND business_id=?").bind(user.id,b.id).first();
  let following;
  if(ex){await env.DB.prepare("DELETE FROM biz_follows WHERE user_id=? AND business_id=?").bind(user.id,b.id).run();following=false}
  else{await env.DB.prepare("INSERT INTO biz_follows(user_id,business_id) VALUES(?,?)").bind(user.id,b.id).run();following=true;
   await notify(env,b.owner,user.name+" আপনার বিজনেস ফলো করেছেন: "+b.name)}
  const out=bizOut(await bizWithFollowers(env,b),user,env);
  return json({following,followers:out.followers,followers_hidden:out.followers_hidden,public_id:b.public_id})}
 if(path==="/api/business-following"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT b.*,(SELECT COUNT(*) FROM biz_follows f2 WHERE f2.business_id=b.id) real_followers,(SELECT COALESCE(AVG(rating),0) FROM biz_reviews r WHERE r.business_id=b.id) rating,(SELECT COUNT(*) FROM biz_reviews r WHERE r.business_id=b.id) review_count,f.created_at followed_at FROM biz_follows f JOIN businesses b ON b.id=f.business_id WHERE f.user_id=? ORDER BY f.created_at DESC").bind(user.id).all();
  return json(results.map(b=>({...bizOut(b,user,env),following:true})))}
 if(path==="/api/business-followers-visibility"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
  if(b.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const hide=body.hide?1:0;
  await env.DB.prepare("UPDATE businesses SET hide_followers=? WHERE id=?").bind(hide,b.id).run();
  return json({ok:true,hide_followers:hide,followers_hidden:hide})}
 if(path==="/api/business-review"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
  if(b.owner===user.id)return json({error:"নিজের বিজনেসে রিভিউ দেওয়া যাবে না"},400);
  const rating=Math.min(5,Math.max(1,Math.floor(+body.rating||5)));
  await env.DB.prepare("INSERT INTO biz_reviews(id,business_id,user_id,rating,comment) VALUES(?,?,?,?,?) ON CONFLICT(business_id,user_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment").bind(id(),b.id,user.id,rating,String(body.comment||"").slice(0,500)).run();
  await notify(env,b.owner,"নতুন রিভিউ ("+rating+"★): "+b.name);return json({ok:true})}
 if(path==="/api/business-offers"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
  if(b.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  if(!body.title)return json({error:"অফারের শিরোনাম দিন"},400);
  const days=Math.min(365,Math.max(1,+body.days||7));
  const o={id:id(),business_id:b.id,title:body.title,code:String(body.code||"").toUpperCase(),discount:body.discount||"",expires_at:Date.now()+days*864e5};
  await env.DB.prepare("INSERT INTO biz_offers(id,business_id,title,code,discount,expires_at) VALUES(?,?,?,?,?,?)").bind(o.id,o.business_id,o.title,o.code,o.discount,o.expires_at).run();
  const fol=(await env.DB.prepare("SELECT user_id FROM biz_follows WHERE business_id=?").bind(b.id).all()).results;
  for(const f of fol)await notify(env,f.user_id,"নতুন অফার: "+b.name+" — "+o.title);
  return json(o,201)}
 if(path==="/api/business-offers/delete"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const o=await env.DB.prepare("SELECT o.*,b.owner FROM biz_offers o JOIN businesses b ON b.id=o.business_id WHERE o.id=?").bind(body.offerId).first();
  if(!o)return json({error:"not found"},404);if(o.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  await env.DB.prepare("DELETE FROM biz_offers WHERE id=?").bind(o.id).run();return json({ok:true})}
 if(path==="/api/business-order"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(!profileDone(user))return json({error:"অর্ডার করতে আগে নাম ও ঠিকানা (জেলা, থানা, এলাকা) সম্পূর্ণ করুন",code:"PROFILE_INCOMPLETE"},403);
  const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
  if(b.owner===user.id)return json({error:"নিজের বিজনেসে অর্ডার করা যাবে না"},400);
  if(await isBlockedPair(env,user.id,b.owner))return json({error:"এই ইউজারের সঙ্গে মেসেজ বন্ধ আছে (ব্লক করা)"},403);
  const l=body.listingId?await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first():null;
  const qty=Math.min(999,Math.max(1,Math.floor(+body.qty||1)));
  if(l&&(l.stock_status==="sold"||l.stock_status==="stock_out"||l.stock_qty===0))return json({error:"এই পণ্যটি বিক্রি হয়ে গেছে / স্টক শেষ"},409);
  if(l&&l.stock_qty!==null&&l.stock_qty!==undefined&&qty>l.stock_qty)return json({error:"স্টকে আছে মাত্র "+l.stock_qty+"টি"},409);
  const o={id:id(),business_id:b.id,listing_id:l?l.id:"",buyer:user.id,qty,note:String(body.note||"").slice(0,500),status:"pending"};
  await env.DB.prepare("INSERT INTO biz_orders(id,business_id,listing_id,buyer,qty,note) VALUES(?,?,?,?,?,?)").bind(o.id,o.business_id,o.listing_id,o.buyer,o.qty,o.note).run();
  const text="অর্ডার অনুরোধ: "+(l?l.title:b.name)+" × "+qty+(o.note?" — "+o.note:"")+" ("+user.name+", "+user.phone+")";
  const{th,rows:pairRows}=await canonicalThread(env,user.id,b.owner,l?l.id:"biz:"+b.id);
  await addListingContext(env,th,pairRows,l?l.id:"biz:"+b.id,l?l.title:b.name,b.name,b.public_id||"");
  const msgs=parseMsgs(th.msgs);msgs.push({id:id(),from:user.id,text,at:Date.now()});
  await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run();
  await notify(env,b.owner,text);return json({...o,threadId:th.id},201)}
 if(path==="/api/business-orders/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT o.*,b.name biz_name,l.title,u.name buyer_name,u.phone buyer_phone FROM biz_orders o JOIN businesses b ON b.id=o.business_id LEFT JOIN listings l ON l.id=o.listing_id LEFT JOIN users u ON u.id=o.buyer WHERE b.owner=? ORDER BY o.created_at DESC LIMIT 100").bind(user.id).all();return json(results)}
 if(path==="/api/business-order/status"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const o=await env.DB.prepare("SELECT o.*,b.owner,b.name FROM biz_orders o JOIN businesses b ON b.id=o.business_id WHERE o.id=?").bind(body.orderId).first();
  if(!o)return json({error:"not found"},404);if(o.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const st=["pending","confirmed","delivered","cancelled"].includes(body.status)?body.status:"pending";
  await env.DB.prepare("UPDATE biz_orders SET status=? WHERE id=?").bind(st,o.id).run();
  await notify(env,o.buyer,"অর্ডারের অবস্থা: "+st+" ("+o.name+")");return json({ok:true,status:st})}
 if(path==="/api/business-stats/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const biz=(await env.DB.prepare("SELECT * FROM businesses WHERE owner=?").bind(user.id).all()).results;const out=[];
  for(const b of biz){const cat=(await env.DB.prepare("SELECT views,price FROM listings WHERE business_id=?").bind(b.id).all()).results;
   const realF=(await env.DB.prepare("SELECT COUNT(*) c FROM biz_follows WHERE business_id=?").bind(b.id).first()).c;
   out.push({id:b.id,public_id:b.public_id,hide_followers:b.hide_followers?1:0,name:b.name,posts:cat.length,views:cat.reduce((a,l)=>a+(l.views||0),0),
    real_followers:realF,follower_bonus:+b.follower_bonus||0,followers:Math.max(0,realF+(+b.follower_bonus||0)),
    rating:(await env.DB.prepare("SELECT COALESCE(AVG(rating),0) c FROM biz_reviews WHERE business_id=?").bind(b.id).first()).c,
    orders:(await env.DB.prepare("SELECT COUNT(*) c FROM biz_orders WHERE business_id=?").bind(b.id).first()).c,
    pendingOrders:(await env.DB.prepare("SELECT COUNT(*) c FROM biz_orders WHERE business_id=? AND status='pending'").bind(b.id).first()).c})}
  return json(out)}
 if(path==="/api/businesses/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT b.*,(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id) real_followers FROM businesses b WHERE b.owner=?").bind(user.id).all();
  return json(results.map(b=>bizOut(b,user,env)))}
 if(path==="/api/businesses"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  if(!body.name||!body.cat)return json({error:"বিজনেসের নাম ও ক্যাটাগরি দিন"},400);
  const b={id:id(),public_id:await newBizPublicId(env),follower_bonus:0,hide_followers:0,name:body.name,cat:body.cat,loc:body.loc||"",desc:body.desc||"",phone:body.phone||user.phone,email:body.email||user.email,address:body.address||"",whatsapp:body.whatsapp||body.phone||user.phone,hours:body.hours||"",cover_key:body.cover_key||"",logo_key:body.logo_key||"",cats:body.cats||body.cat,emoji:"",demo:0,owner:user.id,verified:0};
  await env.DB.prepare("INSERT INTO businesses(id,public_id,follower_bonus,hide_followers,name,cat,loc,desc,phone,email,address,whatsapp,hours,cover_key,logo_key,cats,emoji,demo,owner,verified) VALUES(?,?,0,0,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,0)").bind(b.id,b.public_id,b.name,b.cat,b.loc,b.desc,b.phone,b.email,b.address,b.whatsapp,b.hours,b.cover_key,b.logo_key,b.cats,b.emoji,b.owner).run();
  b.followers=0;b.real_followers=0;b.followers_hidden=0;
  await notify(env,await adminId(env),"নতুন বিজনেস অ্যাকাউন্ট: "+b.name);return json(b,201)}
 if(path.startsWith("/api/businesses/")&&req.method==="PUT"){if(!user)return json({error:"login"},401);const b=await findBiz(env,decodeURIComponent(path.split("/")[3]||""));if(!b)return json({error:"not found"},404);const bid=b.id;
  if(b.owner!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  const f=["name","cat","loc","desc","phone","email","address","whatsapp","hours","cover_key","logo_key","cats"];
  const hide=body.hide_followers!==undefined?(body.hide_followers?1:0):(b.hide_followers?1:0);
  await env.DB.prepare("UPDATE businesses SET name=?,cat=?,loc=?,desc=?,phone=?,email=?,address=?,whatsapp=?,hours=?,cover_key=?,logo_key=?,cats=?,hide_followers=? WHERE id=?").bind(...f.map(k=>body[k]!==undefined?body[k]:b[k]),hide,bid).run();
  return json(bizOut(await bizWithFollowers(env,await env.DB.prepare("SELECT * FROM businesses WHERE id=?").bind(bid).first()),user,env))}
 if(path.startsWith("/api/listings/")&&path.endsWith("/view")&&req.method==="POST"){try{await env.DB.prepare("UPDATE listings SET views=COALESCE(views,0)+1 WHERE id=?").bind(path.split("/")[3]).run()}catch(e){}return json({ok:true})}
 if(path==="/api/upload"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const data=String(body.base64||"").replace(/^data:[^,]+,/,"");
  const mime=String(body.mime||"image/jpeg").toLowerCase().split(";")[0].trim();
  const isVideo=mime.startsWith("video/");
  const VIDEO_EXT={"video/mp4":".mp4","video/webm":".webm","video/quicktime":".mov"};
  if(isVideo&&!VIDEO_EXT[mime])return json({error:"এই ভিডিও ফরম্যাট চলবে না, MP4 ভিডিও দিন"},415);
  const IMG_EXT={"image/jpeg":".jpg","image/png":".png","image/webp":".webp","image/gif":".gif"};
  if(!isVideo&&!IMG_EXT[mime])return json({error:"এই ছবির ফরম্যাট চলবে না — JPG, PNG, WebP বা GIF দিন (SVG চলবে না)"},415);
  if(isVideo&&+body.duration>61)return json({error:"ভিডিও সর্বোচ্চ ১ মিনিটের হতে হবে"},413);
  // Video cap: 8MB binary (~11.2MB base64 in D1). Longer/heavier clips must be trimmed/compressed first.
  const cap=isVideo?Math.ceil(8*1024*1024*4/3)+100:900000;
  if(!data||data.length>cap)return json({error:isVideo?"ভিডিও বড় হয়ে গেছে — সর্বোচ্চ ১ মিনিট ও ৮ MB, ছোট/কমপ্রেস করে পাঠান":"ছবি বড় হয়ে গেছে, ছোট ছবি দিন"},413);
  if(!/^[A-Za-z0-9+/=\s]+$/.test(data))return json({error:"ফাইলটা ঠিক নেই, আবার পাঠান"},400);
  let head;try{head=Uint8Array.from(atob(data.slice(0,64).replace(/\s/g,"")),c=>c.charCodeAt(0))}catch(e){return json({error:"ফাইলটা ঠিক নেই, আবার পাঠান"},400)}
  const ascii=(a,b)=>String.fromCharCode(...head.slice(a,b));
  const magicOk=mime==="image/jpeg"?(head[0]===0xFF&&head[1]===0xD8&&head[2]===0xFF)
   :mime==="image/png"?(head[0]===0x89&&ascii(1,4)==="PNG")
   :mime==="image/gif"?(ascii(0,4)==="GIF8")
   :mime==="image/webp"?(ascii(0,4)==="RIFF"&&ascii(8,12)==="WEBP")
   :mime==="video/webm"?(head[0]===0x1A&&head[1]===0x45&&head[2]===0xDF&&head[3]===0xA3)
   :(ascii(4,8)==="ftyp");
  if(!magicOk)return json({error:"ফাইলের ধরন মিলছে না, আসল ছবি/ভিডিও পাঠান"},415);
  const key=id()+(isVideo?VIDEO_EXT[mime]:IMG_EXT[mime]);
  await env.DB.prepare("INSERT INTO images(id,owner,mime,data,size) VALUES(?,?,?,?,?)")
   .bind(key,user.id,mime,data,Math.floor(data.length*3/4)).run();
  return json({key,url:"/img/"+key})}
 if(path.startsWith("/img/")){const img=await env.DB.prepare("SELECT mime,data FROM images WHERE id=?").bind(decodeURIComponent(path.slice(5))).first();
  if(!img)return new Response("not found",{status:404,headers:cors});
  const bytes=Uint8Array.from(atob(img.data),c=>c.charCodeAt(0));
  const SAFE_MIME=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime"];
  const type=SAFE_MIME.includes(img.mime)?img.mime:"application/octet-stream",cache="public,max-age=31536000,immutable";
  const safeHeaders={"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox",...(type==="application/octet-stream"?{"Content-Disposition":"attachment"}:{})};
  const range=req.headers.get("Range");
  if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
   if(m&&(m[1]||m[2])){let start,end;
    if(!m[1]){const suf=Math.min(bytes.length,+m[2]||0);start=bytes.length-suf;end=bytes.length-1}
    else{start=+m[1];end=m[2]?Math.min(+m[2],bytes.length-1):bytes.length-1}
    if(start>end||start>=bytes.length)return new Response("range not satisfiable",{status:416,headers:{...cors,"Content-Range":"bytes */"+bytes.length}});
    const part=bytes.slice(start,end+1);
    return new Response(part,{status:206,headers:{...cors,...safeHeaders,"Content-Type":type,"Cache-Control":cache,"Accept-Ranges":"bytes","Content-Range":"bytes "+start+"-"+end+"/"+bytes.length,"Content-Length":String(part.length)}})}}
  return new Response(bytes,{headers:{...cors,...safeHeaders,"Content-Type":type,"Cache-Control":cache,"Accept-Ranges":"bytes","Content-Length":String(bytes.length)}})}
 if(path==="/api/saved"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT listing_id FROM saved WHERE user_id=?").bind(user.id).all();return json(results.map(r=>r.listing_id))}
 if(path==="/api/saved"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const ex=await env.DB.prepare("SELECT 1 x FROM saved WHERE user_id=? AND listing_id=?").bind(user.id,body.listingId).first();
  if(ex){await env.DB.prepare("DELETE FROM saved WHERE user_id=? AND listing_id=?").bind(user.id,body.listingId).run();return json({saved:false})}
  await env.DB.prepare("INSERT INTO saved(user_id,listing_id) VALUES(?,?)").bind(user.id,body.listingId).run();return json({saved:true})}
 if(path==="/api/report"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const reason=String(body.reason||"").trim().slice(0,500);
  if(reason.length<3)return json({error:"রিপোর্টের কারণ লিখুন"},400);
  const listingId=String(body.listingId||""),reportedUser=String(body.userId||body.reportedUserId||"");
  if(listingId){const l=await env.DB.prepare("SELECT id,title,seller FROM listings WHERE id=?").bind(listingId).first();
   if(!l)return json({error:"not found"},404);if(l.seller===user.id)return json({error:"নিজের পোস্ট রিপোর্ট করা যাবে না"},400);
   const dup=await env.DB.prepare("SELECT id FROM reports WHERE listing=? AND by_user=?").bind(listingId,user.id).first();
   if(dup)return json({ok:true,already:true});
   await env.DB.prepare("INSERT INTO reports(id,listing,by_user,reason,reported_user) VALUES(?,?,?,?,?)").bind(id(),listingId,user.id,reason,l.seller).run();
   const aid=await adminId(env);if(aid&&aid!==user.id)await notify(env,aid,"🚩 পোস্ট রিপোর্ট: "+l.title+" — "+reason);
   return json({ok:true})}
  if(reportedUser){if(reportedUser===user.id)return json({error:"নিজেকে রিপোর্ট করা যাবে না"},400);
   const ru=await env.DB.prepare("SELECT id,name FROM users WHERE id=?").bind(reportedUser).first();if(!ru)return json({error:"not found"},404);
   const key="user:"+reportedUser;
   const dup=await env.DB.prepare("SELECT id FROM reports WHERE listing=? AND by_user=?").bind(key,user.id).first();
   if(dup)return json({ok:true,already:true});
   await env.DB.prepare("INSERT INTO reports(id,listing,by_user,reason,reported_user) VALUES(?,?,?,?,?)").bind(id(),key,user.id,reason,reportedUser).run();
   const aid=await adminId(env);if(aid&&aid!==user.id)await notify(env,aid,"🚩 ইউজার রিপোর্ট: "+ru.name+" — "+reason);
   return json({ok:true})}
  return json({error:"কী রিপোর্ট করছেন বাছুন"},400)}
 if(path==="/api/chat/block"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  let other=String(body.userId||"");
  if(!other&&body.threadId){const th=await env.DB.prepare("SELECT buyer,seller FROM messages WHERE id=? AND (buyer=? OR seller=?)").bind(body.threadId,user.id,user.id).first();
   if(th)other=th.buyer===user.id?th.seller:th.buyer}
  if(!other||other===user.id)return json({error:"not found"},404);
  const ou=await env.DB.prepare("SELECT id,email FROM users WHERE id=?").bind(other).first();if(!ou)return json({error:"not found"},404);
  if(isAdmin(ou,env))return json({error:"Sohay Admin-কে ব্লক করা যাবে না"},400);
  const blocked=body.blocked!==false;
  if(blocked)await env.DB.prepare("INSERT OR IGNORE INTO chat_blocks(blocker,blocked) VALUES(?,?)").bind(user.id,other).run();
  else await env.DB.prepare("DELETE FROM chat_blocks WHERE blocker=? AND blocked=?").bind(user.id,other).run();
  return json({ok:true,blocked,blocked_by_me:blocked})}
 if(path==="/api/chat/blocks"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT blocked FROM chat_blocks WHERE blocker=?").bind(user.id).all();
  return json(results.map(r=>r.blocked))}
 if(path==="/api/notifs"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM notifs WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(user.id).all();return json(results)}
 if(path==="/api/notifs/read"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  await env.DB.prepare("UPDATE notifs SET is_read=1 WHERE user_id=?").bind(user.id).run();return json({ok:true})}
 if(path==="/api/messages"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  await ensureAdminThread(env,user.id);const aid=await adminId(env);
  const{results}=await env.DB.prepare("SELECT m.*,b.name buyer_name,b.public_id buyer_public_id,b.email buyer_email,b.phone buyer_phone,b.verified buyer_verified,b.avatar_key buyer_avatar_key,s.name seller_name,s.public_id seller_public_id,s.email seller_email,s.phone seller_phone,s.verified seller_verified,s.avatar_key seller_avatar_key,l.title listing_title,l.business_id listing_business_id,bz.name business_name,bz.public_id business_public_id,bz.logo_key business_logo_key,bz.verified business_verified FROM messages m LEFT JOIN users b ON b.id=m.buyer LEFT JOIN users s ON s.id=m.seller LEFT JOIN listings l ON l.id=m.listing LEFT JOIN businesses bz ON bz.id=CASE WHEN m.listing LIKE 'biz:%' THEN substr(m.listing,5) ELSE l.business_id END WHERE (m.buyer=? OR m.seller=?) AND NOT (m.buyer<>m.seller AND ((m.buyer=? AND (lower(COALESCE(s.email,'')) LIKE '%@example.com' OR s.name LIKE 'TEST%delete me%')) OR (m.seller=? AND (lower(COALESCE(b.email,'')) LIKE '%@example.com' OR b.name LIKE 'TEST%delete me%')))) ORDER BY m.created_at DESC").bind(user.id,user.id,user.id,user.id).all();
  const merged=mergeThreadRows(results.filter(r=>{const other=r.buyer===user.id?{email:r.seller_email,name:r.seller_name}:{email:r.buyer_email,name:r.buyer_name};return r.buyer===r.seller?!isAdmin(user,env):!isTestUser(other)}),user.id,aid);
  try{const bl=(await env.DB.prepare("SELECT blocker,blocked FROM chat_blocks WHERE blocker=? OR blocked=?").bind(user.id,user.id).all()).results;
   for(const m of merged){const other=m.buyer===user.id?m.seller:m.buyer;
    m.blocked_by_me=bl.some(x=>x.blocker===user.id&&x.blocked===other)?1:0;
    m.blocked_me=bl.some(x=>x.blocker===other&&x.blocked===user.id)?1:0}}catch(e){}
  return json(merged)}
 if(path==="/api/messages/open"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  let listing=String(body.listing||""),seller="",ctxTitle="",ctxBiz="",ctxBizPid="";
  if(listing.startsWith("biz:")){const b=await findBiz(env,listing.slice(4));if(!b)return json({error:"not found"},404);listing="biz:"+b.id;seller=b.owner;ctxTitle=b.name;ctxBiz=b.name;ctxBizPid=b.public_id||""}
  else{const l=await env.DB.prepare("SELECT seller,business_id,title FROM listings WHERE id=?").bind(listing).first();if(!l)return json({error:"not found"},404);seller=l.seller;ctxTitle=l.title||""}
  if(seller===user.id)return json({error:"own"},400);
  if(await isBlockedPair(env,user.id,seller))return json({error:"এই ইউজারের সঙ্গে মেসেজ বন্ধ আছে (ব্লক করা)"},403);
  const{th,rows}=await canonicalThread(env,user.id,seller,listing);
  await addListingContext(env,th,rows,listing,ctxTitle,ctxBiz,ctxBizPid);
  const merged=mergeThreadRows(rows.map(r=>r.id===th.id?th:r),user.id,await adminId(env))[0];
  return json({...merged,msgs:JSON.stringify(merged.msgs)})}
 if(path==="/api/messages"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  if(!isAdmin(user,env)&&!await rateOk(env,"msg:user:"+user.id,120,600e3))return tooMany();
  const text=String(body.text||"").trim().slice(0,2000),imageKey=String(body.image_key||"").trim(),videoKey=String(body.video_key||"").trim(),replyToId=String(body.reply_to_id||"").trim().slice(0,80);
  if(!text&&!imageKey&&!videoKey)return json({error:"মেসেজ লিখুন"},400);
  if(imageKey&&!/^[A-Za-z0-9._-]+$/.test(imageKey))return json({error:"ছবি ঠিক নেই"},400);
  if(videoKey&&!/^[A-Za-z0-9._-]+$/.test(videoKey))return json({error:"ভিডিও ঠিক নেই"},400);
  let th=null,pairRows=[];
  if(body.threadId){const any=await env.DB.prepare("SELECT * FROM messages WHERE id=? AND (buyer=? OR seller=?)").bind(body.threadId,user.id,user.id).first();
   if(any){pairRows=await pairThreads(env,any.buyer,any.seller);th=pairRows[0]||any}}
  if(!th&&!body.threadId){let seller=body.seller||"",ctxTitle="",ctxBiz="",ctxBizPid="";
   if(!seller&&String(body.listing||"").startsWith("biz:")){const b=await findBiz(env,String(body.listing).slice(4));seller=b?b.owner:"";ctxTitle=b?b.name:"";ctxBiz=ctxTitle;ctxBizPid=b?(b.public_id||""):""}
   if(!seller){const l=await env.DB.prepare("SELECT seller,title FROM listings WHERE id=?").bind(body.listing).first();seller=l?l.seller:"";ctxTitle=l?(l.title||""):""}
   if(!seller||seller===user.id)return json({error:"not found"},404);
   const c=await canonicalThread(env,user.id,seller,body.listing||"");th=c.th;pairRows=c.rows;
   await addListingContext(env,th,pairRows,body.listing||"",ctxTitle,ctxBiz,ctxBizPid)}
  if(!th)return json({error:"not found"},404);
  const recip0=th.buyer===user.id?th.seller:th.buyer;
  if(recip0&&recip0!==user.id&&await isBlockedPair(env,user.id,recip0))return json({error:"এই ইউজারের সঙ্গে মেসেজ বন্ধ আছে (ব্লক করা)"},403);
  let reply=null;
  if(replyToId){const pool=(pairRows.length?pairRows:[th]).flatMap(r=>parseMsgs(r.id===th.id?th.msgs:r.msgs));
   const target=pool.find(m=>m&&m.from!=="__context"&&(m.id===replyToId||("at-"+m.at)===replyToId));
   if(!target)return json({error:"যে মেসেজে রিপ্লাই দিচ্ছেন সেটা পাওয়া যায়নি"},400);
   reply={reply_to_id:target.id||replyToId,reply_preview:{from:target.from,text:String(target.text||"").slice(0,200),...(target.image_key?{image_key:target.image_key}:{}),...(target.video_key?{video_key:target.video_key}:{})}}}
  const msgs=parseMsgs(th.msgs);msgs.push({id:id(),from:user.id,text,...(imageKey?{image_key:imageKey}:{}),...(videoKey?{video_key:videoKey}:{}),...(reply||{}),at:Date.now()});
  await env.DB.prepare("UPDATE messages SET msgs=? WHERE id=?").bind(JSON.stringify(msgs),th.id).run();
  const recip=th.buyer===user.id?th.seller:th.buyer;
  if(recip&&recip!==user.id){const official=isAdmin(user,env);const label=official?"Sohay Admin":(user.name+" (ID: "+(user.public_id||"—")+")");
   try{await env.DB.prepare("INSERT INTO notifs(id,user_id,text) VALUES(?,?,?)").bind(id(),recip,"নতুন মেসেজ — "+label+": "+(text||(videoKey?"🎥 ভিডিও":"📷 ছবি")).slice(0,120)).run()}catch(e){}}
  const merged=mergeThreadRows((pairRows.length?pairRows:[th]).map(r=>r.id===th.id?{...th,msgs:JSON.stringify(msgs)}:r),user.id,await adminId(env))[0];
  return json(merged)}
 // Blood donors / exam results / free courses
 if(path==="/api/blood"&&req.method==="GET"){
  if(!await rateOk(env,"bloodlist:ip:"+clientIp(req),120,3600e3))return tooMany();
  const bg=url.searchParams.get("blood")||"",dist=url.searchParams.get("district")||"",q=(url.searchParams.get("q")||"").toLowerCase();
  const{results}=await env.DB.prepare("SELECT id,name,blood,district,area,phone,last_donate,available,created_at FROM blood_donors WHERE status='approved' ORDER BY available DESC,created_at DESC LIMIT 500").all();
  return json(results.filter(d=>(!bg||d.blood===bg)&&(!dist||d.district===dist)&&(!q||(d.name+" "+d.district+" "+d.area+" "+d.blood).toLowerCase().includes(q)))
   .map(d=>({...d,phone:maskPhone(d.phone),phone_masked:maskPhone(d.phone),has_phone:!!String(d.phone||"").trim()})))}
 if(path==="/api/blood/reveal"&&req.method==="POST"){
  if(!await rateOk(env,"bloodreveal:ip:"+clientIp(req),30,3600e3))return tooMany();
  if(user&&!await rateOk(env,"bloodreveal:user:"+user.id,60,3600e3))return tooMany();
  const d=await env.DB.prepare("SELECT id,phone FROM blood_donors WHERE id=? AND status='approved'").bind(String(body.id||"")).first();
  if(!d||!String(d.phone||"").trim())return json({error:"রক্তদাতা পাওয়া যায়নি"},404);
  return json({id:d.id,phone:d.phone})}
 if(path==="/api/blood"&&req.method==="POST"){if(!user)return json({error:"login"},401);if(user.blocked)return json({error:"অ্যাকাউন্ট ব্লক"},403);
  const groups=["A+","A-","B+","B-","AB+","AB-","O+","O-"];const blood=String(body.blood||"").toUpperCase();
  const name=String(body.name||user.name||"").trim(),district=String(body.district||"").trim(),area=String(body.area||"").trim();
  const phone=String(body.phone||user.phone||"").replace(/[\s-]/g,"");
  if(!groups.includes(blood))return json({error:"সঠিক রক্তের গ্রুপ বেছে নিন"},400);
  if(!name||!district)return json({error:"নাম ও জেলা দিন"},400);
  if(!/^01[3-9]\d{8}$/.test(phone))return json({error:"সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"},400);
  const dup=await env.DB.prepare("SELECT id FROM blood_donors WHERE user_id=? AND status!='rejected'").bind(user.id).first();
  if(dup)return json({error:"আপনার রক্তদাতা তথ্য আগেই দেওয়া আছে"},400);
  const st=isAdmin(user,env)?"approved":"pending";const did=id();
  await env.DB.prepare("INSERT INTO blood_donors(id,user_id,name,blood,district,area,phone,last_donate,available,status) VALUES(?,?,?,?,?,?,?,?,?,?)")
   .bind(did,user.id,name,blood,district,area,phone,String(body.last_donate||""),body.available===false?0:1,st).run();
  const aid=await adminId(env);if(aid&&aid!==user.id)await notify(env,aid,"নতুন রক্তদাতা অনুমোদনের অপেক্ষায়: "+name+" ("+blood+", "+district+")");
  return json({ok:true,id:did,status:st})}
 if(path==="/api/blood/mine"&&req.method==="GET"){if(!user)return json({error:"login"},401);
  const{results}=await env.DB.prepare("SELECT * FROM blood_donors WHERE user_id=? ORDER BY created_at DESC").bind(user.id).all();return json(results)}
 if(path==="/api/blood/delete"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const d=await env.DB.prepare("SELECT * FROM blood_donors WHERE id=?").bind(body.id).first();if(!d)return json({error:"not found"},404);
  if(d.user_id!==user.id&&!isAdmin(user,env))return json({error:"forbidden"},403);
  await env.DB.prepare("DELETE FROM blood_donors WHERE id=?").bind(d.id).run();return json({ok:true})}
 if(path==="/api/results"&&req.method==="GET"){await seedInfo(env);
  const{results}=await env.DB.prepare("SELECT * FROM exam_results WHERE COALESCE(active,1)=1 ORDER BY created_at DESC").all();return json(results)}
 if(path==="/api/courses"&&req.method==="GET"){const{results}=await env.DB.prepare("SELECT * FROM free_courses WHERE COALESCE(active,1)=1 ORDER BY created_at DESC").all();return json(results)}
 if(path==="/api/push/config"&&req.method==="GET"){const v=await ensureVapid(env);return json({publicKey:v.publicKey})}
 if(path==="/api/push/subscribe"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  const sub=body.subscription||body;const ep=String(sub.endpoint||"");const keys=sub.keys||{};
  if(!ep.startsWith("https://")||!keys.p256dh||!keys.auth)return json({error:"bad subscription"},400);
  await env.DB.prepare("INSERT OR REPLACE INTO push_subs(endpoint,user_id,p256dh,auth) VALUES(?,?,?,?)").bind(ep,user.id,String(keys.p256dh),String(keys.auth)).run();
  return json({ok:true})}
 if(path==="/api/push/unsubscribe"&&req.method==="POST"){if(!user)return json({error:"login"},401);
  await env.DB.prepare("DELETE FROM push_subs WHERE endpoint=? AND user_id=?").bind(String(body.endpoint||""),user.id).run();return json({ok:true})}
 // Admin — only sahayapp.global@gmail.com
 if(path.startsWith("/api/admin/")){if(!isAdmin(user,env))return json({error:"admin only"},403);
  if(path==="/api/admin/analytics")return json(await analyticsStats(env));
  if(path==="/api/admin/audit-log"){await auditTable(env);const{results}=await env.DB.prepare("SELECT id,admin_email,action,target,detail,created_at FROM audit_log ORDER BY created_at DESC LIMIT 200").all();return json(results)}
  if(path==="/api/admin/backup"){const tables={users:"SELECT id,name,email,phone,address,district,thana,area,email_verified,profile_complete,blocked,public_id,balance,verified,avatar_key,auth_provider,created_at FROM users",listings:"SELECT * FROM listings",businesses:"SELECT * FROM businesses",ads:"SELECT * FROM ads",wallet_tx:"SELECT * FROM wallet_tx",recharge_requests:"SELECT * FROM recharge_requests",blood_donors:"SELECT * FROM blood_donors",reports:"SELECT * FROM reports",exam_results:"SELECT * FROM exam_results",free_courses:"SELECT * FROM free_courses",biz_reviews:"SELECT * FROM biz_reviews",biz_offers:"SELECT * FROM biz_offers",biz_orders:"SELECT * FROM biz_orders",biz_follows:"SELECT * FROM biz_follows",settings:"SELECT key,value FROM settings WHERE key NOT IN ('vapid_private','vapid_public') AND key NOT LIKE '%secret%' AND key NOT LIKE '%token%'",images_meta:"SELECT id,owner,mime,size FROM images",audit_log:"SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 2000"};
   const out={app:"Sohay",version:1,exported_at:new Date().toISOString(),note:"Passwords, secret/push keys, reset tokens, messages and image data excluded.",tables:{},counts:{}};
   for(const[name,q]of Object.entries(tables)){try{const{results}=await env.DB.prepare(q).all();out.tables[name]=results;out.counts[name]=results.length}catch(e){out.tables[name]=[];out.counts[name]=0;out.tables[name+"_error"]=String(e.message||e)}}
   await audit(env,user,"backup_export","",Object.entries(out.counts).map(([k,v])=>k+":"+v).join(", "));
   return new Response(JSON.stringify(out),{headers:{...cors,"Content-Type":"application/json","Content-Disposition":"attachment; filename=sohay-backup.json","Cache-Control":"no-store"}})}
  if(path==="/api/admin/broadcast"&&req.method==="POST"){
   const title=String(body.title||"Sohay | সহায়").trim().slice(0,120);
   const text=String(body.text||"").trim().slice(0,1000);
   const link=String(body.link||"#/notifications").trim().slice(0,300);
   if(!text)return json({error:"বার্তা লিখুন"},400);
   const users=(await env.DB.prepare("SELECT id,email,name FROM users WHERE COALESCE(blocked,0)=0 AND lower(email) NOT LIKE '%@example.com' AND name NOT LIKE 'TEST%delete me%'").all()).results.filter(u=>!isTestUser(u));
   const msg="📣 "+title+"\n"+text+(link&&link!=="#/notifications"?"\n"+link:"");
   for(const u of users)await notify(env,u.id,msg);await audit(env,user,"broadcast",users.length+" users",title+" — "+text);
   const push=await pushToUsers(env,users.map(u=>u.id),{title,body:text,url:link.startsWith("#")?"./"+link:link});
   return json({ok:true,users:users.length,push})}
  if(path==="/api/admin/stats"){const c=async q=>(await env.DB.prepare(q).first()).c;
   return json({listings:await c("SELECT COUNT(*) c FROM listings"),users:await c("SELECT COUNT(*) c FROM users"),businesses:await c("SELECT COUNT(*) c FROM businesses"),reports:await c("SELECT COUNT(*) c FROM reports"),pending:await c("SELECT COUNT(*) c FROM listings WHERE status='pending'"),ads:await c("SELECT COUNT(*) c FROM ads WHERE status='pending'"),pendingRecharge:await c("SELECT COUNT(*) c FROM recharge_requests WHERE status='pending'"),balance:await c("SELECT COALESCE(SUM(balance),0) c FROM users"),analytics:await analyticsStats(env)})}
  if(path==="/api/admin/users"){const{results}=await env.DB.prepare("SELECT id,name,email,phone,address,district,thana,area,email_verified,profile_complete,blocked,public_id,balance,verified,created_at FROM users WHERE lower(email) NOT LIKE '%@example.com' AND name NOT LIKE 'TEST%delete me%' ORDER BY created_at DESC").all();return json(results.filter(u=>!isTestUser(u)))}
  if(path==="/api/admin/verify"&&req.method==="POST"){await env.DB.prepare("UPDATE users SET verified=? WHERE id=?").bind(body.verified?1:0,body.userId).run();
   await notify(env,body.userId,body.verified?"আপনার অ্যাকাউন্টে ব্লু টিক দেওয়া হয়েছে":"ব্লু টিক সরানো হয়েছে");await audit(env,user,body.verified?"verify_user":"unverify_user",body.userId);return json({ok:true})}
  if(path==="/api/admin/recharge"&&req.method==="POST"){const amt=Math.floor(+body.amount||0);if(amt<=0)return json({error:"সঠিক পরিমাণ দিন"},400);
   const u=await env.DB.prepare("SELECT id,public_id,balance FROM users WHERE id=? OR UPPER(public_id)=UPPER(?)").bind(body.userId||"",String(body.publicId||body.userId||"").trim()).first();if(!u)return json({error:"User ID not found"},404);
   await env.DB.prepare("UPDATE users SET balance=COALESCE(balance,0)+? WHERE id=?").bind(amt,u.id).run();
   await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),u.id,amt,"recharge","admin").run();
   await notify(env,u.id,"আপনার ওয়ালেটে ৳"+amt+" রিচার্জ হয়েছে");await audit(env,user,"admin_recharge",u.public_id||u.id,"৳"+amt);return json({ok:true,public_id:u.public_id,balance:(u.balance||0)+amt})}
  if(path==="/api/admin/businesses"){await seedDemo(env);const{results}=await env.DB.prepare("SELECT b.*,u.name owner_name,u.public_id owner_public_id,(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id) real_followers FROM businesses b LEFT JOIN users u ON u.id=b.owner").all();
   return json(results.map(b=>({...bizOut(b,user,env),owner_name:b.owner_name,owner_public_id:b.owner_public_id})))}
  if(path==="/api/admin/business-by-id"){await seedDemo(env);
   const pid=String(url.searchParams.get("publicId")||url.searchParams.get("id")||"").trim();
   if(!/^\d{6}$/.test(pid))return json({error:"৬ ডিজিটের বিজনেস আইডি দিন"},400);
   const b=await env.DB.prepare("SELECT b.*,u.name owner_name,u.public_id owner_public_id,u.email owner_email,u.phone owner_phone,(SELECT COUNT(*) FROM biz_follows f WHERE f.business_id=b.id) real_followers FROM businesses b LEFT JOIN users u ON u.id=b.owner WHERE b.public_id=?").bind(pid).first();
   if(!b)return json({error:"এই আইডির বিজনেস পাওয়া যায়নি"},404);
   const log=(await env.DB.prepare("SELECT * FROM biz_follower_log WHERE business_id=? ORDER BY created_at DESC LIMIT 20").bind(b.id).all()).results;
   return json({business:{...bizOut(b,user,env),owner_name:b.owner_name,owner_public_id:b.owner_public_id,owner_email:b.owner_email,owner_phone:b.owner_phone},log})}
  if(path==="/api/admin/business-followers"&&req.method==="POST"){
   const pid=String(body.publicId||body.businessId||"").trim();
   if(!/^\d{6}$/.test(pid))return json({error:"৬ ডিজিটের বিজনেস আইডি দিন"},400);
   let delta=Math.floor(+body.delta||0);
   if(!delta||Math.abs(delta)>10000000)return json({error:"কত ফলোয়ার যোগ/কমাবেন সঠিক সংখ্যা দিন"},400);
   const brow=await env.DB.prepare("SELECT * FROM businesses WHERE public_id=?").bind(pid).first();
   if(!brow)return json({error:"এই আইডির বিজনেস পাওয়া যায়নি"},404);
   const b=await bizWithFollowers(env,brow);
   const real=b.real_followers,bonus=+b.follower_bonus||0,total=Math.max(0,real+bonus);
   if(delta<0&&total+delta<0)delta=-total; // total never below 0
   if(!delta)return json({error:"ফলোয়ার ইতিমধ্যে ০, আর কমানো যাবে না"},400);
   const bonusAfter=bonus+delta,totalAfter=Math.max(0,real+bonusAfter);
   await env.DB.prepare("UPDATE businesses SET follower_bonus=? WHERE id=?").bind(bonusAfter,b.id).run();
   await env.DB.prepare("INSERT INTO biz_follower_log(id,business_id,admin_id,delta,bonus_after,total_after,note) VALUES(?,?,?,?,?,?,?)")
    .bind(id(),b.id,user.id,delta,bonusAfter,totalAfter,String(body.note||"admin follower adjustment").slice(0,300)).run();
   return json({ok:true,public_id:pid,name:b.name,delta,real_followers:real,follower_bonus:bonusAfter,followers:totalAfter})}
  if(path==="/api/admin/business-verify"&&req.method==="POST"){const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE businesses SET verified=? WHERE id=?").bind(body.verified?1:0,b.id).run();
   await notify(env,b.owner,body.verified?"আপনার বিজনেসে ব্লু টিক দেওয়া হয়েছে: "+b.name:"বিজনেসের ব্লু টিক সরানো হয়েছে: "+b.name);return json({ok:true})}
  if(path==="/api/admin/business-delete"&&req.method==="POST"){const b=await findBiz(env,body.businessId);if(!b)return json({error:"not found"},404);
   await env.DB.prepare("DELETE FROM businesses WHERE id=?").bind(b.id).run();return json({ok:true})}
  if(path==="/api/admin/settings"&&req.method==="GET"){const{results}=await env.DB.prepare("SELECT * FROM settings WHERE key NOT IN ('vapid_private')").all();return json(results)}
  if(path==="/api/admin/settings"&&req.method==="POST"){const key=String(body.key||"");const value=String(body.value??"");
   const okKey=["adsterra_enabled","reminder_enabled","market_prices"].includes(key)||/^ad_slot_(home|explore|listing|results|blood)_(code|enabled)$/.test(key);
   if(!okKey)return json({error:"এই সেটিং বদলানো যাবে না"},400);
   if(key.endsWith("_enabled")&&!["0","1"].includes(value))return json({error:"ON/OFF মান ভুল"},400);
   if(key==="market_prices"&&value.length>5000)return json({error:"বাজার দরের তালিকা অনেক বড়"},400);
   if(key.endsWith("_code")&&value.length>20000)return json({error:"বিজ্ঞাপনের কোড বেশি বড় (সর্বোচ্চ ২০০০০ অক্ষর)"},400);
   await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key,value).run();await audit(env,user,"settings_update",key,key.endsWith("_code")?"ad code changed ("+value.length+" chars)":value);return json({ok:true})}
  if(path==="/api/admin/wallet"){const{results}=await env.DB.prepare("SELECT w.*,u.name,u.public_id FROM wallet_tx w LEFT JOIN users u ON u.id=w.user_id ORDER BY w.created_at DESC LIMIT 100").all();return json(results)}
  if(path==="/api/admin/recharge-requests"){const{results}=await env.DB.prepare("SELECT r.*,u.name,u.public_id,u.phone,u.email,u.balance FROM recharge_requests r LEFT JOIN users u ON u.id=r.user_id ORDER BY (r.status='pending') DESC,r.created_at DESC LIMIT 200").all();return json(results)}
  if((path==="/api/admin/recharge-approve"||path==="/api/admin/recharge-reject")&&req.method==="POST"){
   const approve=path.endsWith("approve");
   const r=await env.DB.prepare("SELECT * FROM recharge_requests WHERE id=?").bind(String(body.id||"")).first();
   if(!r)return json({error:"অনুরোধ পাওয়া যায়নি"},404);
   // atomic flip pending->decided: second approve/reject changes 0 rows, so balance can never be added twice
   const upd=await env.DB.prepare("UPDATE recharge_requests SET status=?,decided_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(approve?"approved":"rejected",r.id).run();
   if(!upd||!upd.meta||upd.meta.changes!==1)return json({error:"এই অনুরোধের সিদ্ধান্ত আগেই হয়ে গেছে ("+r.status+")"},409);
   if(approve){await env.DB.prepare("UPDATE users SET balance=COALESCE(balance,0)+? WHERE id=?").bind(r.amount,r.user_id).run();
    await env.DB.prepare("INSERT INTO wallet_tx(id,user_id,amount,kind,note) VALUES(?,?,?,?,?)").bind(id(),r.user_id,r.amount,"recharge_request",(r.method||"")+(r.txn_id?" "+r.txn_id:"")).run();
    const u=await env.DB.prepare("SELECT balance FROM users WHERE id=?").bind(r.user_id).first();
    await notify(env,r.user_id,"✅ রিচার্জ অনুমোদন হয়েছে: ৳"+r.amount+" ওয়ালেটে যোগ হয়েছে। নতুন ব্যালেন্স ৳"+((u&&u.balance)||0));
    return json({ok:true,status:"approved",balance:(u&&u.balance)||0})}
   await notify(env,r.user_id,"রিচার্জ অনুরোধ (৳"+r.amount+") অনুমোদন হয়নি। টাকা পাঠিয়ে থাকলে অ্যাডমিনকে মেসেজ করুন।");
   return json({ok:true,status:"rejected"})}
  if(path==="/api/admin/reports"){const{results}=await env.DB.prepare("SELECT * FROM reports ORDER BY created_at DESC").all();return json(results)}
  if(path==="/api/admin/reset-requests"){const{results}=await env.DB.prepare("SELECT r.id,r.email,r.done,r.created_at,u.name,u.phone FROM reset_requests r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.done,r.created_at DESC LIMIT 50").all();return json(results)}
  if(path==="/api/admin/reset-token"&&req.method==="POST"){const u=await env.DB.prepare("SELECT id,email FROM users WHERE id=? OR email=?").bind(body.userId||"",String(body.email||"").toLowerCase()).first();
   if(!u)return json({error:"ইউজার পাওয়া যায়নি"},404);
   const token=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
   await env.DB.prepare("INSERT INTO password_resets(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),u.id,await sha(token),Date.now()+3600e3).run();
   return json({ok:true,email:u.email,token,resetPath:"#/reset?token="+token,expiresInMinutes:60})}
  if(path==="/api/admin/block"&&req.method==="POST"){const bv=body.blocked!==undefined?(body.blocked?1:0):1;await env.DB.prepare("UPDATE users SET blocked=? WHERE id=?").bind(bv,body.userId).run();await audit(env,user,bv?"block_user":"unblock_user",body.userId);return json({ok:true})}
  if(path==="/api/admin/feature"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET featured=1-featured WHERE id=?").bind(body.listingId).run();await audit(env,user,"toggle_featured",body.listingId);return json({ok:true})}
  if(path==="/api/admin/demo"&&req.method==="POST"){await env.DB.prepare("UPDATE listings SET demo=1-demo WHERE id=?").bind(body.listingId).run();return json({ok:true})}
  if(path==="/api/admin/approve"&&req.method==="POST"){const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first();if(!l)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE listings SET status='approved' WHERE id=?").bind(l.id).run();
   await notify(env,l.seller,"আপনার পোস্ট অনুমোদন হয়েছে: "+l.title);await audit(env,user,"approve_listing",l.id,l.title);return json({ok:true})}
  if(path==="/api/admin/reject"&&req.method==="POST"){const l=await env.DB.prepare("SELECT * FROM listings WHERE id=?").bind(body.listingId).first();if(!l)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE listings SET status='rejected' WHERE id=?").bind(l.id).run();
   await notify(env,l.seller,"আপনার পোস্ট অনুমোদন হয়নি: "+l.title);await audit(env,user,"reject_listing",l.id,l.title);return json({ok:true})}
  if(path==="/api/admin/delete-user"&&req.method==="POST"){const u=await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(body.userId).first();
   if(!u)return json({error:"not found"},404);if(isAdmin(u,env))return json({error:"অ্যাডমিন মোছা যাবে না"},400);
   await audit(env,user,"delete_user",u.public_id||u.id,u.email);await deleteUserCascade(env,u.id);
   return json({ok:true})}
  if(path==="/api/admin/ads"){const{results}=await env.DB.prepare("SELECT a.*,l.title,u.name,u.email FROM ads a LEFT JOIN listings l ON l.id=a.listing_id LEFT JOIN users u ON u.id=a.user_id ORDER BY (a.status='pending') DESC,a.created_at DESC LIMIT 200").all();return json(results)}
  if(path==="/api/admin/ad-approve"&&req.method==="POST"){const a=await env.DB.prepare("SELECT * FROM ads WHERE id=?").bind(body.adId).first();if(!a)return json({error:"not found"},404);
   if(a.payment_status==="insufficient_balance"){
    const claim=await env.DB.prepare("UPDATE ads SET payment_status='paid_wallet' WHERE id=? AND payment_status='insufficient_balance' RETURNING id").bind(a.id).first();
    if(claim){const nb=await deductWallet(env,a.user_id,a.price,"ad approve");
     if(nb===null){await env.DB.prepare("UPDATE ads SET payment_status='insufficient_balance' WHERE id=?").bind(a.id).run();
      return json({error:"ইউজারের ব্যালেন্স কম, আগে রিচার্জ করুন"},400)}}}
   const now=Date.now(),exp=now+a.hours*3600e3;
   await env.DB.prepare("UPDATE ads SET status='approved',starts_at=?,expires_at=? WHERE id=?").bind(now,exp,a.id).run();
   await env.DB.prepare("UPDATE listings SET ad_until=?,featured=1,status='approved' WHERE id=?").bind(exp,a.listing_id).run();
   await notify(env,a.user_id,"আপনার বিজ্ঞাপন চালু হয়েছে");return json({ok:true,expires_at:exp})}
  if(path==="/api/admin/blood"){const{results}=await env.DB.prepare("SELECT d.*,u.name user_name,u.public_id,u.email FROM blood_donors d LEFT JOIN users u ON u.id=d.user_id ORDER BY (d.status='pending') DESC,d.created_at DESC LIMIT 500").all();return json(results)}
  if(path==="/api/admin/blood-approve"&&req.method==="POST"){const st=body.status==="rejected"?"rejected":"approved";
   const d=await env.DB.prepare("SELECT * FROM blood_donors WHERE id=?").bind(body.id).first();if(!d)return json({error:"not found"},404);
   await env.DB.prepare("UPDATE blood_donors SET status=? WHERE id=?").bind(st,d.id).run();
   await notify(env,d.user_id,st==="approved"?"আপনার রক্তদাতা তথ্য প্রকাশ হয়েছে, ধন্যবাদ":"রক্তদাতা তথ্য অনুমোদন হয়নি");return json({ok:true,status:st})}
  if(path==="/api/admin/blood-delete"&&req.method==="POST"){await env.DB.prepare("DELETE FROM blood_donors WHERE id=?").bind(body.id).run();return json({ok:true})}
  if(path==="/api/admin/results"&&req.method==="POST"){if(!String(body.title||"").trim()||!/^https?:\/\//.test(String(body.link||"")))return json({error:"শিরোনাম ও সঠিক লিংক দিন"},400);
   const rid=id();await env.DB.prepare("INSERT INTO exam_results(id,title,board,year,link,info) VALUES(?,?,?,?,?,?)").bind(rid,String(body.title).trim(),String(body.board||""),String(body.year||""),String(body.link).trim(),String(body.info||"")).run();return json({ok:true,id:rid})}
  if(path==="/api/admin/results-delete"&&req.method==="POST"){await env.DB.prepare("DELETE FROM exam_results WHERE id=?").bind(body.id).run();return json({ok:true})}
  if(path==="/api/admin/courses"&&req.method==="POST"){if(!String(body.title||"").trim()||!/^https?:\/\//.test(String(body.link||"")))return json({error:"শিরোনাম ও সঠিক লিংক দিন"},400);
   const cid=id();await env.DB.prepare("INSERT INTO free_courses(id,title,provider,category,link,desc) VALUES(?,?,?,?,?,?)").bind(cid,String(body.title).trim(),String(body.provider||""),String(body.category||"অন্যান্য"),String(body.link).trim(),String(body.desc||"")).run();return json({ok:true,id:cid})}
  if(path==="/api/admin/courses-delete"&&req.method==="POST"){await env.DB.prepare("DELETE FROM free_courses WHERE id=?").bind(body.id).run();return json({ok:true})}
  if(path==="/api/admin/ad-delete"&&req.method==="POST"){const a=await env.DB.prepare("SELECT * FROM ads WHERE id=?").bind(body.adId).first();if(!a)return json({error:"not found"},404);
   await env.DB.prepare("DELETE FROM ads WHERE id=?").bind(a.id).run();
   await env.DB.prepare("UPDATE listings SET ad_until=0 WHERE id=? AND ad_until<=?").bind(a.listing_id,a.expires_at||0).run();
   return json({ok:true})}}
 return json({error:"not found"},404);
}catch(e){return json({error:String(e.message||e)},500)}},
async scheduled(event,env,ctx){ctx.waitUntil(sendDailyReminder(env,event.scheduledTime).catch(()=>{}))}};
