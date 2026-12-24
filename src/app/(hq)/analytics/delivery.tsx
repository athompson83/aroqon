import {history,run} from "@/lib/newsletter-delivery";
import {isOwner} from "@/lib/auth";
import {revalidatePath} from "next/cache";
async function check(test:boolean){
 "use server";
 if(!await isOwner()) throw Error("Unauthorized");
 await run(test);
 revalidatePath("/analytics");
}
export async function Delivery(){
 if(!await isOwner())return null;
 const rows=await history().catch(()=>["Delivery history unavailable"]);
 return <section id="delivery" style={{padding:"20px",border:"1px solid #829d9c",borderRadius:16,marginBlock:24}}>
 <h2>Newsletter delivery</h2>
 <p>The 239 and The AI Signal · Daily at 15:00 UTC · Latest issue published today or yesterday after Dec 24, 2026. Separate subscriber lists. Review locked attempts in Resend before intervening.</p>
 <div style={{display:"flex",gap:18,marginBlock:16}}><form action={check.bind(null,false)}><button style={{textDecoration:"underline"}}>Check new issues</button></form><form action={check.bind(null,true)}><button style={{textDecoration:"underline"}}>Send private tests</button></form></div>
 {rows.length?rows.filter((r,i)=>i<6||i>=rows.length-6).map((r,i)=><div key={i}>{r}</div>):"No checks recorded."}
 <p>Track email referrals by campaign 239 or ai plus issue number. Compare visits with RiseSWFL calculator clicks and sponsor inquiries before offering placements.</p>
 </section>
}