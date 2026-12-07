// SSC 2027 portal — Firebase client. Replace firebaseConfig with your own project config.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, onSnapshot, collection, serverTimestamp, query, where, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyAaIGhCW5BQ1NigovyVh3ujDNjVFCDjQ4",
  authDomain: "ssc27-1d054.firebaseapp.com",
  projectId: "ssc27-1d054",
  storageBucket: "ssc27-1d054.firebasestorage.app",
  messagingSenderId: "186645572867",
  appId: "1:186645572867:web:eafa8c82a37bd28ecacd36",
  measurementId: "G-YQGG4K5END"
};
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app), storage = getStorage(app), functions = getFunctions(app);
const $ = id => document.getElementById(id);
const groups = {science:"Science",business:"Business Studies (Commerce)",humanities:"Humanities (Arts)",dakhil:"Dakhil",vocational:"SSC Vocational"};
let verifiedCode = null, currentSchedule = null, scheduleUnsub = null, noticeUnsub = null, countdownTimer = null, releasedUrl = null, releaseRequestPending = false;
const verifyCodeFn = httpsCallable(functions,"verifyAccessCode");
const createCodesFn = httpsCallable(functions,"createAccessCodes");
const setNoticeFn = httpsCallable(functions,"publishNotice");
const setScheduleFn = httpsCallable(functions,"setGroupSchedule");
const setReleaseFn = httpsCallable(functions,"getReleasedResource");

function message(id,text,ok=false){$(id).textContent=text;$(id).classList.toggle("success",ok)}
function show(id){$(id).classList.remove("hidden")} function hide(id){$(id).classList.add("hidden")}
function cleanCode(v){return v.trim().toUpperCase().replace(/\s+/g,"")}
function niceError(e){const code=e?.code||"";return code==="functions/permission-denied"?"This code or account is not authorized.":code==="functions/not-found"?"Code not found. Check it and try again.":code==="functions/failed-precondition"?"This code has already been used or is not active.":e?.message||"Something went wrong. Please try again."}

onSnapshot(doc(db,"publicConfig","notice"),snap=>{const n=snap.exists()?snap.data().text:"Welcome to the SSC 2027 portal";$("noticeText").textContent=n||"Welcome to the SSC 2027 portal";},()=>{});
$("verifyBtn").addEventListener("click",async()=>{
  const code=cleanCode($("accessCode").value);
  if(!/^SSC-[A-Z]{3}-[0-9]{3}-[SBHDV]$/.test(code)){message("accessMessage","Enter a valid code, e.g. SSC-ABC-213-S.");return;}
  $("verifyBtn").disabled=true;message("accessMessage","Verifying securely…");
  try{const result=await verifyCodeFn({code});verifiedCode={code,group:result.data.group,claimToken:result.data.claimToken};hide("accessPanel");show("educationPanel");message("accessMessage","Code verified.",true);}
  catch(e){message("accessMessage",niceError(e));}finally{$("verifyBtn").disabled=false;}
});
$("confirmGroupBtn").addEventListener("click",async()=>{
  const selected=document.querySelector('input[name="group"]:checked')?.value;
  if(!selected){message("groupMessage","Please select an education group.");return;}
  if(selected!==verifiedCode?.group){message("groupMessage","Your selected group does not match the group assigned to this code.");return;}
  try{
    // The server atomically consumes the one-time code only after group match.
    const confirmFn=httpsCallable(functions,"confirmCodeAndCreateSession");
    const r=await confirmFn({code:verifiedCode.code,group:selected,claimToken:verifiedCode.claimToken});
    verifiedCode.sessionToken=r.data.sessionToken;
    hide("educationPanel");show("waitingPanel");$("chosenGroup").textContent=groups[selected].toUpperCase();
    listenSchedule(selected);
  }catch(e){message("groupMessage",niceError(e));}
});
function listenSchedule(group){
  if(scheduleUnsub)scheduleUnsub();
  scheduleUnsub=onSnapshot(doc(db,"groupSchedules",group),snap=>{
    currentSchedule=snap.exists()?snap.data():null;renderSchedule();
  },e=>message("waitingMessage","Unable to load schedule: "+niceError(e)));
}
function renderSchedule(){
  if(!currentSchedule){$("resourceTitle").textContent="No resource scheduled";$("resourceDescription").textContent="The administrator has not scheduled a PDF for this group."; $("countdown").textContent="--:--:--";return;}
  releasedUrl = null; releaseRequestPending = false;
  $("resourceTitle").textContent=currentSchedule.title||"SSC 2027 practice paper";
  $("releaseTimeLabel").textContent="Scheduled: "+new Date(currentSchedule.releaseAt.toDate()).toLocaleString();
  if(countdownTimer)clearInterval(countdownTimer);
  const tick=async()=>{
    const diff=currentSchedule.releaseAt.toMillis()-Date.now();
    if(diff>0){const h=Math.floor(diff/3600000),m=Math.floor(diff%3600000/60000),s=Math.floor(diff%60000/1000);$("countdown").textContent=[h,m,s].map(x=>String(x).padStart(2,"0")).join(":");$("releaseStatus").textContent="SCHEDULED";$("downloadBtn").disabled=true;$("downloadBtn").textContent="Available at release";$("downloadBtn").classList.remove("ready");}
    else{
      $("countdown").textContent="00:00:00";$("releaseStatus").textContent="RELEASE TIME REACHED";
      if(releasedUrl){$("downloadBtn").disabled=false;$("downloadBtn").textContent="Open PDF";$("downloadBtn").classList.add("ready");return;}
      if(releaseRequestPending)return;
      releaseRequestPending=true;
      try{
        // Server validates the release time and session before returning a short-lived download URL.
        const r=await setReleaseFn({group:verifiedCode.group,sessionToken:verifiedCode.sessionToken});
        releasedUrl=r.data.url;
        $("downloadBtn").disabled=false;$("downloadBtn").textContent="Open PDF";$("downloadBtn").classList.add("ready");
        $("downloadBtn").onclick=()=>window.open(releasedUrl,"_blank","noopener,noreferrer");
        $("resourceDescription").textContent="Your group's authorized resource is ready.";
      }catch(e){$("downloadBtn").disabled=true;$("downloadBtn").textContent="Not available";message("waitingMessage",niceError(e));}
      finally{releaseRequestPending=false;}
    }
  };
  tick();countdownTimer=setInterval(tick,1000);
}

