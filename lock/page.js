// The lock screen. Sent with status 401, so the offline cache never keeps it in place of a real page.
const page = (needCode) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#0a1022">
<title>F1IQ · Log in</title><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;padding:20px 16px;color:#eef2ff;font:15px/1.45 "Titillium Web",system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:dark;
background:radial-gradient(ellipse 60% 50% at 0 0,rgba(61,123,255,.22),transparent 70%),radial-gradient(ellipse 50% 45% at 100% 0,rgba(139,92,246,.2),transparent 70%),#0a1022}
main{width:100%;max-width:420px;margin:auto;padding:28px 24px;background:#111a33;border:1px solid #27355c;border-radius:10px}
.brand{font-weight:900;font-size:22px;font-style:italic}.brand span{background:#e10600;padding:0 8px;margin-right:4px;display:inline-block;transform:skewX(-12deg)}
h1{font-size:26px;margin:18px 0 4px}p{margin:0;color:#9aa8cc}
label{display:block;margin-top:12px;color:#9aa8cc;font-weight:600}
input{display:block;width:100%;margin-top:4px;padding:11px 12px;font:inherit;font-size:16px;color:#eef2ff;background:#1a2545;border:1px solid #27355c;border-radius:8px}
input:focus{outline:2px solid #3d7bff;outline-offset:1px}[name=code]{text-transform:uppercase;letter-spacing:2px}
#error{min-height:1.5em;margin:12px 0 0;color:#ff8f8f;font-weight:600}
button{font:inherit;cursor:pointer}
.go{width:100%;padding:12px;border:0;border-radius:8px;color:#fff;font-weight:700;font-size:16px;background:linear-gradient(135deg,#3d7bff,#8b5cf6)}.go:disabled{opacity:.6}
.swap{background:none;border:0;padding:0;color:#eef2ff;text-decoration:underline}
.foot{margin-top:14px}.small{font-size:13px;margin-top:14px}[hidden]{display:none}
</style></head><body><main>
<div class="brand"><span>F1</span>IQ</div>
<h1 id="title">Log in</h1><p id="sub"></p>
<form novalidate>
<label>First name<input name="first" autocomplete="given-name" autocapitalize="words" maxlength="40"></label>
<label>Last name<input name="last" autocomplete="family-name" autocapitalize="words" maxlength="40"></label>
<label>Password<input name="password" type="password" autocomplete="current-password" maxlength="200"></label>
<label id="code-row">Code<input name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="40"></label>
<p id="error" role="alert"></p><button class="go" type="submit">Log in</button>
</form>
<p class="foot"><span id="ask"></span> <button class="swap" type="button" id="swap"></button></p>
<p class="small">The site's owner sees your name, when you visit, your device and browser, and roughly where you are (city and country).</p>
</main><script>
const NEED_CODE=${needCode};const $=(id)=>document.getElementById(id);const form=document.forms[0];const f=form.elements;const go=form.querySelector(".go");let signup=false;
function show(){$("title").textContent=signup?"Create your account":"Log in";
$("sub").textContent=signup?(NEED_CODE?"Use your full name, pick a password, and enter the code you were given.":"Use your full name and pick a password."):"Use the full name and password you signed up with.";
$("code-row").hidden=!(signup&&NEED_CODE);f.password.autocomplete=signup?"new-password":"current-password";go.textContent=signup?"Create account":"Log in";
$("ask").textContent=signup?"Already have an account?":"First time here?";$("swap").textContent=signup?"Log in":"Create an account";$("error").textContent=""}
$("swap").onclick=()=>{signup=!signup;show();f.first.focus()};
const WHY={name:"Enter your full first and last name, not initials.",password:"Pick a password with at least 8 characters.",code:"That code isn't right. Check it with the person who gave it to you.",taken:"That name already has an account. Log in instead, or ask the owner to reset it.",wrong:"The name or password isn't right.",wait:"Too many wrong tries. Wait 15 minutes and try again.",setup:"The login isn't set up yet. Tell the site's owner."};
form.onsubmit=async(event)=>{event.preventDefault();if(go.disabled)return;
if(!f.first.value.trim()||!f.last.value.trim()){$("error").textContent=WHY.name;return}
if(!f.password.value){$("error").textContent="Enter your password.";return}
go.disabled=true;$("error").textContent="";
try{const r=await fetch("/api/enter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:signup?"signup":"login",first:f.first.value,last:f.last.value,password:f.password.value,code:f.code.value})});
const a=await r.json();if(a.ok){location.reload();return}$("error").textContent=WHY[a.reason]||"That didn't work. Try again."}
catch{$("error").textContent="Couldn't reach the site. Check your connection and try again."}
go.disabled=false};show();
</script></body></html>`;

export const lockPage = (needCode) => new Response(page(Boolean(needCode)), {
  status: 401,
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
});
