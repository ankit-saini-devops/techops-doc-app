require("dotenv").config();
const express = require("express"), cors = require("cors"), helmet = require("helmet");
const bcrypt = require("bcryptjs"), jwt = require("jsonwebtoken"), db = require("./db");
const app = express(), PORT = Number(process.env.PORT || 3000);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) { console.error("Set JWT_SECRET to a random string of at least 32 characters"); process.exit(1); }
app.use(helmet());
app.use(cors({origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : true}));
app.use(express.json({limit:"1mb"}));
const all=(sql,p=[])=>new Promise((ok,no)=>db.all(sql,p,(e,r)=>e?no(e):ok(r)));
const get=(sql,p=[])=>new Promise((ok,no)=>db.get(sql,p,(e,r)=>e?no(e):ok(r)));
const run=(sql,p=[])=>new Promise((ok,no)=>db.run(sql,p,function(e){e?no(e):ok({id:this.lastID,changes:this.changes})}));
function auth(req,res,next){const t=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!t)return res.status(401).json({message:"Access token required"});try{req.user=jwt.verify(t,process.env.JWT_SECRET);next();}catch{return res.status(401).json({message:"Invalid or expired access token"});}}
function admin(req,res,next){if(req.user.role!=="admin")return res.status(403).json({message:"Administrator role required"});next();}
app.get("/api/health",(req,res)=>res.json({status:"ok",service:"techops-portal-api"}));
app.post("/api/auth/login",async(req,res)=>{try{const email=String(req.body.email||"").trim().toLowerCase(),password=String(req.body.password||"");if(!email||!password)return res.status(400).json({message:"Email and password are required"});const u=await get("SELECT id,name,email,password_hash,role FROM users WHERE email=?",[email]);if(!u||!await bcrypt.compare(password,u.password_hash))return res.status(401).json({message:"Invalid email or password"});const accessToken=jwt.sign({id:u.id,name:u.name,email:u.email,role:u.role},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||"8h"});res.json({accessToken,user:{id:u.id,name:u.name,email:u.email,role:u.role}});}catch(e){console.error(e);res.status(500).json({message:"Login failed"});}});
app.get("/api/auth/me",auth,(req,res)=>res.json({user:req.user}));
app.get("/api/dashboard/stats",auth,async(req,res)=>{try{const [u,d]=await Promise.all([get("SELECT COUNT(*) count FROM users"),get("SELECT COUNT(*) count FROM docs")]);res.json({users:u.count,docs:d.count,service:"API operational"});}catch{res.status(500).json({message:"Unable to load dashboard"});}});
app.get("/api/users",auth,admin,async(req,res)=>{try{res.json(await all("SELECT id,name,email,role,created_at FROM users ORDER BY id"));}catch{res.status(500).json({message:"Unable to list users"});}});
app.get("/api/docs",auth,async(req,res)=>{try{res.json(await all("SELECT d.id,d.title,d.category,d.content,d.created_at,d.updated_at,u.name created_by FROM docs d LEFT JOIN users u ON u.id=d.created_by ORDER BY d.updated_at DESC"));}catch{res.status(500).json({message:"Unable to list documents"});}});
app.get("/api/docs/:id",auth,async(req,res)=>{try{const d=await get("SELECT * FROM docs WHERE id=?",[req.params.id]);if(!d)return res.status(404).json({message:"Document not found"});res.json(d);}catch{res.status(500).json({message:"Unable to load document"});}});
app.post("/api/docs",auth,admin,async(req,res)=>{const {title,category,content}=req.body;if(!title||!category||!content)return res.status(400).json({message:"Title, category and content are required"});try{const r=await run("INSERT INTO docs(title,category,content,created_by) VALUES(?,?,?,?)",[title.trim(),category.trim(),content.trim(),req.user.id]);res.status(201).json(await get("SELECT * FROM docs WHERE id=?",[r.id]));}catch{res.status(500).json({message:"Unable to create document"});}});
app.put("/api/docs/:id",auth,admin,async(req,res)=>{const {title,category,content}=req.body;if(!title||!category||!content)return res.status(400).json({message:"Title, category and content are required"});try{const r=await run("UPDATE docs SET title=?,category=?,content=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",[title.trim(),category.trim(),content.trim(),req.params.id]);if(!r.changes)return res.status(404).json({message:"Document not found"});res.json(await get("SELECT * FROM docs WHERE id=?",[req.params.id]));}catch{res.status(500).json({message:"Unable to update document"});}});
app.delete("/api/docs/:id",auth,admin,async(req,res)=>{try{const r=await run("DELETE FROM docs WHERE id=?",[req.params.id]);if(!r.changes)return res.status(404).json({message:"Document not found"});res.json({message:"Document deleted"});}catch{res.status(500).json({message:"Unable to delete document"});}});
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({message:"Internal server error"});});
app.listen(PORT,"127.0.0.1",()=>console.log("API listening on 127.0.0.1:"+PORT));