$("bioBtn").addEventListener("click",()=>{$("adminDialog").showModal();});
onAuthStateChanged(auth,async user=>{
  if(user){
    const token=await user.getIdTokenResult(true);
    if(token.claims.admin===true){hide("loginView");show("dashboardView");}
    else{await signOut(auth);show("loginView");hide("dashboardView");message("adminLoginMessage","This account does not have administrator permission.");}
  }else{show("loginView");hide("dashboardView");}
});
$("adminLoginBtn").addEventListener("click",async()=>{
  try{await signInWithEmailAndPassword(auth,$("adminEmail").value.trim(),$("adminPassword").value);message("adminLoginMessage","Signed in.",true);}
  catch(e){message("adminLoginMessage","Login failed. Check credentials and admin access.");}
});
$("logoutBtn").addEventListener("click",()=>signOut(auth));
function requireAdmin(){if(!auth.currentUser)throw new Error("Please sign in as an administrator.");}
$("generateBtn").addEventListener("click",async()=>{
  try{requireAdmin();const count=Math.max(1,Math.min(100,Number($("codeCount").value)||1));const r=await createCodesFn({group:$("newCodeGroup").value,count});$("generatedCodes").textContent=r.data.codes.join("\n");}
  catch(e){$("generatedCodes").textContent=niceError(e);}
});
$("saveScheduleBtn").addEventListener("click",async()=>{
  try{
    requireAdmin();const file=$("pdfFile").files[0],group=$("pdfGroup").value,raw=$("releaseAt").value;
    if(!file||file.type!=="application/pdf")throw new Error("Choose a PDF file.");
    if(!raw)throw new Error("Choose a release date and time.");
    if(new Date(raw).getTime()<=Date.now())throw new Error("Release time must be in the future.");
    const path=`scheduled-pdfs/${group}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
    await uploadBytes(ref(storage,path),file,{contentType:"application/pdf"});
    await setScheduleFn({group,storagePath:path,releaseAt:new Date(raw).toISOString(),title:$("pdfTitle").value.trim()||"SSC 2027 practice paper"});
    message("scheduleMessage","PDF uploaded and schedule saved.",true);
  }catch(e){message("scheduleMessage",niceError(e));}
});
$("publishNoticeBtn").addEventListener("click",async()=>{
  try{requireAdmin();const text=$("noticeInput").value.trim();if(!text)throw new Error("Write a notice first.");await setNoticeFn({text});message("noticeMessage","Notice published to all visitors.",true);}
  catch(e){message("noticeMessage",niceError(e));}
});
