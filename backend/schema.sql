CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,pass_hash TEXT,salt TEXT,phone TEXT,blocked INTEGER DEFAULT 0,public_id TEXT,balance INTEGER DEFAULT 0,verified INTEGER DEFAULT 0,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY,type TEXT,cat TEXT,title TEXT,price INTEGER,unit TEXT,loc TEXT,desc TEXT,seller TEXT,phone TEXT,emoji TEXT,image_key TEXT,demo INTEGER DEFAULT 0,featured INTEGER DEFAULT 0,status TEXT DEFAULT 'approved',ad_until INTEGER DEFAULT 0,business_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS businesses(id TEXT PRIMARY KEY,name TEXT,cat TEXT,loc TEXT,desc TEXT,phone TEXT,email TEXT,address TEXT,emoji TEXT,demo INTEGER DEFAULT 0,owner TEXT,verified INTEGER DEFAULT 0,status TEXT DEFAULT 'active');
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
