//! SQLite storage for tracks, playlists, and metadata.

use rusqlite::{Connection, params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: i64,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub duration_secs: f64,
    pub cover_path: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: i64,
    pub name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(dead_code)]
pub struct PlaylistTrack {
    pub playlist_id: i64,
    pub track_id: i64,
    pub position: i64,
}

fn db_path() -> std::io::Result<std::path::PathBuf> {
    let dir = dirs::data_local_dir()
        .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::NotFound, "no data dir"))?;
    let app_dir = dir.join("Velocity");
    std::fs::create_dir_all(&app_dir)?;
    Ok(app_dir.join("library.db"))
}

pub fn init_db() -> Result<Connection, rusqlite::Error> {
    let path = db_path().map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
    let conn = Connection::open(path)?;
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS tracks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            duration_secs REAL NOT NULL,
            cover_path TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_tracks_path ON tracks(path);
        CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);

        CREATE TABLE IF NOT EXISTS playlists (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
            playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
            track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            PRIMARY KEY (playlist_id, track_id)
        );
        CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist ON playlist_tracks(playlist_id);
        "#,
    )?;
    Ok(conn)
}

pub struct Db(Mutex<Connection>);

impl Db {
    pub fn new(conn: Connection) -> Self {
        Self(Mutex::new(conn))
    }

    pub fn insert_track(&self, path: &str, title: &str, artist: &str, duration_secs: f64, cover_path: Option<&str>) -> Result<i64, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let existing: Option<i64> = conn
            .query_row("SELECT id FROM tracks WHERE path = ?1", params![path], |r| r.get(0))
            .optional()?;
        if let Some(id) = existing {
            conn.execute(
                "UPDATE tracks SET title=?1, artist=?2, duration_secs=?3, cover_path=?4 WHERE id=?5",
                params![title, artist, duration_secs, cover_path, id],
            )?;
            Ok(id)
        } else {
            conn.execute(
                "INSERT INTO tracks (path, title, artist, duration_secs, cover_path) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![path, title, artist, duration_secs, cover_path],
            )?;
            Ok(conn.last_insert_rowid())
        }
    }

    pub fn update_track_duration(&self, id: i64, duration_secs: f64) -> Result<(), rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        conn.execute("UPDATE tracks SET duration_secs = ?1 WHERE id = ?2", params![duration_secs, id])?;
        Ok(())
    }

    #[allow(dead_code)]
    pub fn get_track_by_path(&self, path: &str) -> Result<Option<Track>, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let mut stmt = conn.prepare(
            "SELECT id, path, title, artist, duration_secs, cover_path, created_at FROM tracks WHERE path = ?1",
        )?;
        let row = stmt
            .query_row(params![path], |r| {
                Ok(Track {
                    id: r.get(0)?,
                    path: r.get(1)?,
                    title: r.get(2)?,
                    artist: r.get(3)?,
                    duration_secs: r.get(4)?,
                    cover_path: r.get(5)?,
                    created_at: r.get(6)?,
                })
            })
            .optional()?;
        Ok(row)
    }

    #[allow(dead_code)]
    pub fn get_track_by_id(&self, id: i64) -> Result<Option<Track>, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let mut stmt = conn.prepare(
            "SELECT id, path, title, artist, duration_secs, cover_path, created_at FROM tracks WHERE id = ?1",
        )?;
        let row = stmt
            .query_row(params![id], |r| {
                Ok(Track {
                    id: r.get(0)?,
                    path: r.get(1)?,
                    title: r.get(2)?,
                    artist: r.get(3)?,
                    duration_secs: r.get(4)?,
                    cover_path: r.get(5)?,
                    created_at: r.get(6)?,
                })
            })
            .optional()?;
        Ok(row)
    }

    pub fn all_tracks(&self) -> Result<Vec<Track>, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let mut stmt = conn.prepare(
            "SELECT id, path, title, artist, duration_secs, cover_path, created_at FROM tracks ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Track {
                id: r.get(0)?,
                path: r.get(1)?,
                title: r.get(2)?,
                artist: r.get(3)?,
                duration_secs: r.get(4)?,
                cover_path: r.get(5)?,
                created_at: r.get(6)?,
            })
        })?;
        rows.collect()
    }

    pub fn create_playlist(&self, name: &str) -> Result<i64, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        conn.execute("INSERT INTO playlists (name) VALUES (?1)", params![name])?;
        Ok(conn.last_insert_rowid())
    }

    pub fn playlists(&self) -> Result<Vec<Playlist>, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let mut stmt = conn.prepare("SELECT id, name, created_at FROM playlists ORDER BY name")?;
        let rows = stmt.query_map([], |r| {
            Ok(Playlist {
                id: r.get(0)?,
                name: r.get(1)?,
                created_at: r.get(2)?,
            })
        })?;
        rows.collect()
    }

    pub fn add_track_to_playlist(&self, playlist_id: i64, track_id: i64, position: i64) -> Result<(), rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        conn.execute(
            "INSERT OR REPLACE INTO playlist_tracks (playlist_id, track_id, position) VALUES (?1, ?2, ?3)",
            params![playlist_id, track_id, position],
        )?;
        Ok(())
    }

    pub fn playlist_tracks(&self, playlist_id: i64) -> Result<Vec<Track>, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        let mut stmt = conn.prepare(
            r#"SELECT t.id, t.path, t.title, t.artist, t.duration_secs, t.cover_path, t.created_at
               FROM tracks t
               JOIN playlist_tracks pt ON pt.track_id = t.id
               WHERE pt.playlist_id = ?1
               ORDER BY pt.position"#,
        )?;
        let rows = stmt.query_map(params![playlist_id], |r| {
            Ok(Track {
                id: r.get(0)?,
                path: r.get(1)?,
                title: r.get(2)?,
                artist: r.get(3)?,
                duration_secs: r.get(4)?,
                cover_path: r.get(5)?,
                created_at: r.get(6)?,
            })
        })?;
        rows.collect()
    }

    pub fn delete_playlist(&self, playlist_id: i64) -> Result<(), rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        conn.execute("DELETE FROM playlist_tracks WHERE playlist_id = ?1", params![playlist_id])?;
        conn.execute("DELETE FROM playlists WHERE id = ?1", params![playlist_id])?;
        Ok(())
    }

    pub fn remove_track_from_playlist(&self, playlist_id: i64, track_id: i64) -> Result<(), rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        conn.execute("DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2", params![playlist_id, track_id])?;
        Ok(())
    }

    /// Remove duplicate tracks: same (artist, title). Keeps one per group (lowest id). Returns number of rows deleted.
    pub fn remove_duplicate_tracks(&self) -> Result<usize, rusqlite::Error> {
        let conn = self.0.lock().map_err(|_| rusqlite::Error::InvalidQuery)?;
        // Delete tracks that are duplicates: same artist+title but id not the minimum for that group
        let sql = r#"
            DELETE FROM tracks WHERE id IN (
                SELECT id FROM tracks t1
                WHERE EXISTS (
                    SELECT 1 FROM tracks t2
                    WHERE LOWER(TRIM(t2.artist)) = LOWER(TRIM(t1.artist))
                      AND LOWER(TRIM(t2.title)) = LOWER(TRIM(t1.title))
                      AND t2.id < t1.id
                )
            )
        "#;
        conn.execute(sql, [])?;
        Ok(conn.changes() as usize)
    }
}
