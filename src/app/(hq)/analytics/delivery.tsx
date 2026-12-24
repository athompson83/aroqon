import {readReach} from "@/lib/hq";
import {sourceFor,prefix} from "@/lib/human";
import {history,run} from "@/lib/newsletter-delivery";
import {isOwner} from "@/lib/auth";
import {revalidatePath} from "next/cache";
async function check(test:boolean){
 "use server";
 if(!await isOwner()) throw Error("Unauthorized");
 await run(test,false);
 revalidatePath("/analytics");
}
export async function Delivery(){
 if(!await isOwner())return null;
 const metrics=await readReach(28).catch(()=>null);
 const rows=await history().catch(()=>["Delivery history unavailable"]);
 return <section id="delivery" style={{padding:"20px",border:"1px solid #829d9c",borderRadius:16,marginBlock:24}}>
 <h2>Newsletter delivery</h2>
 <p>The 239 and The AI Signal · Daily at 15:00 UTC · Latest issue published today or yesterday after Dec 24, 2026. Separate subscriber lists. Review locked attempts in Resend before intervening.</p>
 <div style={{display:"flex",gap:18,marginBlock:16}}><form action={check.bind(null,false)}><button style={{textDecoration:"underline"}}>Check new issues</button></form><form action={check.bind(null,true)}><button style={{textDecoration:"underline"}}>Send private tests</button></form></div>
 {rows.length?rows.filter((r,i)=>i<6||i>=rows.length-6).map((r,i)=><div key={i}>{r}</div>):"No checks recorded."}
 <h2>Publication referrals · last 28 days</h2>
 <p>Observed visits and clicks, not unique subscribers. QA traffic excluded. <a href="/partnerships" style={{textDecoration:"underline"}}>Review sponsor inquiries by source →</a></p>
 {["the-239","the-ai-signal"].map(site=>{
 const sums:Record<string,number>={};
 for(const r of metrics?.reports||[]){
 if(r.source!==sourceFor(site)||!r.label.startsWith(prefix(r.day)))continue;
 const k=r.label.slice(prefix(r.day).length);
 if(k.endsWith(".qa"))continue;
 sums[k]=(sums[k]||0)+r.value;
 }
 return <div key={site} style={{marginBlock:14}}><strong>{site==="the-239"?"The 239":"The AI Signal"}</strong>
 {Object.entries(sums).map(([k,n])=><div key={k}>{k.replaceAll("_"," ").replace("."," · ")} — {n}</div>)}
 {!metrics?" Metrics unavailable":!Object.keys(sums).length?" Awaiting traffic":null}</div>})}
 </section>
}