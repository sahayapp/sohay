CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,pass_hash TEXT,salt TEXT,phone TEXT,address TEXT,district TEXT,thana TEXT,area TEXT,email_verified INTEGER DEFAULT 0,profile_complete INTEGER DEFAULT 1,blocked INTEGER DEFAULT 0,public_id TEXT,balance INTEGER DEFAULT 0,verified INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY,type TEXT,cat TEXT,title TEXT,price INTEGER,unit TEXT,loc TEXT,desc TEXT,seller TEXT,phone TEXT,emoji TEXT,image_key TEXT,image_keys TEXT,demo INTEGER DEFAULT 0,featured INTEGER DEFAULT 0,status TEXT DEFAULT 'approved',ad_until INTEGER DEFAULT 0,business_id TEXT,stock_status TEXT DEFAULT 'available',stock_qty INTEGER,size TEXT,delivery_available INTEGER,delivery_method TEXT,delivery_charge INTEGER,delivery_note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS businesses(id TEXT PRIMARY KEY,name TEXT,cat TEXT,loc TEXT,desc TEXT,phone TEXT,email TEXT,address TEXT,emoji TEXT,demo INTEGER DEFAULT 0,owner TEXT,verified INTEGER DEFAULT 0,status TEXT DEFAULT 'active',whatsapp TEXT,hours TEXT,cover_key TEXT,logo_key TEXT,cats TEXT,public_id TEXT,follower_bonus INTEGER DEFAULT 0,hide_followers INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,listing TEXT,buyer TEXT,seller TEXT,msgs TEXT DEFAULT '[]',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS saved(user_id TEXT,listing_id TEXT,PRIMARY KEY(user_id,listing_id));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,listing TEXT,by_user TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS notifs(id TEXT PRIMARY KEY,user_id TEXT,text TEXT,is_read INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,owner TEXT,mime TEXT DEFAULT 'image/jpeg',data TEXT,size INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_listings_created ON listings(created_at);
CREATE INDEX IF NOT EXISTS idx_messages_buyer ON messages(buyer);
CREATE INDEX IF NOT EXISTS idx_messages_seller ON messages(seller);
CREATE TABLE IF NOT EXISTS password_resets(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at INTEGER,used INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reset_requests(id TEXT PRIMARY KEY,user_id TEXT,email TEXT,done INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS ads(id TEXT PRIMARY KEY,listing_id TEXT,user_id TEXT,hours INTEGER,price INTEGER,status TEXT DEFAULT 'pending',payment_status TEXT DEFAULT 'coming_soon',starts_at INTEGER,expires_at INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_ads_status ON ads(status);
-- Migration for existing live D1 (run once; ignore 'duplicate column' errors):
-- ALTER TABLE listings ADD COLUMN status TEXT DEFAULT 'approved';
-- ALTER TABLE listings ADD COLUMN ad_until INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS wallet_tx(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,kind TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);

CREATE TABLE IF NOT EXISTS biz_follows(user_id TEXT,business_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,business_id));
CREATE TABLE IF NOT EXISTS biz_reviews(id TEXT PRIMARY KEY,business_id TEXT,user_id TEXT,rating INTEGER,comment TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(business_id,user_id));
CREATE TABLE IF NOT EXISTS biz_offers(id TEXT PRIMARY KEY,business_id TEXT,title TEXT,code TEXT,discount TEXT,expires_at INTEGER,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS biz_orders(id TEXT PRIMARY KEY,business_id TEXT,listing_id TEXT,buyer TEXT,qty INTEGER,note TEXT,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- businesses extra: whatsapp,hours,cover_key,logo_key,cats ; listings.views (worker auto-migrates)
-- listings extra (worker auto-migrates): stock_status(available|sold|stock_out), stock_qty (NULL=untracked/single), size
-- delivery: delivery_available (NULL=unspecified,1=yes,0=no/pickup), delivery_method (seller|courier|pickup), delivery_charge (NULL=unspecified,0=free), delivery_note (area/time)

CREATE TABLE IF NOT EXISTS blood_donors(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,blood TEXT,district TEXT,area TEXT,phone TEXT,last_donate TEXT,available INTEGER DEFAULT 1,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS exam_results(id TEXT PRIMARY KEY,title TEXT,board TEXT,year TEXT,link TEXT,info TEXT,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS free_courses(id TEXT PRIMARY KEY,title TEXT,provider TEXT,category TEXT,link TEXT,desc TEXT,active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- blood_donors: only self-submitted with consent, admin approval before public; never scrape personal data.

-- users extra: address (worker auto-migrates; mandatory on register)

CREATE TABLE IF NOT EXISTS email_codes(id TEXT PRIMARY KEY,email TEXT,code_hash TEXT,code_plain TEXT,purpose TEXT,payload TEXT,expires_at INTEGER,attempts INTEGER DEFAULT 0,used INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- users extra (worker auto-migrates): district,thana,area,email_verified,profile_complete
-- Email sending: set Worker secrets RESEND_API_KEY + EMAIL_FROM (verified domain) -> codes go by email.
-- Until then delivery='admin': code_plain visible only in admin panel (Settings > Email codes), cleared on use.

-- Analytics (worker auto-migrates): random visitor/session IDs only, no IP/user-agent.
-- One visit per browser session; presence heartbeat every 30s, online = seen within 90s; day = Asia/Dhaka.
CREATE TABLE IF NOT EXISTS analytics_visits(session_id TEXT PRIMARY KEY,visitor_id TEXT,user_id TEXT,day TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS analytics_presence(visitor_id TEXT PRIMARY KEY,session_id TEXT,user_id TEXT,first_seen INTEGER,last_seen INTEGER,day TEXT);
CREATE INDEX IF NOT EXISTS idx_analytics_visits_day ON analytics_visits(day);
CREATE INDEX IF NOT EXISTS idx_analytics_visits_visitor ON analytics_visits(visitor_id);
CREATE INDEX IF NOT EXISTS idx_analytics_presence_seen ON analytics_presence(last_seen);
CREATE TABLE IF NOT EXISTS push_subs(endpoint TEXT PRIMARY KEY,user_id TEXT,p256dh TEXT,auth TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);

-- Wallet recharge requests: user pays admin (bKash/Nagad/other), submits request; admin approve adds balance (atomic pending flip prevents double approve).
CREATE TABLE IF NOT EXISTS recharge_requests(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,method TEXT,txn_id TEXT,note TEXT,status TEXT DEFAULT 'pending',created_at TEXT DEFAULT CURRENT_TIMESTAMP,decided_at TEXT);
CREATE INDEX IF NOT EXISTS idx_recharge_status ON recharge_requests(status,created_at);
CREATE INDEX IF NOT EXISTS idx_recharge_user ON recharge_requests(user_id,created_at);

CREATE TABLE IF NOT EXISTS reminder_log(slot TEXT PRIMARY KEY,sent_at INTEGER,subs INTEGER DEFAULT 0);

-- Business public ID + followers (worker auto-migrates existing D1):
-- businesses.public_id: unique 6-digit numeric ID (share link #/business/<public_id>), backfilled for old businesses
-- businesses.follower_bonus: admin adjustment (may be negative); total followers = real biz_follows count + follower_bonus, min 0
-- businesses.hide_followers: 1 = owner hides follower count/list from public (owner/admin still see)
CREATE UNIQUE INDEX IF NOT EXISTS idx_businesses_public_id ON businesses(public_id);
CREATE TABLE IF NOT EXISTS biz_follower_log(id TEXT PRIMARY KEY,business_id TEXT,admin_id TEXT,delta INTEGER,bonus_after INTEGER,total_after INTEGER,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_biz_follower_log_biz ON biz_follower_log(business_id,created_at);
