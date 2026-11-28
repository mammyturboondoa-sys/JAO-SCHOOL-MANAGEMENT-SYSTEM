'use strict';
// Adverts ("pub") published by the Super Administrator and shown in the parent portal (and, if chosen, to school staff).
// Aggregate counters only (views, clicks): no record of which person saw or clicked an advert.
module.exports = {
  version: 22, name: 'platform_ads',
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS platform_ads (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT,
        link_url TEXT,
        image_mime TEXT,
        image_data BLOB,
        audience TEXT NOT NULL DEFAULT 'parents' CHECK (audience IN ('parents', 'staff', 'all')),
        target_school_id INTEGER REFERENCES schools(id) ON DELETE CASCADE, -- NULL = shown in every school; adverts belong to the platform, not to a school
        starts_on TEXT,
        ends_on TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        views INTEGER NOT NULL DEFAULT 0,
        clicks INTEGER NOT NULL DEFAULT 0,
        created_by INTEGER REFERENCES users(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT
      );
      CREATE INDEX IF NOT EXISTS platform_ads_live ON platform_ads(active, audience);
    `);
  }
};
