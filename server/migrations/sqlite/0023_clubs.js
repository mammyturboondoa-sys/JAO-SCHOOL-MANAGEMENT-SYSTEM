'use strict';
// School clubs and which students belong to them.
module.exports = {
  version: 23, name: 'clubs',
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS clubs (
        id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        name_en TEXT NOT NULL, name_fr TEXT NOT NULL, description TEXT, patron TEXT,
        active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (school_id, id)
      );
      CREATE INDEX IF NOT EXISTS clubs_school ON clubs(school_id, active);
      CREATE TABLE IF NOT EXISTS club_members (
        id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        club_id INTEGER NOT NULL, student_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member', joined_on TEXT NOT NULL DEFAULT (date('now')),
        UNIQUE (club_id, student_id),
        FOREIGN KEY (school_id, club_id) REFERENCES clubs(school_id, id) ON DELETE CASCADE,
        FOREIGN KEY (school_id, student_id) REFERENCES students(school_id, id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS club_members_student ON club_members(school_id, student_id);
    `);
  }
};
