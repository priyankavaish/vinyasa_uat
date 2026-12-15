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
require("nodemailer").createTransport=()=>({sendMail:async mail=>{sent.push(mail);return {accepted:mail.to};},close(){}});
// Google rejects the stored refresh token, as it does once a token is expired or revoked.
globalThis.fetch=async url=>{
 if(String(url).startsWith("https://oauth2.googleapis.com/token"))return new Response(JSON.stringify({error:"invalid_grant",error_description:"Token has been expired or revoked."}),{status:400});
 throw new Error("Unexpected request: "+url);
};
const {getDb}=require("../src/lib/db");
const {siteContent}=require("../src/lib/db/schema");
const {migrate}=require("drizzle-orm/pglite/migrator");
const {encryptEmailSecret,notifyEntry,listEmailStates,EMAIL_CONFIG_KEY}=require("../src/lib/email-notifications");
const {createLead}=require("../src/lib/store");
const db=getDb();
async function lead(){return createLead({source:"artist-escape",name:"Test Guest",email:"guest@example.test",phone:"+919876543210",message:"Application"});}

test("an expired Gmail token falls back to the Settings provider and names the mailbox when it cannot",async t=>{
 t.after(async()=>{await db.$client.close();});
 await migrate(db,{migrationsFolder:"./drizzle"});
 await t.test("without a Settings provider the admin sees which Gmail sender to reconnect",async()=>{
  const entry=await lead();
  await notifyEntry("lead",entry);
  const state=(await listEmailStates(["lead"])).find(item=>item.entryId===entry.id);
  assert.equal(state.state,"failed");
  assert.match(state.error,/vinyasa\.ashram@gmail\.com is disconnected/);
  assert.equal(sent.length,0);
 });
 await t.test("with a Settings provider the enquiry is still delivered",async()=>{
  await db.insert(siteContent).values({key:EMAIL_CONFIG_KEY,value:{provider:"smtp",sender:"website@example.test",host:"smtp.example.test",port:465,user:"website",secret:encryptEmailSecret("test-only-secret")}});
  const entry=await lead();
  await notifyEntry("lead",entry);
  const state=(await listEmailStates(["lead"])).find(item=>item.entryId===entry.id);
  assert.equal(state.state,"sent");
  assert.equal(sent.length,1);
  assert.equal(sent[0].replyTo,"guest@example.test");
  assert.match(sent[0].text,new RegExp(entry.id));
 });
});
