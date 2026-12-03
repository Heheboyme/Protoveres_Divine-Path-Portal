import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore,collection,addDoc,doc,getDoc,serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
const app=getApps().length?getApps()[0]:initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
let user=null,status=null;
onAuthStateChanged(auth,async u=>{
 user=u;
 $("appealSignIn").hidden=!!u;
 $("appealSubmit").disabled=!u;
 if(!u){$("appealIdentity").textContent="Sign in with Google to submit an appeal.";return}
 try{
  const snap=await getDoc(doc(db,"pressUserStatus",u.uid));
  status=snap.exists()?snap.data():null;
  $("appealIdentity").textContent=status?"Signed in. Current Press status: "+(status.status||"not restricted")+".":"Signed in. No active Press restriction is recorded.";
 }catch{$("appealIdentity").textContent="Signed in. Restriction status could not be loaded."}
});
$("appealSignIn").addEventListener("click",async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider())}catch{$("appealStatus").textContent="Sign-in could not be completed."}});
$("appealForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(!user)return;
 const message=$("appealMessage").value.trim();\n const privacyConsent=$("appealPrivacyConsent").checked;\n const guardianAck=$("appealGuardianAck").checked;
 if(message.length<20){$("appealStatus").textContent="Please provide at least 20 characters so an editor can understand the appeal.";return}\n if(!privacyConsent||!guardianAck){$("appealStatus").textContent="Please confirm the Privacy Notice and the parent/guardian statement before submitting.";return}
 $("appealSubmit").disabled=true;$("appealStatus").textContent="Submitting…";
 try{
  await addDoc(collection(db,"pressAppeals"),{uid:user.uid,displayName:user.displayName||"Press reader",message,privacyConsent:true,guardianAck:true,statusAtSubmission:status?.status||"unknown",status:"pending",createdAt:serverTimestamp()});
  $("appealForm").reset();$("appealStatus").textContent="Your appeal has been sent for review. Thank you.";
 }catch(error){console.error(error);$("appealStatus").textContent="The appeal inbox is not active yet. Please try again after the Press Firestore rules are published."}
 finally{$("appealSubmit").disabled=!user}
});