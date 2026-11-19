const fs=require("fs");
const path=require("path");
const sqlite3=require("sqlite3").verbose();
const dbPath=path.resolve(process.env.DB_PATH||"./database/techops.db");
fs.mkdirSync(path.dirname(dbPath),{recursive:true});
const db=new sqlite3.Database(dbPath);
db.serialize(()=>{db.run("PRAGMA foreign_keys=ON");db.run("CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'user',created_at TEXT DEFAULT CURRENT_TIMESTAMP)");db.run("CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,category TEXT NOT NULL,content TEXT NOT NULL,created_by INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(created_by) REFERENCES users(id))");});
module.exports=db;
