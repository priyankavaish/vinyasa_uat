const test = require("node:test");
const assert = require("node:assert/strict");
const {mkdtempSync} = require("node:fs");
const {tmpdir} = require("node:os");
const path = require("node:path");
process.env.DATABASE_URL="pglite:"+mkdtempSync(path.join(tmpdir(),"vinyasa-gmail-fallback-"));
process.env.SESSION_SECRET="isolated-gmail-fallback-test-secret";
process.env.SMTP_PASSWORD="";
process.env.RESEND_API_KEY="";
process.env.GMAIL_OAUTH_CLIENT_ID="test-client";
process.env.GMAIL_OAUTH_CLIENT_SECRET="test-secret";
process.env.GMAIL_ASHRAM_REFRESH_TOKEN="revoked-token";
process.env.GMAIL_BOOKINGS_REFRESH_TOKEN="revoked-token";
const sent=[];
const logins=[];
require("nodemailer").createTransport=options=>{logins.push(options.auth.user);return {sendMail:async mail=>{sent.push(mail);return {accepted:mail.to};},close(){}};};
// Google rejects the stored refresh tokens, as it does once a Gmail password changes.
globalThis.fetch=async url=>{
 if(String(url).startsWith("https://oauth2.googleapis.com/token"))return new Response(JSON.stringify({error:"invalid_grant",error_description:"Token has been expired or revoked."}),{status:400});
 throw new Error("Unexpected request: "+url);
};
const {getDb}=require("../src/lib/db");
const {siteContent}=require("../src/lib/db/schema");
const {migrate}=require("drizzle-orm/pglite/migrator");
const {encryptEmailSecret,notifyEntry,listEmailStates,EMAIL_CONFIG_KEY,gmailAppPasswordKey}=require("../src/lib/email-notifications");
const {createLead}=require("../src/lib/store");
const db=getDb();
async function save(key,value){await db.insert(siteContent).values({key,value}).onConflictDoUpdate({target:siteContent.key,set:{value,updatedAt:new Date()}});}
async function lead(source="artist-escape"){return createLead({source,name:"Test Guest",email:"guest@example.test",phone:"+919876543210",message:"Application"});}
async function stateOf(entry){return (await listEmailStates(["lead"])).find(item=>item.entryId===entry.id);}
const gmail=sender=>({provider:"gmail",sender,host:"",port:465,user:sender,secret:encryptEmailSecret("abcd efgh ijkl mnop")});

test("each Gmail mailbox sends with its own App Password and never as the other mailbox",async t=>{
 t.after(async()=>{await db.$client.close();});
 await migrate(db,{migrationsFolder:"./drizzle"});
 await t.test("without an App Password the admin sees which mailbox to connect",async()=>{
  const entry=await lead();
  await notifyEntry("lead",entry);
  const state=await stateOf(entry);
  assert.equal(state.state,"failed");
  assert.match(state.error,/vinyasa\.ashram@gmail\.com is not connected/);
  assert.equal(state.name,"Test Guest");
  assert.equal(state.email,"guest@example.test");
  assert.equal(sent.length,0);
 });
 await t.test("the ashram App Password saved in Settings sends ashram enquiries from the ashram inbox",async()=>{
  await save(EMAIL_CONFIG_KEY,gmail("vinyasa.ashram@gmail.com"));
  const entry=await lead();
  await notifyEntry("lead",entry);
  assert.equal((await stateOf(entry)).state,"sent");
  assert.deepEqual(logins,["vinyasa.ashram@gmail.com"]);
  assert.equal(sent[0].from.address,"vinyasa.ashram@gmail.com");
  assert.equal(sent[0].replyTo,"guest@example.test");
 });
 await t.test("a stay enquiry is not sent from the ashram mailbox",async()=>{
  const entry=await lead("stay-enquiry");
  await notifyEntry("lead",entry);
  const state=await stateOf(entry);
  assert.equal(state.state,"failed");
  assert.match(state.error,/bookings\.vinyasaearth@gmail\.com is not connected/);
  assert.equal(sent.length,1);
 });
 await t.test("connecting the bookings mailbox keeps the ashram mailbox working",async()=>{
  await save(gmailAppPasswordKey("vinyasa.ashram@gmail.com"),gmail("vinyasa.ashram@gmail.com"));
  await save(EMAIL_CONFIG_KEY,gmail("bookings.vinyasaearth@gmail.com"));
  await save(gmailAppPasswordKey("bookings.vinyasaearth@gmail.com"),gmail("bookings.vinyasaearth@gmail.com"));
  const stay=await lead("stay-enquiry");
  const ashram=await lead("volunteer");
  await notifyEntry("lead",stay);
  await notifyEntry("lead",ashram);
  assert.equal((await stateOf(stay)).state,"sent");
  assert.equal((await stateOf(ashram)).state,"sent");
  assert.deepEqual(logins.slice(1),["bookings.vinyasaearth@gmail.com","vinyasa.ashram@gmail.com"]);
 });
 await t.test("direct Gmail sends (Artist Escape, event payments) use the mailbox App Password",async()=>{
  const {sendGmail}=require("../src/lib/gmail-send");
  const before=sent.length;
  await sendGmail("ashram",{to:["artist@example.test"],subject:"Booking link",text:"Your link"});
  assert.equal(sent.length,before+1);
  assert.equal(logins.at(-1),"vinyasa.ashram@gmail.com");
  assert.deepEqual(sent.at(-1).to,["artist@example.test"]);
 });
 await t.test("a non-Gmail provider in Settings still delivers when the mailbox cannot",async()=>{
  await db.delete(siteContent).where(require("drizzle-orm").like(siteContent.key,"email-notifications:%"));
  await save(EMAIL_CONFIG_KEY,{provider:"smtp",sender:"website@example.test",host:"smtp.example.test",port:465,user:"website",secret:encryptEmailSecret("test-only-secret")});
  const entry=await lead();
  await notifyEntry("lead",entry);
  assert.equal((await stateOf(entry)).state,"sent");
  assert.equal(logins.at(-1),"website");
 });
});
