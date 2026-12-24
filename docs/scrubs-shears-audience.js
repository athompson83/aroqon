// Scrubs & Shears: anonymous aggregate audience engagement, no scores or identifiers.
(() => {
  const host=location.hostname;
  if (!["scrubsandshears.com","www.scrubsandshears.com"].includes(host) || location.protocol!=="https:" || window.top!==window || navigator.webdriver || navigator.globalPrivacyControl || navigator.doNotTrack==="1") return;
  const endpoint="https://hq.aroqon.com/api/reach";
  const path=location.pathname;
  const page=/^\/(?:study-guides|pharmacology|nclex-practice|guide-[a-z-]+|drug-[a-z-]+)\.html$/.test(path)?path:path==="/" ? "/" : "other";
  const channels={youtube:["youtube","youtube.com","youtu.be"],social:["instagram","tiktok","facebook","linkedin","x","twitter","instagram.com","tiktok.com","facebook.com","linkedin.com","x.com"],google:["google.com"],bing:["bing.com"],chatgpt:["chatgpt.com","chat.openai.com"],perplexity:["perplexity.ai"],claude:["claude.ai"],gemini:["gemini.google.com"],owned:["theresuscitationist.com","masteringcardiology.com","scrubsandshears.com","masterthenremt.com"]};
  const match=(host,d)=>host===d || host.endsWith("."+d);
  let ref="";try{ref=new URL(document.referrer).hostname}catch{}
  const campaign=(new URLSearchParams(location.search).get("utm_source")||"").toLowerCase();
  const channel=Object.keys(channels).find(k=>campaign===k||channels[k].includes(campaign))||Object.keys(channels).find(k=>channels[k].some(d=>match(ref,d)))||(ref?"referral":"direct");
  const calendar=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
  const day=()=>{let d=Object.fromEntries(calendar.formatToParts(new Date()).map(p=>[p.type,p.value]));return Date.UTC(+d.year,+d.month-1,+d.day)/86400000};
  const gap=kind=>{try{let k="ss.aq.day."+kind,today=day(),prev=Number(localStorage.getItem(k));localStorage.setItem(k,String(today));return prev>0&&prev<=today?Math.min(28,today-prev):29}catch{return -1}};
  const permitted=()=>!navigator.globalPrivacyControl && navigator.doNotTrack!=="1";
  const post=body=>{if(permitted())fetch(endpoint,{method:"POST",mode:"no-cors",credentials:"omit",referrerPolicy:"strict-origin",keepalive:true,body:JSON.stringify(body)}).catch(()=>{})};
  let seen=false,engaged=false,timer;
  function visible(){clearTimeout(timer);if(document.visibilityState!=="visible"||engaged)return;if(!seen){seen=true;post({v:2,channel,kind:"view",page,gap:gap("view")})}timer=setTimeout(()=>{if(document.visibilityState==="visible"){engaged=true;post({v:2,channel,kind:"engaged",page,gap:gap("engaged")})}},15000)}
  document.addEventListener("visibilitychange",visible);visible();
  document.addEventListener("click",e=>{if(!e.isTrusted)return;let a=e.target.closest?.("a[href]");if(!a)return;const u=new URL(a.href);if(u.protocol==="https:"&&["youtube.com","youtu.be","theresuscitationist.com","masteringcardiology.com"].some(h=>match(u.hostname,h)))post({channel,kind:"referral_click"})});
  document.addEventListener("ss:quiz-session",e=>{if(page!=="/nclex-practice.html"||!["quiz_start","quiz_complete"].includes(e.detail))return;post({channel,kind:e.detail})});
})();
