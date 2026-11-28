'use strict';
// A staff member may hold several departments/positions. The first one stays in staff_assignments (unchanged);
// every additional one is stored here. Access = the union of all active assignments.
module.exports = {
  version: 24, name: 'staff_multi_assignments',
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS staff_extra_assignments (
        id INTEGER PRIMARY KEY, school_id INTEGER NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL, department_id INTEGER NOT NULL, position_title TEXT NOT NULL,
        is_department_head INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (school_id, user_id, department_id),
        FOREIGN KEY (school_id, user_id) REFERENCES users(school_id, id) ON DELETE CASCADE,
        FOREIGN KEY (school_id, department_id) REFERENCES departments(school_id, id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS staff_extra_user ON staff_extra_assignments(school_id, user_id);
    `);
  }
};
