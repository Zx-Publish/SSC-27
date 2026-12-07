const {onCall,HttpsError}=require("firebase-functions/v2/https");
const {initializeApp}=require("firebase-admin/app");
const {getFirestore,FieldValue,Timestamp}=require("firebase-admin/firestore");
const {getStorage}=require("firebase-admin/storage");
const crypto=require("crypto");
initializeApp();
const db=getFirestore();
const bucket=getStorage().bucket("ssc27-1d054.firebasestorage.app");
const groups=["science","business","humanities","dakhil","vocational"];
const groupSuffix={science:"S",business:"B",humanities:"H",dakhil:"D",vocational:"V"};
function requireAdmin(req){if(!req.auth)throw new HttpsError("unauthenticated","Sign in required.");if(req.auth.token.admin!==true)throw new HttpsError("permission-denied","Administrator role required.");}
function randomCode(){const letters=Array.from({length:3},()=>String.fromCharCode(65+crypto.randomInt(0,26))).join("");const digits=String(crypto.randomInt(0,1000)).padStart(3,"0");return `SSC-${letters}-${digits}`;}
exports.createAccessCodes=onCall(async req=>{
 requireAdmin(req);const {group,count}=req.data||{};
 if(!groups.includes(group)||!Number.isInteger(count)||count<1||count>100)throw new HttpsError("invalid-argument","Invalid group or count (1–100).");
 const codes=[];const batch=db.batch();
 for(let i=0;i<count;i++){const code=`${randomCode()}-${groupSuffix[group]}`;const ref=db.collection("accessCodes").doc(code);batch.create(ref,{group,status:"active",createdAt:FieldValue.serverTimestamp(),createdBy:req.auth.uid});codes.push(code);}
 await batch.commit();return {codes};
});
// Verification is a read-only reservation. Code is consumed only after the student's group matches.
exports.verifyAccessCode=onCall(async req=>{
 const code=String(req.data?.code||"").toUpperCase();
 if(!/^SSC-[A-Z]{3}-\d{3}-[SBHDV]$/.test(code))throw new HttpsError("invalid-argument","Invalid code format.");
 const ref=db.collection("accessCodes").doc(code),snap=await ref.get();
 if(!snap.exists||snap.data().status!=="active")throw new HttpsError("not-found","Code unavailable.");
 const claimToken=crypto.randomBytes(24).toString("hex");
 await db.collection("codeClaims").doc(claimToken).set({code,group:snap.data().group,createdAt:FieldValue.serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+10*60*1000)});
 return {group:snap.data().group,claimToken};
});
exports.confirmCodeAndCreateSession=onCall(async req=>{
 const {code,group,claimToken}=req.data||{};
 if(!groups.includes(group))throw new HttpsError("invalid-argument","Invalid group.");
 const claimRef=db.collection("codeClaims").doc(String(claimToken||""));
 const sessionToken=crypto.randomBytes(32).toString("hex");
 await db.runTransaction(async tx=>{
  const [claim,codeSnap]=await Promise.all([tx.get(claimRef),tx.get(db.collection("accessCodes").doc(String(code||"")))]);
  if(!claim.exists||!codeSnap.exists)throw new HttpsError("not-found","Code or verification claim not found.");
  const c=claim.data(),d=codeSnap.data();
  if(c.code!==code||c.group!==group||d.group!==group)throw new HttpsError("permission-denied","Education group mismatch.");
  if(c.expiresAt.toMillis()<Date.now()||d.status!=="active")throw new HttpsError("failed-precondition","Code expired or already used.");
  tx.update(db.collection("accessCodes").doc(code),{status:"used",usedAt:FieldValue.serverTimestamp()});
  tx.delete(claimRef);
  tx.set(db.collection("portalSessions").doc(sessionToken),{group,createdAt:FieldValue.serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+12*60*60*1000)});
 });
 return {sessionToken};
});
exports.setGroupSchedule=onCall(async req=>{
 requireAdmin(req);const {group,storagePath,releaseAt,title}=req.data||{};
 if(!groups.includes(group)||!String(storagePath||"").startsWith(`scheduled-pdfs/${group}/`)||!releaseAt)throw new HttpsError("invalid-argument","Invalid schedule.");
 const date=new Date(releaseAt);if(Number.isNaN(date.getTime())||date.getTime()<=Date.now())throw new HttpsError("invalid-argument","Release must be in the future.");
 const [meta]=await bucket.file(storagePath).getMetadata();
 if(meta.contentType!=="application/pdf")throw new HttpsError("invalid-argument","Only PDF files are accepted.");
 await db.collection("groupSchedules").doc(group).set({storagePath,releaseAt:Timestamp.fromDate(date),title:String(title||"SSC 2027 resource").slice(0,120),updatedAt:FieldValue.serverTimestamp(),updatedBy:req.auth.uid});
 return {ok:true};
});
exports.publishNotice=onCall(async req=>{
 requireAdmin(req);const text=String(req.data?.text||"").trim();if(!text||text.length>500)throw new HttpsError("invalid-argument","Notice must be 1–500 characters.");
 await db.collection("publicConfig").doc("notice").set({text,updatedAt:FieldValue.serverTimestamp(),updatedBy:req.auth.uid});return {ok:true};
});
exports.getReleasedResource=onCall(async req=>{
 const {group,sessionToken}=req.data||{};if(!groups.includes(group))throw new HttpsError("invalid-argument","Invalid group.");
 const session=await db.collection("portalSessions").doc(String(sessionToken||"")).get();
 if(!session.exists||session.data().group!==group||session.data().expiresAt.toMillis()<Date.now())throw new HttpsError("permission-denied","Valid access session required.");
 const schedule=await db.collection("groupSchedules").doc(group).get();
 if(!schedule.exists||schedule.data().releaseAt.toMillis()>Date.now())throw new HttpsError("failed-precondition","Resource has not been released.");
 const [url]=await bucket.file(schedule.data().storagePath).getSignedUrl({action:"read",expires:Date.now()+5*60*1000});
 return {url};
});
