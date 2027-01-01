// 300 khách cùng tranh một hạng vé. Gọi thẳng backend (bỏ qua hạn mức theo IP của nginx vì mọi khách giả chung một IP)
import http from 'k6/http'; import { sleep } from 'k6'; import { Counter, Trend } from 'k6/metrics';
const B='http://backend:8000/api', J={'Content-Type':'application/json'};
const C={}; ['mua_duoc','het_ve','loi_khac','phai_cho','loi_5xx'].forEach(k=>C[k]=new Counter(k));
const wait=new Trend('cho_toi_luot_ms',true), api=new Trend('api_ms',true);
http.setResponseCallback(http.expectedStatuses({min:200,max:599}));
export const options={summaryTrendStats:['med','p(95)','max'],scenarios:{mua:{executor:'per-vu-iterations',vus:300,iterations:1,maxDuration:'75s'}}};
const call=(m,p,b,ck)=>{const r=http.request(m,B+p,b?JSON.stringify(b):(m=='POST'?'{}':null),{headers:Object.assign({Cookie:ck},J),timeout:'30s'});api.add(r.timings.duration);if(r.status>=500)C.loi_5xx.add(1);return r};
export default function(){
 const ck=`${__ENV.CK}=tai-${__VU}`, slug='da-quang-live-show', t0=Date.now();
 let r=call('POST',`/events/${slug}/queue`,null,ck), waited=false;
 while(r.status>=500||(r.status==200&&r.json('state')!='active')){ if(r.status==200&&!waited){waited=true;C.phai_cho.add(1)} sleep(r.status==200?r.json('pollAfter')*(0.8+Math.random()*0.4):3); r=call('GET',`/events/${slug}/queue`,null,ck); if(r.status==200&&r.json('state')=='none')r=call('POST',`/events/${slug}/queue`,null,ck)}
 wait.add(Date.now()-t0); sleep(1+Math.random()*2);
 r=call('POST','/orders/hold',{slug,showId:'20270112-2000',items:[{id:'svip-1',tierId:'svip-1',qty:1}]},ck);
 if(r.status!=201){ if(r.status==409)C.het_ve.add(1); else {C.loi_khac.add(1);console.log(r.status+r.body)} call('DELETE',`/events/${slug}/queue`,null,ck); return }
 const id=r.json('hold.id'); sleep(1+Math.random()*2);
 call('POST',`/orders/${id}/answers`,{buyer:{name:'Khách Thử',email:`tai${__VU}@example.com`,phone:'0912345678'},answers:{terms:'true'}},ck);
 r=call('POST',`/orders/${id}/confirm`,{buyer:{name:'Khách Thử',email:`tai${__VU}@example.com`,phone:'0912345678'},method:'qr'},ck);
 if(r.status==200)C.mua_duoc.add(1); else {C.loi_khac.add(1);console.log(r.status+r.body)}
}
